package plan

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
	ErrNotFound           = errors.New("策划不存在或无权访问")
	ErrShareNotFound      = errors.New("分享链接不存在")
	ErrShareExpired       = errors.New("分享链接已过期")
	ErrReadOnly           = errors.New("只读链接不能修改策划")
	ErrConflict           = errors.New("策划已被其他人更新")
	ErrQuotaExceeded      = errors.New("已达到当前账号的项目数量上限")
	ErrUnsupportedImage   = errors.New("仅支持 JPG、PNG 或 WebP 图片")
	ErrCorruptProjectData = errors.New("策划数据结构异常")
)

var safeRecordIDPattern = regexp.MustCompile(`^[A-Za-z0-9_-]{3,80}$`)

func invalidf(format string, args ...any) error {
	return fmt.Errorf("%w: %s", ErrInvalidInput, fmt.Sprintf(format, args...))
}

func clipRunes(value string, limit int) string {
	value = strings.TrimSpace(value)
	if limit <= 0 || utf8.RuneCountInString(value) <= limit {
		return value
	}
	runes := []rune(value)
	return strings.TrimSpace(string(runes[:limit]))
}

func normalizeStringList(values []string, limit, itemLimit int) []string {
	result := make([]string, 0, limit)
	seen := make(map[string]struct{}, limit)
	for _, raw := range values {
		value := clipRunes(raw, itemLimit)
		if value == "" {
			continue
		}
		if _, exists := seen[value]; exists {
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

// validateGenerated strictly checks the two-stage AI output before it is
// persisted. Generated plans start with no assets, progress, or share tokens.
func validateGenerated(doc *ProjectDoc) error {
	if len(doc.Roles) == 0 || len(doc.Roles) > 6 {
		return invalidf("角色数量必须在 1 到 6 之间")
	}
	if len(doc.Scenes) == 0 || len(doc.Scenes) > 6 {
		return invalidf("场景数量必须在 1 到 6 之间")
	}
	if len(doc.Shots) == 0 || len(doc.Shots) > MaxShotsPerProject {
		return invalidf("镜头数量必须在 1 到 %d 之间", MaxShotsPerProject)
	}
	roleIDs := make(map[string]struct{}, len(doc.Roles))
	for index := range doc.Roles {
		role := &doc.Roles[index]
		role.ID = clipRunes(role.ID, 64)
		if role.ID == "" {
			return invalidf("第 %d 个角色缺少 id", index+1)
		}
		if _, exists := roleIDs[role.ID]; exists {
			return invalidf("角色 id 重复: %s", role.ID)
		}
		roleIDs[role.ID] = struct{}{}
		role.Name = clipRunes(role.Name, 60)
		role.Gender = normalizeGender(role.Gender)
		role.Identity = clipRunes(role.Identity, 160)
		role.Arc = clipRunes(role.Arc, 400)
		role.Wardrobe = normalizeStringList(role.Wardrobe, 8, 80)
		role.Props = normalizeStringList(role.Props, 8, 80)
		role.EmotionBeats = normalizeStringList(role.EmotionBeats, 8, 80)
		if role.Name == "" || role.Identity == "" || len(role.EmotionBeats) == 0 {
			return invalidf("角色「%s」缺少名称、身份或情绪节拍", role.ID)
		}
	}
	sceneIDs := make(map[string]struct{}, len(doc.Scenes))
	for index := range doc.Scenes {
		scene := &doc.Scenes[index]
		scene.ID = clipRunes(scene.ID, 64)
		if scene.ID == "" {
			return invalidf("第 %d 个场景缺少 id", index+1)
		}
		if _, exists := sceneIDs[scene.ID]; exists {
			return invalidf("场景 id 重复: %s", scene.ID)
		}
		sceneIDs[scene.ID] = struct{}{}
		scene.Name = clipRunes(scene.Name, 80)
		scene.Location = clipRunes(scene.Location, 120)
		scene.Time = clipRunes(scene.Time, 80)
		scene.Weather = clipRunes(scene.Weather, 80)
		scene.Light = clipRunes(scene.Light, 240)
		scene.StoryBeat = clipRunes(scene.StoryBeat, 500)
		if scene.Name == "" || scene.StoryBeat == "" {
			return invalidf("场景「%s」缺少名称或故事节拍", scene.ID)
		}
		scene.ShotIDs = []string{}
	}
	shotIDs := make(map[string]struct{}, len(doc.Shots))
	perScene := make(map[string]int, len(doc.Scenes))
	for index := range doc.Shots {
		shot := &doc.Shots[index]
		shot.ID = clipRunes(shot.ID, 64)
		if shot.ID == "" {
			return invalidf("第 %d 个镜头缺少 id", index+1)
		}
		if _, exists := shotIDs[shot.ID]; exists {
			return invalidf("镜头 id 重复: %s", shot.ID)
		}
		shotIDs[shot.ID] = struct{}{}
		if _, exists := sceneIDs[shot.SceneID]; !exists {
			return invalidf("镜头「%s」绑定了不存在的场景", shot.ID)
		}
		if _, exists := roleIDs[shot.RoleID]; !exists {
			return invalidf("镜头「%s」绑定了不存在的角色", shot.ID)
		}
		action, ok := CanonicalAction(shot.Pose)
		if !ok {
			return invalidf("镜头「%s」使用了动作库之外的动作: %s", shot.ID, shot.Pose)
		}
		shot.Pose = action.ID
		shot.Movement = clipRunes(fallbackText(shot.Movement, actionMovement(action)), maxMovementRunes)
		if _, ok := allowedShotSizes[shot.ShotSize]; !ok {
			return invalidf("镜头「%s」的景别不在枚举内", shot.ID)
		}
		shot.Angle = Angle(clipRunes(string(shot.Angle), maxAngleRunes))
		if shot.Angle == "" {
			return invalidf("镜头「%s」缺少拍摄角度", shot.ID)
		}
		if _, ok := allowedFocalLengths[shot.FocalLength]; !ok {
			return invalidf("镜头「%s」的焦段不在枚举内", shot.ID)
		}
		if shot.Count < 2 || shot.Count > 5 {
			return invalidf("镜头「%s」的张数必须在 2 到 5 之间", shot.ID)
		}
		shot.Emotion = clipRunes(shot.Emotion, 100)
		shot.Action = clipRunes(shot.Action, 300)
		shot.Note = clipRunes(shot.Note, 500)
		if shot.Emotion == "" || shot.Action == "" {
			return invalidf("镜头「%s」缺少情绪或动作说明", shot.ID)
		}
		shot.ReferenceAssetID = ""
		shot.DoneCount = 0
		shot.Checked = false
		perScene[shot.SceneID]++
	}
	for sceneID := range sceneIDs {
		if perScene[sceneID] == 0 {
			return invalidf("场景「%s」没有镜头", sceneID)
		}
	}
	syncSceneShotIDs(doc)
	doc.Season = clipRunes(fallbackText(doc.Season, seasonForDate(time.Now())), 32)
	doc.Weather = clipRunes(doc.Weather, 80)
	doc.TimePeriod = clipRunes(doc.TimePeriod, 80)
	doc.Assets = map[string]Asset{}
	doc.Share = Share{}
	return nil
}

func syncSceneShotIDs(doc *ProjectDoc) {
	byScene := make(map[string][]string, len(doc.Scenes))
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

// sanitizeOwnerDoc normalizes a full owner save while forcing server-managed
// identities, assets and share credentials.
func sanitizeOwnerDoc(incoming ProjectDoc, current *ProjectRow, currentDoc *ProjectDoc) (ProjectDoc, error) {
	return sanitizeEditableDoc(incoming, current.ProjectID, currentDoc, currentDoc.Assets, true)
}

// sanitizeEditableDoc normalizes every user-editable part of a project
// (metadata, roles, scenes, shots) while assets and share credentials remain
// server-managed. It is shared by owner saves and collaboration saves.
func sanitizeEditableDoc(
	incoming ProjectDoc,
	projectID string,
	fallbackDoc *ProjectDoc,
	assets map[string]Asset,
	allowReferences bool,
) (ProjectDoc, error) {
	doc := incoming
	doc.ID = projectID
	doc.Title = clipRunes(fallbackText(doc.Title, fallbackDoc.Title), 120)
	doc.Theme = clipRunes(fallbackText(doc.Theme, fallbackDoc.Theme), 120)
	doc.Season = clipRunes(fallbackText(doc.Season, fallbackText(fallbackDoc.Season, seasonForDate(time.Now()))), 32)
	doc.Weather = clipRunes(fallbackText(doc.Weather, fallbackDoc.Weather), 80)
	doc.TimePeriod = clipRunes(fallbackText(doc.TimePeriod, fallbackDoc.TimePeriod), 80)
	doc.StoryPremise = clipRunes(fallbackText(doc.StoryPremise, fallbackDoc.StoryPremise), 1200)
	doc.Mood = normalizeStringList(doc.Mood, 10, 32)
	doc.ColorPalette = normalizeStringList(doc.ColorPalette, 8, 24)
	doc.Duration = clipRunes(fallbackText(doc.Duration, fallbackDoc.Duration), 60)
	doc.LightPlan = clipRunes(fallbackText(doc.LightPlan, fallbackDoc.LightPlan), 1200)
	if len(doc.Mood) == 0 {
		doc.Mood = append([]string{}, fallbackDoc.Mood...)
	}
	if len(doc.ColorPalette) == 0 {
		doc.ColorPalette = append([]string{}, fallbackDoc.ColorPalette...)
	}

	if len(doc.Roles) == 0 {
		doc.Roles = append([]Role{}, fallbackDoc.Roles...)
	}
	if len(doc.Scenes) == 0 {
		doc.Scenes = append([]Scene{}, fallbackDoc.Scenes...)
	}
	if len(doc.Roles) > 12 || len(doc.Scenes) > 12 {
		return doc, invalidf("角色和场景各不能超过 12 个")
	}
	roleIDs := make(map[string]struct{}, len(doc.Roles))
	for index := range doc.Roles {
		role := &doc.Roles[index]
		role.ID = clipRunes(role.ID, 64)
		if !validRecordID(role.ID) {
			role.ID = fmt.Sprintf("role_%d", index+1)
		}
		for {
			if _, exists := roleIDs[role.ID]; !exists {
				break
			}
			id, err := newRecordID("role_")
			if err != nil {
				return doc, err
			}
			role.ID = id
		}
		roleIDs[role.ID] = struct{}{}
		role.Name = clipRunes(role.Name, 60)
		role.Gender = normalizeGender(role.Gender)
		if role.Name == "" {
			return doc, invalidf("角色名称不能为空")
		}
		role.Identity = clipRunes(role.Identity, 160)
		role.Arc = clipRunes(role.Arc, 400)
		role.Wardrobe = normalizeStringList(role.Wardrobe, 8, 80)
		role.Props = normalizeStringList(role.Props, 8, 80)
		role.EmotionBeats = normalizeStringList(role.EmotionBeats, 8, 80)
	}
	sceneIDs := make(map[string]struct{}, len(doc.Scenes))
	for index := range doc.Scenes {
		scene := &doc.Scenes[index]
		scene.ID = clipRunes(scene.ID, 64)
		if !validRecordID(scene.ID) {
			scene.ID = fmt.Sprintf("scene_%d", index+1)
		}
		for {
			if _, exists := sceneIDs[scene.ID]; !exists {
				break
			}
			id, err := newRecordID("scene_")
			if err != nil {
				return doc, err
			}
			scene.ID = id
		}
		sceneIDs[scene.ID] = struct{}{}
		scene.Name = clipRunes(scene.Name, 80)
		if scene.Name == "" {
			return doc, invalidf("场景名称不能为空")
		}
		scene.Location = clipRunes(scene.Location, 120)
		scene.Time = clipRunes(scene.Time, 80)
		scene.Weather = clipRunes(scene.Weather, 80)
		scene.Light = clipRunes(scene.Light, 240)
		scene.StoryBeat = clipRunes(scene.StoryBeat, 500)
		scene.ShotIDs = []string{}
	}
	shots, err := sanitizeShots(doc.Shots, doc.Roles, doc.Scenes, assets, allowReferences)
	if err != nil {
		return doc, err
	}
	doc.Shots = shots
	syncSceneShotIDs(&doc)
	doc.Assets = cloneAssets(assets)
	doc.Share = Share{}
	return doc, nil
}

// sanitizeShots validates every editable shot field and preserves the current
// roles/scenes/assets. referenceAllowed controls whether clients may bind
// uploaded assets (false for share participants, who only edit shots).
func sanitizeShots(
	incoming []Shot,
	roles []Role,
	scenes []Scene,
	assets map[string]Asset,
	allowReference bool,
) ([]Shot, error) {
	if len(incoming) > MaxShotsPerProject {
		return nil, invalidf("镜头数量不能超过 %d 个", MaxShotsPerProject)
	}
	roleIDs := make(map[string]struct{}, len(roles))
	for _, role := range roles {
		roleIDs[role.ID] = struct{}{}
	}
	sceneIDs := make(map[string]struct{}, len(scenes))
	for _, scene := range scenes {
		sceneIDs[scene.ID] = struct{}{}
	}
	seen := make(map[string]struct{}, len(incoming))
	result := make([]Shot, 0, len(incoming))
	for index, raw := range incoming {
		shot := raw
		shot.ID = clipRunes(shot.ID, 64)
		if !validRecordID(shot.ID) {
			id, err := newRecordID("sh_")
			if err != nil {
				return nil, err
			}
			shot.ID = id
		}
		for {
			if _, exists := seen[shot.ID]; !exists {
				break
			}
			id, err := newRecordID("sh_")
			if err != nil {
				return nil, err
			}
			shot.ID = id
		}
		seen[shot.ID] = struct{}{}
		if _, ok := sceneIDs[shot.SceneID]; !ok {
			return nil, invalidf("第 %d 个镜头绑定了不存在的场景", index+1)
		}
		if _, ok := roleIDs[shot.RoleID]; !ok {
			return nil, invalidf("第 %d 个镜头绑定了不存在的角色", index+1)
		}
		action, ok := CanonicalAction(shot.Pose)
		if !ok {
			return nil, invalidf("第 %d 个镜头使用了动作库之外的动作", index+1)
		}
		shot.Pose = action.ID
		shot.Movement = clipRunes(fallbackText(shot.Movement, actionMovement(action)), maxMovementRunes)
		if _, ok := allowedShotSizes[shot.ShotSize]; !ok {
			return nil, invalidf("第 %d 个镜头的景别不在枚举内", index+1)
		}
		shot.Angle = Angle(clipRunes(string(shot.Angle), maxAngleRunes))
		if shot.Angle == "" {
			return nil, invalidf("第 %d 个镜头缺少拍摄角度", index+1)
		}
		if _, ok := allowedFocalLengths[shot.FocalLength]; !ok {
			return nil, invalidf("第 %d 个镜头的焦段不在枚举内", index+1)
		}
		if shot.Count < 2 || shot.Count > 5 {
			return nil, invalidf("第 %d 个镜头的张数必须在 2 到 5 之间", index+1)
		}
		shot.Emotion = clipRunes(shot.Emotion, 100)
		shot.Action = clipRunes(fallbackText(shot.Action, action.KeyPoints), 300)
		shot.Note = clipRunes(shot.Note, 500)
		if shot.Emotion == "" {
			return nil, invalidf("第 %d 个镜头缺少情绪", index+1)
		}
		shot.ReferenceAssetID = clipRunes(shot.ReferenceAssetID, 80)
		if shot.ReferenceAssetID != "" {
			if !allowReference {
				shot.ReferenceAssetID = ""
			} else if _, exists := assets[shot.ReferenceAssetID]; !exists {
				shot.ReferenceAssetID = ""
			}
		}
		if shot.DoneCount < 0 {
			shot.DoneCount = 0
		}
		if shot.DoneCount > shot.Count {
			shot.DoneCount = shot.Count
		}
		result = append(result, shot)
	}
	return result, nil
}

func applyCollaborativeDoc(current ProjectDoc, incoming ProjectDoc) (ProjectDoc, error) {
	return sanitizeEditableDoc(incoming, current.ID, &current, current.Assets, true)
}

func mergeCollaborativeDoc(
	current ProjectDoc,
	incoming ProjectDoc,
	base *ProjectDoc,
) (ProjectDoc, error) {
	if base == nil {
		return applyCollaborativeDoc(current, incoming)
	}
	cleanIncoming, err := sanitizeEditableDoc(incoming, current.ID, &current, current.Assets, true)
	if err != nil {
		return current, err
	}
	cleanBase, err := sanitizeEditableDoc(*base, current.ID, &current, current.Assets, true)
	if err != nil {
		// A stale/incompatible base snapshot behaves like overwrite once the
		// user explicitly selected merge.
		return applyCollaborativeDoc(current, incoming)
	}

	result := current
	result.Title = mergeString(cleanBase.Title, current.Title, cleanIncoming.Title)
	result.Theme = mergeString(cleanBase.Theme, current.Theme, cleanIncoming.Theme)
	result.Season = mergeString(cleanBase.Season, current.Season, cleanIncoming.Season)
	result.Weather = mergeString(cleanBase.Weather, current.Weather, cleanIncoming.Weather)
	result.TimePeriod = mergeString(cleanBase.TimePeriod, current.TimePeriod, cleanIncoming.TimePeriod)
	result.StoryPremise = mergeString(cleanBase.StoryPremise, current.StoryPremise, cleanIncoming.StoryPremise)
	result.Duration = mergeString(cleanBase.Duration, current.Duration, cleanIncoming.Duration)
	result.LightPlan = mergeString(cleanBase.LightPlan, current.LightPlan, cleanIncoming.LightPlan)
	result.Mood = mergeStringSlice(cleanBase.Mood, current.Mood, cleanIncoming.Mood)
	result.ColorPalette = mergeStringSlice(cleanBase.ColorPalette, current.ColorPalette, cleanIncoming.ColorPalette)
	result.Roles = mergeRoleLists(cleanBase.Roles, current.Roles, cleanIncoming.Roles)
	result.Scenes = mergeSceneLists(cleanBase.Scenes, current.Scenes, cleanIncoming.Scenes)

	mergedShots := mergeShotLists(cleanBase.Shots, current.Shots, cleanIncoming.Shots)
	if len(result.Roles) == 0 || len(result.Scenes) == 0 {
		return applyCollaborativeDoc(current, incoming)
	}
	roleIDs := make(map[string]struct{}, len(result.Roles))
	for _, role := range result.Roles {
		roleIDs[role.ID] = struct{}{}
	}
	sceneIDs := make(map[string]struct{}, len(result.Scenes))
	for _, scene := range result.Scenes {
		sceneIDs[scene.ID] = struct{}{}
	}
	fallbackRoleID := result.Roles[0].ID
	fallbackSceneID := result.Scenes[0].ID
	for index := range mergedShots {
		if _, exists := roleIDs[mergedShots[index].RoleID]; !exists {
			mergedShots[index].RoleID = fallbackRoleID
		}
		if _, exists := sceneIDs[mergedShots[index].SceneID]; !exists {
			mergedShots[index].SceneID = fallbackSceneID
		}
	}
	cleanShots, err := sanitizeShots(mergedShots, result.Roles, result.Scenes, current.Assets, true)
	if err != nil {
		return current, err
	}
	result.Shots = cleanShots
	result.Assets = cloneAssets(current.Assets)
	result.Share = Share{}
	syncSceneShotIDs(&result)
	return result, nil
}

func mergeShotLists(baseShots, currentShots, incomingShots []Shot) []Shot {
	baseByID := make(map[string]Shot, len(baseShots))
	for _, shot := range baseShots {
		baseByID[shot.ID] = shot
	}
	inByID := make(map[string]Shot, len(incomingShots))
	inOrder := make([]string, 0, len(incomingShots))
	for _, shot := range incomingShots {
		inByID[shot.ID] = shot
		inOrder = append(inOrder, shot.ID)
	}
	currentByID := make(map[string]Shot, len(currentShots))
	for _, shot := range currentShots {
		currentByID[shot.ID] = shot
	}
	merged := make([]Shot, 0, len(incomingShots)+len(currentShots))
	used := make(map[string]struct{}, len(incomingShots)+len(currentShots))

	// Follow the editor's current order first.
	for _, id := range inOrder {
		inShot := inByID[id]
		baseShot, wasBase := baseByID[id]
		currentShot, stillCurrent := currentByID[id]
		if !wasBase {
			if !stillCurrent || shotsEqual(currentShot, inShot) {
				merged = append(merged, inShot)
				used[id] = struct{}{}
			}
			continue
		}
		if !stillCurrent {
			merged = append(merged, inShot)
			used[id] = struct{}{}
			continue
		}
		merged = append(merged, threeWayShotMerge(baseShot, currentShot, inShot))
		used[id] = struct{}{}
	}

	// Preserve shots added by the other collaborator.
	for _, shot := range currentShots {
		if _, exists := used[shot.ID]; exists {
			continue
		}
		if baseShot, inBase := baseByID[shot.ID]; inBase && shotsEqual(shot, baseShot) {
			// Deleted by the editor and unchanged on the server.
			continue
		}
		merged = append(merged, shot)
		used[shot.ID] = struct{}{}
	}
	return merged
}

func mergeRoleLists(baseRoles, currentRoles, incomingRoles []Role) []Role {
	baseByID := make(map[string]Role, len(baseRoles))
	for _, role := range baseRoles {
		baseByID[role.ID] = role
	}
	currentByID := make(map[string]Role, len(currentRoles))
	for _, role := range currentRoles {
		currentByID[role.ID] = role
	}
	incomingByID := make(map[string]Role, len(incomingRoles))
	order := make([]string, 0, len(incomingRoles)+len(currentRoles))
	seenOrder := make(map[string]struct{}, len(incomingRoles)+len(currentRoles))
	for _, role := range incomingRoles {
		incomingByID[role.ID] = role
		order = append(order, role.ID)
		seenOrder[role.ID] = struct{}{}
	}
	for _, role := range currentRoles {
		if _, exists := seenOrder[role.ID]; !exists {
			order = append(order, role.ID)
			seenOrder[role.ID] = struct{}{}
		}
	}
	result := make([]Role, 0, len(order))
	for _, id := range order {
		baseRole, inBase := baseByID[id]
		currentRole, inCurrent := currentByID[id]
		incomingRole, inIncoming := incomingByID[id]
		switch {
		case inIncoming && inBase && inCurrent:
			result = append(result, threeWayRoleMerge(baseRole, currentRole, incomingRole))
		case inIncoming && inBase && !inCurrent:
			if !rolesEqual(incomingRole, baseRole) {
				result = append(result, incomingRole)
			}
		case !inIncoming && inBase && inCurrent:
			if !rolesEqual(currentRole, baseRole) {
				result = append(result, currentRole)
			}
		case inIncoming && !inBase:
			result = append(result, incomingRole)
		case !inIncoming && !inBase && inCurrent:
			result = append(result, currentRole)
		}
	}
	return result
}

func threeWayRoleMerge(base, current, incoming Role) Role {
	return Role{
		ID:           base.ID,
		Name:         mergeString(base.Name, current.Name, incoming.Name),
		Gender:       mergeString(base.Gender, current.Gender, incoming.Gender),
		Identity:     mergeString(base.Identity, current.Identity, incoming.Identity),
		Arc:          mergeString(base.Arc, current.Arc, incoming.Arc),
		Wardrobe:     mergeStringSlice(base.Wardrobe, current.Wardrobe, incoming.Wardrobe),
		Props:        mergeStringSlice(base.Props, current.Props, incoming.Props),
		EmotionBeats: mergeStringSlice(base.EmotionBeats, current.EmotionBeats, incoming.EmotionBeats),
	}
}

func rolesEqual(a, b Role) bool {
	return a.ID == b.ID &&
		a.Name == b.Name &&
		a.Gender == b.Gender &&
		a.Identity == b.Identity &&
		a.Arc == b.Arc &&
		stringSlicesEqual(a.Wardrobe, b.Wardrobe) &&
		stringSlicesEqual(a.Props, b.Props) &&
		stringSlicesEqual(a.EmotionBeats, b.EmotionBeats)
}

func mergeSceneLists(baseScenes, currentScenes, incomingScenes []Scene) []Scene {
	baseByID := make(map[string]Scene, len(baseScenes))
	for _, scene := range baseScenes {
		baseByID[scene.ID] = scene
	}
	currentByID := make(map[string]Scene, len(currentScenes))
	for _, scene := range currentScenes {
		currentByID[scene.ID] = scene
	}
	incomingByID := make(map[string]Scene, len(incomingScenes))
	order := make([]string, 0, len(incomingScenes)+len(currentScenes))
	seenOrder := make(map[string]struct{}, len(incomingScenes)+len(currentScenes))
	for _, scene := range incomingScenes {
		incomingByID[scene.ID] = scene
		order = append(order, scene.ID)
		seenOrder[scene.ID] = struct{}{}
	}
	for _, scene := range currentScenes {
		if _, exists := seenOrder[scene.ID]; !exists {
			order = append(order, scene.ID)
			seenOrder[scene.ID] = struct{}{}
		}
	}
	result := make([]Scene, 0, len(order))
	for _, id := range order {
		baseScene, inBase := baseByID[id]
		currentScene, inCurrent := currentByID[id]
		incomingScene, inIncoming := incomingByID[id]
		switch {
		case inIncoming && inBase && inCurrent:
			result = append(result, threeWaySceneMerge(baseScene, currentScene, incomingScene))
		case inIncoming && inBase && !inCurrent:
			if !scenesEqual(incomingScene, baseScene) {
				result = append(result, incomingScene)
			}
		case !inIncoming && inBase && inCurrent:
			if !scenesEqual(currentScene, baseScene) {
				result = append(result, currentScene)
			}
		case inIncoming && !inBase:
			result = append(result, incomingScene)
		case !inIncoming && !inBase && inCurrent:
			result = append(result, currentScene)
		}
	}
	return result
}

func threeWaySceneMerge(base, current, incoming Scene) Scene {
	return Scene{
		ID:        base.ID,
		Name:      mergeString(base.Name, current.Name, incoming.Name),
		Location:  mergeString(base.Location, current.Location, incoming.Location),
		Time:      mergeString(base.Time, current.Time, incoming.Time),
		Weather:   mergeString(base.Weather, current.Weather, incoming.Weather),
		Light:     mergeString(base.Light, current.Light, incoming.Light),
		StoryBeat: mergeString(base.StoryBeat, current.StoryBeat, incoming.StoryBeat),
		ShotIDs:   []string{},
	}
}

func scenesEqual(a, b Scene) bool {
	return a.ID == b.ID &&
		a.Name == b.Name &&
		a.Location == b.Location &&
		a.Time == b.Time &&
		a.Weather == b.Weather &&
		a.Light == b.Light &&
		a.StoryBeat == b.StoryBeat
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
	for index := range a {
		if a[index] != b[index] {
			return false
		}
	}
	return true
}

func threeWayShotMerge(base, current, incoming Shot) Shot {
	merged := base
	// Metadata fields allow field-level merge. Scene movement follows incoming
	// when changed, otherwise keeps a concurrent server change.
	if incoming.SceneID != base.SceneID {
		merged.SceneID = incoming.SceneID
	} else {
		merged.SceneID = current.SceneID
	}
	if incoming.RoleID != base.RoleID {
		merged.RoleID = incoming.RoleID
	} else {
		merged.RoleID = current.RoleID
	}
	merged.Emotion = mergeString(base.Emotion, current.Emotion, incoming.Emotion)
	merged.ShotSize = ShotSize(mergeString(string(base.ShotSize), string(current.ShotSize), string(incoming.ShotSize)))
	merged.Angle = Angle(mergeString(string(base.Angle), string(current.Angle), string(incoming.Angle)))
	if incoming.FocalLength != base.FocalLength {
		merged.FocalLength = incoming.FocalLength
	} else {
		merged.FocalLength = current.FocalLength
	}
	merged.Pose = mergeString(base.Pose, current.Pose, incoming.Pose)
	merged.Movement = mergeString(base.Movement, current.Movement, incoming.Movement)
	merged.Action = mergeString(base.Action, current.Action, incoming.Action)
	if incoming.Count != base.Count {
		merged.Count = incoming.Count
	} else {
		merged.Count = current.Count
	}
	merged.Note = mergeString(base.Note, current.Note, incoming.Note)
	merged.ReferenceAssetID = mergeString(base.ReferenceAssetID, current.ReferenceAssetID, incoming.ReferenceAssetID)
	// Shooting progress is monotonic during a merge so neither collaborator
	// loses checked photos.
	merged.DoneCount = maxInt(current.DoneCount, incoming.DoneCount)
	if merged.DoneCount > merged.Count {
		merged.DoneCount = merged.Count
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

func shotsEqual(a, b Shot) bool {
	return a.ID == b.ID &&
		a.SceneID == b.SceneID &&
		a.RoleID == b.RoleID &&
		a.Emotion == b.Emotion &&
		a.ShotSize == b.ShotSize &&
		a.Angle == b.Angle &&
		a.FocalLength == b.FocalLength &&
		a.Pose == b.Pose &&
		a.Movement == b.Movement &&
		a.Action == b.Action &&
		a.Count == b.Count &&
		a.Note == b.Note &&
		a.ReferenceAssetID == b.ReferenceAssetID &&
		a.DoneCount == b.DoneCount &&
		a.Checked == b.Checked
}

func cloneAssets(input map[string]Asset) map[string]Asset {
	result := make(map[string]Asset, len(input))
	for key, value := range input {
		result[key] = value
	}
	return result
}

func redactForRead(doc ProjectDoc, allowOriginal bool) ProjectDoc {
	result := doc
	result.Share = Share{}
	result.Assets = make(map[string]Asset, len(doc.Assets))
	for id, asset := range doc.Assets {
		if !allowOriginal {
			if asset.ThumbURL != "" {
				asset.URL = asset.ThumbURL
			} else {
				asset.URL = ""
			}
		}
		result.Assets[id] = asset
	}
	return result
}

func fallbackText(value, fallback string) string {
	if strings.TrimSpace(value) != "" {
		return strings.TrimSpace(value)
	}
	return strings.TrimSpace(fallback)
}

func maxInt(a, b int) int {
	if a > b {
		return a
	}
	return b
}
