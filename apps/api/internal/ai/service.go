package ai

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"path/filepath"
	"sort"
	"strings"
	"time"
	"unicode/utf8"

	"gorm.io/gorm"

	"FishDreamGo/internal/file"
	"FishDreamGo/internal/membership"
	"FishDreamGo/internal/platform/config"
)

const analysisDisclaimer = "本结果由人工智能辅助生成，仅用于合同审阅参考，不构成正式法律意见或确定的法律结论。重大交易请由执业律师复核。"

type Service struct {
	db         *gorm.DB
	repo       *Repository
	settings   *SettingsService
	membership *membership.Service
	extractor  *DocumentExtractor
}

func NewService(db *gorm.DB, upload config.UploadConfig, aiConfig config.AIConfig, secret string) *Service {
	return &Service{
		db:         db,
		repo:       NewRepository(db),
		settings:   NewSettingsService(db, aiConfig, secret),
		membership: membership.NewService(db),
		extractor:  NewDocumentExtractor(upload),
	}
}

func (s *Service) Overview(ctx context.Context, userID int) (OverviewResponse, error) {
	overview, err := s.repo.Overview(ctx, userID, 6)
	if err != nil {
		return overview, err
	}
	effective, err := s.settings.Runtime(ctx)
	if err != nil {
		return overview, err
	}
	overview.ProviderReady = effective.Config.Enabled()
	overview.Model = effective.Config.DeepSeekModel
	allowed, err := s.membership.Allowed(ctx, userID, membership.FeatureFullReport)
	if err != nil {
		return overview, err
	}
	if !allowed {
		for index := range overview.RecentTasks {
			overview.RecentTasks[index].ReportMarkdown = ""
		}
	}
	return overview, nil
}

func (s *Service) AnalyzeContract(ctx context.Context, userID int, req ContractAnalyzeRequest) (*ContractAnalyzeResponse, error) {
	var info file.FileInfo
	if err := s.db.WithContext(ctx).
		Where("id = ? AND owner_id = ? AND is_deleted = 0", req.FileID, userID).
		First(&info).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, errors.New("文件不存在或无权访问")
		}
		return nil, err
	}
	data, err := s.extractor.Read(ctx, &info)
	if err != nil {
		return nil, err
	}
	legacyCacheKey := strings.ToLower(strings.TrimSpace(info.FileHash))
	cacheKey := fileContentCacheKey(data)
	cached, hit, err := s.findCachedContract(
		ctx,
		userID,
		cacheKey,
		legacyCacheKey,
		info.ID,
		true,
	)
	if err != nil {
		return nil, err
	}
	if hit {
		return cached, nil
	}

	// 文件读取与文本提取属于本地解析。先完成解析并检查文本级历史结果，
	// 这样重复的扫描件不会先被额度拦截，也不会再进入模型调用。
	if isImageDocument(info) {
		return nil, ErrScannedDocument
	}
	extracted, err := s.extractor.ExtractBytes(&info, data)
	if err != nil {
		return nil, err
	}
	fullText := normalizeText(extracted.Text)
	textCacheKey := contractTextCacheKey(fullText)
	textCached, textHit, err := s.findCachedContract(
		ctx,
		userID,
		textCacheKey,
		"",
		0,
		false,
	)
	if err != nil {
		return nil, err
	}
	if textHit {
		return textCached, nil
	}
	if err := s.membership.RequireAuditQuota(ctx, userID); err != nil {
		return nil, err
	}

	effective, err := s.settings.Runtime(ctx)
	if err != nil {
		return nil, err
	}
	client := NewDeepSeekClient(effective.Config)
	if !client.Enabled() {
		return nil, ErrProviderNotConfigured
	}

	text := fullText
	if utf8.RuneCountInString(text) > effective.Config.MaxInputChars {
		text = truncateRunes(text, effective.Config.MaxInputChars)
	}

	task := &Task{
		UserID:     userID,
		TaskType:   TaskTypeContract,
		Title:      defaultTitle(req.ContractType, info.FileName),
		Status:     TaskStatusProcessing,
		FileID:     info.ID,
		FileName:   info.FileName,
		CacheKey:   cacheKey,
		SourceText: text,
		Model:      client.Model(),
	}
	if err := s.repo.Create(ctx, task); err != nil {
		return nil, fmt.Errorf("创建审查任务失败: %w", err)
	}

	analysis, usage, err := s.analyzeInChunks(
		ctx,
		client,
		effective.ContractSystemPrompt,
		text,
		req,
	)
	if err != nil {
		task.Status = TaskStatusFailed
		task.ErrorMessage = safeUserError(err)
		_ = s.repo.Update(context.Background(), task)
		return nil, err
	}

	analysis.Disclaimer = analysisDisclaimer
	normalizeAnalysis(&analysis)
	resultJSON, _ := json.Marshal(analysis)
	task.Status = TaskStatusSuccess
	task.ResultJSON = string(resultJSON)
	task.ReportMarkdown = buildContractReport(analysis, task.Title)
	task.OverallRisk = analysis.OverallRisk
	task.RiskScore = analysis.Score
	task.PromptTokens = usage.PromptTokens
	task.CompletionTokens = usage.CompletionTokens
	if err := s.repo.Update(ctx, task); err != nil {
		return nil, fmt.Errorf("保存审查结果失败: %w", err)
	}

	response := &ContractAnalyzeResponse{
		Task:           taskListItem(task),
		Analysis:       analysis,
		ExtractedText:  text,
		InputTruncated: utf8.RuneCountInString(extracted.Text) > utf8.RuneCountInString(text),
	}
	if err := s.applyContractReportAccess(ctx, userID, response); err != nil {
		return nil, err
	}
	return response, nil
}

// AnalyzeContractText is used after browser-side OCR for scanned PDFs/images.
// The OCR text never bypasses the same structured analysis and task history.
func (s *Service) AnalyzeContractText(ctx context.Context, userID int, req ContractTextAnalyzeRequest) (*ContractAnalyzeResponse, error) {
	text := normalizeText(req.Text)
	if utf8.RuneCountInString(text) < 20 {
		return nil, errors.New("OCR 识别文字过少，无法审查")
	}
	cacheKey := contractTextCacheKey(text)
	cached, hit, err := s.findCachedContract(
		ctx,
		userID,
		cacheKey,
		"",
		req.FileID,
		false,
	)
	if err != nil {
		return nil, err
	}
	if hit {
		return cached, nil
	}
	if err := s.membership.Require(
		ctx,
		userID,
		membership.FeatureImageAudit,
	); err != nil {
		return nil, err
	}
	if err := s.membership.RequireAuditQuota(ctx, userID); err != nil {
		return nil, err
	}

	effective, err := s.settings.Runtime(ctx)
	if err != nil {
		return nil, err
	}
	client := NewDeepSeekClient(effective.Config)
	if !client.Enabled() {
		return nil, ErrProviderNotConfigured
	}
	originalRunes := utf8.RuneCountInString(text)
	if originalRunes > effective.Config.MaxInputChars {
		text = truncateRunes(text, effective.Config.MaxInputChars)
	}

	title := strings.TrimSpace(req.Title)
	if title == "" {
		title = defaultTitle(req.ContractType, "OCR 识别合同")
	}
	task := &Task{
		UserID:     userID,
		TaskType:   TaskTypeContract,
		Title:      title,
		Status:     TaskStatusProcessing,
		FileID:     req.FileID,
		FileName:   title,
		CacheKey:   cacheKey,
		SourceText: text,
		Model:      client.Model(),
	}
	if err := s.repo.Create(ctx, task); err != nil {
		return nil, fmt.Errorf("创建审查任务失败: %w", err)
	}

	analysis, usage, err := s.analyzeInChunks(
		ctx,
		client,
		effective.ContractSystemPrompt,
		text,
		ContractAnalyzeRequest{
			FileID:       req.FileID,
			ContractType: req.ContractType,
			FocusAreas:   req.FocusAreas,
			Language:     req.Language,
		},
	)
	if err != nil {
		task.Status = TaskStatusFailed
		task.ErrorMessage = safeUserError(err)
		_ = s.repo.Update(context.Background(), task)
		return nil, err
	}
	analysis.Disclaimer = analysisDisclaimer
	normalizeAnalysis(&analysis)
	resultJSON, _ := json.Marshal(analysis)
	task.Status = TaskStatusSuccess
	task.ResultJSON = string(resultJSON)
	task.ReportMarkdown = buildContractReport(analysis, task.Title)
	task.OverallRisk = analysis.OverallRisk
	task.RiskScore = analysis.Score
	task.PromptTokens = usage.PromptTokens
	task.CompletionTokens = usage.CompletionTokens
	if err := s.repo.Update(ctx, task); err != nil {
		return nil, fmt.Errorf("保存审查结果失败: %w", err)
	}
	response := &ContractAnalyzeResponse{
		Task:           taskListItem(task),
		Analysis:       analysis,
		ExtractedText:  text,
		InputTruncated: originalRunes > utf8.RuneCountInString(text),
	}
	if err := s.applyContractReportAccess(ctx, userID, response); err != nil {
		return nil, err
	}
	return response, nil
}

func (s *Service) findCachedContract(
	ctx context.Context,
	userID int,
	cacheKey string,
	legacyCacheKey string,
	fileID uint,
	allowFileFallback bool,
) (*ContractAnalyzeResponse, bool, error) {
	task, err := s.repo.FindSuccessfulContractCache(
		ctx,
		userID,
		cacheKey,
		legacyCacheKey,
		fileID,
		allowFileFallback,
	)
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, false, nil
	}
	if err != nil {
		return nil, false, fmt.Errorf("查询合同审计缓存失败: %w", err)
	}

	var analysis ContractAnalysis
	if err := json.Unmarshal([]byte(task.ResultJSON), &analysis); err != nil {
		slog.Warn("合同审计缓存结果损坏，将重新审计", "task_id", task.ID, "err", err)
		return nil, false, nil
	}
	if task.CacheKey != cacheKey && cacheKey != "" {
		if err := s.db.WithContext(ctx).
			Model(&Task{}).
			Where("id = ? AND user_id = ?", task.ID, userID).
			UpdateColumn("cache_key", cacheKey).Error; err != nil {
			slog.Warn("回填合同审计缓存哈希失败", "task_id", task.ID, "err", err)
		} else {
			task.CacheKey = cacheKey
		}
	}
	slog.Info(
		"命中合同审计缓存",
		"task_id", task.ID,
		"user_id", userID,
		"cache_key", cacheKey,
	)
	response := &ContractAnalyzeResponse{
		Task:          taskListItem(task),
		Analysis:      analysis,
		ExtractedText: task.SourceText,
		Cached:        true,
	}
	if err := s.applyContractReportAccess(ctx, userID, response); err != nil {
		return nil, false, err
	}
	return response, true, nil
}

func contractTextCacheKey(text string) string {
	sum := sha256.Sum256([]byte(text))
	return hex.EncodeToString(sum[:])
}

func fileContentCacheKey(data []byte) string {
	sum := sha256.Sum256(data)
	return hex.EncodeToString(sum[:])
}

func isImageDocument(info file.FileInfo) bool {
	ext := strings.ToLower(filepath.Ext(info.FileName))
	if ext == "" {
		ext = strings.ToLower(strings.TrimSpace(info.Ext))
		if ext != "" && !strings.HasPrefix(ext, ".") {
			ext = "." + ext
		}
	}
	switch ext {
	case ".png", ".jpg", ".jpeg", ".webp", ".bmp":
		return true
	default:
		return false
	}
}

func (s *Service) applyContractReportAccess(
	ctx context.Context,
	userID int,
	response *ContractAnalyzeResponse,
) error {
	allowed, err := s.membership.Allowed(ctx, userID, membership.FeatureFullReport)
	if err != nil {
		return err
	}
	if !allowed {
		response.Task.ReportMarkdown = ""
		response.ReportLocked = true
	}
	return nil
}

func (s *Service) analyzeInChunks(
	ctx context.Context,
	client *DeepSeekClient,
	systemPrompt string,
	text string,
	req ContractAnalyzeRequest,
) (ContractAnalysis, Usage, error) {
	chunks := splitText(text, 24000)
	if len(chunks) > 6 {
		return ContractAnalysis{}, Usage{}, fmt.Errorf("合同内容过长，请拆分后上传；当前最多处理 %d 个文本分段", 6)
	}

	var merged ContractAnalysis
	var total Usage
	merged.OverallRisk = "low"
	merged.Score = 0
	for index, chunk := range chunks {
		userPrompt := buildContractPrompt(req, chunk, index+1, len(chunks))
		raw, usage, err := client.ChatJSON(ctx, systemPrompt, userPrompt, 8192)
		if err != nil {
			return ContractAnalysis{}, Usage{}, err
		}
		total.PromptTokens += usage.PromptTokens
		total.CompletionTokens += usage.CompletionTokens

		part, err := parseContractAnalysis(raw)
		if err != nil {
			slog.Warn("DeepSeek 合同审查 JSON 解析失败", "chunk", index+1, "err", err)
			return ContractAnalysis{}, Usage{}, fmt.Errorf("模型返回的审查结果格式无效，请重试")
		}
		mergeAnalysis(&merged, part)
	}

	merged.Parties = uniqueStrings(merged.Parties)
	merged.Disclaimer = analysisDisclaimer
	normalizeAnalysis(&merged)
	return merged, total, nil
}

func (s *Service) ProcessOCR(ctx context.Context, userID int, req OCRProcessRequest) (*OCRProcessResponse, error) {
	effective, err := s.settings.Runtime(ctx)
	if err != nil {
		return nil, err
	}
	client := NewDeepSeekClient(effective.Config)
	if !client.Enabled() {
		return nil, ErrProviderNotConfigured
	}
	text := normalizeText(req.Text)
	if utf8.RuneCountInString(text) < 2 {
		return nil, errors.New("OCR 文字为空，请重新识别")
	}
	if utf8.RuneCountInString(text) > effective.Config.MaxInputChars {
		text = truncateRunes(text, effective.Config.MaxInputChars)
	}

	title := strings.TrimSpace(req.Title)
	if title == "" {
		title = "OCR 文字整理"
	}
	task := &Task{
		UserID:     userID,
		TaskType:   TaskTypeOCR,
		Title:      title,
		Status:     TaskStatusProcessing,
		FileName:   firstOCRFileName(req.Images),
		SourceText: text,
		Model:      client.Model(),
	}
	if err := s.repo.Create(ctx, task); err != nil {
		return nil, fmt.Errorf("创建 OCR 任务失败: %w", err)
	}

	userPrompt := buildOCRPrompt(req.Action, text)
	raw, usage, err := client.ChatJSON(
		ctx,
		effective.OCRSystemPrompt,
		userPrompt,
		8192,
	)
	if err != nil {
		task.Status = TaskStatusFailed
		task.ErrorMessage = safeUserError(err)
		_ = s.repo.Update(context.Background(), task)
		return nil, err
	}
	result, err := parseOCRResult(raw)
	if err != nil {
		task.Status = TaskStatusFailed
		task.ErrorMessage = "模型返回的 OCR 处理结果格式无效"
		_ = s.repo.Update(context.Background(), task)
		return nil, errors.New(task.ErrorMessage + "，请重试")
	}
	if result.Disclaimer == "" {
		result.Disclaimer = analysisDisclaimer
	}

	resultJSON, _ := json.Marshal(result)
	task.Status = TaskStatusSuccess
	task.ResultJSON = string(resultJSON)
	task.ReportMarkdown = result.ResultMarkdown
	task.PromptTokens = usage.PromptTokens
	task.CompletionTokens = usage.CompletionTokens
	if err := s.repo.Update(ctx, task); err != nil {
		return nil, fmt.Errorf("保存 OCR 处理结果失败: %w", err)
	}

	return &OCRProcessResponse{
		Task:       taskListItem(task),
		Result:     *result,
		SourceText: text,
	}, nil
}

func (s *Service) ListTasks(ctx context.Context, userID int, pageNum, pageSize int, taskType, status, keyword string) ([]TaskListItem, int64, error) {
	retentionDays, err := s.membership.HistoryRetentionDays(ctx, userID)
	if err != nil {
		return nil, 0, err
	}
	createdAfter := ""
	if retentionDays == 0 {
		return []TaskListItem{}, 0, nil
	}
	if retentionDays > 0 {
		createdAfter = time.Now().
			AddDate(0, 0, -retentionDays).
			Format("2006-01-02 15:04:05")
	}
	if pageNum < 1 {
		pageNum = 1
	}
	offset := (pageNum - 1) * pageSize
	rows, total, err := s.repo.ListForUser(
		ctx,
		userID,
		taskType,
		status,
		strings.TrimSpace(keyword),
		createdAfter,
		offset,
		pageSize,
	)
	if err != nil {
		return nil, 0, err
	}
	allowed, err := s.membership.Allowed(ctx, userID, membership.FeatureFullReport)
	if err != nil {
		return nil, 0, err
	}
	if !allowed {
		for index := range rows {
			rows[index].ReportMarkdown = ""
		}
	}
	return rows, total, nil
}

func (s *Service) GetTask(ctx context.Context, userID int, id uint) (*TaskDetailResponse, error) {
	task, err := s.repo.FindForUser(ctx, id, userID)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, errors.New("任务不存在")
		}
		return nil, err
	}
	if err := s.ensureHistoryRetained(ctx, userID, task.CreatedAt); err != nil {
		return nil, err
	}
	response := &TaskDetailResponse{
		Task:       *task,
		SourceText: task.SourceText,
	}
	switch task.TaskType {
	case TaskTypeContract:
		if task.ResultJSON != "" {
			var result ContractAnalysis
			if err := json.Unmarshal([]byte(task.ResultJSON), &result); err == nil {
				response.ContractResult = &result
			}
		}
	case TaskTypeOCR:
		if task.ResultJSON != "" {
			var result OCRResult
			if err := json.Unmarshal([]byte(task.ResultJSON), &result); err == nil {
				response.OCRResult = &result
			}
		}
	}
	allowed, err := s.membership.Allowed(ctx, userID, membership.FeatureFullReport)
	if err != nil {
		return nil, err
	}
	if !allowed {
		task.ReportMarkdown = ""
		response.Task.ReportMarkdown = ""
		response.ReportLocked = true
	}
	return response, nil
}

func (s *Service) DeleteTask(ctx context.Context, userID int, id uint) error {
	task, err := s.repo.FindForUser(ctx, id, userID)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return errors.New("任务不存在")
		}
		return err
	}
	if err := s.ensureHistoryRetained(ctx, userID, task.CreatedAt); err != nil {
		return err
	}
	affected, err := s.repo.DeleteForUser(ctx, id, userID)
	if err != nil {
		return err
	}
	if affected == 0 {
		return errors.New("任务不存在")
	}
	return nil
}

func (s *Service) ensureHistoryRetained(
	ctx context.Context,
	userID int,
	createdAt string,
) error {
	days, err := s.membership.HistoryRetentionDays(ctx, userID)
	if err != nil {
		return err
	}
	if days < 0 {
		return nil
	}
	if days == 0 {
		return fmt.Errorf("%w：免费用户不保留审计记录，开通会员后可长期查看", membership.ErrHistoryRetention)
	}
	cutoff := time.Now().
		AddDate(0, 0, -days).
		Format("2006-01-02 15:04:05")
	if createdAt < cutoff {
		return fmt.Errorf(
			"%w：免费用户仅保留最近 %d 天，开通会员后可长期查看",
			membership.ErrHistoryRetention,
			days,
		)
	}
	return nil
}

func parseContractAnalysis(raw string) (ContractAnalysis, error) {
	var result ContractAnalysis
	if err := json.Unmarshal([]byte(stripJSONFence(raw)), &result); err != nil {
		return result, err
	}
	return result, nil
}

func parseOCRResult(raw string) (*OCRResult, error) {
	var result OCRResult
	if err := json.Unmarshal([]byte(stripJSONFence(raw)), &result); err != nil {
		return nil, err
	}
	if strings.TrimSpace(result.ResultMarkdown) == "" && strings.TrimSpace(result.Summary) == "" {
		return nil, errors.New("empty OCR result")
	}
	return &result, nil
}

func stripJSONFence(raw string) string {
	raw = strings.TrimSpace(raw)
	raw = strings.TrimPrefix(raw, "```json")
	raw = strings.TrimPrefix(raw, "```JSON")
	raw = strings.TrimPrefix(raw, "```")
	raw = strings.TrimSuffix(raw, "```")
	start := strings.Index(raw, "{")
	end := strings.LastIndex(raw, "}")
	if start >= 0 && end > start {
		raw = raw[start : end+1]
	}
	return strings.TrimSpace(raw)
}

func normalizeAnalysis(analysis *ContractAnalysis) {
	analysis.OverallRisk = normalizeRisk(analysis.OverallRisk)
	if analysis.Score < 0 {
		analysis.Score = 0
	}
	if analysis.Score > 100 {
		analysis.Score = 100
	}
	for index := range analysis.Issues {
		analysis.Issues[index].Severity = normalizeRisk(analysis.Issues[index].Severity)
		if strings.TrimSpace(analysis.Issues[index].ID) == "" {
			analysis.Issues[index].ID = fmt.Sprintf("R%d", index+1)
		}
	}
}

func normalizeRisk(value string) string {
	switch strings.ToLower(strings.TrimSpace(value)) {
	case "high", "critical", "严重", "高", "高风险":
		return "high"
	case "medium", "中", "中风险":
		return "medium"
	case "low", "低", "低风险":
		return "low"
	default:
		return "medium"
	}
}

func mergeAnalysis(target *ContractAnalysis, part ContractAnalysis) {
	if target.Summary == "" {
		target.Summary = part.Summary
	} else if part.Summary != "" {
		target.Summary += "\n\n" + part.Summary
	}
	target.Parties = append(target.Parties, part.Parties...)
	target.Checklist = append(target.Checklist, part.Checklist...)
	for _, issue := range part.Issues {
		issue.ID = fmt.Sprintf("R%d", len(target.Issues)+1)
		target.Issues = append(target.Issues, issue)
	}
	if riskRank(part.OverallRisk) > riskRank(target.OverallRisk) {
		target.OverallRisk = part.OverallRisk
	}
	if part.Score > target.Score {
		target.Score = part.Score
	}
}

func riskRank(value string) int {
	switch normalizeRisk(value) {
	case "high":
		return 3
	case "medium":
		return 2
	default:
		return 1
	}
}

func buildContractReport(analysis ContractAnalysis, title string) string {
	var b strings.Builder
	fmt.Fprintf(&b, "# %s\n\n", title)
	fmt.Fprintf(&b, "> %s\n\n", analysis.Disclaimer)
	fmt.Fprintf(&b, "## 审查概览\n\n")
	fmt.Fprintf(&b, "- 综合风险：**%s**\n", riskLabel(analysis.OverallRisk))
	fmt.Fprintf(&b, "- 风险评分：**%d / 100**\n", analysis.Score)
	fmt.Fprintf(&b, "- 问题数量：**%d**\n\n", len(analysis.Issues))
	if analysis.Summary != "" {
		fmt.Fprintf(&b, "### 总体结论\n\n%s\n\n", analysis.Summary)
	}
	if len(analysis.Parties) > 0 {
		fmt.Fprintf(&b, "### 合同主体\n\n%s\n\n", strings.Join(analysis.Parties, "、"))
	}
	if len(analysis.Issues) > 0 {
		fmt.Fprintf(&b, "## 风险条款\n\n")
		for _, issue := range analysis.Issues {
			fmt.Fprintf(&b, "### %s. %s\n\n", issue.ID, fallback(issue.ClauseTitle, "风险条款"))
			fmt.Fprintf(&b, "- 风险等级：**%s**\n", riskLabel(issue.Severity))
			if issue.Page > 0 || issue.Location != "" {
				fmt.Fprintf(&b, "- 位置：第 %d 页 %s\n", issue.Page, issue.Location)
			}
			fmt.Fprintf(&b, "\n**原文**\n\n> %s\n\n", fallback(issue.Original, "未定位原文"))
			fmt.Fprintf(&b, "**问题**\n\n%s\n\n", fallback(issue.Problem, "-"))
			fmt.Fprintf(&b, "**风险分析**\n\n%s\n\n", fallback(issue.Risk, "-"))
			fmt.Fprintf(&b, "**修改建议**\n\n%s\n\n", fallback(issue.Suggestion, "-"))
			if issue.SuggestedClause != "" {
				fmt.Fprintf(&b, "**参考条款**\n\n```text\n%s\n```\n\n", issue.SuggestedClause)
			}
		}
	}
	if len(analysis.Checklist) > 0 {
		fmt.Fprintf(&b, "## 完整性检查\n\n| 检查项 | 状态 | 说明 |\n| --- | --- | --- |\n")
		for _, item := range analysis.Checklist {
			fmt.Fprintf(&b, "| %s | %s | %s |\n", escapeTable(item.Label), escapeTable(item.Status), escapeTable(item.Note))
		}
	}
	return b.String()
}

func buildContractPrompt(req ContractAnalyzeRequest, text string, index, total int) string {
	contractType := strings.TrimSpace(req.ContractType)
	if contractType == "" {
		contractType = "通用合同"
	}
	focus := strings.Join(req.FocusAreas, "、")
	if focus == "" {
		focus = "主体信息、条款完整性、权利义务平衡、付款、违约责任、期限、解除、争议解决、责任限制、模糊表述、内部矛盾"
	}
	return fmt.Sprintf(`请审查以下%s文本。这是第 %d/%d 个分段；只分析本段中出现的内容。
重点：%s。

要求：
1. 识别明确风险、缺失条款、模糊表述和前后矛盾。
2. 对每个问题给出风险等级 high/medium/low。
3. 必须保留原文摘录；能判断页码或条款标题时填写，否则留空。
4. 不要给出确定性的法律裁判结论。
5. 只输出一个合法 JSON 对象，不要 Markdown 代码围栏，不要额外解释。

JSON 结构：
{
  "summary": "本段总体审查结论",
  "overallRisk": "high|medium|low",
  "score": 0,
  "parties": ["主体名称"],
  "issues": [
    {
      "id": "R1",
      "severity": "high|medium|low",
      "category": "付款|违约|解除|争议解决|表述模糊|条款缺失|其他",
      "clauseTitle": "条款标题",
      "page": 0,
      "location": "第X条",
      "original": "原文摘录",
      "problem": "问题说明",
      "risk": "潜在影响",
      "suggestion": "修改建议",
      "suggestedClause": "可直接参考的修改后条款",
      "legalBasis": "可适用的法律方向；不确定时留空"
    }
  ],
  "checklist": [
    {"label": "合同主体", "status": "present|missing|unclear", "note": "说明"}
  ],
  "disclaimer": "仅供参考"
}

合同正文：
%s`, contractType, index, total, focus, text)
}

func buildOCRPrompt(action, text string) string {
	if strings.TrimSpace(action) == "" {
		action = "整理文字并保留原始结构"
	}
	return fmt.Sprintf(`请处理下面的 OCR 识别文本。处理目标：%s。
保留中文与英文、段落顺序、表格关系；修复明显 OCR 错字，但不要编造缺失内容。
只输出一个合法 JSON 对象，不要代码围栏。

JSON 结构：
{
  "summary": "内容摘要",
  "resultMarkdown": "整理后的完整 Markdown",
  "keyPoints": ["关键信息"],
  "corrections": [
    {"original": "识别错字", "suggested": "建议文字", "reason": "原因", "confidence": "high|medium|low"}
  ],
  "structuredData": {},
  "disclaimer": "AI 辅助整理，内容可能仍有识别误差"
}

OCR 原文：
%s`, action, text)
}

func defaultTitle(contractType, fileName string) string {
	if strings.TrimSpace(contractType) != "" {
		return contractType + "审查 - " + fileName
	}
	return "合同审查 - " + fileName
}

func taskListItem(task *Task) TaskListItem {
	return TaskListItem{
		ID:               task.ID,
		TaskType:         task.TaskType,
		Title:            task.Title,
		Status:           task.Status,
		FileName:         task.FileName,
		OverallRisk:      task.OverallRisk,
		RiskScore:        task.RiskScore,
		Model:            task.Model,
		ReportMarkdown:   task.ReportMarkdown,
		PromptTokens:     task.PromptTokens,
		CompletionTokens: task.CompletionTokens,
		ErrorMessage:     task.ErrorMessage,
		CreatedAt:        task.CreatedAt,
		UpdatedAt:        task.UpdatedAt,
	}
}

func splitText(text string, maxRunes int) []string {
	text = strings.TrimSpace(text)
	if text == "" {
		return nil
	}
	paragraphs := strings.Split(text, "\n")
	chunks := make([]string, 0)
	var current strings.Builder
	currentRunes := 0
	for _, paragraph := range paragraphs {
		runes := utf8.RuneCountInString(paragraph) + 1
		if currentRunes > 0 && currentRunes+runes > maxRunes {
			chunks = append(chunks, strings.TrimSpace(current.String()))
			current.Reset()
			currentRunes = 0
		}
		if runes > maxRunes {
			sections := splitRunes(paragraph, maxRunes)
			for _, section := range sections {
				if currentRunes > 0 {
					chunks = append(chunks, strings.TrimSpace(current.String()))
					current.Reset()
					currentRunes = 0
				}
				chunks = append(chunks, section)
			}
			continue
		}
		current.WriteString(paragraph)
		current.WriteByte('\n')
		currentRunes += runes
	}
	if strings.TrimSpace(current.String()) != "" {
		chunks = append(chunks, strings.TrimSpace(current.String()))
	}
	return chunks
}

func splitRunes(text string, maxRunes int) []string {
	runes := []rune(text)
	result := make([]string, 0, (len(runes)+maxRunes-1)/maxRunes)
	for start := 0; start < len(runes); start += maxRunes {
		end := start + maxRunes
		if end > len(runes) {
			end = len(runes)
		}
		result = append(result, string(runes[start:end]))
	}
	return result
}

func truncateRunes(text string, maxRunes int) string {
	if maxRunes <= 0 {
		return ""
	}
	runes := []rune(text)
	if len(runes) <= maxRunes {
		return text
	}
	return string(runes[:maxRunes])
}

func safeUserError(err error) string {
	if err == nil {
		return ""
	}
	message := strings.TrimSpace(err.Error())
	if len(message) > 800 {
		message = message[:800]
	}
	return message
}

func uniqueStrings(values []string) []string {
	seen := make(map[string]struct{}, len(values))
	out := make([]string, 0, len(values))
	for _, value := range values {
		value = strings.TrimSpace(value)
		if value == "" {
			continue
		}
		if _, ok := seen[value]; ok {
			continue
		}
		seen[value] = struct{}{}
		out = append(out, value)
	}
	sort.Strings(out)
	return out
}

func firstOCRFileName(images []OCRImage) string {
	if len(images) == 0 {
		return ""
	}
	return images[0].FileName
}

func fallback(value, fallbackValue string) string {
	if strings.TrimSpace(value) == "" {
		return fallbackValue
	}
	return value
}

func riskLabel(value string) string {
	switch normalizeRisk(value) {
	case "high":
		return "高风险"
	case "medium":
		return "中风险"
	default:
		return "低风险"
	}
}

func escapeTable(value string) string {
	value = strings.ReplaceAll(value, "|", "\\|")
	value = strings.ReplaceAll(value, "\n", " ")
	return strings.TrimSpace(value)
}
