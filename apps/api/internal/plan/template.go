package plan

import (
	"fmt"
	"regexp"
	"strings"
)

var listSeparatorPattern = regexp.MustCompile(`[,，、/|;；\n]+`)
var storySentencePattern = regexp.MustCompile(`[。！？!?；;\n]+`)
var storyClausePattern = regexp.MustCompile(`[，,]+`)

func splitKeywords(value string, limit int) []string {
	parts := listSeparatorPattern.Split(strings.TrimSpace(value), -1)
	return normalizeStringList(parts, limit, 40)
}

func storyBeatSegments(value string, limit int) []string {
	value = strings.TrimSpace(value)
	if value == "" {
		return nil
	}
	sentences := normalizeStringList(storySentencePattern.Split(value, -1), limit, 240)
	if len(sentences) >= 2 {
		return sentences
	}
	clauses := normalizeStringList(storyClausePattern.Split(value, -1), limit, 240)
	if len(clauses) >= 2 {
		return clauses
	}
	return sentences
}

func defaultLocations(topic string) []string {
	lower := strings.ToLower(topic)
	switch {
	case strings.Contains(lower, "jk") || strings.Contains(topic, "校园") || strings.Contains(topic, "毕业"):
		return []string{"教学楼长廊", "林荫操场", "放学后的旧街口"}
	case strings.Contains(topic, "海") || strings.Contains(topic, "夏") || strings.Contains(topic, "岛"):
		return []string{"海边堤岸", "临海公路", "晚风礁石"}
	case strings.Contains(topic, "城市") || strings.Contains(topic, "街") || strings.Contains(topic, "咖啡"):
		return []string{"老街路口", "咖啡馆窗边", "日落天台"}
	case strings.Contains(topic, "古") || strings.Contains(topic, "汉服") || strings.Contains(topic, "国风"):
		return []string{"青石小巷", "临水回廊", "暮色庭院"}
	default:
		return []string{"出发前的房间", "熟悉的城市街角", "日落时的开阔地"}
	}
}

func resolveLocations(req GenerateRequest) []string {
	locations := splitKeywords(req.ScenePreference, 3)
	defaults := defaultLocations(req.Topic)
	for _, location := range defaults {
		if len(locations) >= 3 {
			break
		}
		locations = append(locations, location)
	}
	return locations[:3]
}

func buildTemplateSkeleton(req GenerateRequest) storySkeleton {
	locations := resolveLocations(req)
	moods := splitKeywords(req.Mood, 6)
	if len(moods) == 0 {
		moods = []string{"克制", "期待", "松弛", "余韵"}
	}
	for len(moods) < 3 {
		moods = append(moods, []string{"克制", "期待", "余韵"}[len(moods)])
	}
	people := req.PeopleCount
	if people < 1 {
		people = 1
	}
	if people > 6 {
		people = 6
	}
	roles := make([]Role, 0, people)
	roleLabels := []string{"故事主角", "同行者", "偶然遇见的人", "旧友", "引路的人", "远处的身影"}
	preferredWardrobe := splitKeywords(req.Wardrobe, 12)
	if len(preferredWardrobe) == 0 {
		preferredWardrobe = []string{"低饱和主色服装", "有材质细节的叠穿", "与场景呼应的简单配饰"}
	}
	preferredProps := splitKeywords(req.Props, 12)
	if len(preferredProps) == 0 {
		preferredProps = []string{"随身帆布包", "一本书或一件有纪念意义的小物", "可选透明雨伞"}
	}
	partitionHints := func(values []string, roleIndex int) []string {
		if people <= 1 || len(values) < people {
			return append([]string{}, values...)
		}
		selected := make([]string, 0)
		for index, value := range values {
			if index%people == roleIndex {
				selected = append(selected, value)
			}
		}
		if len(selected) == 0 {
			return append([]string{}, values...)
		}
		return selected
	}
	for index := 0; index < people; index++ {
		label := roleLabels[index]
		name := fmt.Sprintf("%s %02d", map[bool]string{true: "主角", false: "人物"}[index == 0], index+1)
		if people > 1 && index > 0 {
			name = fmt.Sprintf("同行者 %02d", index)
		}
		gender := "女"
		if index < len(req.Characters) {
			if nameValue := clipRunes(req.Characters[index].Name, 60); nameValue != "" {
				name = nameValue
			}
			gender = normalizeGender(req.Characters[index].Gender)
		}
		roles = append(roles, Role{
			ID:       fmt.Sprintf("role_%d", index+1),
			Name:     name,
			Gender:   gender,
			Identity: fmt.Sprintf("围绕「%s」展开的%s，外在安静，内心有未说出口的期待。", req.Topic, label),
			Arc:      "从独自观察、试探靠近，到在光线变化中放下防备，留下被记住的瞬间。",
			Wardrobe: partitionHints(preferredWardrobe, index),
			Props:    partitionHints(preferredProps, index),
			EmotionBeats: []string{
				"安静观察，保持一点距离",
				"被环境触动，开始试探",
				"短暂放松，出现自然笑意",
				"在暮色里回望，留下余韵",
			},
		})
	}
	sceneSpecs := []struct {
		name, light, beat string
	}{
		{
			name:  "初见 · 进入故事",
			light: "侧前方自然光，用建筑阴影压出层次",
			beat:  "人物进入环境，先用环境和身影建立距离感，情绪克制、带着一点好奇。",
		},
		{
			name:  "靠近 · 情绪发生",
			light: "低角度侧逆光，轮廓光勾出发丝与衣角",
			beat:  "通过移动和互动缩短镜头距离，情绪从观察转向投入，动作开始变得松弛。",
		},
		{
			name:  "余韵 · 把光留下",
			light: "暖色逆光与天空渐变，必要时用反光面补亮面部",
			beat:  "节奏放慢，用回望、停留与背影收束故事，让观众记住情绪而不是姿势。",
		},
	}
	story := strings.TrimSpace(req.Story)
	narrativeBeats := storyBeatSegments(story, 3)
	scenes := make([]skeletonScene, 0, 3)
	for index, spec := range sceneSpecs {
		beat := spec.beat
		if index < len(narrativeBeats) {
			beat = narrativeBeats[index]
		}
		scenes = append(scenes, skeletonScene{
			ID:        fmt.Sprintf("scene_%d", index+1),
			Name:      spec.name,
			Location:  locations[index],
			Time:      sceneTimeFor(req.TimePeriod, index),
			Weather:   req.Weather,
			Light:     spec.light,
			StoryBeat: beat,
		})
	}
	duration := fallbackText(req.Duration, "2 小时")
	theme := fallbackText(req.Theme, "电影感纪实")
	title := fmt.Sprintf("%s · 故事感拍摄策划", req.Topic)
	return storySkeleton{
		Title:        title,
		StoryPremise: fallbackText(story, fmt.Sprintf("在「%s」的%s%s、%s环境里，人物从初见环境的疏离，走到光线变化时的自然靠近，最后把一个未说完的瞬间留在画面里。", req.Topic, req.Season, req.TimePeriod, req.Weather)),
		Mood:         moods[:minInt(len(moods), 6)],
		ColorPalette: []string{"#E4D9C4", "#8E9B8C", "#C97854", "#22272B", "#F4F0E8"},
		Duration:     duration,
		LightPlan:    fmt.Sprintf("以%s为视觉主线，结合%s、%s与%s的自然光条件：前半段保留环境冷暖和空间层次，中段用侧逆光制造人物轮廓，结尾顺着现场光线收束情绪；白平衡保持克制，避免过饱和。", theme, req.Season, req.Weather, req.TimePeriod),
		Roles:        roles,
		Scenes:       scenes,
	}
}

type templateShotSpec struct {
	shotSize ShotSize
	angle    Angle
	focal    FocalLength
	pose     string
	count    int
	note     string
}

var sceneShotPatterns = [][]templateShotSpec{
	{
		{shotSize: ShotSizeFull, angle: "平视", focal: 35, pose: "stand_side_light", count: 3, note: "人物放在三分线一侧，保留建筑或道路的引导线，先交代环境再交代角色。"},
		{shotSize: ShotSizeMedium, angle: "过肩", focal: 50, pose: "look_back_shoulder", count: 2, note: "利用肩线做前景，让视线方向留白；等到表情从紧张变松弛时再按快门。"},
		{shotSize: ShotSizeClose, angle: "平视", focal: 85, pose: "hand_touch_hair", count: 2, note: "靠近到能看见眼神变化，手部动作要轻，背景保持干净、低干扰。"},
		{shotSize: ShotSizeDetail, angle: "俯拍", focal: 135, pose: "hand_hold_collar", count: 2, note: "用服装或手部细节补充人物性格，避免裁切关节，焦点落在材质纹理。"},
	},
	{
		{shotSize: ShotSizeWide, angle: "平视", focal: 24, pose: "walk_crosswalk", count: 4, note: "把人物放进完整空间，等脚步交错时连拍；保留运动方向前方空间。"},
		{shotSize: ShotSizeFull, angle: "仰拍", focal: 35, pose: "run_side_tracking", count: 3, note: "略低机位拉长身形，快门至少 1/250s，衣摆和发丝提供动态方向。"},
		{shotSize: ShotSizeMedium, angle: "平视", focal: 50, pose: "prop_book_face", count: 3, note: "让道具参与情绪而不是遮住整张脸，眼睛与道具之间形成对角线。"},
		{shotSize: ShotSizeClose, angle: "背影", focal: 85, pose: "back_seabreeze", count: 2, note: "用背影给观众进入情绪的空间，让光线勾出肩线与发丝。"},
	},
	{
		{shotSize: ShotSizeFull, angle: "平视", focal: 35, pose: "sit_steps", count: 3, note: "坐姿形成稳定三角形，画面留出上方呼吸空间，让节奏慢下来。"},
		{shotSize: ShotSizeMedium, angle: "平视", focal: 50, pose: "stand_wind_hair", count: 2, note: "顺着晚风等待头发和衣角自然抬起，手只轻触发梢，不摆成僵硬的剪刀手。"},
		{shotSize: ShotSizeClose, angle: "仰拍", focal: 85, pose: "squat_look_up", count: 2, note: "让人物抬头接住最后的暖光，机位略低，眼神停留在镜头略上方。"},
		{shotSize: ShotSizeDetail, angle: "主观", focal: 135, pose: "fingers_light", count: 2, note: "用指尖触碰光斑或空气收尾，留一张没有正脸的情绪空镜。"},
	},
}

func buildTemplateShots(skeleton storySkeleton, req GenerateRequest) []Shot {
	shots := make([]Shot, 0, len(skeleton.Scenes)*3)
	sequence := 1
	for sceneIndex, scene := range skeleton.Scenes {
		pattern := sceneShotPatterns[sceneIndex%len(sceneShotPatterns)]
		perScene := 3
		if sceneIndex%2 == 1 {
			perScene = 4
		}
		if perScene > len(pattern) {
			perScene = len(pattern)
		}
		for patternIndex := 0; patternIndex < perScene; patternIndex++ {
			spec := pattern[patternIndex]
			role := skeleton.Roles[sceneIndex%len(skeleton.Roles)]
			emotion := "沉浸在当前故事节拍里"
			if len(role.EmotionBeats) == 0 {
				emotion = "沉浸在当前故事节拍里"
			} else {
				emotion = role.EmotionBeats[minInt(patternIndex, len(role.EmotionBeats)-1)]
			}
			action, ok := CanonicalAction(spec.pose)
			if !ok {
				action, _ = CanonicalAction("stand_side_light")
			}
			shotSize := spec.shotSize
			angle := spec.angle
			focalLength := spec.focal
			if len(req.FocalLengths) > 0 {
				focalLength = FocalLength(req.FocalLengths[(sequence-1)%len(req.FocalLengths)])
			}
			movement := actionMovement(action)
			actionText := action.Name + "：" + action.KeyPoints
			shotIndex := sequence - 1
			if shotIndex < len(req.Actions) {
				if preferredAction, preferredMovement, ok := resolveActionPreference(req.Actions[shotIndex]); ok {
					action = preferredAction
					movement = preferredMovement
					actionText = preferredAction.Name + "：" + preferredAction.KeyPoints
					if preferredAction.ID == "custom_action" {
						actionText = preferredMovement
					}
				}
			}
			if shotIndex < len(req.Angles) {
				if preferredAngle := clipRunes(req.Angles[shotIndex], maxAngleRunes); preferredAngle != "" {
					angle = Angle(preferredAngle)
					if _, ok := allowedShotSizes[ShotSize(preferredAngle)]; ok {
						shotSize = ShotSize(preferredAngle)
						if len(req.FocalLengths) == 0 {
							focalLength = focalLengthForShotSize(shotSize)
						}
					}
				}
			}
			shots = append(shots, Shot{
				ID:          fmt.Sprintf("sh_%02d", sequence),
				SceneID:     scene.ID,
				RoleID:      role.ID,
				Emotion:     emotion,
				ShotSize:    shotSize,
				Angle:       angle,
				FocalLength: focalLength,
				Pose:        action.ID,
				Movement:    movement,
				Action:      actionText,
				Count:       spec.count,
				Note:        spec.note,
				DoneCount:   0,
				Checked:     false,
			})
			sequence++
		}
	}
	return shots
}

func focalLengthForShotSize(size ShotSize) FocalLength {
	switch size {
	case ShotSizeWide:
		return 24
	case ShotSizeFull:
		return 35
	case ShotSizeMedium:
		return 50
	case ShotSizeClose:
		return 85
	case ShotSizeDetail:
		return 135
	default:
		return 50
	}
}

func buildTemplateProject(req GenerateRequest, projectID string) ProjectDoc {
	skeleton := buildTemplateSkeleton(req)
	doc := skeletonToDoc(skeleton, projectID)
	doc.Season = req.Season
	doc.Weather = req.Weather
	doc.TimePeriod = req.TimePeriod
	doc.Theme = fallbackText(req.Theme, "电影感纪实")
	doc.Shots = buildTemplateShots(skeleton, req)
	return doc
}

func buildTemplateProjectPtr(req GenerateRequest, projectID string) *ProjectDoc {
	doc := buildTemplateProject(req, projectID)
	return &doc
}

func minInt(a, b int) int {
	if a < b {
		return a
	}
	return b
}
