package plan

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"mime/multipart"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/gin-gonic/gin"

	"FishDreamGo/internal/platform/config"
	"FishDreamGo/internal/platform/storage"
)

func cloneDoc(t *testing.T, doc ProjectDoc) ProjectDoc {
	t.Helper()
	encoded, err := json.Marshal(doc)
	if err != nil {
		t.Fatalf("marshal doc: %v", err)
	}
	var cloned ProjectDoc
	if err := json.Unmarshal(encoded, &cloned); err != nil {
		t.Fatalf("unmarshal doc: %v", err)
	}
	return cloned
}

func testTemplate(t *testing.T) ProjectDoc {
	t.Helper()
	req, err := normalizeGenerateRequest(GenerateRequest{
		Topic:           "JK 校园",
		PeopleCount:     2,
		Duration:        "2 小时",
		ScenePreference: "教学楼长廊、操场",
		Mood:            "克制、期待、松弛",
		Theme:           "日系清新",
	})
	if err != nil {
		t.Fatalf("normalize request: %v", err)
	}
	doc := buildTemplateProject(req, "pp_test_template")
	if err := validateGenerated(&doc); err != nil {
		t.Fatalf("template must pass strict schema: %v", err)
	}
	return doc
}

func TestTemplateProjectPassesGeneratedSchema(t *testing.T) {
	doc := testTemplate(t)
	if len(doc.Roles) != 2 {
		t.Fatalf("roles = %d, want 2", len(doc.Roles))
	}
	if len(doc.Scenes) != 3 {
		t.Fatalf("scenes = %d, want 3", len(doc.Scenes))
	}
	if len(doc.Shots) < 9 {
		t.Fatalf("shots = %d, want at least 9", len(doc.Shots))
	}
	roleIDs := map[string]bool{}
	for _, role := range doc.Roles {
		roleIDs[role.ID] = true
	}
	sceneIDs := map[string]bool{}
	for _, scene := range doc.Scenes {
		sceneIDs[scene.ID] = true
		if len(scene.ShotIDs) == 0 {
			t.Fatalf("scene %s has no shotIds", scene.ID)
		}
	}
	for _, shot := range doc.Shots {
		if !roleIDs[shot.RoleID] || !sceneIDs[shot.SceneID] {
			t.Fatalf("shot %s is not bound to valid role/scene", shot.ID)
		}
		if _, ok := CanonicalAction(shot.Pose); !ok {
			t.Fatalf("shot %s uses unknown pose %q", shot.ID, shot.Pose)
		}
		if strings.TrimSpace(shot.Movement) == "" {
			t.Fatalf("shot %s lost inferred movement", shot.ID)
		}
		if strings.TrimSpace(string(shot.Angle)) == "" {
			t.Fatalf("shot %s lost shooting angle", shot.ID)
		}
		if shot.Count < 2 || shot.Count > 5 {
			t.Fatalf("shot %s count out of range: %d", shot.ID, shot.Count)
		}
	}
}

func TestSeasonForDate(t *testing.T) {
	cases := map[time.Month]string{
		time.January:   "冬季",
		time.March:     "春季",
		time.June:      "夏季",
		time.September: "秋季",
		time.December:  "冬季",
	}
	for month, want := range cases {
		date := time.Date(2026, month, 15, 12, 0, 0, 0, time.Local)
		if got := seasonForDate(date); got != want {
			t.Fatalf("seasonForDate(%s) = %q, want %q", month, got, want)
		}
	}
}

func TestTemplateUsesWeatherCharactersTimeAndCurrentSeason(t *testing.T) {
	req, err := normalizeGenerateRequest(GenerateRequest{
		Topic:       "冬日街角重逢",
		PeopleCount: 2,
		Weather:     "小雪",
		TimePeriod:  "夜晚",
		Characters: []CharacterInput{
			{Name: "林知夏", Gender: "女"},
			{Name: "周予安", Gender: "男"},
		},
	})
	if err != nil {
		t.Fatalf("normalize request: %v", err)
	}
	doc := buildTemplateProject(req, "pp_test_conditions")
	if err := validateGenerated(&doc); err != nil {
		t.Fatalf("template must pass schema: %v", err)
	}
	if doc.Season != seasonForDate(time.Now()) || doc.Weather != "小雪" || doc.TimePeriod != "夜晚" {
		t.Fatalf("project conditions not applied: season=%q weather=%q time=%q", doc.Season, doc.Weather, doc.TimePeriod)
	}
	if len(doc.Roles) != 2 || doc.Roles[0].Name != "林知夏" || doc.Roles[0].Gender != "女" ||
		doc.Roles[1].Name != "周予安" || doc.Roles[1].Gender != "男" {
		t.Fatalf("character name/gender not applied: %+v", doc.Roles)
	}
	if !strings.Contains(doc.Scenes[0].Time, "夜晚") || doc.Scenes[0].Weather != "小雪" {
		t.Fatalf("scene time/weather not applied: %+v", doc.Scenes[0])
	}
	prompt := buildStageOneUserPrompt(req)
	for _, expected := range []string{
		"季节（按当前时间自动计算）：" + doc.Season,
		"天气：小雪",
		"时间段：夜晚",
		"林知夏（女）",
		"周予安（男）",
	} {
		if !strings.Contains(prompt, expected) {
			t.Fatalf("stage one prompt missing %q:\n%s", expected, prompt)
		}
	}
}

func TestStoryDefaultFemaleAndSportPosture(t *testing.T) {
	story := "女生放学后在老街等朋友，两人沿着旧街慢慢走到海边，在日落时告别。"
	req, err := normalizeGenerateRequest(GenerateRequest{
		Topic:   "放学后的告别",
		Story:   story,
		Actions: []string{"站", "运动"},
	})
	if err != nil {
		t.Fatalf("normalize request: %v", err)
	}
	if req.Story != story {
		t.Fatalf("story = %q, want %q", req.Story, story)
	}
	if len(req.Characters) != 1 || req.Characters[0].Gender != "女" {
		t.Fatalf("default gender = %+v, want female", req.Characters)
	}
	if len(req.Actions) != 3 || req.Actions[0] != "站" || req.Actions[1] != "跑" || req.Actions[2] != "跳" {
		t.Fatalf("sport posture should expand to run/jump: %v", req.Actions)
	}

	doc := buildTemplateProject(req, "pp_test_story")
	if err := validateGenerated(&doc); err != nil {
		t.Fatalf("template must pass schema: %v", err)
	}
	if doc.StoryPremise != story {
		t.Fatalf("story premise = %q, want user story", doc.StoryPremise)
	}
	if doc.Roles[0].Gender != "女" {
		t.Fatalf("template role gender = %q, want 女", doc.Roles[0].Gender)
	}
	if doc.Shots[0].Movement != "站" || doc.Shots[1].Movement != "跑" || doc.Shots[2].Movement != "跳" {
		t.Fatalf("posture preferences not applied in order: %+v", doc.Shots[:3])
	}
	if !strings.Contains(doc.Scenes[0].StoryBeat, "女生放学后在老街等朋友") ||
		!strings.Contains(doc.Scenes[1].StoryBeat, "两人沿着旧街慢慢走到海边") {
		t.Fatalf("story beats not derived from user story: %+v", doc.Scenes)
	}

	stageOne := buildStageOneUserPrompt(req)
	if !strings.Contains(stageOne, "用户剧情（必须严格采用，不得自行改主线）："+story) {
		t.Fatalf("stage one prompt missing user story:\n%s", stageOne)
	}
	stageTwo, err := buildStageTwoUserPrompt(buildTemplateSkeleton(req), req)
	if err != nil {
		t.Fatalf("build stage two prompt: %v", err)
	}
	if !strings.Contains(stageTwo, `"userStory":"`+story+`"`) {
		t.Fatalf("stage two prompt missing user story:\n%s", stageTwo)
	}
}

func TestTemplateUsesActionAndAnglePreferences(t *testing.T) {
	req, err := normalizeGenerateRequest(GenerateRequest{
		Topic:   "海边夏日",
		Actions: []string{"趴", "走", "趴在窗台看书"},
		Angles:  []string{"仰拍", "特写", "低机位 45° 侧俯"},
	})
	if err != nil {
		t.Fatalf("normalize request: %v", err)
	}
	doc := buildTemplateProject(req, "pp_test_preferences")
	if err := validateGenerated(&doc); err != nil {
		t.Fatalf("template with preferences must pass schema: %v", err)
	}
	if doc.Shots[0].Movement != "趴" || doc.Shots[1].Movement != "走" || doc.Shots[2].Movement != "趴在窗台看书" {
		t.Fatalf("preferred actions not applied: %+v", doc.Shots[:3])
	}
	if doc.Shots[2].Pose != "custom_action" || doc.Shots[2].Action != "趴在窗台看书" {
		t.Fatalf("custom action not preserved: %+v", doc.Shots[2])
	}
	if doc.Shots[0].Angle != "仰拍" ||
		doc.Shots[1].Angle != "特写" ||
		doc.Shots[2].Angle != "低机位 45° 侧俯" {
		t.Fatalf("preferred angles not applied: %+v", doc.Shots[:3])
	}
	if doc.Shots[1].ShotSize != ShotSizeDetail {
		t.Fatalf("close-up angle preference should sync shot size, got %q", doc.Shots[1].ShotSize)
	}
}

func TestTemplateUsesRequestedFocalLengths(t *testing.T) {
	req, err := normalizeGenerateRequest(GenerateRequest{
		Topic:        "海边夏日",
		Angles:       []string{"特写", "全景"},
		FocalLengths: []int{28, 40, 40, 70, 2000, 4},
	})
	if err != nil {
		t.Fatalf("normalize request: %v", err)
	}
	if len(req.FocalLengths) != 3 ||
		req.FocalLengths[0] != 28 ||
		req.FocalLengths[1] != 40 ||
		req.FocalLengths[2] != 70 {
		t.Fatalf("focal preferences not normalized: %v", req.FocalLengths)
	}

	doc := buildTemplateProject(req, "pp_test_focals")
	if err := validateGenerated(&doc); err != nil {
		t.Fatalf("template with custom focal lengths must pass schema: %v", err)
	}
	for index, shot := range doc.Shots {
		want := FocalLength(req.FocalLengths[index%len(req.FocalLengths)])
		if shot.FocalLength != want {
			t.Fatalf("shot %s focal = %d, want %d", shot.ID, shot.FocalLength, want)
		}
	}
	if got := constrainFocalLength(85, []int{28, 40, 70}); got != 70 {
		t.Fatalf("constrainFocalLength(85) = %d, want nearest available 70", got)
	}
	if got := constrainFocalLength(24, []int{28, 40, 70}); got != 28 {
		t.Fatalf("constrainFocalLength(24) = %d, want nearest available 28", got)
	}

	skeleton := buildTemplateSkeleton(req)
	stageTwo, err := buildStageTwoUserPrompt(skeleton, req)
	if err != nil {
		t.Fatalf("build stage two prompt: %v", err)
	}
	for _, expected := range []string{
		`"requestedFocalLengths":[28,40,70]`,
		"28mm、40mm、70mm",
	} {
		if !strings.Contains(stageTwo, expected) {
			t.Fatalf("stage two prompt missing %q:\n%s", expected, stageTwo)
		}
	}
}

func TestGenerationPromptsIncludeActionAndAnglePreferences(t *testing.T) {
	req, err := normalizeGenerateRequest(GenerateRequest{
		Topic:   "雨天情绪片",
		Actions: []string{"趴", "趴在窗台看书"},
		Angles:  []string{"仰拍", "低机位 45° 侧俯"},
	})
	if err != nil {
		t.Fatalf("normalize request: %v", err)
	}
	stageOne := buildStageOneUserPrompt(req)
	if !strings.Contains(stageOne, "动作偏好：趴、趴在窗台看书") ||
		!strings.Contains(stageOne, "拍摄角度偏好：仰拍、低机位 45° 侧俯") {
		t.Fatalf("stage one prompt missing preferences:\n%s", stageOne)
	}
	skeleton := buildTemplateSkeleton(req)
	stageTwo, err := buildStageTwoUserPrompt(skeleton, req)
	if err != nil {
		t.Fatalf("build stage two prompt: %v", err)
	}
	if !strings.Contains(stageTwo, "用户动作偏好：趴、趴在窗台看书") ||
		!strings.Contains(stageTwo, "用户拍摄角度偏好：仰拍、低机位 45° 侧俯") ||
		!strings.Contains(stageTwo, "custom_action") {
		t.Fatalf("stage two prompt missing preferences:\n%s", stageTwo)
	}
}

func TestCustomActionAngleAndFocalAreEditable(t *testing.T) {
	doc := testTemplate(t)
	doc.Shots[0].Pose = "custom_action"
	doc.Shots[0].Movement = "趴在窗台看书"
	doc.Shots[0].Angle = "低机位 45° 侧俯"
	doc.Shots[0].FocalLength = 40
	doc.Shots[0].Action = "双肘支撑窗台，身体放松，视线落在书页上。"

	updated, err := sanitizeEditableDoc(doc, doc.ID, &doc, doc.Assets, true)
	if err != nil {
		t.Fatalf("custom action/angle should be accepted: %v", err)
	}
	if updated.Shots[0].Pose != "custom_action" ||
		updated.Shots[0].Movement != "趴在窗台看书" ||
		updated.Shots[0].Angle != "低机位 45° 侧俯" ||
		updated.Shots[0].FocalLength != 40 {
		t.Fatalf("custom fields were not preserved: %+v", updated.Shots[0])
	}

	bad := cloneDoc(t, doc)
	bad.Shots[0].Angle = " "
	if _, err := sanitizeEditableDoc(bad, bad.ID, &bad, bad.Assets, true); err == nil {
		t.Fatal("blank shooting angle must be rejected")
	}

	bad = cloneDoc(t, doc)
	bad.Shots[0].FocalLength = 2000
	if _, err := sanitizeEditableDoc(bad, bad.ID, &bad, bad.Assets, true); err == nil {
		t.Fatal("out-of-range focal length must be rejected")
	}
}

func TestActionMovementMapping(t *testing.T) {
	cases := map[string]string{
		"basic_stand":        "站",
		"sit_window":         "坐",
		"squat_look_up":      "蹲",
		"basic_prone":        "趴",
		"walk_crosswalk":     "走",
		"back_walk_away":     "走",
		"run_corridor":       "跑",
		"jump_small_hop":     "跳",
		"lie_grass_overhead": "躺",
		"custom_action":      "自定义",
	}
	for id, want := range cases {
		action, ok := CanonicalAction(id)
		if !ok {
			t.Fatalf("missing action %s", id)
		}
		if got := actionMovement(action); got != want {
			t.Fatalf("actionMovement(%s) = %q, want %q", id, got, want)
		}
	}
}

func TestGeneratedSchemaRejectsInvalidAIOutput(t *testing.T) {
	base := testTemplate(t)
	cases := []struct {
		name   string
		mutate func(*ProjectDoc)
	}{
		{
			name: "pose outside library",
			mutate: func(doc *ProjectDoc) {
				doc.Shots[0].Pose = "invented_action"
			},
		},
		{
			name: "shot binds missing role",
			mutate: func(doc *ProjectDoc) {
				doc.Shots[0].RoleID = "role_missing"
			},
		},
		{
			name: "shot binds missing scene",
			mutate: func(doc *ProjectDoc) {
				doc.Shots[0].SceneID = "scene_missing"
			},
		},
		{
			name: "count above five",
			mutate: func(doc *ProjectDoc) {
				doc.Shots[0].Count = 6
			},
		},
		{
			name: "focal outside range",
			mutate: func(doc *ProjectDoc) {
				doc.Shots[0].FocalLength = 2000
			},
		},
		{
			name: "shot size outside enum",
			mutate: func(doc *ProjectDoc) {
				doc.Shots[0].ShotSize = "超远景"
			},
		},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			doc := cloneDoc(t, base)
			tc.mutate(&doc)
			if err := validateGenerated(&doc); err == nil {
				t.Fatalf("expected validation error")
			}
		})
	}
}

func TestStrictJSONDecoderRejectsMarkdownAndUnknownFields(t *testing.T) {
	if err := decodeStrictJSON("```json\n{\"ok\":true}\n```", &map[string]any{}); err == nil {
		t.Fatalf("expected fenced markdown to be rejected")
	}
	var target struct {
		OK bool `json:"ok"`
	}
	if err := decodeStrictJSON(`{"ok":true,"extra":1}`, &target); err == nil {
		t.Fatalf("expected unknown field to be rejected")
	}
	if err := decodeStrictJSON(`{"ok":true}`, &target); err != nil {
		t.Fatalf("valid JSON rejected: %v", err)
	}
}

func TestReadRedactionHidesOriginalUnlessAllowed(t *testing.T) {
	doc := testTemplate(t)
	doc.Share = Share{ReadToken: "secret-read", CollabToken: "secret-collab"}
	doc.Assets["asset_1"] = Asset{
		ID:       "asset_1",
		URL:      "https://example.test/full.jpg",
		ThumbURL: "https://example.test/thumb.jpg",
	}
	redacted := redactForRead(doc, false)
	if redacted.Assets["asset_1"].URL != "https://example.test/thumb.jpg" {
		t.Fatalf("read URL = %q, want thumb", redacted.Assets["asset_1"].URL)
	}
	if redacted.Share.ReadToken != "" || redacted.Share.CollabToken != "" {
		t.Fatalf("share tokens must not be returned from project doc")
	}
	originalAllowed := redactForRead(doc, true)
	if originalAllowed.Assets["asset_1"].URL != "https://example.test/full.jpg" {
		t.Fatalf("original URL should remain when allowed")
	}
}

func TestCollaborativeUpdateAllowsFullEditableDocAndProtectsAssets(t *testing.T) {
	current := testTemplate(t)
	incoming := cloneDoc(t, current)
	incoming.Title = "用户重新命名的策划"
	incoming.Theme = "用户自定义风格"
	incoming.StoryPremise = "用户重新写的一句话故事"
	incoming.Roles[0].Name = "用户重新命名的角色"
	incoming.Scenes[0].Name = "用户重新命名的场景"
	incoming.Scenes[0].Location = "新的拍摄地点"
	incoming.Assets["evil"] = Asset{ID: "evil", URL: "https://evil.test/x.jpg"}
	incoming.Shots[0].Count = 5
	incoming.Shots[0].Pose = "stand_side_light"
	incoming.Shots[0].Note = "共创修改"

	updated, err := applyCollaborativeDoc(current, incoming)
	if err != nil {
		t.Fatalf("apply collaborative update: %v", err)
	}
	if updated.Title != incoming.Title || updated.Theme != incoming.Theme || updated.StoryPremise != incoming.StoryPremise {
		t.Fatalf("metadata edits were not applied: %+v", updated)
	}
	if updated.Roles[0].Name != incoming.Roles[0].Name {
		t.Fatalf("role edit was not applied: %q", updated.Roles[0].Name)
	}
	if updated.Scenes[0].Name != incoming.Scenes[0].Name || updated.Scenes[0].Location != incoming.Scenes[0].Location {
		t.Fatalf("scene edit was not applied: %+v", updated.Scenes[0])
	}
	if _, exists := updated.Assets["evil"]; exists {
		t.Fatalf("collaborator must not inject assets")
	}
	if updated.Shots[0].Count != 5 || updated.Shots[0].Note != "共创修改" {
		t.Fatalf("shot changes were not applied: %+v", updated.Shots[0])
	}
}

func TestThreeWayMergePreservesRoleSceneAndMetadataEdits(t *testing.T) {
	base := testTemplate(t)
	current := cloneDoc(t, base)
	incoming := cloneDoc(t, base)

	current.Title = "服务器修改标题"
	current.Roles[0].Name = "服务器修改角色名"
	current.Scenes[0].Location = "服务器修改地点"
	serverRole := current.Roles[0]
	serverRole.ID, serverRole.Name = "role_server_added", "服务器新增角色"
	serverScene := current.Scenes[0]
	serverScene.ID, serverScene.Name, serverScene.ShotIDs = "scene_server_added", "服务器新增场景", []string{}
	serverShot := current.Shots[0]
	serverShot.ID, serverShot.RoleID, serverShot.SceneID = "sh_server_full_added", serverRole.ID, serverScene.ID
	current.Roles = append(current.Roles, serverRole)
	current.Scenes = append(current.Scenes, serverScene)
	current.Shots = append(current.Shots, serverShot)

	incoming.StoryPremise = "本地修改故事梗概"
	incoming.Roles[0].Identity = "本地修改角色身份"
	incoming.Scenes[0].Light = "本地修改场景光线"
	localRole := incoming.Roles[0]
	localRole.ID, localRole.Name = "role_local_added", "本地新增角色"
	localScene := incoming.Scenes[0]
	localScene.ID, localScene.Name, localScene.ShotIDs = "scene_local_added", "本地新增场景", []string{}
	localShot := incoming.Shots[0]
	localShot.ID, localShot.RoleID, localShot.SceneID = "sh_local_full_added", localRole.ID, localScene.ID
	incoming.Roles = append(incoming.Roles, localRole)
	incoming.Scenes = append(incoming.Scenes, localScene)
	incoming.Shots = append(incoming.Shots, localShot)

	merged, err := mergeCollaborativeDoc(current, incoming, &base)
	if err != nil {
		t.Fatalf("merge full document: %v", err)
	}
	if merged.Title != current.Title || merged.StoryPremise != incoming.StoryPremise {
		t.Fatalf("metadata merge failed: title=%q premise=%q", merged.Title, merged.StoryPremise)
	}
	firstRole := merged.Roles[0]
	if firstRole.Name != current.Roles[0].Name || firstRole.Identity != incoming.Roles[0].Identity {
		t.Fatalf("role field merge failed: %+v", firstRole)
	}
	firstScene := merged.Scenes[0]
	if firstScene.Location != current.Scenes[0].Location || firstScene.Light != incoming.Scenes[0].Light {
		t.Fatalf("scene field merge failed: %+v", firstScene)
	}
	roleIDs := map[string]bool{}
	for _, role := range merged.Roles {
		roleIDs[role.ID] = true
	}
	sceneIDs := map[string]bool{}
	for _, scene := range merged.Scenes {
		sceneIDs[scene.ID] = true
	}
	shotIDs := map[string]bool{}
	for _, shot := range merged.Shots {
		shotIDs[shot.ID] = true
	}
	for _, id := range []string{"role_server_added", "role_local_added"} {
		if !roleIDs[id] {
			t.Fatalf("merged roles missing %s", id)
		}
	}
	for _, id := range []string{"scene_server_added", "scene_local_added"} {
		if !sceneIDs[id] {
			t.Fatalf("merged scenes missing %s", id)
		}
	}
	for _, id := range []string{"sh_server_full_added", "sh_local_full_added"} {
		if !shotIDs[id] {
			t.Fatalf("merged shots missing %s", id)
		}
	}
}

func TestThreeWayMergePreservesBothCollaboratorsChanges(t *testing.T) {
	base := testTemplate(t)
	current := cloneDoc(t, base)
	incoming := cloneDoc(t, base)

	// Server collaborator edits shot 0 and adds a new shot.
	current.Shots[0].Note = "服务器端的新备注"
	current.Shots[0].DoneCount = 1
	serverAdded := current.Shots[0]
	serverAdded.ID = "sh_server_added"
	serverAdded.Note = "另一位共创者新增"
	current.Shots = append(current.Shots, serverAdded)

	// Local collaborator edits shot 1 and adds another new shot.
	incoming.Shots[1].Count = 5
	incoming.Shots[1].DoneCount = 2
	localAdded := incoming.Shots[1]
	localAdded.ID = "sh_local_added"
	localAdded.Pose = "hand_touch_hair"
	localAdded.Count = 3
	localAdded.DoneCount = 0
	localAdded.Checked = false
	incoming.Shots = append(incoming.Shots, localAdded)

	merged, err := mergeCollaborativeDoc(current, incoming, &base)
	if err != nil {
		t.Fatalf("merge: %v", err)
	}
	byID := map[string]Shot{}
	for _, shot := range merged.Shots {
		byID[shot.ID] = shot
	}
	if byID[base.Shots[0].ID].Note != "服务器端的新备注" {
		t.Fatalf("server note was lost: %+v", byID[base.Shots[0].ID])
	}
	if byID[base.Shots[0].ID].DoneCount != 1 {
		t.Fatalf("server progress was lost: %d", byID[base.Shots[0].ID].DoneCount)
	}
	if byID[base.Shots[1].ID].Count != 5 || byID[base.Shots[1].ID].DoneCount != 2 {
		t.Fatalf("local shot change was lost: %+v", byID[base.Shots[1].ID])
	}
	if _, ok := byID["sh_server_added"]; !ok {
		t.Fatalf("server-added shot missing after merge")
	}
	if _, ok := byID["sh_local_added"]; !ok {
		t.Fatalf("local-added shot missing after merge")
	}
	for _, scene := range merged.Scenes {
		count := 0
		for _, shot := range merged.Shots {
			if shot.SceneID == scene.ID {
				count++
			}
		}
		if len(scene.ShotIDs) != count {
			t.Fatalf("scene %s shotIds=%d, want %d", scene.ID, len(scene.ShotIDs), count)
		}
	}
}

func TestShareTokensAreRandomAndValidated(t *testing.T) {
	first, err := generateShareToken()
	if err != nil {
		t.Fatalf("generate first token: %v", err)
	}
	second, err := generateShareToken()
	if err != nil {
		t.Fatalf("generate second token: %v", err)
	}
	if first == second {
		t.Fatalf("two tokens must differ")
	}
	for _, token := range []string{first, second} {
		if !validShareToken(token) {
			t.Fatalf("generated token is invalid: %q", token)
		}
		if len(token) < 40 {
			t.Fatalf("token too short: %d", len(token))
		}
		if len(hashShareToken(token)) != 64 {
			t.Fatalf("hash must be 64 hex chars")
		}
	}
	if validShareToken("short") || validShareToken("../../etc/passwd") {
		t.Fatalf("unsafe tokens accepted")
	}
}

func TestShareResponsePathsAndOrigin(t *testing.T) {
	response := buildShareResponse("read_token", "collab_token", 123, false, "https://tools.example.test:10443/")
	if response.ReadPath != "/s/read_token" || response.CollabPath != "/s/collab_token" {
		t.Fatalf("unexpected paths: %+v", response)
	}
	if response.ReadURL != "https://tools.example.test:10443/s/read_token" {
		t.Fatalf("read URL = %q", response.ReadURL)
	}
	if response.ReadQRContent != response.ReadURL {
		t.Fatalf("QR content must be the share URL only")
	}
}

func TestRequestOriginKeepsNonStandardPort(t *testing.T) {
	gin.SetMode(gin.TestMode)
	ctx, _ := gin.CreateTestContext(httptest.NewRecorder())
	ctx.Request = httptest.NewRequest("GET", "http://tools.fishdream.xyz/prod-api/api/plan/x/share", nil)
	ctx.Request.Host = "tools.fishdream.xyz"
	ctx.Request.Header.Set("X-Forwarded-Proto", "https")
	ctx.Request.Header.Set("X-Forwarded-Port", "10443")
	if got := requestOrigin(ctx); got != "https://tools.fishdream.xyz:10443" {
		t.Fatalf("origin = %q", got)
	}
	ctx.Request.Header.Set("X-Forwarded-Host", "tools.fishdream.xyz:10443")
	if got := requestOrigin(ctx); got != "https://tools.fishdream.xyz:10443" {
		t.Fatalf("origin with forwarded host = %q", got)
	}
}

func TestNormalizeRequests(t *testing.T) {
	req, err := normalizeGenerateRequest(GenerateRequest{
		Topic:        "  海边的夏日  ",
		Wardrobe:     "  白衬衫、蓝色百褶裙  ",
		Props:        "  透明雨伞、旧相机  ",
		Actions:      []string{" 趴 ", "走", "趴", "", "趴在窗台看书"},
		Angles:       []string{" 仰拍 ", "特写", "仰拍", "低机位 45° 侧俯"},
		FocalLengths: []int{28, 40, 40, 2000, 70, 4},
	})
	if err != nil {
		t.Fatalf("normalize generate: %v", err)
	}
	if req.Topic != "海边的夏日" || req.PeopleCount != 1 || req.Duration != "2 小时" || req.Theme != "电影感纪实" ||
		req.Wardrobe != "白衬衫、蓝色百褶裙" || req.Props != "透明雨伞、旧相机" {
		t.Fatalf("unexpected normalized request: %+v", req)
	}
	if strings.Join(req.Actions, "|") != "趴|走|趴在窗台看书" ||
		strings.Join(req.Angles, "|") != "仰拍|特写|低机位 45° 侧俯" {
		t.Fatalf("unexpected normalized preferences: actions=%v angles=%v", req.Actions, req.Angles)
	}
	if len(req.FocalLengths) != 3 ||
		req.FocalLengths[0] != 28 ||
		req.FocalLengths[1] != 40 ||
		req.FocalLengths[2] != 70 {
		t.Fatalf("unexpected normalized focal lengths: %v", req.FocalLengths)
	}
	if _, err := normalizeGenerateRequest(GenerateRequest{Topic: "a"}); err == nil {
		t.Fatalf("too-short topic must fail")
	}
	saveReq := SaveShareRequest{BaseRevision: 1, Nickname: "  小林  "}
	if err := normalizeSaveShareRequest(&saveReq); err != nil {
		t.Fatalf("normalize share: %v", err)
	}
	if saveReq.Strategy != StrategyReject || saveReq.Nickname != "小林" {
		t.Fatalf("unexpected normalized share request: %+v", saveReq)
	}
	bad := SaveShareRequest{BaseRevision: 1, Nickname: "小林", Strategy: "delete-everything"}
	if err := normalizeSaveShareRequest(&bad); err == nil || !strings.Contains(err.Error(), "冲突") {
		t.Fatalf("unsupported strategy should fail, got %v", err)
	}
}

type failingUploader struct{}

func (failingUploader) Save(context.Context, *multipart.FileHeader, storage.SaveOptions) (*storage.Result, error) {
	return nil, errors.New("simulated object storage failure")
}

func (failingUploader) Delete(context.Context, string) error { return nil }

func TestReferenceStorageFallsBackToLocalDisk(t *testing.T) {
	var body bytes.Buffer
	writer := multipart.NewWriter(&body)
	part, err := writer.CreateFormFile("file", "reference.png")
	if err != nil {
		t.Fatalf("create form file: %v", err)
	}
	if _, err := part.Write([]byte("\x89PNG\r\n\x1a\ntest-image-body")); err != nil {
		t.Fatalf("write part: %v", err)
	}
	if err := writer.Close(); err != nil {
		t.Fatalf("close writer: %v", err)
	}
	reader := multipart.NewReader(bytes.NewReader(body.Bytes()), writer.Boundary())
	form, err := reader.ReadForm(1 << 20)
	if err != nil {
		t.Fatalf("read form: %v", err)
	}
	defer func() { _ = form.RemoveAll() }()
	header := form.File["file"][0]

	uploadDir := t.TempDir()
	svc := &Service{
		uploader:     failingUploader{},
		uploadConfig: config.UploadConfig{Dir: uploadDir},
	}
	result, backend, err := svc.saveReferenceFile(
		context.Background(),
		header,
		"photo-plan/project/asset/full",
		".png",
		1<<20,
	)
	if err != nil {
		t.Fatalf("save with fallback: %v", err)
	}
	if backend != "local" || !strings.HasPrefix(result.URL, "/uploads/photo-plan/") {
		t.Fatalf("unexpected fallback result: backend=%q result=%+v", backend, result)
	}
	fullPath := filepath.Join(uploadDir, filepath.FromSlash(result.ObjectKey))
	if _, err := os.Stat(fullPath); err != nil {
		t.Fatalf("fallback file missing: %v", err)
	}
	svc.deleteStoredReference(context.Background(), result.ObjectKey, backend)
	if _, err := os.Stat(fullPath); !os.IsNotExist(err) {
		t.Fatalf("fallback file was not deleted, err=%v", err)
	}
}
