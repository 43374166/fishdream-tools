package videoplan

import (
	"encoding/json"
	"fmt"
	"strings"
	"time"
)

type videoSkeletonScene struct {
	ID            string `json:"id"`
	Name          string `json:"name"`
	Location      string `json:"location"`
	Time          string `json:"time"`
	Weather       string `json:"weather"`
	IntExt        string `json:"intExt"`
	Atmosphere    string `json:"atmosphere"`
	StoryBeat     string `json:"storyBeat"`
	ActionSummary string `json:"actionSummary"`
	DurationSec   int    `json:"durationSec"`
}

type videoSkeleton struct {
	Title            string               `json:"title"`
	VideoType        string               `json:"videoType"`
	Theme            string               `json:"theme"`
	StoryPremise     string               `json:"storyPremise"`
	Mood             []string             `json:"mood"`
	ColorPalette     []string             `json:"colorPalette"`
	TotalDurationSec int                  `json:"totalDurationSec"`
	AspectRatio      AspectRatio          `json:"aspectRatio"`
	LightingPlan     string               `json:"lightingPlan"`
	SoundPlan        string               `json:"soundPlan"`
	EditingPlan      string               `json:"editingPlan"`
	Roles            []Role               `json:"roles"`
	Scenes           []videoSkeletonScene `json:"scenes"`
}

type stageTwoShot struct {
	ID             string         `json:"id"`
	SceneID        string         `json:"sceneId"`
	Title          string         `json:"title"`
	RoleIDs        []string       `json:"roleIds"`
	PrimaryRoleID  string         `json:"primaryRoleId"`
	DurationSec    int            `json:"durationSec"`
	ShotSize       ShotSize       `json:"shotSize"`
	CameraAngle    CameraAngle    `json:"cameraAngle"`
	CameraMovement CameraMovement `json:"cameraMovement"`
	FocalLength    FocalLength    `json:"focalLength"`
	CameraPosition string         `json:"cameraPosition"`
	Blocking       Blocking       `json:"blocking"`
	Action         string         `json:"action"`
	Expression     Expression     `json:"expression"`
	ExpressionCue  string         `json:"expressionCue"`
	Dialogue       []DialogueLine `json:"dialogue"`
	Sound          string         `json:"sound"`
	Lighting       string         `json:"lighting"`
	Note           string         `json:"note"`
	PlannedTakes   int            `json:"plannedTakes"`
	CompletedTakes int            `json:"completedTakes"`
	Checked        bool           `json:"checked"`
}

type stageTwoBatch struct {
	Shots []stageTwoShot `json:"shots"`
}

func buildVideoStageOnePrompt(req GenerateRequest) string {
	return fmt.Sprintf(`请为以下视频需求生成故事骨架。

主题：%s
季节（按当前时间自动计算）：%s
天气：%s
时间段：%s
角色设定（角色名与性别）：%s
视频类型：%s
目标总时长：%d 秒
画幅：%s
人数：%d
场景偏好：%s
情绪/氛围：%s
拍摄风格：%s
服装偏好：%s
道具偏好：%s
台词风格：%s

补充要求：
- 用户提供的角色设定必须按顺序写入 roles[].name 与 roles[].gender；姓名或性别留空时再根据主题补充。
- 所有场景的 time 必须落在用户选择的时间段内，weather 必须完整体现用户填写的天气，并结合当前季节设计光线、服装与空间氛围。
- roles[].gender 必须是清晰可读的性别字段，全部角色都必须填写。
- editingPlan 必须给出可执行的剪辑思路：叙事顺序、开场钩子、每场节奏与镜头长短、转场方式、声音/音乐进入点、空间与情绪衔接、结尾收束，不能只写“按顺序剪辑”。

严格输出以下 JSON 结构，不要额外字段：
{
  "title": "视频标题",
  "videoType": "%s",
  "theme": "%s",
  "storyPremise": "一句话故事",
  "mood": ["情绪1", "情绪2", "情绪3"],
  "colorPalette": ["#HEX1", "#HEX2", "#HEX3", "#HEX4"],
  "totalDurationSec": %d,
  "aspectRatio": "%s",
  "lightingPlan": "整体光线与色彩计划",
  "soundPlan": "台词、环境声、音效与音乐计划",
  "editingPlan": "整体剪辑结构、节奏、转场、声画关系与结尾处理",
  "roles": [
    {
      "id": "role_1",
      "name": "角色名",
      "gender": "女",
      "identity": "身份与性格",
      "appearance": "外形与辨识特征",
      "wardrobe": ["服装1", "服装2"],
      "props": ["道具1", "道具2"],
      "voiceTone": "声音气质与说话节奏",
      "arc": "人物弧线",
      "emotionBeats": ["情绪节拍1", "情绪节拍2", "情绪节拍3"]
    }
  ],
  "scenes": [
    {
      "id": "scene_1",
      "name": "场景名",
      "location": "具体地点",
      "time": "时间",
      "weather": "天气或空气感",
      "intExt": "内景/外景",
      "atmosphere": "空间氛围",
      "storyBeat": "本场在故事中的作用",
      "actionSummary": "本场主要动作与调度",
      "durationSec": 15
    }
  ]
}`,
		req.Topic,
		fallbackText(req.Season, seasonForDate(time.Now())),
		fallbackText(req.Weather, defaultWeather),
		fallbackText(req.TimePeriod, defaultTimePeriod),
		characterPromptSummary(req.Characters),
		req.VideoType, req.DurationSec, req.AspectRatio, req.PeopleCount,
		fallbackText(req.ScenePreference, "根据主题选择连贯的拍摄场景"),
		fallbackText(req.Mood, "有情绪张力、节奏清晰"),
		fallbackText(req.Theme, "电影感纪实"),
		fallbackText(req.Wardrobe, "由你根据角色设计"),
		fallbackText(req.Props, "由你根据故事设计"),
		fallbackText(req.DialogueStyle, "自然口语、短句、贴合人物"),
		req.VideoType, req.Theme, req.DurationSec, req.AspectRatio,
	)
}

func buildVideoStageTwoPrompt(skeleton videoSkeleton, req GenerateRequest) (string, error) {
	payload := map[string]any{
		"title": skeleton.Title, "videoType": skeleton.VideoType,
		"theme": skeleton.Theme, "storyPremise": skeleton.StoryPremise,
		"season": req.Season, "weather": req.Weather,
		"timePeriod": req.TimePeriod, "characters": req.Characters,
		"mood": skeleton.Mood, "colorPalette": skeleton.ColorPalette,
		"totalDurationSec": req.DurationSec, "aspectRatio": req.AspectRatio,
		"lightingPlan": skeleton.LightingPlan, "soundPlan": skeleton.SoundPlan,
		"editingPlan": skeleton.EditingPlan,
		"roles":       skeleton.Roles, "scenes": skeleton.Scenes,
		"dialogueStyle": req.DialogueStyle,
	}
	encoded, err := json.Marshal(payload)
	if err != nil {
		return "", err
	}
	return fmt.Sprintf(`请基于以下故事骨架拆分全部视频镜头。

额外要求：
- 所有镜头 durationSec 之和尽量接近 %d 秒，允许 ±15%% 误差。
- 画幅为 %s；构图描述要适配这个画幅。
- 台词风格：%s。
- 每个镜头先确定机位与人物站位，再由站位和情绪派生动作、表情、台词与运镜。
- 镜头顺序与 note 要服务 editingPlan：写明可用的入点/出点、前后镜头衔接或声音延续点，避免生成无法剪接的重复镜头。
- 台词较少时允许空数组，不要为了填字段硬加对白。

故事骨架：
%s`, req.DurationSec, req.AspectRatio, fallbackText(req.DialogueStyle, "自然口语、短句"), string(encoded)), nil
}

func skeletonToDoc(skeleton videoSkeleton, projectID string) ProjectDoc {
	scenes := make([]Scene, 0, len(skeleton.Scenes))
	for _, item := range skeleton.Scenes {
		scenes = append(scenes, Scene{
			ID: strings.TrimSpace(item.ID), Name: strings.TrimSpace(item.Name),
			Location: strings.TrimSpace(item.Location), Time: strings.TrimSpace(item.Time),
			Weather: strings.TrimSpace(item.Weather), IntExt: strings.TrimSpace(item.IntExt),
			Atmosphere: strings.TrimSpace(item.Atmosphere), StoryBeat: strings.TrimSpace(item.StoryBeat),
			ActionSummary: strings.TrimSpace(item.ActionSummary), DurationSec: item.DurationSec,
			ShotIDs: []string{},
		})
	}
	return ProjectDoc{
		ID: projectID, Title: strings.TrimSpace(skeleton.Title),
		VideoType: strings.TrimSpace(skeleton.VideoType), Theme: strings.TrimSpace(skeleton.Theme),
		StoryPremise:     strings.TrimSpace(skeleton.StoryPremise),
		Mood:             append([]string{}, skeleton.Mood...),
		ColorPalette:     append([]string{}, skeleton.ColorPalette...),
		TotalDurationSec: skeleton.TotalDurationSec, AspectRatio: skeleton.AspectRatio,
		LightingPlan: strings.TrimSpace(skeleton.LightingPlan),
		SoundPlan:    strings.TrimSpace(skeleton.SoundPlan),
		EditingPlan:  strings.TrimSpace(skeleton.EditingPlan),
		Roles:        append([]Role{}, skeleton.Roles...), Scenes: scenes,
		Shots: []Shot{}, Assets: map[string]Asset{}, Share: Share{},
	}
}
