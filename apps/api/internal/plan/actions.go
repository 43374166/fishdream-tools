package plan

import (
	"fmt"
	"strings"
)

// ActionDef is one entry in the built-in pose library. The frontend mirrors the
// same IDs in actionLibrary.ts; AI output is canonicalised to the stable ID.
type ActionDef struct {
	ID         string   `json:"id"`
	Name       string   `json:"name"`
	Category   string   `json:"category"`
	ShotSizes  []string `json:"shotSizes"`
	KeyPoints  string   `json:"keyPoints"`
	Silhouette string   `json:"silhouette,omitempty"`
}

var actionLibrary = []ActionDef{
	// 站姿
	{ID: "basic_stand", Name: "站", Category: "站姿", ShotSizes: []string{"远景", "全景", "中景", "近景"}, KeyPoints: "自然站立，重心稳定，肩膀放松，双手自然垂落或轻放在身侧。", Silhouette: "basic-stand"},
	{ID: "stand_side_light", Name: "侧身迎光站立", Category: "站姿", ShotSizes: []string{"全景", "中景"}, KeyPoints: "重心落在后脚，肩膀放松，下巴微收，让轮廓光勾出侧脸。", Silhouette: "side-stand"},
	{ID: "stand_against_wall", Name: "靠墙松弛站立", Category: "站姿", ShotSizes: []string{"全景", "中景"}, KeyPoints: "背部轻靠墙面，一腿微屈，双手自然垂落，视线看向画外。", Silhouette: "wall-stand"},
	{ID: "stand_wind_hair", Name: "抬手压住被风吹乱的头发", Category: "站姿", ShotSizes: []string{"近景", "中景"}, KeyPoints: "一只手轻触发梢，手肘不要正对镜头，保留被风带起的发丝线条。", Silhouette: "wind-hair"},
	{ID: "stand_hands_pockets", Name: "双手插袋站立", Category: "站姿", ShotSizes: []string{"全景", "中景"}, KeyPoints: "双肩略错开，重心不平均，衣服下摆保持自然，不耸肩。", Silhouette: "pockets"},
	// 坐姿
	{ID: "basic_sit", Name: "坐", Category: "坐姿", ShotSizes: []string{"远景", "全景", "中景", "近景"}, KeyPoints: "自然坐下，背部保持舒展，双腿错开或自然并拢，双手放松摆放。", Silhouette: "basic-sit"},
	{ID: "sit_window", Name: "窗边侧坐", Category: "坐姿", ShotSizes: []string{"全景", "中景"}, KeyPoints: "侧对窗光坐稳，膝盖与身体错开，手放在膝上形成安静三角形。", Silhouette: "window-sit"},
	{ID: "sit_steps", Name: "台阶前倾坐姿", Category: "坐姿", ShotSizes: []string{"全景", "中景"}, KeyPoints: "坐在台阶边缘，身体略前倾，前臂搭在膝上，画面留出向上延伸的线条。", Silhouette: "steps-sit"},
	{ID: "sit_floor_knees", Name: "抱膝坐地", Category: "坐姿", ShotSizes: []string{"全景", "中景"}, KeyPoints: "双膝并拢收近胸前，手臂环抱，视线放低，突出独处情绪。", Silhouette: "knees-sit"},
	{ID: "sit_chair_turn", Name: "椅上回身侧坐", Category: "坐姿", ShotSizes: []string{"中景", "近景"}, KeyPoints: "身体朝一侧，肩颈回转向镜头，椅背可作为前景层次。", Silhouette: "chair-turn"},
	// 蹲姿
	{ID: "basic_squat", Name: "蹲", Category: "蹲姿", ShotSizes: []string{"远景", "全景", "中景", "近景"}, KeyPoints: "自然蹲下，双脚稳落，膝盖与肩保持舒展，避免身体缩成一团。", Silhouette: "basic-squat"},
	{ID: "squat_look_up", Name: "蹲下抬头", Category: "蹲姿", ShotSizes: []string{"近景", "特写"}, KeyPoints: "单膝略高，下巴抬起，镜头略俯拍，眼神形成明确视线方向。", Silhouette: "squat-up"},
	{ID: "squat_side_profile", Name: "侧向蹲姿", Category: "蹲姿", ShotSizes: []string{"全景", "中景"}, KeyPoints: "双脚稳落，背线拉长，手臂放松搭在膝头，避免缩成一团。", Silhouette: "squat-side"},
	{ID: "crouch_hands_cheek", Name: "蹲地托腮", Category: "蹲姿", ShotSizes: []string{"近景", "特写"}, KeyPoints: "手掌只轻触脸颊，不要挤压面部，另一只手自然垂下。", Silhouette: "crouch-cheek"},
	// 趴姿
	{ID: "basic_prone", Name: "趴", Category: "趴姿", ShotSizes: []string{"远景", "全景", "中景", "近景"}, KeyPoints: "身体自然趴伏，双肘或双手作为支撑，肩颈放松，视线保持明确方向。", Silhouette: "basic-prone"},
	{ID: "prone_read", Name: "趴着看书", Category: "趴姿", ShotSizes: []string{"中景", "近景"}, KeyPoints: "前臂支撑上半身，书本平放或轻抬，脚尖自然翘起，视线落在书页上。", Silhouette: "prone-read"},
	{ID: "prone_chin_hands", Name: "趴地托腮", Category: "趴姿", ShotSizes: []string{"近景", "特写"}, KeyPoints: "双肘支撑地面，双手轻托脸颊，不要挤压面部，眼神看向镜头或画外。", Silhouette: "prone-chin"},
	// 跑
	{ID: "basic_run", Name: "跑", Category: "跑", ShotSizes: []string{"远景", "全景", "中景"}, KeyPoints: "身体略前倾，步幅自然打开，手臂配合摆动，保留运动方向前方空间。", Silhouette: "basic-run"},
	{ID: "run_toward_camera", Name: "朝镜头跑来", Category: "跑", ShotSizes: []string{"全景", "中景"}, KeyPoints: "步幅打开，手臂自然摆动，提前预判落点并保留前方空间。", Silhouette: "run-front"},
	{ID: "run_side_tracking", Name: "侧向奔跑跟拍", Category: "跑", ShotSizes: []string{"全景", "中景"}, KeyPoints: "与人物保持相对速度，快门至少 1/250s，让四肢形成舒展斜线。", Silhouette: "run-side"},
	{ID: "run_corridor", Name: "走廊奔跑抓拍", Category: "跑", ShotSizes: []string{"远景", "全景"}, KeyPoints: "利用走廊透视线，人物放在消失点一侧，保留运动方向的前方空间。", Silhouette: "run-corridor"},
	// 跳
	{ID: "basic_jump", Name: "跳", Category: "跳", ShotSizes: []string{"远景", "全景", "中景"}, KeyPoints: "自然起跳，双脚离地，手臂和身体保持舒展，使用连拍抓住最高点前。", Silhouette: "basic-jump"},
	{ID: "jump_small_hop", Name: "轻跳离地", Category: "跳", ShotSizes: []string{"中景", "全景"}, KeyPoints: "小幅起跳即可，脚尖离地并保持表情放松，使用连拍抓住最高点前。", Silhouette: "small-hop"},
	{ID: "jump_arms_open", Name: "张臂小跳", Category: "跳", ShotSizes: []string{"全景", "中景"}, KeyPoints: "双臂打开但不过肩，身体形成轻快的对角关系，衣摆自然展开。", Silhouette: "arms-hop"},
	// 躺
	{ID: "basic_lie", Name: "躺", Category: "躺", ShotSizes: []string{"远景", "全景", "中景", "近景"}, KeyPoints: "自然躺下，四肢不要完全对称，肩颈放松，让身体形成舒展的线条。", Silhouette: "basic-lie"},
	{ID: "lie_grass_overhead", Name: "草地仰躺俯拍", Category: "躺", ShotSizes: []string{"全景", "中景"}, KeyPoints: "人物平躺，四肢不要完全对称，发丝与草叶形成自然纹理。", Silhouette: "lie-overhead"},
	{ID: "lie_steps_side", Name: "躺靠台阶侧拍", Category: "躺", ShotSizes: []string{"全景", "中景"}, KeyPoints: "肩背贴住支撑面，双腿沿画面斜线延伸，镜头与人物腰部同高。", Silhouette: "lie-steps"},
	{ID: "lie_floor_light", Name: "地面光斑躺姿", Category: "躺", ShotSizes: []string{"近景", "中景"}, KeyPoints: "让脸部落在柔和光斑中，避开硬阴影切过眼睛。", Silhouette: "lie-light"},
	// 回头
	{ID: "look_back_shoulder", Name: "越肩回头", Category: "回头", ShotSizes: []string{"近景", "中景"}, KeyPoints: "肩膀先转、头再回，眼神落在镜头略上方，避免正脸僵硬。", Silhouette: "shoulder-back"},
	{ID: "turn_head_walk", Name: "行走中回头", Category: "回头", ShotSizes: []string{"中景", "近景"}, KeyPoints: "身体仍保留前进方向，只让头部回转，头发形成轻微动态。", Silhouette: "walk-turn"},
	{ID: "glance_back_door", Name: "门边回望", Category: "回头", ShotSizes: []string{"中景", "全景"}, KeyPoints: "门框或墙沿作为纵向引导线，人物回望方向留出呼吸空间。", Silhouette: "door-glance"},
	// 背影
	{ID: "back_walk_away", Name: "背向镜头走去", Category: "背影", ShotSizes: []string{"远景", "全景"}, KeyPoints: "让步伐自然发生，人物占画面三分之一，保留环境叙事。", Silhouette: "back-walk"},
	{ID: "back_seabreeze", Name: "迎风背影", Category: "背影", ShotSizes: []string{"全景", "中景"}, KeyPoints: "肩膀放松，发丝和衣角顺风展开，水平线保持端正。", Silhouette: "back-wind"},
	{ID: "back_umbrella", Name: "撑伞远去", Category: "背影", ShotSizes: []string{"全景", "远景"}, KeyPoints: "伞面形成稳定几何形状，人物放在画面下方，保留天气气氛。", Silhouette: "back-umbrella"},
	{ID: "back_silhouette", Name: "逆光剪影背影", Category: "背影", ShotSizes: []string{"全景", "中景"}, KeyPoints: "对高光测光保住轮廓，人物与背景分离，姿态保持清晰。", Silhouette: "back-silhouette"},
	// 手部
	{ID: "hand_touch_hair", Name: "手指穿过发梢", Category: "手部", ShotSizes: []string{"近景", "特写"}, KeyPoints: "手指自然分开，只轻触发丝，指甲和手背朝向简洁。", Silhouette: "hand-hair"},
	{ID: "hands_hold_cup", Name: "双手捧杯", Category: "手部", ShotSizes: []string{"近景", "特写"}, KeyPoints: "手腕放松，杯子略低于下巴，用杯沿形成小面积反光。", Silhouette: "hands-cup"},
	{ID: "fingers_light", Name: "指尖触碰光斑", Category: "手部", ShotSizes: []string{"特写", "近景"}, KeyPoints: "指尖轻触墙面或空气，背景留出干净虚化与光线形状。", Silhouette: "fingers-light"},
	{ID: "hand_hold_collar", Name: "轻拉衣领", Category: "手部", ShotSizes: []string{"特写", "近景"}, KeyPoints: "只用两指轻拉领口，让服装细节成为画面主体。", Silhouette: "hand-collar"},
	// 道具互动
	{ID: "prop_book_face", Name: "用书本半遮面", Category: "道具互动", ShotSizes: []string{"近景", "特写"}, KeyPoints: "书本只遮住下半张脸，露出一只眼睛，书脊线条与视线形成方向。", Silhouette: "prop-book"},
	{ID: "prop_bike_pushing", Name: "推车并行", Category: "道具互动", ShotSizes: []string{"全景", "中景"}, KeyPoints: "手轻扶车把，人物与单车错开半个身位，避免车轮遮挡腿部。", Silhouette: "prop-bike"},
	{ID: "prop_umbrella_spin", Name: "转动雨伞", Category: "道具互动", ShotSizes: []string{"中景", "全景"}, KeyPoints: "伞面略倾斜，快门凝固水珠或伞骨，人物眼神保持松弛。", Silhouette: "prop-umbrella"},
	{ID: "prop_phone_shadow", Name: "举手机记录光影", Category: "道具互动", ShotSizes: []string{"近景", "中景"}, KeyPoints: "手机屏幕朝向自己，镜头从侧后方记录，让屏幕反光成为亮点。", Silhouette: "prop-phone"},
	{ID: "prop_flower_near_face", Name: "花束靠近脸侧", Category: "道具互动", ShotSizes: []string{"近景", "特写"}, KeyPoints: "花束置于脸侧稍后方，不要挡住眼睛，颜色与服装保持呼应。", Silhouette: "prop-flower"},
	// 行走
	{ID: "basic_walk", Name: "走", Category: "行走", ShotSizes: []string{"远景", "全景", "中景", "近景"}, KeyPoints: "自然行走，步幅放松，手臂轻摆，视线保持前进方向或自然看向画外。", Silhouette: "basic-walk"},
	{ID: "walk_crosswalk", Name: "斑马线横穿", Category: "行走", ShotSizes: []string{"全景", "远景"}, KeyPoints: "等脚步交错时按下快门，用斑马线形成节奏与纵深感。", Silhouette: "walk-cross"},
	{ID: "walk_stairs", Name: "台阶上行", Category: "行走", ShotSizes: []string{"全景", "中景"}, KeyPoints: "从侧前方略低机位拍摄，前脚掌先落阶，手自然摆动。", Silhouette: "walk-stairs"},
	{ID: "walk_holding_bag", Name: "拎包慢走", Category: "行走", ShotSizes: []string{"中景", "全景"}, KeyPoints: "包不要贴在身体正中，手臂自然形成三角，步幅保持轻松。", Silhouette: "walk-bag"},
	{ID: "slow_walk_track", Name: "迎面慢走", Category: "行走", ShotSizes: []string{"中景", "近景"}, KeyPoints: "摄影师同步后退保持距离，人物视线可以短暂离开镜头。", Silhouette: "walk-front"},
	// 跳跃
	{ID: "leap_sunset", Name: "逆光跃起", Category: "跳跃", ShotSizes: []string{"全景", "远景"}, KeyPoints: "在日落逆光中舒展跃起，降低机位，让人物完全离开地面线。", Silhouette: "leap-sunset"},
	{ID: "split_jump_playful", Name: "腾空分腿跳", Category: "跳跃", ShotSizes: []string{"全景", "中景"}, KeyPoints: "起跳前留出助跑节奏，捕捉四肢打开的瞬间，注意落地安全。", Silhouette: "split-leap"},
	{ID: "jump_turn_hem", Name: "跃起转身带动衣摆", Category: "跳跃", ShotSizes: []string{"中景", "全景"}, KeyPoints: "转身与起跳同时发生，让衣摆和发丝形成弧线，连拍提高成功率。", Silhouette: "turn-leap"},
	// 自定义
	{ID: "custom_action", Name: "自定义动作", Category: "自定义", ShotSizes: []string{"远景", "全景", "中景", "近景", "特写"}, KeyPoints: "按照用户填写的动作描述执行，保持姿态自然并与当前情绪一致。", Silhouette: "custom"},
}

var (
	actionByID   = make(map[string]ActionDef, len(actionLibrary))
	actionByName = make(map[string]ActionDef, len(actionLibrary))
)

func init() {
	for _, action := range actionLibrary {
		actionByID[action.ID] = action
		actionByName[action.Name] = action
	}
}

// CanonicalAction resolves either the stable action ID or its Chinese name.
func CanonicalAction(value string) (ActionDef, bool) {
	value = strings.TrimSpace(value)
	if action, ok := actionByID[value]; ok {
		return action, true
	}
	action, ok := actionByName[value]
	return action, ok
}

func actionPromptCatalog() string {
	var builder strings.Builder
	lastCategory := ""
	for _, action := range actionLibrary {
		// custom_action 只用于用户在后端的自定义动作，不让 AI 自行选择。
		if action.ID == "custom_action" {
			continue
		}
		if action.Category != lastCategory {
			if builder.Len() > 0 {
				builder.WriteByte('\n')
			}
			builder.WriteString("【")
			builder.WriteString(action.Category)
			builder.WriteString("】\n")
			lastCategory = action.Category
		}
		builder.WriteString(fmt.Sprintf(
			"- %s | %s | 适用:%s | %s\n",
			action.ID,
			action.Name,
			strings.Join(action.ShotSizes, "/"),
			action.KeyPoints,
		))
	}
	return strings.TrimSpace(builder.String())
}

// actionMovement maps a detailed library pose back to one of the simple
// movement families the editor exposes (站/蹲/坐/躺/趴/走/跑/跳).
func actionMovement(action ActionDef) string {
	id := strings.ToLower(strings.TrimSpace(action.ID))
	if id == "custom_action" {
		return "自定义"
	}
	if strings.Contains(id, "walk") {
		return "走"
	}
	switch action.Category {
	case "站姿", "回头", "手部", "道具互动", "背影":
		return "站"
	case "蹲姿":
		return "蹲"
	case "坐姿":
		return "坐"
	case "躺":
		return "躺"
	case "趴姿":
		return "趴"
	case "行走":
		return "走"
	case "跑":
		return "跑"
	case "跳", "跳跃":
		return "跳"
	case "自定义":
		return "自定义"
	default:
		switch {
		case strings.Contains(id, "run"):
			return "跑"
		case strings.Contains(id, "jump"), strings.Contains(id, "leap"), strings.Contains(id, "hop"):
			return "跳"
		case strings.Contains(id, "prone"):
			return "趴"
		case strings.Contains(id, "lie"):
			return "躺"
		case strings.Contains(id, "sit"):
			return "坐"
		case strings.Contains(id, "squat"), strings.Contains(id, "crouch"):
			return "蹲"
		default:
			return "站"
		}
	}
}

func basicActionForMovement(movement string) (ActionDef, bool) {
	id := ""
	switch strings.TrimSpace(movement) {
	case "站":
		id = "basic_stand"
	case "蹲":
		id = "basic_squat"
	case "坐":
		id = "basic_sit"
	case "躺":
		id = "basic_lie"
	case "趴":
		id = "basic_prone"
	case "走":
		id = "basic_walk"
	case "跑":
		id = "basic_run"
	case "跳":
		id = "basic_jump"
	default:
		return ActionDef{}, false
	}
	action, ok := actionByID[id]
	return action, ok
}

// resolveActionPreference turns a user-provided movement choice into a concrete
// library action plus the display movement. Unknown text becomes a custom action.
func resolveActionPreference(value string) (ActionDef, string, bool) {
	value = clipRunes(value, maxMovementRunes)
	if value == "" {
		return ActionDef{}, "", false
	}
	if action, ok := basicActionForMovement(value); ok {
		return action, value, true
	}
	if action, ok := CanonicalAction(value); ok {
		return action, actionMovement(action), true
	}
	return ActionDef{
		ID:         "custom_action",
		Name:       "自定义动作",
		Category:   "自定义",
		ShotSizes:  []string{"远景", "全景", "中景", "近景", "特写"},
		KeyPoints:  value,
		Silhouette: "custom",
	}, value, true
}
