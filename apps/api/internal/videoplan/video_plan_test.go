package videoplan

import (
	"encoding/json"
	"strings"
	"testing"
	"time"
)

func sampleVideoDoc(t *testing.T) ProjectDoc {
	t.Helper()
	req, err := normalizeGenerateRequest(GenerateRequest{
		Topic: "雨夜校园短片", VideoType: "剧情短片", DurationSec: 60,
		AspectRatio: "9:16", PeopleCount: 2, ScenePreference: "教学楼长廊、操场",
		Mood: "克制、期待", Theme: "雨夜电影感", Wardrobe: "黑风衣、白衬衫",
		Props: "透明雨伞、旧相机", DialogueStyle: "短句、自然口语",
	})
	if err != nil {
		t.Fatalf("normalize: %v", err)
	}
	doc := buildTemplateProject(req, "vp_test_template")
	if err := validateGenerated(&doc); err != nil {
		t.Fatalf("template invalid: %v", err)
	}
	return doc
}

func cloneVideoDoc(t *testing.T, doc ProjectDoc) ProjectDoc {
	t.Helper()
	data, err := json.Marshal(doc)
	if err != nil {
		t.Fatal(err)
	}
	var result ProjectDoc
	if err := json.Unmarshal(data, &result); err != nil {
		t.Fatal(err)
	}
	return result
}

func TestVideoTemplatePassesSchema(t *testing.T) {
	doc := sampleVideoDoc(t)
	if len(doc.Roles) != 2 || len(doc.Scenes) != 3 || len(doc.Shots) != 9 {
		t.Fatalf("unexpected template shape: roles=%d scenes=%d shots=%d", len(doc.Roles), len(doc.Scenes), len(doc.Shots))
	}
	total := 0
	for _, shot := range doc.Shots {
		total += shot.DurationSec
		if len(shot.Blocking.Subjects) != len(shot.RoleIDs) {
			t.Fatalf("shot %s blocking incomplete", shot.ID)
		}
	}
	if total != 60 {
		t.Fatalf("template duration=%d, want 60", total)
	}
	if !strings.Contains(doc.EditingPlan, "转场") || !strings.Contains(doc.EditingPlan, "结尾") {
		t.Fatalf("template editing plan is incomplete: %q", doc.EditingPlan)
	}
}

func TestVideoTemplateUsesWeatherCharactersTimeAndCurrentSeason(t *testing.T) {
	req, err := normalizeGenerateRequest(GenerateRequest{
		Topic: "雨夜重逢短片", VideoType: "剧情短片", DurationSec: 60,
		AspectRatio: "9:16", PeopleCount: 2, Weather: "小雨", TimePeriod: "夜晚",
		Characters: []CharacterInput{
			{Name: "林知夏", Gender: "女"},
			{Name: "周予安", Gender: "男"},
		},
	})
	if err != nil {
		t.Fatalf("normalize: %v", err)
	}
	doc := buildTemplateProject(req, "vp_test_conditions")
	if err := validateGenerated(&doc); err != nil {
		t.Fatalf("template invalid: %v", err)
	}
	if doc.Season != seasonForDate(time.Now()) || doc.Weather != "小雨" || doc.TimePeriod != "夜晚" {
		t.Fatalf("project conditions not applied: season=%q weather=%q time=%q", doc.Season, doc.Weather, doc.TimePeriod)
	}
	if doc.Roles[0].Name != "林知夏" || doc.Roles[0].Gender != "女" ||
		doc.Roles[1].Name != "周予安" || doc.Roles[1].Gender != "男" {
		t.Fatalf("character name/gender not applied: %+v", doc.Roles)
	}
	if !strings.Contains(doc.Scenes[0].Time, "夜晚") || doc.Scenes[0].Weather != "小雨" {
		t.Fatalf("scene time/weather not applied: %+v", doc.Scenes[0])
	}
	prompt := buildVideoStageOnePrompt(req)
	for _, expected := range []string{
		"季节（按当前时间自动计算）：" + doc.Season,
		"天气：小雨",
		"时间段：夜晚",
		"林知夏（女）",
		"周予安（男）",
		`"editingPlan"`,
		"剪辑思路",
	} {
		if !strings.Contains(prompt, expected) {
			t.Fatalf("stage one prompt missing %q:\n%s", expected, prompt)
		}
	}
	stageTwo, err := buildVideoStageTwoPrompt(buildTemplateSkeleton(req), req)
	if err != nil {
		t.Fatalf("build stage two prompt: %v", err)
	}
	if !strings.Contains(stageTwo, `"editingPlan"`) || !strings.Contains(stageTwo, "入点/出点") {
		t.Fatalf("stage two prompt missing editing guidance:\n%s", stageTwo)
	}
}

func TestVideoSchemaRejectsInvalidBlockingAndDialogue(t *testing.T) {
	base := sampleVideoDoc(t)
	cases := []struct {
		name   string
		mutate func(*ProjectDoc)
	}{
		{"camera coordinate", func(d *ProjectDoc) { d.Shots[0].Blocking.CameraX = 120 }},
		{"missing blocking subject", func(d *ProjectDoc) { d.Shots[0].Blocking.Subjects = d.Shots[0].Blocking.Subjects[:0] }},
		{"dialogue wrong role", func(d *ProjectDoc) {
			d.Shots[0].RoleIDs = []string{d.Roles[0].ID}
			d.Shots[0].PrimaryRoleID = d.Roles[0].ID
			d.Shots[0].Blocking.Subjects = []BlockingSubject{{RoleID: d.Roles[0].ID, X: 50, Y: 50, Facing: "下"}}
			d.Shots[0].Dialogue = []DialogueLine{{ID: "dlg_x", RoleID: d.Roles[1].ID, Text: "测试", Emotion: "平静", Delivery: "自然"}}
		}},
		{"invalid expression", func(d *ProjectDoc) { d.Shots[0].Expression = "未知表情" }},
		{"invalid camera movement", func(d *ProjectDoc) { d.Shots[0].CameraMovement = "瞬移" }},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			doc := cloneVideoDoc(t, base)
			tc.mutate(&doc)
			if err := validateGenerated(&doc); err == nil {
				t.Fatalf("expected validation failure")
			}
		})
	}
}

func TestVideoCollaborativeFullEditAndMerge(t *testing.T) {
	base := sampleVideoDoc(t)
	current := cloneVideoDoc(t, base)
	incoming := cloneVideoDoc(t, base)
	current.Title = "服务器标题"
	current.Roles[0].Name = "服务器角色名"
	current.Shots[0].Action = "服务器修改的动作"
	incoming.StoryPremise = "本地故事梗概"
	incoming.Roles[0].VoiceTone = "本地修改声线"
	incoming.Shots[0].CameraPosition = "本地修改机位"
	incoming.Assets["evil"] = Asset{ID: "evil", URL: "https://evil.test/x.jpg"}
	applied, err := applyCollaborativeDoc(base, incoming)
	if err != nil {
		t.Fatalf("full edit: %v", err)
	}
	if applied.StoryPremise != incoming.StoryPremise || applied.Shots[0].CameraPosition != incoming.Shots[0].CameraPosition {
		t.Fatalf("editable fields not applied")
	}
	if _, exists := applied.Assets["evil"]; exists {
		t.Fatalf("asset injection must be blocked")
	}
	merged, err := mergeCollaborativeDoc(current, incoming, &base)
	if err != nil {
		t.Fatalf("merge: %v", err)
	}
	if merged.Title != current.Title || merged.StoryPremise != incoming.StoryPremise {
		t.Fatalf("metadata merge failed")
	}
	if merged.Roles[0].Name != current.Roles[0].Name || merged.Roles[0].VoiceTone != incoming.Roles[0].VoiceTone {
		t.Fatalf("role merge failed: %+v", merged.Roles[0])
	}
	if merged.Shots[0].Action != current.Shots[0].Action || merged.Shots[0].CameraPosition != incoming.Shots[0].CameraPosition {
		t.Fatalf("shot merge failed: %+v", merged.Shots[0])
	}
}

func TestVideoShareTokenAndPaths(t *testing.T) {
	token, err := generateShareToken()
	if err != nil || !validShareToken(token) {
		t.Fatalf("token invalid: %v", err)
	}
	resp := buildShareResponse("read", "collab", 0, false, "https://tools.fishdream.xyz:10443")
	if resp.ReadPath != "/vs/read" || resp.ReadURL != "https://tools.fishdream.xyz:10443/vs/read" {
		t.Fatalf("unexpected share response: %+v", resp)
	}
}
