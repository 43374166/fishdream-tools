package membership

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"time"

	"gorm.io/gorm"
)

var (
	ErrFeatureRequired    = errors.New("该功能仅限会员使用")
	ErrAuditQuotaExceeded = errors.New("本月合同审计次数已用完")
	ErrHistoryRetention   = errors.New("该审计记录已超过免费保留期限")
)

const timeLayout = "2006-01-02 15:04:05"

type Service struct {
	repo *Repository
}

type accessInfo struct {
	active           bool
	superAdmin       bool
	monthlyQuota     int
	monthlyUsed      int
	remaining        int
	historyRetention int
}

func NewService(db *gorm.DB) *Service {
	return &Service{repo: NewRepository(db)}
}

func (s *Service) Settings(ctx context.Context) (*FeatureSettings, error) {
	item, err := s.repo.Settings(ctx)
	if err != nil {
		return nil, err
	}
	return settingsView(item), nil
}

func (s *Service) SaveSettings(
	ctx context.Context,
	req FeatureSettings,
	updatedBy string,
) (*FeatureSettings, error) {
	if err := validateUnlimitedRange("免费用户每月审计次数", req.FreeMonthlyAuditQuota, 100000); err != nil {
		return nil, err
	}
	if err := validateUnlimitedRange("会员每月审计次数", req.MemberMonthlyAuditQuota, 100000); err != nil {
		return nil, err
	}
	if err := validateUnlimitedRange("免费用户记录保留天数", req.HistoryFreeRetentionDays, 3650); err != nil {
		return nil, err
	}
	if err := validateUnlimitedRange("会员记录保留天数", req.HistoryMemberRetentionDays, 3650); err != nil {
		return nil, err
	}
	for _, item := range []struct {
		label string
		value int
	}{
		{"拍照策划免费用户每月 AI 次数", req.PlanFreeMonthlyAIQuota},
		{"拍照策划会员每月 AI 次数", req.PlanMemberMonthlyAIQuota},
		{"拍照策划免费项目上限", req.PlanFreeProjectLimit},
		{"拍照策划会员项目上限", req.PlanMemberProjectLimit},
		{"视频策划免费用户每月 AI 次数", req.VideoPlanFreeMonthlyAIQuota},
		{"视频策划会员每月 AI 次数", req.VideoPlanMemberMonthlyAIQuota},
		{"视频策划免费项目上限", req.VideoPlanFreeProjectLimit},
		{"视频策划会员项目上限", req.VideoPlanMemberProjectLimit},
	} {
		if err := validateUnlimitedRange(item.label, item.value, 100000); err != nil {
			return nil, err
		}
	}
	if req.GadgetFreeDailyQuota < 0 || req.GadgetFreeDailyQuota > 100000 {
		return nil, errors.New("小工具免费用户每日导出次数必须在 0 到 100000 之间")
	}
	if req.GadgetMemberDailyQuota < 0 || req.GadgetMemberDailyQuota > 100000 {
		return nil, errors.New("小工具会员每日导出次数必须在 0 到 100000 之间")
	}
	if req.GadgetFreeMaxLongEdge < 0 || req.GadgetFreeMaxLongEdge > 20000 {
		return nil, errors.New("小工具免费用户最大输出长边必须在 0 到 20000 之间")
	}
	if req.GadgetMemberMaxLongEdge < 0 || req.GadgetMemberMaxLongEdge > 20000 {
		return nil, errors.New("小工具会员最大输出长边必须在 0 到 20000 之间")
	}
	watermarkText := strings.TrimSpace(req.GadgetWatermarkText)
	if len([]rune(watermarkText)) > 64 {
		return nil, errors.New("导出水印文案不能超过 64 个字符")
	}
	if (req.GadgetFreeWatermarkEnabled || req.GadgetMemberWatermarkEnabled) && watermarkText == "" {
		return nil, errors.New("启用水印时必须填写水印文案")
	}
	if req.GadgetWatermarkOpacity < 0 || req.GadgetWatermarkOpacity > 1 {
		return nil, errors.New("导出水印透明度必须在 0 到 1 之间")
	}
	if req.RegisterVipDays < 0 || req.RegisterVipDays > 3650 {
		return nil, errors.New("注册赠送 VIP 天数必须在 0 到 3650 之间")
	}
	item, err := s.repo.Settings(ctx)
	if err != nil {
		return nil, err
	}
	item.FreeMonthlyAuditQuota = req.FreeMonthlyAuditQuota
	item.MemberMonthlyAuditQuota = req.MemberMonthlyAuditQuota
	item.HistoryFreeRetentionDays = req.HistoryFreeRetentionDays
	item.HistoryMemberRetentionDays = req.HistoryMemberRetentionDays
	item.ImageAuditRequired = req.ImageAuditRequired
	item.FullReportRequired = req.FullReportRequired
	item.PlanFreeMonthlyAIQuota = req.PlanFreeMonthlyAIQuota
	item.PlanMemberMonthlyAIQuota = req.PlanMemberMonthlyAIQuota
	item.PlanFreeProjectLimit = req.PlanFreeProjectLimit
	item.PlanMemberProjectLimit = req.PlanMemberProjectLimit
	item.VideoFreeMonthlyAIQuota = req.VideoPlanFreeMonthlyAIQuota
	item.VideoMemberMonthlyAIQuota = req.VideoPlanMemberMonthlyAIQuota
	item.VideoFreeProjectLimit = req.VideoPlanFreeProjectLimit
	item.VideoMemberProjectLimit = req.VideoPlanMemberProjectLimit
	item.GadgetFreeDailyQuota = req.GadgetFreeDailyQuota
	item.GadgetMemberDailyQuota = req.GadgetMemberDailyQuota
	item.GadgetFreeMaxLongEdge = req.GadgetFreeMaxLongEdge
	item.GadgetMemberMaxLongEdge = req.GadgetMemberMaxLongEdge
	item.GadgetFreeAllowZip = req.GadgetFreeAllowZip
	item.GadgetMemberAllowZip = req.GadgetMemberAllowZip
	item.GadgetFreeWatermarkEnabled = req.GadgetFreeWatermarkEnabled
	item.GadgetMemberWatermarkEnabled = req.GadgetMemberWatermarkEnabled
	item.GadgetWatermarkText = watermarkText
	item.GadgetWatermarkOpacity = req.GadgetWatermarkOpacity
	item.ContractDraftRequired = req.ContractDraftRequired
	item.DataAnalysisAIRequired = req.DataAnalysisAIRequired
	item.WechatArticleAIRequired = req.WechatArticleAIRequired
	item.PPTAIRequired = req.PPTAIRequired
	item.MarkdownAIRequired = req.MarkdownAIRequired
	item.RegisterVipDays = req.RegisterVipDays
	// Retired switches stay disabled so older clients cannot re-enable them.
	item.ContractAuditRequired = false
	item.AuditHistoryRequired = false
	item.UpdatedBy = strings.TrimSpace(updatedBy)
	item.UpdatedAt = now()
	if err := s.repo.SaveSettings(ctx, item); err != nil {
		return nil, err
	}
	return settingsView(item), nil
}

func (s *Service) PublicInfo(ctx context.Context) (*PublicInfo, error) {
	settings, err := s.repo.Settings(ctx)
	if err != nil {
		return nil, err
	}
	return &PublicInfo{RegisterVipDays: settings.RegisterVipDays}, nil
}

func (s *Service) Status(ctx context.Context, userID int) (*StatusResponse, error) {
	settings, err := s.repo.Settings(ctx)
	if err != nil {
		return nil, err
	}
	info, err := s.accessInfo(ctx, userID, settings)
	if err != nil {
		return nil, err
	}
	response := &StatusResponse{
		Active:               info.active,
		SuperAdmin:           info.superAdmin,
		Status:               "none",
		Features:             *settingsView(settings),
		MonthlyQuota:         info.monthlyQuota,
		MonthlyUsed:          info.monthlyUsed,
		RemainingAudits:      info.remaining,
		HistoryRetentionDays: info.historyRetention,
	}
	if info.superAdmin {
		response.PlanName = "超级管理员"
		response.Status = "active"
		return response, nil
	}

	member, err := s.repo.Find(ctx, int64(userID))
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return response, nil
	}
	if err != nil {
		return nil, err
	}
	response.PlanName = member.PlanName
	response.ExpiresAt = member.ExpiresAt
	response.Permanent = member.ExpiresAt == ""
	response.Status = member.Status
	if member.Status == StatusActive && !membershipIsActive(member.Status, member.ExpiresAt) {
		response.Status = "expired"
	}
	response.Active = membershipIsActive(member.Status, member.ExpiresAt)
	return response, nil
}

func (s *Service) Allowed(ctx context.Context, userID int, feature string) (bool, error) {
	settings, err := s.repo.Settings(ctx)
	if err != nil {
		return false, err
	}
	if !featureRequired(settings, feature) {
		return true, nil
	}
	info, err := s.accessInfo(ctx, userID, settings)
	if err != nil {
		return false, err
	}
	return info.active, nil
}

func (s *Service) Require(ctx context.Context, userID int, feature string) error {
	allowed, err := s.Allowed(ctx, userID, feature)
	if err != nil {
		return err
	}
	if allowed {
		return nil
	}
	return fmt.Errorf("%w：%s，开通会员后可解锁", ErrFeatureRequired, featureLabel(feature))
}

func (s *Service) RequireAuditQuota(ctx context.Context, userID int) error {
	settings, err := s.repo.Settings(ctx)
	if err != nil {
		return err
	}
	info, err := s.accessInfo(ctx, userID, settings)
	if err != nil {
		return err
	}
	if info.monthlyQuota < 0 || info.remaining > 0 {
		return nil
	}
	if info.active {
		return fmt.Errorf(
			"%w：本月会员审计额度已用完（%d 次）",
			ErrAuditQuotaExceeded,
			info.monthlyQuota,
		)
	}
	return fmt.Errorf(
		"%w：免费用户每月 %d 次，开通会员可提升至每月 %d 次",
		ErrAuditQuotaExceeded,
		info.monthlyQuota,
		settings.MemberMonthlyAuditQuota,
	)
}

func (s *Service) HistoryRetentionDays(ctx context.Context, userID int) (int, error) {
	settings, err := s.repo.Settings(ctx)
	if err != nil {
		return 0, err
	}
	info, err := s.accessInfo(ctx, userID, settings)
	if err != nil {
		return 0, err
	}
	return info.historyRetention, nil
}

func (s *Service) Grant(
	ctx context.Context,
	userID int64,
	req GrantRequest,
	grantedBy string,
) (*Membership, error) {
	if userID <= 0 {
		return nil, errors.New("用户 ID 非法")
	}
	planName := strings.TrimSpace(req.PlanName)
	if planName == "" {
		planName = "标准会员"
	}
	if len([]rune(planName)) > 64 {
		return nil, errors.New("会员名称不能超过 64 个字符")
	}
	days := req.Days
	if days < 0 || days > 3650 {
		return nil, errors.New("会员天数必须在 0 到 3650 之间")
	}
	if !req.Permanent && days == 0 {
		return nil, errors.New("请填写会员天数或选择永久会员")
	}

	exists := int64(0)
	if err := s.repo.db.WithContext(ctx).Table("sys_users").Where("id = ?", userID).Count(&exists).Error; err != nil {
		return nil, err
	}
	if exists == 0 {
		return nil, errors.New("用户不存在")
	}

	item, err := s.repo.Find(ctx, userID)
	if errors.Is(err, gorm.ErrRecordNotFound) {
		item = &Membership{
			UserID:    userID,
			CreatedAt: now(),
		}
	} else if err != nil {
		return nil, err
	}
	item.PlanName = planName
	item.Status = StatusActive
	item.GrantedBy = strings.TrimSpace(grantedBy)
	item.Notes = strings.TrimSpace(req.Notes)
	item.UpdatedAt = now()
	if req.Permanent {
		item.ExpiresAt = ""
	} else {
		item.ExpiresAt = time.Now().AddDate(0, 0, days).Format(timeLayout)
	}
	if err := s.repo.Save(ctx, item); err != nil {
		return nil, err
	}
	return item, nil
}

func (s *Service) Revoke(ctx context.Context, userID int64) error {
	item, err := s.repo.Find(ctx, userID)
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return errors.New("该用户尚未开通会员")
	}
	if err != nil {
		return err
	}
	item.Status = StatusRevoked
	item.UpdatedAt = now()
	return s.repo.Save(ctx, item)
}

func (s *Service) ListUsers(
	ctx context.Context,
	keyword string,
	memberOnly bool,
	pageNum int,
	pageSize int,
) ([]AdminUserItem, int64, error) {
	if pageNum < 1 {
		pageNum = 1
	}
	if pageSize < 1 {
		pageSize = 12
	}
	if pageSize > 100 {
		pageSize = 100
	}
	return s.repo.ListUsers(
		ctx,
		keyword,
		memberOnly,
		(pageNum-1)*pageSize,
		pageSize,
	)
}

func (s *Service) accessInfo(
	ctx context.Context,
	userID int,
	settings *Settings,
) (accessInfo, error) {
	info := accessInfo{}
	superAdmin, err := s.repo.IsSuperAdmin(ctx, int64(userID))
	if err != nil {
		return info, err
	}
	if superAdmin {
		info.superAdmin = true
		info.active = true
		info.monthlyQuota = -1
		info.remaining = -1
		info.historyRetention = -1
		return info, nil
	}

	member, err := s.repo.Find(ctx, int64(userID))
	if err == nil {
		info.active = membershipIsActive(member.Status, member.ExpiresAt)
	} else if !errors.Is(err, gorm.ErrRecordNotFound) {
		return info, err
	}

	info.monthlyQuota = settings.FreeMonthlyAuditQuota
	info.historyRetention = settings.HistoryFreeRetentionDays
	if info.active {
		info.monthlyQuota = settings.MemberMonthlyAuditQuota
		info.historyRetention = settings.HistoryMemberRetentionDays
	}
	used, err := s.successfulAuditCountThisMonth(ctx, userID)
	if err != nil {
		return info, err
	}
	info.monthlyUsed = used
	if info.monthlyQuota < 0 {
		info.remaining = -1
	} else if used >= info.monthlyQuota {
		info.remaining = 0
	} else {
		info.remaining = info.monthlyQuota - used
	}
	return info, nil
}

func (s *Service) successfulAuditCountThisMonth(ctx context.Context, userID int) (int, error) {
	current := time.Now()
	monthStart := time.Date(
		current.Year(),
		current.Month(),
		1,
		0,
		0,
		0,
		0,
		current.Location(),
	).Format(timeLayout)
	var count int64
	err := s.repo.db.WithContext(ctx).
		Table("ai_tasks").
		Where(
			"user_id = ? AND task_type = ? AND status = ? AND created_at >= ?",
			userID,
			"contract_review",
			"success",
			monthStart,
		).
		Count(&count).Error
	return int(count), err
}

func membershipIsActive(status, expiresAt string) bool {
	if status != StatusActive {
		return false
	}
	expiresAt = strings.TrimSpace(expiresAt)
	return expiresAt == "" || expiresAt >= now()
}

func featureRequired(settings *Settings, feature string) bool {
	switch feature {
	case FeatureImageAudit:
		return settings.ImageAuditRequired
	case FeatureFullReport:
		return settings.FullReportRequired
	case FeatureContractDraft:
		return settings.ContractDraftRequired
	case FeatureDataAnalysisAI:
		return settings.DataAnalysisAIRequired
	case FeatureWechatArticleAI:
		return settings.WechatArticleAIRequired
	case FeaturePPTAI:
		return settings.PPTAIRequired
	case FeatureMarkdownAI:
		return settings.MarkdownAIRequired
	default:
		return false
	}
}

func featureLabel(feature string) string {
	switch feature {
	case FeatureImageAudit:
		return "图片或扫描件合同审计"
	case FeatureFullReport:
		return "查看完整报告"
	case FeatureContractDraft:
		return "合同 AI 起草"
	case FeatureDataAnalysisAI:
		return "数据分析 AI"
	case FeatureWechatArticleAI:
		return "公众号 AI 生成"
	case FeaturePPTAI:
		return "PPT AI 生成"
	case FeatureMarkdownAI:
		return "Markdown AI 辅助"
	default:
		return "会员功能"
	}
}

func settingsView(item *Settings) *FeatureSettings {
	return &FeatureSettings{
		FreeMonthlyAuditQuota:         item.FreeMonthlyAuditQuota,
		MemberMonthlyAuditQuota:       item.MemberMonthlyAuditQuota,
		HistoryFreeRetentionDays:      item.HistoryFreeRetentionDays,
		HistoryMemberRetentionDays:    item.HistoryMemberRetentionDays,
		ImageAuditRequired:            item.ImageAuditRequired,
		FullReportRequired:            item.FullReportRequired,
		PlanFreeMonthlyAIQuota:        item.PlanFreeMonthlyAIQuota,
		PlanMemberMonthlyAIQuota:      item.PlanMemberMonthlyAIQuota,
		PlanFreeProjectLimit:          item.PlanFreeProjectLimit,
		PlanMemberProjectLimit:        item.PlanMemberProjectLimit,
		VideoPlanFreeMonthlyAIQuota:   item.VideoFreeMonthlyAIQuota,
		VideoPlanMemberMonthlyAIQuota: item.VideoMemberMonthlyAIQuota,
		VideoPlanFreeProjectLimit:     item.VideoFreeProjectLimit,
		VideoPlanMemberProjectLimit:   item.VideoMemberProjectLimit,
		GadgetFreeDailyQuota:          item.GadgetFreeDailyQuota,
		GadgetMemberDailyQuota:        item.GadgetMemberDailyQuota,
		GadgetFreeMaxLongEdge:         item.GadgetFreeMaxLongEdge,
		GadgetMemberMaxLongEdge:       item.GadgetMemberMaxLongEdge,
		GadgetFreeAllowZip:            item.GadgetFreeAllowZip,
		GadgetMemberAllowZip:          item.GadgetMemberAllowZip,
		GadgetFreeWatermarkEnabled:    item.GadgetFreeWatermarkEnabled,
		GadgetMemberWatermarkEnabled:  item.GadgetMemberWatermarkEnabled,
		GadgetWatermarkText:           item.GadgetWatermarkText,
		GadgetWatermarkOpacity:        item.GadgetWatermarkOpacity,
		ContractDraftRequired:         item.ContractDraftRequired,
		DataAnalysisAIRequired:        item.DataAnalysisAIRequired,
		WechatArticleAIRequired:       item.WechatArticleAIRequired,
		PPTAIRequired:                 item.PPTAIRequired,
		MarkdownAIRequired:            item.MarkdownAIRequired,
		RegisterVipDays:               item.RegisterVipDays,
		UpdatedBy:                     item.UpdatedBy,
		UpdatedAt:                     item.UpdatedAt,
	}
}

func validateUnlimitedRange(label string, value, max int) error {
	if value < -1 || value > max {
		return fmt.Errorf("%s必须为 -1（不限）或 0 到 %d 之间的整数", label, max)
	}
	return nil
}

func now() string {
	return time.Now().Format(timeLayout)
}
