package videoplan

import (
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"regexp"
	"strings"
	"time"
	"unicode/utf8"
)

var (
	ErrInvalidInput       = errors.New("参数不合法")
	ErrNotFound           = errors.New("视频策划不存在或无权访问")
	ErrShareNotFound      = errors.New("分享链接不存在")
	ErrShareExpired       = errors.New("分享链接已过期")
	ErrReadOnly           = errors.New("只读链接不能修改策划")
	ErrConflict           = errors.New("策划已被其他人更新")
	ErrQuotaExceeded      = errors.New("已达到当前账号的项目数量上限")
	ErrCorruptProjectData = errors.New("策划数据结构异常")
)

var safeRecordIDPattern = regexp.MustCompile(`^[A-Za-z0-9_-]{3,80}$`)

var allowedShotSizes = map[ShotSize]bool{
	ShotSizeExtremeWide: true, ShotSizeWide: true, ShotSizeFull: true,
	ShotSizeMedium: true, ShotSizeClose: true, ShotSizeDetail: true, ShotSizeExtreme: true,
}

var allowedCameraAngles = map[CameraAngle]bool{
	"平视": true, "俯拍": true, "仰拍": true, "过肩": true, "主观": true,
	"侧面": true, "背影": true, "顶拍": true,
}

var allowedCameraMovements = map[CameraMovement]bool{
	"固定": true, "推镜": true, "拉镜": true, "摇镜": true, "移镜": true,
	"跟拍": true, "环绕": true, "升降": true, "手持": true, "变焦": true,
}

var allowedFocalLengths = map[FocalLength]bool{
	18: true, 24: true, 35: true, 50: true, 85: true, 135: true,
}

var allowedExpressions = map[Expression]bool{
	"平静": true, "克制": true, "期待": true, "紧张": true, "开心": true,
	"难过": true, "惊讶": true, "坚定": true, "疲惫": true, "温柔": true,
	"愤怒": true, "放松": true,
}

var allowedDirections = map[Direction]bool{
	"上": true, "右上": true, "右": true, "右下": true,
	"下": true, "左下": true, "左": true, "左上": true,
}

var allowedAspectRatios = map[AspectRatio]bool{
	"9:16": true, "16:9": true, "1:1": true, "4:5": true,
}

func invalidf(format string, args ...any) error {
	return fmt.Errorf("%w: %s", ErrInvalidInput, fmt.Sprintf(format, args...))
}

func clipRunes(value string, limit int) string {
	value = strings.TrimSpace(value)
	if limit <= 0 || utf8.RuneCountInString(value) <= limit {
		return value
	}
	return strings.TrimSpace(string([]rune(value)[:limit]))
}

func normalizeStrings(values []string, limit, itemLimit int) []string {
	result := make([]string, 0, limit)
	seen := map[string]struct{}{}
	for _, raw := range values {
		value := clipRunes(raw, itemLimit)
		if value == "" {
			continue
		}
		if _, ok := seen[value]; ok {
			continue
		}
		seen[value] = struct{}{}
		result = append(result, value)
		if len(result) >= limit {
			break
		}
	}
	return result
}

func newRecordID(prefix string) (string, error) {
	buffer := make([]byte, 12)
	if _, err := rand.Read(buffer); err != nil {
		return "", errors.New("生成记录编号失败")
	}
	return prefix + hex.EncodeToString(buffer), nil
}

func validRecordID(value string) bool {
	return safeRecordIDPattern.MatchString(strings.TrimSpace(value))
}

func fallbackText(value, fallback string) string {
	if strings.TrimSpace(value) != "" {
		return strings.TrimSpace(value)
	}
	return strings.TrimSpace(fallback)
}

func decodeStrictJSON(raw string, target any) error {
	raw = strings.TrimSpace(raw)
	if raw == "" || !strings.HasPrefix(raw, "{") || strings.HasPrefix(raw, "```") {
		return errors.New("模型未返回纯 JSON 对象")
	}
	decoder := json.NewDecoder(strings.NewReader(raw))
	decoder.DisallowUnknownFields()
	if err := decoder.Decode(target); err != nil {
		return err
	}
	if err := decoder.Decode(&struct{}{}); !errors.Is(err, io.EOF) {
		return errors.New("JSON 对象后存在多余内容")
	}
	return nil
}

func inList(value string, list []string) bool {
	for _, item := range list {
		if item == value {
			return true
		}
	}
	return false
}

func validateRole(role *Role) error {
	role.ID = clipRunes(role.ID, 64)
	if !validRecordID(role.ID) {
		return invalidf("角色 id 不合法")
	}
	role.Name = clipRunes(role.Name, 60)
	role.Gender = normalizeGender(role.Gender)
	role.Identity = clipRunes(role.Identity, 180)
	role.Appearance = clipRunes(role.Appearance, 300)
	role.Wardrobe = normalizeStrings(role.Wardrobe, 10, 80)
	role.Props = normalizeStrings(role.Props, 10, 80)
	role.VoiceTone = clipRunes(role.VoiceTone, 120)
	role.Arc = clipRunes(role.Arc, 500)
	role.EmotionBeats = normalizeStrings(role.EmotionBeats, 10, 80)
	if role.Name == "" || role.Identity == "" {
		return invalidf("角色「%s」缺少名称或身份", role.ID)
	}
	return nil
}

func validateScene(scene *Scene) error {
	scene.ID = clipRunes(scene.ID, 64)
	if !validRecordID(scene.ID) {
		return invalidf("场景 id 不合法")
	}
	scene.Name = clipRunes(scene.Name, 80)
	scene.Location = clipRunes(scene.Location, 140)
	scene.Time = clipRunes(scene.Time, 80)
	scene.Weather = clipRunes(scene.Weather, 80)
	scene.IntExt = clipRunes(scene.IntExt, 20)
	scene.Atmosphere = clipRunes(scene.Atmosphere, 200)
	scene.StoryBeat = clipRunes(scene.StoryBeat, 600)
	scene.ActionSummary = clipRunes(scene.ActionSummary, 600)
	if scene.DurationSec < 1 {
		scene.DurationSec = 1
	}
	if scene.DurationSec > 300 {
		scene.DurationSec = 300
	}
	scene.ShotIDs = []string{}
	if scene.Name == "" || scene.Location == "" || scene.StoryBeat == "" {
		return invalidf("场景「%s」缺少名称、地点或故事节拍", scene.ID)
	}
	return nil
}

func validateShot(shot *Shot, roleIDs, sceneIDs map[string]bool, strict bool) error {
	shot.ID = clipRunes(shot.ID, 64)
	if !validRecordID(shot.ID) {
		return invalidf("镜头 id 不合法")
	}
	shot.Title = clipRunes(shot.Title, 100)
	if shot.Title == "" {
		shot.Title = "未命名镜头"
	}
	if !sceneIDs[shot.SceneID] {
		return invalidf("镜头「%s」绑定了不存在的场景", shot.ID)
	}
	shot.RoleIDs = normalizeStrings(shot.RoleIDs, 6, 64)
	if len(shot.RoleIDs) == 0 && shot.PrimaryRoleID != "" {
		shot.RoleIDs = []string{shot.PrimaryRoleID}
	}
	if len(shot.RoleIDs) == 0 {
		return invalidf("镜头「%s」至少需要一个角色", shot.ID)
	}
	for _, id := range shot.RoleIDs {
		if !roleIDs[id] {
			return invalidf("镜头「%s」引用了不存在的角色", shot.ID)
		}
	}
	if !inList(shot.PrimaryRoleID, shot.RoleIDs) {
		if strict {
			return invalidf("镜头「%s」的主角色不在 roleIds 中", shot.ID)
		}
		shot.PrimaryRoleID = shot.RoleIDs[0]
	}
	if shot.DurationSec < 1 || shot.DurationSec > 60 {
		return invalidf("镜头「%s」时长必须在 1 到 60 秒之间", shot.ID)
	}
	if !allowedShotSizes[shot.ShotSize] {
		return invalidf("镜头「%s」景别不在枚举内", shot.ID)
	}
	if !allowedCameraAngles[shot.CameraAngle] {
		return invalidf("镜头「%s」机位角度不在枚举内", shot.ID)
	}
	if !allowedCameraMovements[shot.CameraMovement] {
		return invalidf("镜头「%s」运镜方式不在枚举内", shot.ID)
	}
	if !allowedFocalLengths[shot.FocalLength] {
		return invalidf("镜头「%s」焦段不在枚举内", shot.ID)
	}
	if !allowedExpressions[shot.Expression] {
		return invalidf("镜头「%s」表情不在枚举内", shot.ID)
	}
	shot.CameraPosition = clipRunes(shot.CameraPosition, 300)
	shot.Action = clipRunes(shot.Action, 600)
	shot.ExpressionCue = clipRunes(shot.ExpressionCue, 300)
	shot.Sound = clipRunes(shot.Sound, 400)
	shot.Lighting = clipRunes(shot.Lighting, 300)
	shot.Note = clipRunes(shot.Note, 600)
	if shot.CameraPosition == "" || shot.Action == "" || shot.ExpressionCue == "" {
		return invalidf("镜头「%s」缺少机位说明、动作或表情提示", shot.ID)
	}
	if shot.Blocking.CameraX < 0 || shot.Blocking.CameraX > 100 ||
		shot.Blocking.CameraY < 0 || shot.Blocking.CameraY > 100 {
		return invalidf("镜头「%s」机位坐标必须在 0 到 100 之间", shot.ID)
	}
	if !allowedDirections[shot.Blocking.CameraFacing] {
		return invalidf("镜头「%s」机位朝向不合法", shot.ID)
	}
	if shot.Blocking.FOV < 25 || shot.Blocking.FOV > 110 {
		return invalidf("镜头「%s」视野角度必须在 25 到 110 之间", shot.ID)
	}
	subjectSeen := map[string]bool{}
	subjects := make([]BlockingSubject, 0, len(shot.Blocking.Subjects))
	for _, raw := range shot.Blocking.Subjects {
		subject := raw
		if !inList(subject.RoleID, shot.RoleIDs) {
			return invalidf("镜头「%s」的站位角色不在镜头角色中", shot.ID)
		}
		if subjectSeen[subject.RoleID] {
			return invalidf("镜头「%s」存在重复站位", shot.ID)
		}
		subjectSeen[subject.RoleID] = true
		if subject.X < 0 || subject.X > 100 || subject.Y < 0 || subject.Y > 100 {
			return invalidf("镜头「%s」角色站位坐标必须在 0 到 100 之间", shot.ID)
		}
		if !allowedDirections[subject.Facing] {
			return invalidf("镜头「%s」角色朝向不合法", shot.ID)
		}
		subject.Movement = clipRunes(subject.Movement, 160)
		subjects = append(subjects, subject)
	}
	for _, roleID := range shot.RoleIDs {
		if !subjectSeen[roleID] {
			return invalidf("镜头「%s」缺少角色 %s 的站位", shot.ID, roleID)
		}
	}
	shot.Blocking.Subjects = subjects
	if len(shot.Dialogue) > 8 {
		return invalidf("镜头「%s」台词不能超过 8 句", shot.ID)
	}
	dialogues := make([]DialogueLine, 0, len(shot.Dialogue))
	for index, raw := range shot.Dialogue {
		line := raw
		if strings.TrimSpace(line.ID) == "" {
			id, err := newRecordID("dlg_")
			if err != nil {
				return err
			}
			line.ID = id
		}
		line.ID = clipRunes(line.ID, 64)
		if !validRecordID(line.ID) || !inList(line.RoleID, shot.RoleIDs) {
			return invalidf("镜头「%s」第 %d 句台词绑定了无效角色", shot.ID, index+1)
		}
		line.Text = clipRunes(line.Text, 500)
		if line.Text == "" {
			return invalidf("镜头「%s」第 %d 句台词为空", shot.ID, index+1)
		}
		if !allowedExpressions[line.Emotion] {
			return invalidf("镜头「%s」第 %d 句台词情绪不在枚举内", shot.ID, index+1)
		}
		line.Delivery = clipRunes(line.Delivery, 180)
		dialogues = append(dialogues, line)
	}
	shot.Dialogue = dialogues
	if shot.PlannedTakes < 1 {
		shot.PlannedTakes = 1
	}
	if shot.PlannedTakes > 5 {
		shot.PlannedTakes = 5
	}
	if shot.CompletedTakes < 0 {
		shot.CompletedTakes = 0
	}
	if shot.CompletedTakes > shot.PlannedTakes {
		shot.CompletedTakes = shot.PlannedTakes
	}
	return nil
}

func syncSceneShotIDs(doc *ProjectDoc) {
	byScene := map[string][]string{}
	for _, shot := range doc.Shots {
		byScene[shot.SceneID] = append(byScene[shot.SceneID], shot.ID)
	}
	for index := range doc.Scenes {
		ids := byScene[doc.Scenes[index].ID]
		if ids == nil {
			ids = []string{}
		}
		doc.Scenes[index].ShotIDs = ids
	}
}

func validateGenerated(doc *ProjectDoc) error {
	if len(doc.Roles) < 1 || len(doc.Roles) > 6 {
		return invalidf("角色数量必须在 1 到 6 之间")
	}
	if len(doc.Scenes) < 1 || len(doc.Scenes) > 8 {
		return invalidf("场景数量必须在 1 到 8 之间")
	}
	if len(doc.Shots) < 1 || len(doc.Shots) > MaxShotsPerProject {
		return invalidf("镜头数量必须在 1 到 %d 之间", MaxShotsPerProject)
	}
	roleIDs := map[string]bool{}
	for index := range doc.Roles {
		if err := validateRole(&doc.Roles[index]); err != nil {
			return err
		}
		if roleIDs[doc.Roles[index].ID] {
			return invalidf("角色 id 重复: %s", doc.Roles[index].ID)
		}
		roleIDs[doc.Roles[index].ID] = true
	}
	sceneIDs := map[string]bool{}
	for index := range doc.Scenes {
		if err := validateScene(&doc.Scenes[index]); err != nil {
			return err
		}
		if sceneIDs[doc.Scenes[index].ID] {
			return invalidf("场景 id 重复: %s", doc.Scenes[index].ID)
		}
		sceneIDs[doc.Scenes[index].ID] = true
	}
	shotIDs := map[string]bool{}
	perScene := map[string]int{}
	for index := range doc.Shots {
		if err := validateShot(&doc.Shots[index], roleIDs, sceneIDs, true); err != nil {
			return err
		}
		if shotIDs[doc.Shots[index].ID] {
			return invalidf("镜头 id 重复: %s", doc.Shots[index].ID)
		}
		shotIDs[doc.Shots[index].ID] = true
		perScene[doc.Shots[index].SceneID]++
	}
	for id := range sceneIDs {
		if perScene[id] == 0 {
			return invalidf("场景「%s」没有镜头", id)
		}
	}
	if !allowedAspectRatios[doc.AspectRatio] {
		doc.AspectRatio = "9:16"
	}
	if doc.TotalDurationSec < 5 || doc.TotalDurationSec > 600 {
		return invalidf("视频总时长必须在 5 到 600 秒之间")
	}
	doc.Title = clipRunes(doc.Title, 120)
	doc.VideoType = clipRunes(fallbackText(doc.VideoType, "剧情短片"), 40)
	doc.Theme = clipRunes(fallbackText(doc.Theme, "电影感纪实"), 120)
	doc.Season = clipRunes(fallbackText(doc.Season, seasonForDate(time.Now())), 32)
	doc.Weather = clipRunes(doc.Weather, 80)
	doc.TimePeriod = clipRunes(doc.TimePeriod, 80)
	doc.StoryPremise = clipRunes(doc.StoryPremise, 1400)
	doc.Mood = normalizeStrings(doc.Mood, 10, 32)
	doc.ColorPalette = normalizeStrings(doc.ColorPalette, 8, 24)
	doc.LightingPlan = clipRunes(doc.LightingPlan, 1400)
	doc.SoundPlan = clipRunes(doc.SoundPlan, 1400)
	doc.EditingPlan = clipRunes(doc.EditingPlan, 1800)
	if doc.Title == "" || doc.StoryPremise == "" {
		return invalidf("缺少标题或故事梗概")
	}
	doc.Assets = map[string]Asset{}
	doc.Share = Share{}
	syncSceneShotIDs(doc)
	return nil
}

func sanitizeEditableDoc(
	incoming ProjectDoc,
	projectID string,
	fallback DocFallback,
) (ProjectDoc, error) {
	doc := incoming
	doc.ID = projectID
	doc.Title = clipRunes(fallbackText(doc.Title, fallback.Title), 120)
	doc.VideoType = clipRunes(fallbackText(doc.VideoType, fallback.VideoType), 40)
	doc.Theme = clipRunes(fallbackText(doc.Theme, fallback.Theme), 120)
	doc.Season = clipRunes(fallbackText(doc.Season, fallbackText(fallback.Season, seasonForDate(time.Now()))), 32)
	doc.Weather = clipRunes(fallbackText(doc.Weather, fallback.Weather), 80)
	doc.TimePeriod = clipRunes(fallbackText(doc.TimePeriod, fallback.TimePeriod), 80)
	doc.StoryPremise = clipRunes(doc.StoryPremise, 1400)
	if doc.TotalDurationSec < 5 || doc.TotalDurationSec > 600 {
		doc.TotalDurationSec = fallback.TotalDurationSec
	}
	if doc.TotalDurationSec < 5 {
		doc.TotalDurationSec = 60
	}
	if !allowedAspectRatios[doc.AspectRatio] {
		doc.AspectRatio = fallback.AspectRatio
	}
	if doc.AspectRatio == "" {
		doc.AspectRatio = "9:16"
	}
	doc.Mood = normalizeStrings(doc.Mood, 10, 32)
	doc.ColorPalette = normalizeStrings(doc.ColorPalette, 8, 24)
	if len(doc.Mood) == 0 {
		doc.Mood = append([]string{}, fallback.Mood...)
	}
	if len(doc.ColorPalette) == 0 {
		doc.ColorPalette = append([]string{}, fallback.ColorPalette...)
	}
	doc.LightingPlan = clipRunes(doc.LightingPlan, 1400)
	doc.SoundPlan = clipRunes(doc.SoundPlan, 1400)
	doc.EditingPlan = clipRunes(doc.EditingPlan, 1800)
	if doc.Title == "" {
		return doc, invalidf("项目标题不能为空")
	}
	if len(doc.Roles) == 0 {
		doc.Roles = append([]Role{}, fallback.Roles...)
	}
	if len(doc.Scenes) == 0 {
		doc.Scenes = append([]Scene{}, fallback.Scenes...)
	}
	if len(doc.Roles) == 0 || len(doc.Roles) > 12 {
		return doc, invalidf("角色数量必须在 1 到 12 之间")
	}
	if len(doc.Scenes) == 0 || len(doc.Scenes) > 12 {
		return doc, invalidf("场景数量必须在 1 到 12 之间")
	}
	roleIDs := map[string]bool{}
	for index := range doc.Roles {
		role := &doc.Roles[index]
		role.ID = clipRunes(role.ID, 64)
		if !validRecordID(role.ID) {
			role.ID = fmt.Sprintf("role_%d", index+1)
		}
		for roleIDs[role.ID] {
			id, err := newRecordID("role_")
			if err != nil {
				return doc, err
			}
			role.ID = id
		}
		if err := validateRole(role); err != nil {
			return doc, err
		}
		roleIDs[role.ID] = true
	}
	sceneIDs := map[string]bool{}
	for index := range doc.Scenes {
		scene := &doc.Scenes[index]
		scene.ID = clipRunes(scene.ID, 64)
		if !validRecordID(scene.ID) {
			scene.ID = fmt.Sprintf("scene_%d", index+1)
		}
		for sceneIDs[scene.ID] {
			id, err := newRecordID("scene_")
			if err != nil {
				return doc, err
			}
			scene.ID = id
		}
		if err := validateScene(scene); err != nil {
			return doc, err
		}
		sceneIDs[scene.ID] = true
	}
	if len(doc.Shots) > MaxShotsPerProject {
		return doc, invalidf("镜头数量不能超过 %d", MaxShotsPerProject)
	}
	shotIDs := map[string]bool{}
	shots := make([]Shot, 0, len(doc.Shots))
	for index := range doc.Shots {
		shot := doc.Shots[index]
		if !validRecordID(shot.ID) {
			id, err := newRecordID("vsh_")
			if err != nil {
				return doc, err
			}
			shot.ID = id
		}
		for shotIDs[shot.ID] {
			id, err := newRecordID("vsh_")
			if err != nil {
				return doc, err
			}
			shot.ID = id
		}
		if err := validateShot(&shot, roleIDs, sceneIDs, false); err != nil {
			return doc, err
		}
		shotIDs[shot.ID] = true
		shots = append(shots, shot)
	}
	doc.Shots = shots
	doc.Assets = cloneAssets(fallback.Assets)
	doc.Share = Share{}
	syncSceneShotIDs(&doc)
	return doc, nil
}

// DocFallback carries server-managed fallback values when sanitizing a save.
type DocFallback struct {
	Title            string
	VideoType        string
	Theme            string
	Season           string
	Weather          string
	TimePeriod       string
	TotalDurationSec int
	AspectRatio      AspectRatio
	Mood             []string
	ColorPalette     []string
	Roles            []Role
	Scenes           []Scene
	Assets           map[string]Asset
}

func fallbackFromDoc(doc ProjectDoc) DocFallback {
	return DocFallback{
		Title: doc.Title, VideoType: doc.VideoType, Theme: doc.Theme,
		Season: doc.Season, Weather: doc.Weather, TimePeriod: doc.TimePeriod,
		TotalDurationSec: doc.TotalDurationSec, AspectRatio: doc.AspectRatio,
		Mood: doc.Mood, ColorPalette: doc.ColorPalette,
		Roles: doc.Roles, Scenes: doc.Scenes, Assets: doc.Assets,
	}
}

func applyCollaborativeDoc(current, incoming ProjectDoc) (ProjectDoc, error) {
	return sanitizeEditableDoc(incoming, current.ID, fallbackFromDoc(current))
}

func mergeCollaborativeDoc(current, incoming ProjectDoc, base *ProjectDoc) (ProjectDoc, error) {
	if base == nil {
		return applyCollaborativeDoc(current, incoming)
	}
	cleanIncoming, err := sanitizeEditableDoc(incoming, current.ID, fallbackFromDoc(current))
	if err != nil {
		return current, err
	}
	cleanBase, err := sanitizeEditableDoc(*base, current.ID, fallbackFromDoc(current))
	if err != nil {
		return applyCollaborativeDoc(current, incoming)
	}
	result := current
	result.Title = mergeString(cleanBase.Title, current.Title, cleanIncoming.Title)
	result.VideoType = mergeString(cleanBase.VideoType, current.VideoType, cleanIncoming.VideoType)
	result.Theme = mergeString(cleanBase.Theme, current.Theme, cleanIncoming.Theme)
	result.Season = mergeString(cleanBase.Season, current.Season, cleanIncoming.Season)
	result.Weather = mergeString(cleanBase.Weather, current.Weather, cleanIncoming.Weather)
	result.TimePeriod = mergeString(cleanBase.TimePeriod, current.TimePeriod, cleanIncoming.TimePeriod)
	result.StoryPremise = mergeString(cleanBase.StoryPremise, current.StoryPremise, cleanIncoming.StoryPremise)
	result.LightingPlan = mergeString(cleanBase.LightingPlan, current.LightingPlan, cleanIncoming.LightingPlan)
	result.SoundPlan = mergeString(cleanBase.SoundPlan, current.SoundPlan, cleanIncoming.SoundPlan)
	result.TotalDurationSec = mergeInt(cleanBase.TotalDurationSec, current.TotalDurationSec, cleanIncoming.TotalDurationSec)
	result.AspectRatio = AspectRatio(mergeString(string(cleanBase.AspectRatio), string(current.AspectRatio), string(cleanIncoming.AspectRatio)))
	result.Mood = mergeStringSlice(cleanBase.Mood, current.Mood, cleanIncoming.Mood)
	result.ColorPalette = mergeStringSlice(cleanBase.ColorPalette, current.ColorPalette, cleanIncoming.ColorPalette)
	result.Roles = mergeRoleLists(cleanBase.Roles, current.Roles, cleanIncoming.Roles)
	result.Scenes = mergeSceneLists(cleanBase.Scenes, current.Scenes, cleanIncoming.Scenes)
	if len(result.Roles) == 0 || len(result.Scenes) == 0 {
		return applyCollaborativeDoc(current, incoming)
	}
	mergedShots := mergeShotLists(cleanBase.Shots, current.Shots, cleanIncoming.Shots)
	roleIDs := map[string]bool{}
	for _, role := range result.Roles {
		roleIDs[role.ID] = true
	}
	sceneIDs := map[string]bool{}
	for _, scene := range result.Scenes {
		sceneIDs[scene.ID] = true
	}
	fallbackRole, fallbackScene := result.Roles[0].ID, result.Scenes[0].ID
	seen := map[string]bool{}
	cleanShots := make([]Shot, 0, len(mergedShots))
	for _, raw := range mergedShots {
		shot := raw
		if !sceneIDs[shot.SceneID] {
			shot.SceneID = fallbackScene
		}
		roles := make([]string, 0, len(shot.RoleIDs))
		for _, id := range shot.RoleIDs {
			if roleIDs[id] && !inList(id, roles) {
				roles = append(roles, id)
			}
		}
		if len(roles) == 0 {
			roles = []string{fallbackRole}
		}
		shot.RoleIDs = roles
		if !inList(shot.PrimaryRoleID, roles) {
			shot.PrimaryRoleID = roles[0]
		}
		subjectByID := map[string]BlockingSubject{}
		for _, subject := range shot.Blocking.Subjects {
			if inList(subject.RoleID, roles) {
				subjectByID[subject.RoleID] = subject
			}
		}
		subjects := make([]BlockingSubject, 0, len(roles))
		for index, roleID := range roles {
			subject, exists := subjectByID[roleID]
			if !exists {
				subject = BlockingSubject{
					RoleID: roleID, X: 35 + index*20, Y: 52,
					Facing: "下", Movement: "原地",
				}
			}
			subjects = append(subjects, subject)
		}
		shot.Blocking.Subjects = subjects
		dialogue := make([]DialogueLine, 0, len(shot.Dialogue))
		for _, line := range shot.Dialogue {
			if inList(line.RoleID, roles) {
				dialogue = append(dialogue, line)
			}
		}
		shot.Dialogue = dialogue
		if !validRecordID(shot.ID) || seen[shot.ID] {
			shot.ID, _ = newRecordID("vsh_")
		}
		seen[shot.ID] = true
		if err := validateShot(&shot, roleIDs, sceneIDs, false); err != nil {
			return current, err
		}
		cleanShots = append(cleanShots, shot)
	}
	result.Shots = cleanShots
	result.Assets = cloneAssets(current.Assets)
	result.Share = Share{}
	syncSceneShotIDs(&result)
	return result, nil
}

func mergeRoleLists(base, current, incoming []Role) []Role {
	baseMap, currentMap, incomingMap := map[string]Role{}, map[string]Role{}, map[string]Role{}
	order := []string{}
	seen := map[string]bool{}
	for _, role := range base {
		baseMap[role.ID] = role
	}
	for _, role := range current {
		currentMap[role.ID] = role
	}
	for _, role := range incoming {
		incomingMap[role.ID] = role
		order = append(order, role.ID)
		seen[role.ID] = true
	}
	for _, role := range current {
		if !seen[role.ID] {
			order = append(order, role.ID)
			seen[role.ID] = true
		}
	}
	result := make([]Role, 0, len(order))
	for _, id := range order {
		b, inB := baseMap[id]
		c, inC := currentMap[id]
		in, inIn := incomingMap[id]
		switch {
		case inIn && inB && inC:
			result = append(result, Role{
				ID:           id,
				Name:         mergeString(b.Name, c.Name, in.Name),
				Gender:       mergeString(b.Gender, c.Gender, in.Gender),
				Identity:     mergeString(b.Identity, c.Identity, in.Identity),
				Appearance:   mergeString(b.Appearance, c.Appearance, in.Appearance),
				Wardrobe:     mergeStringSlice(b.Wardrobe, c.Wardrobe, in.Wardrobe),
				Props:        mergeStringSlice(b.Props, c.Props, in.Props),
				VoiceTone:    mergeString(b.VoiceTone, c.VoiceTone, in.VoiceTone),
				Arc:          mergeString(b.Arc, c.Arc, in.Arc),
				EmotionBeats: mergeStringSlice(b.EmotionBeats, c.EmotionBeats, in.EmotionBeats),
			})
		case inIn && inB && !inC:
			if !rolesEqual(in, b) {
				result = append(result, in)
			}
		case !inIn && inB && inC:
			if !rolesEqual(c, b) {
				result = append(result, c)
			}
		case inIn && !inB:
			result = append(result, in)
		case !inIn && !inB && inC:
			result = append(result, c)
		}
	}
	return result
}

func mergeSceneLists(base, current, incoming []Scene) []Scene {
	baseMap, currentMap, incomingMap := map[string]Scene{}, map[string]Scene{}, map[string]Scene{}
	order := []string{}
	seen := map[string]bool{}
	for _, scene := range base {
		baseMap[scene.ID] = scene
	}
	for _, scene := range current {
		currentMap[scene.ID] = scene
	}
	for _, scene := range incoming {
		incomingMap[scene.ID] = scene
		order = append(order, scene.ID)
		seen[scene.ID] = true
	}
	for _, scene := range current {
		if !seen[scene.ID] {
			order = append(order, scene.ID)
			seen[scene.ID] = true
		}
	}
	result := make([]Scene, 0, len(order))
	for _, id := range order {
		b, inB := baseMap[id]
		c, inC := currentMap[id]
		in, inIn := incomingMap[id]
		switch {
		case inIn && inB && inC:
			result = append(result, Scene{
				ID:            id,
				Name:          mergeString(b.Name, c.Name, in.Name),
				Location:      mergeString(b.Location, c.Location, in.Location),
				Time:          mergeString(b.Time, c.Time, in.Time),
				Weather:       mergeString(b.Weather, c.Weather, in.Weather),
				IntExt:        mergeString(b.IntExt, c.IntExt, in.IntExt),
				Atmosphere:    mergeString(b.Atmosphere, c.Atmosphere, in.Atmosphere),
				StoryBeat:     mergeString(b.StoryBeat, c.StoryBeat, in.StoryBeat),
				ActionSummary: mergeString(b.ActionSummary, c.ActionSummary, in.ActionSummary),
				DurationSec:   mergeInt(b.DurationSec, c.DurationSec, in.DurationSec),
			})
		case inIn && inB && !inC:
			if !scenesEqual(in, b) {
				result = append(result, in)
			}
		case !inIn && inB && inC:
			if !scenesEqual(c, b) {
				result = append(result, c)
			}
		case inIn && !inB:
			result = append(result, in)
		case !inIn && !inB && inC:
			result = append(result, c)
		}
	}
	return result
}

func mergeShotLists(base, current, incoming []Shot) []Shot {
	baseMap, currentMap, incomingMap := map[string]Shot{}, map[string]Shot{}, map[string]Shot{}
	order := []string{}
	seen := map[string]bool{}
	for _, shot := range base {
		baseMap[shot.ID] = shot
	}
	for _, shot := range current {
		currentMap[shot.ID] = shot
	}
	for _, shot := range incoming {
		incomingMap[shot.ID] = shot
		order = append(order, shot.ID)
		seen[shot.ID] = true
	}
	for _, shot := range current {
		if !seen[shot.ID] {
			order = append(order, shot.ID)
		}
	}
	result := make([]Shot, 0, len(order))
	for _, id := range order {
		b, inB := baseMap[id]
		c, inC := currentMap[id]
		in, inIn := incomingMap[id]
		switch {
		case inIn && inB && inC:
			result = append(result, threeWayShotMerge(b, c, in))
		case inIn && inB && !inC:
			if !shotsEqual(in, b) {
				result = append(result, in)
			}
		case !inIn && inB && inC:
			if !shotsEqual(c, b) {
				result = append(result, c)
			}
		case inIn && !inB:
			result = append(result, in)
		case !inIn && !inB && inC:
			result = append(result, c)
		}
	}
	return result
}

func threeWayShotMerge(base, current, incoming Shot) Shot {
	merged := base
	merged.Title = mergeString(base.Title, current.Title, incoming.Title)
	if !stringSlicesEqual(base.RoleIDs, incoming.RoleIDs) {
		merged.RoleIDs = append([]string{}, incoming.RoleIDs...)
	} else {
		merged.RoleIDs = append([]string{}, current.RoleIDs...)
	}
	merged.PrimaryRoleID = mergeString(base.PrimaryRoleID, current.PrimaryRoleID, incoming.PrimaryRoleID)
	merged.DurationSec = mergeInt(base.DurationSec, current.DurationSec, incoming.DurationSec)
	merged.ShotSize = ShotSize(mergeString(string(base.ShotSize), string(current.ShotSize), string(incoming.ShotSize)))
	merged.CameraAngle = CameraAngle(mergeString(string(base.CameraAngle), string(current.CameraAngle), string(incoming.CameraAngle)))
	merged.CameraMovement = CameraMovement(mergeString(string(base.CameraMovement), string(current.CameraMovement), string(incoming.CameraMovement)))
	merged.FocalLength = FocalLength(mergeInt(int(base.FocalLength), int(current.FocalLength), int(incoming.FocalLength)))
	merged.CameraPosition = mergeString(base.CameraPosition, current.CameraPosition, incoming.CameraPosition)
	if !blockingsEqual(base.Blocking, incoming.Blocking) {
		merged.Blocking = incoming.Blocking
	} else {
		merged.Blocking = current.Blocking
	}
	merged.Action = mergeString(base.Action, current.Action, incoming.Action)
	merged.Expression = Expression(mergeString(string(base.Expression), string(current.Expression), string(incoming.Expression)))
	merged.ExpressionCue = mergeString(base.ExpressionCue, current.ExpressionCue, incoming.ExpressionCue)
	if !dialoguesEqual(base.Dialogue, incoming.Dialogue) {
		merged.Dialogue = append([]DialogueLine{}, incoming.Dialogue...)
	} else {
		merged.Dialogue = append([]DialogueLine{}, current.Dialogue...)
	}
	merged.Sound = mergeString(base.Sound, current.Sound, incoming.Sound)
	merged.Lighting = mergeString(base.Lighting, current.Lighting, incoming.Lighting)
	merged.Note = mergeString(base.Note, current.Note, incoming.Note)
	merged.PlannedTakes = mergeInt(base.PlannedTakes, current.PlannedTakes, incoming.PlannedTakes)
	merged.CompletedTakes = maxInt(current.CompletedTakes, incoming.CompletedTakes)
	if merged.CompletedTakes > merged.PlannedTakes {
		merged.CompletedTakes = merged.PlannedTakes
	}
	merged.Checked = current.Checked || incoming.Checked
	return merged
}

func mergeString(base, current, incoming string) string {
	if incoming != base {
		return incoming
	}
	return current
}

func mergeInt(base, current, incoming int) int {
	if incoming != base {
		return incoming
	}
	return current
}

func mergeStringSlice(base, current, incoming []string) []string {
	if stringSlicesEqual(base, incoming) {
		return append([]string{}, current...)
	}
	return append([]string{}, incoming...)
}

func stringSlicesEqual(a, b []string) bool {
	if len(a) != len(b) {
		return false
	}
	for i := range a {
		if a[i] != b[i] {
			return false
		}
	}
	return true
}

func rolesEqual(a, b Role) bool {
	return a.ID == b.ID && a.Name == b.Name && a.Identity == b.Identity &&
		a.Gender == b.Gender &&
		a.Appearance == b.Appearance && stringSlicesEqual(a.Wardrobe, b.Wardrobe) &&
		stringSlicesEqual(a.Props, b.Props) && a.VoiceTone == b.VoiceTone &&
		a.Arc == b.Arc && stringSlicesEqual(a.EmotionBeats, b.EmotionBeats)
}

func scenesEqual(a, b Scene) bool {
	return a.ID == b.ID && a.Name == b.Name && a.Location == b.Location &&
		a.Time == b.Time && a.Weather == b.Weather && a.IntExt == b.IntExt &&
		a.Atmosphere == b.Atmosphere && a.StoryBeat == b.StoryBeat &&
		a.ActionSummary == b.ActionSummary && a.DurationSec == b.DurationSec
}

func blockingsEqual(a, b Blocking) bool {
	if a.CameraX != b.CameraX || a.CameraY != b.CameraY ||
		a.CameraFacing != b.CameraFacing || a.FOV != b.FOV ||
		len(a.Subjects) != len(b.Subjects) {
		return false
	}
	for i := range a.Subjects {
		if a.Subjects[i] != b.Subjects[i] {
			return false
		}
	}
	return true
}

func dialoguesEqual(a, b []DialogueLine) bool {
	if len(a) != len(b) {
		return false
	}
	for i := range a {
		if a[i] != b[i] {
			return false
		}
	}
	return true
}

func shotsEqual(a, b Shot) bool {
	return a.ID == b.ID && a.SceneID == b.SceneID && a.Title == b.Title &&
		stringSlicesEqual(a.RoleIDs, b.RoleIDs) && a.PrimaryRoleID == b.PrimaryRoleID &&
		a.DurationSec == b.DurationSec && a.ShotSize == b.ShotSize &&
		a.CameraAngle == b.CameraAngle && a.CameraMovement == b.CameraMovement &&
		a.FocalLength == b.FocalLength && a.CameraPosition == b.CameraPosition &&
		blockingsEqual(a.Blocking, b.Blocking) && a.Action == b.Action &&
		a.Expression == b.Expression && a.ExpressionCue == b.ExpressionCue &&
		dialoguesEqual(a.Dialogue, b.Dialogue) && a.Sound == b.Sound &&
		a.Lighting == b.Lighting && a.Note == b.Note &&
		a.PlannedTakes == b.PlannedTakes && a.CompletedTakes == b.CompletedTakes &&
		a.Checked == b.Checked
}

func cloneAssets(input map[string]Asset) map[string]Asset {
	result := make(map[string]Asset, len(input))
	for key, value := range input {
		result[key] = value
	}
	return result
}

func redactForRead(doc ProjectDoc) ProjectDoc {
	result := doc
	result.Share = Share{}
	result.Assets = map[string]Asset{}
	return result
}

func maxInt(a, b int) int {
	if a > b {
		return a
	}
	return b
}
