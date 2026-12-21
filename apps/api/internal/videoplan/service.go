package videoplan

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
)

type Service struct {
	db         *gorm.DB
	aiDefaults config.AIConfig
	secret     string
	now        func() time.Time
}

func NewService(db *gorm.DB, aiConfig config.AIConfig, secret string) *Service {
	return &Service{db: db, aiDefaults: aiConfig, secret: secret, now: time.Now}
}

func normalizeGenerateRequest(req GenerateRequest) (GenerateRequest, error) {
	req.Topic = clipRunes(req.Topic, 100)
	if len([]rune(req.Topic)) < 2 {
		return req, invalidf("请输入至少 2 个字的视频主题")
	}
	req.VideoType = clipRunes(fallbackText(req.VideoType, "剧情短片"), 40)
	if req.DurationSec == 0 {
		req.DurationSec = 60
	}
	if req.DurationSec < 15 || req.DurationSec > 300 {
		return req, invalidf("视频总时长必须在 15 到 300 秒之间")
	}
	req.AspectRatio = strings.TrimSpace(req.AspectRatio)
	if req.AspectRatio == "" {
		req.AspectRatio = "9:16"
	}
	if !allowedAspectRatios[AspectRatio(req.AspectRatio)] {
		return req, invalidf("画幅仅支持 9:16、16:9、1:1、4:5")
	}
	if req.PeopleCount == 0 {
		req.PeopleCount = 1
	}
	if req.PeopleCount < 1 || req.PeopleCount > 6 {
		return req, invalidf("人数必须在 1 到 6 之间")
	}
	req.Season = seasonForDate(time.Now())
	req.Weather = clipRunes(fallbackText(req.Weather, defaultWeather), 80)
	req.TimePeriod = clipRunes(fallbackText(req.TimePeriod, defaultTimePeriod), 80)
	req.PeopleCount, req.Characters = normalizeCharacters(req.Characters, req.PeopleCount)
	req.ScenePreference = clipRunes(req.ScenePreference, 400)
	req.Mood = clipRunes(req.Mood, 240)
	req.Theme = clipRunes(fallbackText(req.Theme, "电影感纪实"), 120)
	req.Wardrobe = clipRunes(req.Wardrobe, 400)
	req.Props = clipRunes(req.Props, 400)
	req.DialogueStyle = clipRunes(fallbackText(req.DialogueStyle, "自然口语、短句、贴合人物"), 240)
	return req, nil
}

func (s *Service) Generate(ctx context.Context, userID int, rawReq GenerateRequest) (*GenerateResponse, error) {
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
	projectID, err := newRecordID("vp_")
	if err != nil {
		return nil, err
	}
	response := &GenerateResponse{Mode: ModeTemplate}
	runtime, settingsErr := ai.NewSettingsService(s.db, s.aiDefaults, s.secret).Runtime(ctx)
	if settingsErr != nil {
		slog.Warn("读取视频 AI 运行配置失败，将使用本地模板", "err", settingsErr)
	}
	runtimeConfig := s.aiDefaults
	if runtime != nil {
		runtimeConfig = runtime.Config
	}
	client := ai.NewDeepSeekClient(runtimeConfig)
	doc, usage, fallback, warning, attempted := s.generateWithAI(ctx, client, req, projectID, quota, runtime)
	modelName := ""
	generationMode := "fallback"
	if attempted {
		modelName = client.Model()
		generationMode = ModeAI
	}
	if doc == nil || fallback {
		if doc == nil {
			doc = buildTemplateProjectPtr(req, projectID)
		}
		response.Fallback = true
		response.Warning = warning
		if response.Warning == "" {
			response.Warning = "AI 服务未就绪，已使用本地视频分镜模板生成"
		}
	} else {
		response.Mode = ModeAI
	}
	if err := validateGenerated(doc); err != nil {
		slog.Warn("视频策划生成结果未通过 schema 校验，降级模板", "err", err)
		doc = buildTemplateProjectPtr(req, projectID)
		response.Mode = ModeTemplate
		response.Fallback = true
		response.Warning = "生成结果未通过结构校验，已自动降级为本地模板"
	}
	doc.ID = projectID
	applyRequestConditions(doc, req)
	doc.VideoType = fallbackText(doc.VideoType, req.VideoType)
	doc.Theme = fallbackText(doc.Theme, req.Theme)
	doc.AspectRatio = AspectRatio(req.AspectRatio)
	doc.TotalDurationSec = req.DurationSec
	doc.Share = Share{}
	doc.Assets = map[string]Asset{}
	docJSON, err := json.Marshal(doc)
	if err != nil {
		return nil, fmt.Errorf("保存视频策划结构失败: %w", err)
	}
	now := s.now().Format(timeLayout)
	row := &ProjectRow{
		ProjectID: projectID, UserID: userID, Title: doc.Title, Topic: req.Topic,
		VideoType: doc.VideoType, Mode: response.Mode, DocJSON: string(docJSON),
		Revision: 1, LastEditedBy: "owner", CreatedAt: now, UpdatedAt: now,
	}
	if err := s.db.WithContext(ctx).Create(row).Error; err != nil {
		return nil, fmt.Errorf("保存视频策划失败: %w", err)
	}
	if attempted {
		s.recordGeneration(ctx, userID, projectID, req.Topic, generationMode, modelName, fallback)
	}
	response.Project = *doc
	response.Usage = Usage{
		PromptTokens: usage.PromptTokens, CompletionTokens: usage.CompletionTokens, Model: modelName,
	}
	response.Revision = 1
	response.UpdatedAt = now
	if updated, quotaErr := s.entitlements(ctx, userID); quotaErr == nil {
		response.Quota = *updated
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
) (doc *ProjectDoc, usage ai.Usage, fallback bool, warning string, attempted bool) {
	if !client.Enabled() {
		return buildTemplateProjectPtr(req, projectID), ai.Usage{}, true, "AI 服务尚未配置，已使用本地视频模板生成", false
	}
	if quota.RemainingAI == 0 {
		warning := "本月免费 AI 生成次数已用完，已使用本地视频模板；开通会员后可提升 AI 生成次数"
		if quota.Member {
			warning = "本月会员 AI 生成次数已用完，已使用本地视频模板；可联系管理员调整会员额度"
		}
		return buildTemplateProjectPtr(req, projectID), ai.Usage{}, true, warning, false
	}
	attempted = true
	stageOneSystem := ai.DefaultVideoPlanStageOnePrompt
	stageTwoSystem := ai.DefaultVideoPlanStageTwoPrompt
	if runtime != nil {
		stageOneSystem = runtime.VideoPlanStageOnePrompt
		stageTwoSystem = runtime.VideoPlanStageTwoPrompt
	}
	var skeleton videoSkeleton
	var lastErr error
	skeletonOK := false
	for attempt := 0; attempt < 2; attempt++ {
		prompt := buildVideoStageOnePrompt(req)
		if attempt > 0 {
			prompt += "\n\n上一次输出未通过结构校验，请严格按 JSON schema 重新输出，只返回一个 JSON 对象。"
		}
		raw, callUsage, callErr := client.ChatJSON(ctx, stageOneSystem, prompt, 4096)
		usage.PromptTokens += callUsage.PromptTokens
		usage.CompletionTokens += callUsage.CompletionTokens
		if callErr != nil {
			lastErr = callErr
			continue
		}
		var parsed videoSkeleton
		if decodeErr := decodeStrictJSON(raw, &parsed); decodeErr != nil {
			lastErr = decodeErr
			continue
		}
		if validateErr := validateVideoSkeleton(&parsed, req); validateErr != nil {
			lastErr = validateErr
			continue
		}
		applyVideoSkeletonConditions(&parsed, req)
		skeleton = parsed
		skeletonOK = true
		break
	}
	if !skeletonOK {
		slog.Warn("AI 视频故事骨架失败，降级模板", "err", lastErr)
		return buildTemplateProjectPtr(req, projectID), usage, true, "AI 视频故事骨架生成失败，已降级为本地模板", true
	}
	docValue := skeletonToDoc(skeleton, projectID)
	applyRequestConditions(&docValue, req)
	stageTwoPrompt, promptErr := buildVideoStageTwoPrompt(skeleton, req)
	if promptErr != nil {
		docValue.Shots = buildTemplateShots(skeleton, req)
		return &docValue, usage, true, "镜头提示词构建失败，已用本地模板补齐镜头", true
	}
	shotsOK := false
	for attempt := 0; attempt < 2; attempt++ {
		prompt := stageTwoPrompt
		if attempt > 0 {
			prompt += "\n\n上一次输出未通过校验。请检查 sceneId、roleIds、primaryRoleId、坐标、朝向、台词角色、时长、枚举和必填字段。"
		}
		raw, callUsage, callErr := client.ChatJSON(ctx, stageTwoSystem, prompt, 9000)
		usage.PromptTokens += callUsage.PromptTokens
		usage.CompletionTokens += callUsage.CompletionTokens
		if callErr != nil {
			lastErr = callErr
			continue
		}
		var batch stageTwoBatch
		if decodeErr := decodeStrictJSON(raw, &batch); decodeErr != nil {
			lastErr = decodeErr
			continue
		}
		shots := convertStageTwoShots(batch.Shots)
		normalizeShotDurations(shots, req.DurationSec)
		applySceneDurationsFromShots(docValue.Scenes, shots)
		candidate := docValue
		candidate.Shots = shots
		candidate.Assets = map[string]Asset{}
		candidate.Share = Share{}
		if validateErr := validateGenerated(&candidate); validateErr != nil {
			lastErr = validateErr
			continue
		}
		docValue = candidate
		shotsOK = true
		break
	}
	if !shotsOK {
		slog.Warn("AI 视频镜头拆解失败，降级模板镜头", "err", lastErr)
		docValue.Shots = buildTemplateShots(skeleton, req)
		return &docValue, usage, true, "AI 镜头拆解未通过校验，已使用本地模板补齐镜头", true
	}
	return &docValue, usage, false, "", true
}

func validateVideoSkeleton(s *videoSkeleton, req GenerateRequest) error {
	s.Title = clipRunes(fallbackText(s.Title, req.Topic+" · 视频拍摄策划"), 120)
	s.VideoType = clipRunes(fallbackText(s.VideoType, req.VideoType), 40)
	s.Theme = clipRunes(fallbackText(s.Theme, req.Theme), 120)
	s.StoryPremise = clipRunes(s.StoryPremise, 1400)
	s.TotalDurationSec = req.DurationSec
	s.AspectRatio = AspectRatio(req.AspectRatio)
	s.LightingPlan = clipRunes(fallbackText(s.LightingPlan, "保持人物与背景分离，肤色自然。"), 1400)
	s.SoundPlan = clipRunes(fallbackText(s.SoundPlan, "对白清晰，环境声铺底，结尾留白。"), 1400)
	s.EditingPlan = clipRunes(fallbackText(s.EditingPlan, "开场快速建立人物与悬念，中段随情绪递进缩短镜头，对话保留呼吸；场景间用动作或声音顺切转场，结尾动作完成后留 1-2 秒余韵再切黑。"), 1800)
	s.Mood = normalizeStrings(s.Mood, 10, 32)
	s.ColorPalette = normalizeStrings(s.ColorPalette, 8, 24)
	if len(s.Mood) == 0 {
		s.Mood = []string{"克制", "期待", "余韵"}
	}
	if len(s.ColorPalette) == 0 {
		s.ColorPalette = []string{"#D9CBB4", "#728184", "#D26945", "#1B2228"}
	}
	if s.StoryPremise == "" {
		return invalidf("故事骨架缺少故事梗概")
	}
	if len(s.Roles) < 1 || len(s.Roles) > 6 {
		return invalidf("角色数量必须在 1 到 6 之间")
	}
	if len(s.Scenes) < 1 || len(s.Scenes) > 8 {
		return invalidf("场景数量必须在 1 到 8 之间")
	}
	roleIDs := map[string]bool{}
	for i := range s.Roles {
		if err := validateRole(&s.Roles[i]); err != nil {
			return err
		}
		if roleIDs[s.Roles[i].ID] {
			return invalidf("角色 id 重复")
		}
		roleIDs[s.Roles[i].ID] = true
		if len(s.Roles[i].EmotionBeats) == 0 {
			s.Roles[i].EmotionBeats = []string{"平静", "期待", "行动", "余韵"}
		}
		if s.Roles[i].VoiceTone == "" {
			s.Roles[i].VoiceTone = "自然口语，停顿可信"
		}
	}
	sceneIDs := map[string]bool{}
	weights := make([]float64, len(s.Scenes))
	for i := range s.Scenes {
		item := &s.Scenes[i]
		item.ID = clipRunes(item.ID, 64)
		if !validRecordID(item.ID) {
			return invalidf("场景 id 不合法")
		}
		if sceneIDs[item.ID] {
			return invalidf("场景 id 重复")
		}
		sceneIDs[item.ID] = true
		item.Name = clipRunes(item.Name, 80)
		item.Location = clipRunes(fallbackText(item.Location, "根据主题选择地点"), 140)
		item.Time = clipRunes(fallbackText(item.Time, "待定"), 80)
		item.Weather = clipRunes(fallbackText(item.Weather, "自然光"), 80)
		item.IntExt = clipRunes(fallbackText(item.IntExt, "外景"), 20)
		item.Atmosphere = clipRunes(item.Atmosphere, 200)
		item.StoryBeat = clipRunes(item.StoryBeat, 600)
		item.ActionSummary = clipRunes(item.ActionSummary, 600)
		if item.Name == "" || item.StoryBeat == "" || item.ActionSummary == "" {
			return invalidf("场景字段不完整")
		}
		if item.DurationSec < 1 {
			item.DurationSec = 1
		}
		weights[i] = float64(item.DurationSec)
	}
	sceneDurations := splitDuration(req.DurationSec, len(s.Scenes), weights)
	for i := range s.Scenes {
		s.Scenes[i].DurationSec = sceneDurations[i]
	}
	return nil
}

func convertStageTwoShots(input []stageTwoShot) []Shot {
	result := make([]Shot, 0, len(input))
	dialogueCounter := 1
	for index, item := range input {
		if strings.TrimSpace(item.ID) == "" {
			item.ID = fmt.Sprintf("vsh_%03d", index+1)
		}
		dialogue := make([]DialogueLine, 0, len(item.Dialogue))
		for _, line := range item.Dialogue {
			if strings.TrimSpace(line.ID) == "" {
				line.ID = fmt.Sprintf("dlg_%03d", dialogueCounter)
			}
			dialogueCounter++
			dialogue = append(dialogue, line)
		}
		result = append(result, Shot{
			ID: item.ID, SceneID: item.SceneID, Title: item.Title,
			RoleIDs: item.RoleIDs, PrimaryRoleID: item.PrimaryRoleID,
			DurationSec: item.DurationSec, ShotSize: item.ShotSize,
			CameraAngle: item.CameraAngle, CameraMovement: item.CameraMovement,
			FocalLength: item.FocalLength, CameraPosition: item.CameraPosition,
			Blocking: item.Blocking, Action: item.Action,
			Expression: item.Expression, ExpressionCue: item.ExpressionCue,
			Dialogue: dialogue, Sound: item.Sound, Lighting: item.Lighting,
			Note: item.Note, PlannedTakes: item.PlannedTakes,
			CompletedTakes: 0, Checked: false,
		})
	}
	return result
}

func normalizeShotDurations(shots []Shot, target int) {
	if len(shots) == 0 || len(shots) > target {
		return
	}
	weights := make([]float64, len(shots))
	sum := 0.0
	for i, shot := range shots {
		weight := float64(shot.DurationSec)
		if weight <= 0 {
			weight = 1
		}
		weights[i] = weight
		sum += weight
	}
	if sum <= 0 {
		return
	}
	durations := make([]int, len(shots))
	remaining := target
	remainingWeight := sum
	for i := range shots {
		if i == len(shots)-1 {
			durations[i] = remaining
			break
		}
		value := int(float64(remaining) * weights[i] / remainingWeight)
		if value < 1 {
			value = 1
		}
		left := len(shots) - i - 1
		if value > remaining-left {
			value = remaining - left
		}
		if value > 60 {
			value = 60
		}
		durations[i] = value
		remaining -= value
		remainingWeight -= weights[i]
	}
	for i := range shots {
		shots[i].DurationSec = durations[i]
	}
}

func applySceneDurationsFromShots(scenes []Scene, shots []Shot) {
	totals := map[string]int{}
	for _, shot := range shots {
		totals[shot.SceneID] += shot.DurationSec
	}
	for i := range scenes {
		if total := totals[scenes[i].ID]; total > 0 {
			scenes[i].DurationSec = total
		}
	}
}

func (s *Service) recordGeneration(ctx context.Context, userID int, projectID, topic, mode, model string, fallback bool) {
	id, err := newRecordID("vg_")
	if err != nil {
		return
	}
	_ = s.db.WithContext(ctx).Create(&GenerationRow{
		GenerationID: id, UserID: userID, ProjectID: projectID, Topic: topic,
		Mode: mode, Model: model, Fallback: fallback, CreatedAt: s.now().Format(timeLayout),
	}).Error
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
		FreeMonthlyAILimit:   settings.VideoPlanFreeMonthlyAIQuota,
		MemberMonthlyAILimit: settings.VideoPlanMemberMonthlyAIQuota,
		FreeProjectLimit:     settings.VideoPlanFreeProjectLimit,
		MemberProjectLimit:   settings.VideoPlanMemberProjectLimit,
	}
	if status.SuperAdmin {
		result.Member = true
		result.MonthlyAILimit = -1
		result.RemainingAI = -1
		result.ProjectLimit = -1
	} else if status.Active {
		result.Member = true
		result.MonthlyAILimit = settings.VideoPlanMemberMonthlyAIQuota
		result.ProjectLimit = settings.VideoPlanMemberProjectLimit
	} else {
		result.MonthlyAILimit = settings.VideoPlanFreeMonthlyAIQuota
		result.ProjectLimit = settings.VideoPlanFreeProjectLimit
	}
	var projectsUsed int64
	if err := s.db.WithContext(ctx).Model(&ProjectRow{}).Where("user_id = ?", userID).Count(&projectsUsed).Error; err != nil {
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
	return string(encoded), err
}
