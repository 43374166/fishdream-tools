package videoplan

import (
	"fmt"
	"regexp"
	"strings"
)

var templateSeparator = regexp.MustCompile(`[,，、/|;；\n]+`)

func splitHints(value string, limit int) []string {
	return normalizeStrings(templateSeparator.Split(strings.TrimSpace(value), -1), limit, 48)
}

func templateLocations(req GenerateRequest) []string {
	values := splitHints(req.ScenePreference, 3)
	if len(values) == 0 {
		topic := strings.ToLower(req.Topic)
		switch {
		case strings.Contains(topic, "校") || strings.Contains(topic, "jk") || strings.Contains(topic, "毕业"):
			values = []string{"教学楼长廊", "操场边", "放学后的街口"}
		case strings.Contains(topic, "海") || strings.Contains(topic, "夏") || strings.Contains(topic, "岛"):
			values = []string{"海边堤岸", "临海公路", "晚风天台"}
		case strings.Contains(topic, "古") || strings.Contains(topic, "汉") || strings.Contains(topic, "国风"):
			values = []string{"青石小巷", "临水回廊", "暮色庭院"}
		default:
			values = []string{"出发前的房间", "熟悉的街口", "日落天台"}
		}
	}
	for len(values) < 3 {
		values = append(values, []string{"出发前的房间", "熟悉的街口", "日落天台"}[len(values)])
	}
	return values[:3]
}

func splitDuration(total, parts int, weights []float64) []int {
	if parts <= 0 {
		return nil
	}
	if parts > total {
		parts = total
	}
	if len(weights) < parts {
		weights = make([]float64, parts)
		for i := range weights {
			weights[i] = 1
		}
	}
	result := make([]int, parts)
	remaining := total
	sumWeights := 0.0
	for i := 0; i < parts; i++ {
		sumWeights += weights[i]
	}
	for i := 0; i < parts; i++ {
		if i == parts-1 {
			result[i] = remaining
			break
		}
		left := parts - i - 1
		part := int(float64(remaining) * weights[i] / sumWeights)
		if part < 1 {
			part = 1
		}
		if part > remaining-left {
			part = remaining - left
		}
		result[i] = part
		remaining -= part
		sumWeights -= weights[i]
	}
	return result
}

func buildTemplateSkeleton(req GenerateRequest) videoSkeleton {
	locations := templateLocations(req)
	moods := splitHints(req.Mood, 6)
	if len(moods) == 0 {
		moods = []string{"克制", "期待", "松弛", "余韵"}
	}
	wardrobeHints := splitHints(req.Wardrobe, 10)
	if len(wardrobeHints) == 0 {
		wardrobeHints = []string{"与角色身份匹配的主色服装", "有层次的叠穿", "简洁配饰"}
	}
	propHints := splitHints(req.Props, 10)
	if len(propHints) == 0 {
		propHints = []string{"随身包", "与故事有关的纪念物", "手机或书本"}
	}
	roles := make([]Role, 0, req.PeopleCount)
	for i := 0; i < req.PeopleCount; i++ {
		wardrobe := wardrobeHints
		props := propHints
		if req.PeopleCount > 1 && len(wardrobeHints) >= req.PeopleCount {
			selected := []string{}
			for wi, item := range wardrobeHints {
				if wi%req.PeopleCount == i {
					selected = append(selected, item)
				}
			}
			if len(selected) > 0 {
				wardrobe = selected
			}
		}
		if req.PeopleCount > 1 && len(propHints) >= req.PeopleCount {
			selected := []string{}
			for pi, item := range propHints {
				if pi%req.PeopleCount == i {
					selected = append(selected, item)
				}
			}
			if len(selected) > 0 {
				props = selected
			}
		}
		name := fmt.Sprintf("主角 %02d", i+1)
		if i > 0 {
			name = fmt.Sprintf("同行者 %02d", i)
		}
		gender := "未指定"
		if i < len(req.Characters) {
			if nameValue := clipRunes(req.Characters[i].Name, 60); nameValue != "" {
				name = nameValue
			}
			gender = normalizeGender(req.Characters[i].Gender)
		}
		roles = append(roles, Role{
			ID: fmt.Sprintf("role_%d", i+1), Name: name, Gender: gender,
			Identity:   fmt.Sprintf("围绕「%s」展开的核心人物，外在克制，内心有明确愿望。", req.Topic),
			Appearance: "轮廓清晰，面部有记忆点，服装颜色与场景区分。",
			Wardrobe:   append([]string{}, wardrobe...), Props: append([]string{}, props...),
			VoiceTone:    "语速自然，停顿有情绪，不刻意煽情。",
			Arc:          "从犹豫、试探到主动行动，在结尾完成一次清晰的情绪选择。",
			EmotionBeats: []string{"平静观察", "试探靠近", "情绪波动", "坚定行动", "松弛余韵"},
		})
	}
	total := req.DurationSec
	sceneDurations := splitDuration(total, 3, []float64{0.38, 0.36, 0.26})
	sceneSpecs := []struct {
		name, beat, action, atmosphere string
	}{
		{"01 开场 · 建立", "人物与空间第一次建立关系，抛出观众想知道的问题。", "主角进入场景，停顿、观察，做出一个微小但明确的选择。", "空间声先入，节奏稍慢，保持悬念。"},
		{"02 推进 · 变化", "人物开始行动，信息推进，关系和情绪出现变化。", "角色通过移动、对话或道具互动推进事件，场面出现新信息。", "节奏加快，台词与环境声交替，景别逐渐靠近。"},
		{"03 收束 · 留下余韵", "在动作或台词中完成情绪落点，留下可回味的结尾画面。", "主角做出回应或离开，镜头用一个清晰动作结束故事。", "音乐或环境声收束，最后 1-2 秒留白。"},
	}
	scenes := make([]videoSkeletonScene, 0, 3)
	for i, spec := range sceneSpecs {
		scenes = append(scenes, videoSkeletonScene{
			ID: fmt.Sprintf("scene_%d", i+1), Name: spec.name,
			Location: locations[i], Time: sceneTimeFor(req.TimePeriod, i),
			Weather: req.Weather, IntExt: "外景", Atmosphere: spec.atmosphere,
			StoryBeat: spec.beat, ActionSummary: spec.action, DurationSec: sceneDurations[i],
		})
	}
	return videoSkeleton{
		Title: fmt.Sprintf("%s · 视频拍摄策划", req.Topic), VideoType: req.VideoType,
		Theme: req.Theme, StoryPremise: fmt.Sprintf("围绕「%s」，人物在%s%s、%s的连续场景中完成从犹豫到行动的转变。", req.Topic, req.Season, req.TimePeriod, req.Weather),
		Mood: moods, ColorPalette: []string{"#D9CBB4", "#728184", "#D26945", "#1B2228", "#F4EFE6"},
		TotalDurationSec: total, AspectRatio: AspectRatio(req.AspectRatio),
		LightingPlan: fmt.Sprintf("以%s为统一视觉语言，结合%s、%s与%s的光线条件，从开场环境光逐步过渡到人物侧逆光与情绪特写，保持肤色自然。", req.Theme, req.Season, req.Weather, req.TimePeriod),
		SoundPlan:    "对白清晰靠前，环境声铺底，转折点用轻微音效强调，结尾留半秒环境声余韵。",
		EditingPlan:  "开场先给环境建立人物处境，前 3 秒抛出情绪钩子；第一场到第二场用动作或声音提前进入形成顺切转场；中段随冲突升级逐步缩短镜头时长，对话段保留自然停顿；结尾在核心动作完成后留 1-2 秒环境声与空镜余韵，再切黑收束。",
		Roles:        roles, Scenes: scenes,
	}
}

type videoShotPattern struct {
	size     ShotSize
	angle    CameraAngle
	movement CameraMovement
	focal    FocalLength
	expr     Expression
	cameraX  int
	cameraY  int
	facing   Direction
	fov      int
	action   string
	note     string
}

var videoPatterns = []videoShotPattern{
	{ShotSizeFull, "平视", "移镜", 35, "期待", 50, 92, "上", 72, "角色从画面一侧进入，停在中景位置，完成第一次观察。", "建立空间关系，保留人物行走方向的留白。"},
	{ShotSizeMedium, "过肩", "推镜", 50, "克制", 26, 78, "右上", 56, "角色向另一人靠近半步，视线停留在对方身上。", "用前景角色肩线带出后景人物，强调关系距离。"},
	{ShotSizeClose, "平视", "固定", 85, "温柔", 50, 78, "上", 40, "角色抬头看向镜头附近，轻轻呼吸后开口。", "眼神光落在画面中心附近，背景保持干净。"},
	{ShotSizeExtreme, "侧面", "固定", 135, "坚定", 48, 74, "上", 34, "指尖落到关键道具上，动作停顿半拍。", "焦点只落在手部与道具，避免多余元素抢戏。"},
}

func templateBlocking(pattern videoShotPattern, roles []Role, includeAll bool) ([]string, Blocking) {
	roleIDs := []string{roles[0].ID}
	if includeAll && len(roles) > 1 {
		for _, role := range roles[1:] {
			roleIDs = append(roleIDs, role.ID)
		}
	}
	subjects := make([]BlockingSubject, 0, len(roleIDs))
	for i, roleID := range roleIDs {
		x := 45 + i*18
		y := 46 + (i%2)*8
		facing := Direction("下")
		if i > 0 {
			x = 64
			facing = "左下"
		}
		subjects = append(subjects, BlockingSubject{RoleID: roleID, X: x, Y: y, Facing: facing, Movement: "向画面中心靠近半步"})
	}
	return roleIDs, Blocking{CameraX: pattern.cameraX, CameraY: pattern.cameraY, CameraFacing: pattern.facing, FOV: pattern.fov, Subjects: subjects}
}

func templateDialogue(shotIndex int, role Role, req GenerateRequest) []DialogueLine {
	if req.VideoType == "MV" {
		return []DialogueLine{}
	}
	lines := []string{
		"你真的决定了吗？",
		"至少这一刻，我想先把它记住。",
		"那就别回头，我们继续往前。",
	}
	if req.VideoType != "口播讲解" && shotIndex%3 != 1 {
		return []DialogueLine{}
	}
	return []DialogueLine{{
		ID: fmt.Sprintf("dlg_%d", shotIndex+1), RoleID: role.ID,
		Text: lines[shotIndex%len(lines)], Emotion: "期待",
		Delivery: fallbackText(req.DialogueStyle, "自然口语，放慢半拍"),
	}}
}

func buildTemplateShots(skeleton videoSkeleton, req GenerateRequest) []Shot {
	shots := make([]Shot, 0, len(skeleton.Scenes)*3)
	sequence := 1
	for sceneIndex, scene := range skeleton.Scenes {
		patternCount := 3
		durations := splitDuration(scene.DurationSec, patternCount, []float64{0.42, 0.34, 0.24})
		for patternIndex := 0; patternIndex < patternCount; patternIndex++ {
			pattern := videoPatterns[(sceneIndex+patternIndex)%len(videoPatterns)]
			primary := skeleton.Roles[sceneIndex%len(skeleton.Roles)]
			roleIDs, blocking := templateBlocking(pattern, skeleton.Roles, patternIndex == 0)
			if !inList(primary.ID, roleIDs) {
				roleIDs = append(roleIDs, primary.ID)
				blocking.Subjects = append(blocking.Subjects, BlockingSubject{
					RoleID: primary.ID, X: 38, Y: 54, Facing: "右下", Movement: "原地转身",
				})
			}
			shot := Shot{
				ID:      fmt.Sprintf("vsh_%03d", sequence),
				SceneID: scene.ID, Title: fmt.Sprintf("%s · %s", scene.Name, pattern.size),
				RoleIDs: roleIDs, PrimaryRoleID: primary.ID,
				DurationSec: durations[patternIndex],
				ShotSize:    pattern.size, CameraAngle: pattern.angle,
				CameraMovement: pattern.movement, FocalLength: pattern.focal,
				CameraPosition: fmt.Sprintf("%s机位，距离人物约 %d 米，%s朝向", scene.Location, 2+patternIndex, pattern.facing),
				Blocking:       blocking, Action: pattern.action,
				Expression: pattern.expr, ExpressionCue: fmt.Sprintf("%s，眼神从犹豫转为明确。", pattern.expr),
				Dialogue: templateDialogue(sequence-1, primary, req),
				Sound:    fmt.Sprintf("环境声：%s；对白靠前；转折处加入轻微提示音。", scene.Atmosphere),
				Lighting: fmt.Sprintf("%s，保持人物面部与背景分离。", scene.Atmosphere),
				Note:     pattern.note, PlannedTakes: 2, CompletedTakes: 0, Checked: false,
			}
			shots = append(shots, shot)
			sequence++
		}
	}
	return shots
}

func buildTemplateProject(req GenerateRequest, projectID string) ProjectDoc {
	skeleton := buildTemplateSkeleton(req)
	doc := skeletonToDoc(skeleton, projectID)
	doc.Season = req.Season
	doc.Weather = req.Weather
	doc.TimePeriod = req.TimePeriod
	doc.VideoType = req.VideoType
	doc.Theme = req.Theme
	doc.AspectRatio = AspectRatio(req.AspectRatio)
	doc.TotalDurationSec = req.DurationSec
	doc.Shots = buildTemplateShots(skeleton, req)
	return doc
}

func buildTemplateProjectPtr(req GenerateRequest, projectID string) *ProjectDoc {
	doc := buildTemplateProject(req, projectID)
	return &doc
}
