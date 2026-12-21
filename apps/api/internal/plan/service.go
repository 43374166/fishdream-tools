package plan

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"strings"
	"time"

	"gorm.io/gorm"

	"FishDreamGo/internal/ai"
	"FishDreamGo/internal/membership"
	"FishDreamGo/internal/platform/config"
	"FishDreamGo/internal/platform/storage"
)

type Service struct {
	db           *gorm.DB
	uploader     storage.Uploader
	uploadConfig config.UploadConfig
	aiDefaults   config.AIConfig
	secret       string
	now          func() time.Time
}

func NewService(
	db *gorm.DB,
	upload config.UploadConfig,
	aiConfig config.AIConfig,
	secret string,
) *Service {
	return &Service{
		db:           db,
		uploader:     storage.New(upload),
		uploadConfig: upload,
		aiDefaults:   aiConfig,
		secret:       secret,
		now:          time.Now,
	}
}

func normalizeGenerateRequest(req GenerateRequest) (GenerateRequest, error) {
	req.Topic = clipRunes(req.Topic, 80)
	if len([]rune(req.Topic)) < 2 {
		return req, invalidf("请输入至少 2 个字的拍摄主题")
	}
	if req.PeopleCount == 0 {
		req.PeopleCount = 1
	}
	if req.PeopleCount < 1 || req.PeopleCount > 6 {
		return req, invalidf("拍摄人数必须在 1 到 6 之间")
	}
	req.Season = seasonForDate(time.Now())
	req.Story = clipRunes(req.Story, 800)
	req.Weather = clipRunes(fallbackText(req.Weather, defaultWeather), 80)
	req.TimePeriod = clipRunes(fallbackText(req.TimePeriod, defaultTimePeriod), 80)
	req.PeopleCount, req.Characters = normalizeCharacters(req.Characters, req.PeopleCount)
	req.Duration = clipRunes(fallbackText(req.Duration, "2 小时"), 50)
	req.ScenePreference = clipRunes(req.ScenePreference, 300)
	req.Mood = clipRunes(req.Mood, 200)
	req.Theme = clipRunes(fallbackText(req.Theme, "电影感纪实"), 120)
	req.Wardrobe = clipRunes(req.Wardrobe, 400)
	req.Props = clipRunes(req.Props, 400)
	req.Actions = normalizeActionPreferences(req.Actions)
	req.Angles = normalizeStringList(req.Angles, 8, maxAngleRunes)
	req.FocalLengths = normalizeFocalPreferences(req.FocalLengths)
	return req, nil
}

func (s *Service) Generate(
	ctx context.Context,
	userID int,
	rawReq GenerateRequest,
) (*GenerateResponse, error) {
	if s.db == nil {
		return nil, errors.New("数据库未初始化")
	}
	req, err := normalizeGenerateRequest(rawReq)
	if err != nil {
		return nil, err
	}
	quota, err := s.entitlements(ctx, userID)
	if err != nil {
		return nil, err
	}
	if quota.ProjectLimit >= 0 && quota.ProjectsUsed >= quota.ProjectLimit {
		return nil, projectLimitError(quota)
	}
	projectID, err := newRecordID("pp_")
	if err != nil {
		return nil, err
	}

	response := &GenerateResponse{
		Mode: ModeTemplate,
	}
	recordGeneration := false
	generationMode := ModeTemplate
	modelName := ""

	runtime, settingsErr := ai.NewSettingsService(s.db, s.aiDefaults, s.secret).Runtime(ctx)
	if settingsErr != nil {
		slog.Warn("读取 AI 运行配置失败，将使用本地模板", "err", settingsErr)
	}
	runtimeConfig := s.aiDefaults
	if runtime != nil {
		runtimeConfig = runtime.Config
	}
	client := ai.NewDeepSeekClient(runtimeConfig)
	doc, usage, fallback, warning, attempted, err := s.generateWithAI(ctx, client, req, projectID, quota, runtime)
	if err != nil {
		return nil, err
	}
	if attempted {
		recordGeneration = true
		modelName = client.Model()
		generationMode = ModeAI
	}
	if doc == nil || fallback {
		if doc == nil {
			doc = buildTemplateProjectPtr(req, projectID)
		}
		response.Fallback = true
		if warning == "" {
			warning = "已使用本地结构化模板生成策划，可在 AI 服务恢复后重新生成"
		}
		generationMode = "fallback"
	} else {
		response.Mode = ModeAI
	}
	if err := validateGenerated(doc); err != nil {
		slog.Warn("生成结果未通过最终 schema 校验，降级为本地模板", "err", err)
		doc = buildTemplateProjectPtr(req, projectID)
		response.Mode = ModeTemplate
		response.Fallback = true
		response.Warning = "生成结果未通过结构校验，已自动降级为本地模板"
		generationMode = "fallback"
	}
	doc.ID = projectID
	applyRequestConditions(doc, req)
	doc.Theme = fallbackText(doc.Theme, req.Theme)
	doc.Duration = fallbackText(doc.Duration, req.Duration)
	doc.Share = Share{}
	doc.Assets = map[string]Asset{}
	if doc.Title == "" {
		doc.Title = fmt.Sprintf("%s · 故事感拍摄策划", req.Topic)
	}
	docJSON, err := json.Marshal(doc)
	if err != nil {
		return nil, fmt.Errorf("保存策划结构失败: %w", err)
	}
	now := s.now().Format(timeLayout)
	row := &ProjectRow{
		ProjectID:        projectID,
		UserID:           userID,
		Title:            doc.Title,
		Topic:            req.Topic,
		Mode:             response.Mode,
		DocJSON:          string(docJSON),
		AssetStorageJSON: "{}",
		Revision:         1,
		LastEditedBy:     "owner",
		CreatedAt:        now,
		UpdatedAt:        now,
	}
	if err := s.db.WithContext(ctx).Create(row).Error; err != nil {
		return nil, fmt.Errorf("保存策划失败: %w", err)
	}
	if recordGeneration {
		s.recordGeneration(ctx, userID, projectID, req.Topic, generationMode, modelName, fallback)
	}
	response.Project = *doc
	response.Warning = warning
	response.Usage = Usage{
		PromptTokens:     usage.PromptTokens,
		CompletionTokens: usage.CompletionTokens,
		Model:            modelName,
	}
	response.Revision = 1
	response.UpdatedAt = now
	if updatedQuota, quotaErr := s.entitlements(ctx, userID); quotaErr == nil {
		response.Quota = *updatedQuota
	} else {
		response.Quota = *quota
	}
	return response, nil
}

func (s *Service) generateWithAI(
	ctx context.Context,
	client *ai.DeepSeekClient,
	req GenerateRequest,
	projectID string,
	quota *Entitlements,
	runtime *ai.EffectiveSettings,
) (
	doc *ProjectDoc,
	totalUsage ai.Usage,
	fallback bool,
	warning string,
	attempted bool,
	err error,
) {
	if !client.Enabled() {
		return buildTemplateProjectPtr(req, projectID), ai.Usage{}, true, "AI 服务尚未配置，已使用本地结构化模板生成", false, nil
	}
	if quota.RemainingAI == 0 {
		warning := "本月免费 AI 生成次数已用完，已使用本地结构化模板生成；开通会员后可提升 AI 生成次数"
		if quota.Member {
			warning = "本月会员 AI 生成次数已用完，已使用本地结构化模板生成；可联系管理员调整会员额度"
		}
		return buildTemplateProjectPtr(req, projectID), ai.Usage{}, true, warning, false, nil
	}
	attempted = true
	stageOneSystem := ai.DefaultPhotoPlanStageOnePrompt
	stageTwoSystemTemplate := ai.DefaultPhotoPlanStageTwoPrompt
	if runtime != nil {
		stageOneSystem = runtime.PhotoPlanStageOnePrompt
		stageTwoSystemTemplate = runtime.PhotoPlanStageTwoPrompt
	}
	var skeleton storySkeleton
	var skeletonOK bool
	var lastErr error
	for attempt := 0; attempt < 2; attempt++ {
		userPrompt := buildStageOneUserPrompt(req)
		if attempt > 0 {
			userPrompt += "\n\n上一次输出未通过格式或字段校验。请重新输出，务必只返回一个合法 JSON 对象并包含全部必填字段。"
		}
		raw, usage, callErr := client.ChatJSON(ctx, stageOneSystem, userPrompt, 4096)
		totalUsage.PromptTokens += usage.PromptTokens
		totalUsage.CompletionTokens += usage.CompletionTokens
		if callErr != nil {
			lastErr = callErr
			if errors.Is(callErr, ai.ErrProviderNotConfigured) {
				break
			}
			continue
		}
		var parsed storySkeleton
		if decodeErr := decodeStrictJSON(raw, &parsed); decodeErr != nil {
			lastErr = decodeErr
			continue
		}
		skeleton = parsed
		if validateErr := validateStageOne(&skeleton); validateErr != nil {
			lastErr = validateErr
			continue
		}
		applySkeletonConditions(&skeleton, req)
		skeletonOK = true
		break
	}
	if !skeletonOK {
		slog.Warn("AI 故事骨架生成失败，降级为本地模板", "err", lastErr)
		return buildTemplateProjectPtr(req, projectID), totalUsage, true, "AI 故事骨架生成失败，已降级为本地模板", true, nil
	}
	docValue := skeletonToDoc(skeleton, projectID)
	applyRequestConditions(&docValue, req)
	docValue.Theme = req.Theme

	stageTwoPrompt, promptErr := buildStageTwoUserPrompt(skeleton, req)
	if promptErr != nil {
		docValue.Shots = buildTemplateShots(skeleton, req)
		return &docValue, totalUsage, true, "镜头提示词构建失败，已用本地模板补齐镜头", true, nil
	}
	stageTwoSystemPrompt := strings.ReplaceAll(
		stageTwoSystemTemplate,
		"{{ACTION_CATALOG}}",
		actionPromptCatalog(),
	)
	// 后台保存的旧版提示词可能仍限制旧角度枚举；这里补充关键规则，
	// 保证用户新增的自定义动作、自定义角度和基础动作偏好始终生效。
	stageTwoSystemPrompt += `

用户偏好补充规则（必须遵守）：
1. 必须优先采纳用户填写在 requestedActions / requestedAngles 中的动作与拍摄角度偏好，每个选中项至少出现在一个镜头中。
2. angle 不限于固定枚举，可以直接使用用户填写的自定义拍摄角度。
3. 自定义动作使用 pose=custom_action，并将自定义动作文本写入 movement；基础动作使用对应动作库 id，并在 movement 写入：站、蹲、坐、躺、趴、走、跑、跳。`
	stageTwoSystemPrompt += `
4. 如果 requestedFocalLengths 非空，所有镜头的 focalLength 必须从 requestedFocalLengths 中选择，不得生成用户没有的焦段；为空时才可使用常用焦段 24、35、50、85、135。`
	var shotsOK bool
	for attempt := 0; attempt < 2; attempt++ {
		userPrompt := stageTwoPrompt
		if attempt > 0 {
			userPrompt += "\n\n上一次输出未通过校验。请检查 sceneId、roleId、pose、景别、角度、焦段、count 和字段完整性，只返回合法 JSON 对象。"
		}
		raw, usage, callErr := client.ChatJSON(ctx, stageTwoSystemPrompt, userPrompt, 8192)
		totalUsage.PromptTokens += usage.PromptTokens
		totalUsage.CompletionTokens += usage.CompletionTokens
		if callErr != nil {
			lastErr = callErr
			continue
		}
		var batch stageTwoBatch
		if decodeErr := decodeStrictJSON(raw, &batch); decodeErr != nil {
			lastErr = decodeErr
			continue
		}
		shots := make([]Shot, 0, len(batch.Shots))
		for _, item := range batch.Shots {
			shots = append(shots, Shot{
				ID:          item.ID,
				SceneID:     item.SceneID,
				RoleID:      item.RoleID,
				Emotion:     item.Emotion,
				ShotSize:    item.ShotSize,
				Angle:       item.Angle,
				FocalLength: item.FocalLength,
				Pose:        item.Pose,
				Movement:    item.Movement,
				Action:      item.Action,
				Count:       item.Count,
				Note:        item.Note,
			})
		}
		for index := range shots {
			shots[index].FocalLength = constrainFocalLength(
				shots[index].FocalLength,
				req.FocalLengths,
			)
		}
		candidate := docValue
		candidate.Shots = shots
		if validateErr := validateGenerated(&candidate); validateErr != nil {
			lastErr = validateErr
			continue
		}
		shotsOK = true
		docValue = candidate
		break
	}
	if !shotsOK {
		slog.Warn("AI 镜头拆解失败，使用本地镜头模板补齐", "err", lastErr)
		docValue.Shots = buildTemplateShots(skeleton, req)
		return &docValue, totalUsage, true, "AI 镜头拆解未通过校验，已用本地模板补齐镜头", true, nil
	}
	return &docValue, totalUsage, false, "", true, nil
}

func validateStageOne(skeleton *storySkeleton) error {
	skeleton.Title = clipRunes(skeleton.Title, 120)
	skeleton.StoryPremise = clipRunes(skeleton.StoryPremise, 1200)
	skeleton.Duration = clipRunes(skeleton.Duration, 60)
	skeleton.LightPlan = clipRunes(skeleton.LightPlan, 1200)
	skeleton.Mood = normalizeStringList(skeleton.Mood, 10, 32)
	skeleton.ColorPalette = normalizeStringList(skeleton.ColorPalette, 8, 24)
	if skeleton.Title == "" || skeleton.StoryPremise == "" || skeleton.LightPlan == "" {
		return invalidf("故事骨架缺少标题、故事梗概或光线计划")
	}
	if len(skeleton.Roles) == 0 || len(skeleton.Roles) > 6 {
		return invalidf("故事骨架的角色数量必须在 1 到 6 之间")
	}
	if len(skeleton.Scenes) == 0 || len(skeleton.Scenes) > 4 {
		return invalidf("故事骨架的场景数量必须在 1 到 4 之间")
	}
	roleIDs := make(map[string]struct{}, len(skeleton.Roles))
	for index := range skeleton.Roles {
		role := &skeleton.Roles[index]
		role.ID = clipRunes(role.ID, 64)
		if !validRecordID(role.ID) {
			return invalidf("第 %d 个角色 id 不合法", index+1)
		}
		if _, exists := roleIDs[role.ID]; exists {
			return invalidf("角色 id 重复: %s", role.ID)
		}
		roleIDs[role.ID] = struct{}{}
		role.Name = clipRunes(role.Name, 60)
		role.Identity = clipRunes(role.Identity, 160)
		role.Arc = clipRunes(role.Arc, 400)
		role.Wardrobe = normalizeStringList(role.Wardrobe, 8, 80)
		role.Props = normalizeStringList(role.Props, 8, 80)
		role.EmotionBeats = normalizeStringList(role.EmotionBeats, 8, 80)
		if role.Name == "" || role.Identity == "" || len(role.EmotionBeats) == 0 {
			return invalidf("角色「%s」字段不完整", role.ID)
		}
	}
	sceneIDs := make(map[string]struct{}, len(skeleton.Scenes))
	for index := range skeleton.Scenes {
		scene := &skeleton.Scenes[index]
		scene.ID = clipRunes(scene.ID, 64)
		if !validRecordID(scene.ID) {
			return invalidf("第 %d 个场景 id 不合法", index+1)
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
		if scene.Name == "" || scene.Location == "" || scene.Light == "" || scene.StoryBeat == "" {
			return invalidf("场景「%s」字段不完整", scene.ID)
		}
	}
	return nil
}

func (s *Service) recordGeneration(
	ctx context.Context,
	userID int,
	projectID string,
	topic string,
	mode string,
	model string,
	fallback bool,
) {
	generationID, err := newRecordID("pg_")
	if err != nil {
		slog.Warn("创建 AI 生成记录编号失败", "err", err)
		return
	}
	row := &GenerationRow{
		GenerationID: generationID,
		UserID:       userID,
		ProjectID:    projectID,
		Topic:        topic,
		Mode:         mode,
		Model:        model,
		Fallback:     fallback,
		CreatedAt:    s.now().Format(timeLayout),
	}
	if err := s.db.WithContext(ctx).Create(row).Error; err != nil {
		slog.Warn("保存策划生成记录失败", "err", err)
	}
}

func (s *Service) entitlements(ctx context.Context, userID int) (*Entitlements, error) {
	memberSvc := membership.NewService(s.db)
	status, err := memberSvc.Status(ctx, userID)
	if err != nil {
		return nil, fmt.Errorf("读取会员状态失败: %w", err)
	}
	settings, err := memberSvc.Settings(ctx)
	if err != nil {
		return nil, fmt.Errorf("读取会员额度配置失败: %w", err)
	}
	result := &Entitlements{
		Member:               status.Active,
		SuperAdmin:           status.SuperAdmin,
		FreeMonthlyAILimit:   settings.PlanFreeMonthlyAIQuota,
		MemberMonthlyAILimit: settings.PlanMemberMonthlyAIQuota,
		FreeProjectLimit:     settings.PlanFreeProjectLimit,
		MemberProjectLimit:   settings.PlanMemberProjectLimit,
	}
	if status.SuperAdmin {
		result.Member = true
		result.MonthlyAILimit = -1
		result.RemainingAI = -1
		result.ProjectLimit = -1
	} else if status.Active {
		result.Member = true
		result.MonthlyAILimit = settings.PlanMemberMonthlyAIQuota
		result.ProjectLimit = settings.PlanMemberProjectLimit
	} else {
		result.MonthlyAILimit = settings.PlanFreeMonthlyAIQuota
		result.ProjectLimit = settings.PlanFreeProjectLimit
	}
	var projectsUsed int64
	if err := s.db.WithContext(ctx).Model(&ProjectRow{}).
		Where("user_id = ?", userID).Count(&projectsUsed).Error; err != nil {
		return nil, err
	}
	result.ProjectsUsed = int(projectsUsed)
	monthStart := time.Date(s.now().Year(), s.now().Month(), 1, 0, 0, 0, 0, s.now().Location()).Format(timeLayout)
	var aiUsed int64
	if err := s.db.WithContext(ctx).Model(&GenerationRow{}).
		Where("user_id = ? AND mode = ? AND created_at >= ?", userID, ModeAI, monthStart).
		Count(&aiUsed).Error; err != nil {
		return nil, err
	}
	result.MonthlyAIUsed = int(aiUsed)
	if result.MonthlyAILimit < 0 {
		result.RemainingAI = -1
	} else {
		remaining := result.MonthlyAILimit - int(aiUsed)
		if remaining < 0 {
			remaining = 0
		}
		result.RemainingAI = remaining
	}
	return result, nil
}

func projectLimitError(quota *Entitlements) error {
	if quota.Member {
		return fmt.Errorf("%w（%d 个），当前会员项目额度已用完，请联系管理员调整", ErrQuotaExceeded, quota.ProjectLimit)
	}
	return fmt.Errorf("%w（%d 个），开通会员后可提升项目数量", ErrQuotaExceeded, quota.ProjectLimit)
}

func (s *Service) loadRowDoc(row *ProjectRow) (ProjectDoc, error) {
	var doc ProjectDoc
	if err := json.Unmarshal([]byte(row.DocJSON), &doc); err != nil {
		return doc, fmt.Errorf("%w: %v", ErrCorruptProjectData, err)
	}
	if doc.Assets == nil {
		doc.Assets = map[string]Asset{}
	}
	doc.ID = row.ProjectID
	doc.Share = Share{}
	return doc, nil
}

func (s *Service) marshalRowDoc(doc ProjectDoc) (string, error) {
	doc.Share = Share{}
	if doc.Assets == nil {
		doc.Assets = map[string]Asset{}
	}
	encoded, err := json.Marshal(doc)
	if err != nil {
		return "", err
	}
	return string(encoded), nil
}

func (s *Service) deleteStoredAsset(ctx context.Context, key string) {
	if strings.TrimSpace(key) == "" || s.uploader == nil {
		return
	}
	if err := s.uploader.Delete(ctx, key); err != nil {
		slog.Warn("删除拍照策划参考图对象失败", "key", key, "err", err)
	}
}
