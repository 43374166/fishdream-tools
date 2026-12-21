package plan

import (
	"encoding/json"
	"fmt"
	"strings"
	"time"
)

type skeletonScene struct {
	ID        string `json:"id"`
	Name      string `json:"name"`
	Location  string `json:"location"`
	Time      string `json:"time"`
	Weather   string `json:"weather"`
	Light     string `json:"light"`
	StoryBeat string `json:"storyBeat"`
}

type storySkeleton struct {
	Title        string          `json:"title"`
	StoryPremise string          `json:"storyPremise"`
	Mood         []string        `json:"mood"`
	ColorPalette []string        `json:"colorPalette"`
	Duration     string          `json:"duration"`
	LightPlan    string          `json:"lightPlan"`
	Roles        []Role          `json:"roles"`
	Scenes       []skeletonScene `json:"scenes"`
}

type stageTwoShot struct {
	ID          string      `json:"id"`
	SceneID     string      `json:"sceneId"`
	RoleID      string      `json:"roleId"`
	Emotion     string      `json:"emotion"`
	ShotSize    ShotSize    `json:"shotSize"`
	Angle       Angle       `json:"angle"`
	FocalLength FocalLength `json:"focalLength"`
	Pose        string      `json:"pose"`
	Movement    string      `json:"movement,omitempty"`
	Action      string      `json:"action"`
	Count       int         `json:"count"`
	Note        string      `json:"note"`
}

type stageTwoBatch struct {
	Shots []stageTwoShot `json:"shots"`
}

func buildStageOneUserPrompt(req GenerateRequest) string {
	return fmt.Sprintf(`请为以下拍摄需求生成故事骨架。

主题：%s
用户剧情（必须严格采用，不得自行改主线）：%s
季节（按当前时间自动计算）：%s
天气：%s
时间段：%s
角色设定（角色名与性别）：%s
人数：%d
预计时长：%s
场景偏好：%s
情绪关键词：%s
视觉风格/主题：%s
服装偏好：%s
道具偏好：%s
动作偏好：%s
拍摄角度偏好：%s
可用镜头焦段：%s

补充要求：
- 用户提供的角色设定必须按顺序写入 roles[].name 与 roles[].gender；姓名或性别留空时再根据主题补充。
- 用户填写剧情后，storyPremise 与每个场景的 storyBeat 必须围绕该剧情展开，保留人物关系、事件顺序与情绪落点，不得用通用情节替换。
- 所有场景的 time 必须落在用户选择的时间段内，weather 必须完整体现用户填写的天气；并结合当前季节与天气设计服装、光线、环境和人物状态。
- 用户填写的服装偏好必须体现在 roles[].wardrobe；未填写时再根据主题自行设计。
- 用户填写的道具偏好必须体现在 roles[].props；未填写时再根据故事自行设计。
- 视觉风格可以是用户自创词，必须体现在 title、colorPalette、lightPlan 与角色气质中。
- 用户选择的动作偏好与拍摄角度偏好必须体现在角色状态、场景节拍和后续镜头规划中；未填写时由你根据主题自由安排。

严格输出以下 JSON 结构（字段一个不少，不要额外字段）：
{
  "title": "策划标题",
  "storyPremise": "一句话故事梗概",
  "mood": ["情绪标签1", "情绪标签2", "情绪标签3"],
  "colorPalette": ["#HEX1", "#HEX2", "#HEX3", "#HEX4"],
  "duration": "%s",
  "lightPlan": "整条故事线的光线计划",
  "roles": [
    {
      "id": "role_1",
      "name": "角色名",
      "gender": "女",
      "identity": "身份与性格",
      "arc": "情绪/人物弧线",
      "wardrobe": ["服装1", "服装2"],
      "props": ["道具1", "道具2"],
      "emotionBeats": ["情绪节拍1", "情绪节拍2", "情绪节拍3"]
    }
  ],
  "scenes": [
    {
      "id": "scene_1",
      "name": "场景名",
      "location": "具体地点",
      "time": "时间段",
      "weather": "天气或空气感",
      "light": "具体光线",
      "storyBeat": "这个场景在故事里承担什么节拍"
    }
  ]
}`,
		req.Topic,
		fallbackText(req.Story, "未填写，由你根据主题设计完整故事"),
		fallbackText(req.Season, seasonForDate(time.Now())),
		fallbackText(req.Weather, defaultWeather),
		fallbackText(req.TimePeriod, defaultTimePeriod),
		characterPromptSummary(req.Characters),
		req.PeopleCount,
		req.Duration,
		fallbackText(req.ScenePreference, "由你根据主题选择连贯的拍摄地点"),
		fallbackText(req.Mood, "自然、有故事感、克制"),
		fallbackText(req.Theme, "电影感纪实"),
		fallbackText(req.Wardrobe, "由你根据主题与角色身份设计"),
		fallbackText(req.Props, "由你根据故事节拍设计"),
		preferenceSummary(req.Actions, "由你根据主题自由安排"),
		preferenceSummary(req.Angles, "由你根据主题自由安排"),
		fallbackText(focalPreferenceSummary(req.FocalLengths), "由你按景别使用常用焦段"),
		req.Duration,
	)
}

func buildStageTwoUserPrompt(skeleton storySkeleton, req GenerateRequest) (string, error) {
	payload := map[string]any{
		"title":                 skeleton.Title,
		"storyPremise":          skeleton.StoryPremise,
		"userStory":             strings.TrimSpace(req.Story),
		"season":                req.Season,
		"weather":               req.Weather,
		"timePeriod":            req.TimePeriod,
		"characters":            req.Characters,
		"mood":                  skeleton.Mood,
		"duration":              skeleton.Duration,
		"lightPlan":             skeleton.LightPlan,
		"roles":                 skeleton.Roles,
		"scenes":                skeleton.Scenes,
		"requestedActions":      req.Actions,
		"requestedAngles":       req.Angles,
		"requestedFocalLengths": req.FocalLengths,
	}
	encoded, err := json.Marshal(payload)
	if err != nil {
		return "", err
	}
	preferenceRule := ""
	if len(req.Actions) > 0 || len(req.Angles) > 0 {
		preferenceRule = fmt.Sprintf(
			"\n用户动作偏好：%s；用户拍摄角度偏好：%s。每个选中的偏好至少出现在一个镜头中；自定义动作使用 pose=custom_action 并把自定义动作写入 movement，自定义角度直接写入 angle；动作和角度要符合角色情绪与场景故事节拍。\n",
			preferenceSummary(req.Actions, "未指定"),
			preferenceSummary(req.Angles, "未指定"),
		)
	}
	if len(req.FocalLengths) > 0 {
		preferenceRule += fmt.Sprintf(
			"\n用户可用焦段：%s。所有镜头的 focalLength 必须从这些焦段中选择，不得产生用户没有的焦段。\n",
			focalPreferenceSummary(req.FocalLengths),
		)
	}
	return "请基于以下故事骨架拆解全部场景的镜头，并严格输出 {\"shots\":[...]}：" + preferenceRule + "\n" + string(encoded), nil
}

func preferenceSummary(values []string, fallback string) string {
	if len(values) == 0 {
		return fallback
	}
	return strings.Join(values, "、")
}

func focalPreferenceSummary(values []int) string {
	if len(values) == 0 {
		return ""
	}
	parts := make([]string, 0, len(values))
	for _, value := range values {
		parts = append(parts, fmt.Sprintf("%dmm", value))
	}
	return strings.Join(parts, "、")
}

func skeletonToDoc(skeleton storySkeleton, projectID string) ProjectDoc {
	scenes := make([]Scene, 0, len(skeleton.Scenes))
	for _, scene := range skeleton.Scenes {
		scenes = append(scenes, Scene{
			ID:        strings.TrimSpace(scene.ID),
			Name:      strings.TrimSpace(scene.Name),
			Location:  strings.TrimSpace(scene.Location),
			Time:      strings.TrimSpace(scene.Time),
			Weather:   strings.TrimSpace(scene.Weather),
			Light:     strings.TrimSpace(scene.Light),
			StoryBeat: strings.TrimSpace(scene.StoryBeat),
			ShotIDs:   []string{},
		})
	}
	return ProjectDoc{
		ID:           projectID,
		Title:        strings.TrimSpace(skeleton.Title),
		Theme:        strings.TrimSpace(skeleton.Title),
		StoryPremise: strings.TrimSpace(skeleton.StoryPremise),
		Mood:         append([]string{}, skeleton.Mood...),
		ColorPalette: append([]string{}, skeleton.ColorPalette...),
		Duration:     strings.TrimSpace(skeleton.Duration),
		LightPlan:    strings.TrimSpace(skeleton.LightPlan),
		Roles:        append([]Role{}, skeleton.Roles...),
		Scenes:       scenes,
		Shots:        []Shot{},
		Assets:       map[string]Asset{},
		Share:        Share{},
	}
}
