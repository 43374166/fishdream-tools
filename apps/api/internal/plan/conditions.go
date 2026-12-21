package plan

import (
	"fmt"
	"strings"
	"time"
)

const (
	defaultWeather    = "晴朗"
	defaultTimePeriod = "午后"
)

func seasonForDate(date time.Time) string {
	switch date.Month() {
	case time.March, time.April, time.May:
		return "春季"
	case time.June, time.July, time.August:
		return "夏季"
	case time.September, time.October, time.November:
		return "秋季"
	default:
		return "冬季"
	}
}

func normalizeCharacters(values []CharacterInput, people int) (int, []CharacterInput) {
	if people <= 0 {
		people = 1
	}
	if len(values) > 6 {
		values = values[:6]
	}
	if len(values) > people {
		people = len(values)
	}
	if people > 6 {
		people = 6
	}
	result := make([]CharacterInput, people)
	for index := range result {
		item := CharacterInput{}
		if index < len(values) {
			item.Name = clipRunes(values[index].Name, 60)
			item.Gender = normalizeGender(values[index].Gender)
		} else {
			item.Gender = "女"
		}
		result[index] = item
	}
	return people, result
}

func normalizeGender(value string) string {
	value = clipRunes(value, 20)
	if value == "" {
		return "女"
	}
	return value
}

func normalizeActionPreferences(values []string) []string {
	expanded := make([]string, 0, len(values)+2)
	for _, raw := range values {
		value := clipRunes(raw, maxMovementRunes)
		if value == "运动" {
			expanded = append(expanded, "跑", "跳")
			continue
		}
		if value != "" {
			expanded = append(expanded, value)
		}
	}
	return normalizeStringList(expanded, 8, maxMovementRunes)
}

func normalizeFocalPreferences(values []int) []int {
	result := make([]int, 0, minInt(len(values), 8))
	seen := make(map[int]struct{}, len(values))
	for _, value := range values {
		if !validFocalLength(FocalLength(value)) {
			continue
		}
		if _, exists := seen[value]; exists {
			continue
		}
		seen[value] = struct{}{}
		result = append(result, value)
		if len(result) >= 8 {
			break
		}
	}
	return result
}

func constrainFocalLength(value FocalLength, options []int) FocalLength {
	if len(options) == 0 {
		return value
	}
	best := FocalLength(options[0])
	bestDiff := absInt(int(value) - int(best))
	for _, option := range options[1:] {
		candidate := FocalLength(option)
		diff := absInt(int(value) - int(candidate))
		if diff < bestDiff {
			best = candidate
			bestDiff = diff
		}
	}
	return best
}

func absInt(value int) int {
	if value < 0 {
		return -value
	}
	return value
}

func sceneTimeSlots(period string) []string {
	switch strings.TrimSpace(period) {
	case "清晨":
		return []string{"清晨 05:40–06:20", "清晨 06:30–07:10", "清晨 07:20–08:00"}
	case "上午":
		return []string{"上午 08:30–09:10", "上午 09:20–10:00", "上午 10:10–10:50"}
	case "傍晚":
		return []string{"傍晚 16:50–17:30", "傍晚 17:35–18:10", "傍晚 18:15–18:50"}
	case "日落":
		return []string{"日落前 17:10–17:40", "日落 17:45–18:10", "日落后 18:10–18:35"}
	case "夜晚":
		return []string{"夜晚 19:30–20:10", "夜晚 20:20–21:00", "夜晚 21:10–21:50"}
	case "", "午后":
		return []string{"午后 13:30–14:10", "午后 14:20–15:00", "午后 15:10–15:50"}
	default:
		value := clipRunes(period, 80)
		return []string{value + " · 开场", value + " · 展开", value + " · 收束"}
	}
}

func sceneTimeFor(period string, index int) string {
	slots := sceneTimeSlots(period)
	if index >= 0 && index < len(slots) {
		return slots[index]
	}
	value := clipRunes(fallbackText(period, defaultTimePeriod), 80)
	return fmt.Sprintf("%s · 第%d段", value, index+1)
}

func applyCharacterSpecsToRoles(roles []Role, chars []CharacterInput) {
	for index := range roles {
		if index < len(chars) {
			if chars[index].Name != "" {
				roles[index].Name = clipRunes(chars[index].Name, 60)
			}
			if chars[index].Gender != "" && chars[index].Gender != "未指定" {
				roles[index].Gender = chars[index].Gender
			}
		}
		roles[index].Gender = normalizeGender(roles[index].Gender)
	}
}

func applyRequestConditions(doc *ProjectDoc, req GenerateRequest) {
	if doc == nil {
		return
	}
	doc.Season = req.Season
	doc.Weather = req.Weather
	doc.TimePeriod = req.TimePeriod
	if story := strings.TrimSpace(req.Story); story != "" {
		doc.StoryPremise = story
	}
	applyCharacterSpecsToRoles(doc.Roles, req.Characters)
	for index := range doc.Scenes {
		doc.Scenes[index].Time = sceneTimeFor(req.TimePeriod, index)
		doc.Scenes[index].Weather = req.Weather
	}
}

func applySkeletonConditions(skeleton *storySkeleton, req GenerateRequest) {
	if skeleton == nil {
		return
	}
	if story := strings.TrimSpace(req.Story); story != "" {
		skeleton.StoryPremise = story
	}
	applyCharacterSpecsToRoles(skeleton.Roles, req.Characters)
	for index := range skeleton.Scenes {
		skeleton.Scenes[index].Time = sceneTimeFor(req.TimePeriod, index)
		skeleton.Scenes[index].Weather = req.Weather
	}
}

func characterPromptSummary(chars []CharacterInput) string {
	if len(chars) == 0 {
		return "未填写，请根据主题自行设计角色姓名与性别"
	}
	parts := make([]string, 0, len(chars))
	for index, item := range chars {
		name := strings.TrimSpace(item.Name)
		if name == "" {
			name = "姓名由你补充"
		}
		gender := strings.TrimSpace(item.Gender)
		if gender == "" {
			gender = "女"
		}
		parts = append(parts, fmt.Sprintf("%d. %s（%s）", index+1, name, gender))
	}
	return strings.Join(parts, "；")
}
