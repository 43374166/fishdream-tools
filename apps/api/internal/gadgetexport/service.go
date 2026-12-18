package gadgetexport

import (
	"context"
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"strings"
	"time"

	"gorm.io/gorm"

	"FishDreamGo/internal/membership"
)

const (
	authorizationTTL = 3 * time.Minute
	dayLayout        = "2006-01-02"
	timeLayout       = "2006-01-02 15:04:05"
)

var (
	ErrInvalidInput  = errors.New("参数不合法")
	ErrInvalidToken  = errors.New("导出授权无效，请重新申请")
	ErrTokenExpired  = errors.New("导出授权已过期，请重新导出")
	ErrTokenUsed     = errors.New("导出授权已使用，请重新申请")
	ErrQuotaExceeded = errors.New("今日导出次数已用完")
)

type exportPolicy struct {
	DailyQuota  int
	MaxLongEdge int
	AllowZip    bool
	Watermark   WatermarkConfig
}

type memberSnapshot struct {
	IsPro    bool
	PlanName string
	Status   string
}

type tokenClaims struct {
	TokenID             string `json:"jti"`
	UserID              int    `json:"uid"`
	Mode                string `json:"mode"`
	TargetWidth         int    `json:"tw"`
	TargetHeight        int    `json:"th"`
	GridCount           int    `json:"gc"`
	WantOriginalQuality bool   `json:"woq"`
	ExpiresAt           int64  `json:"exp"`
}

type Service struct {
	db         *gorm.DB
	membership *membership.Service
	secret     []byte
	now        func() time.Time
}

func NewService(db *gorm.DB, secret string) *Service {
	secret = strings.TrimSpace(secret)
	if secret == "" {
		secret = "gadget-export-local-secret"
	}
	key := sha256.Sum256([]byte("gadget-export-token:" + secret))
	return &Service{
		db:         db,
		membership: membership.NewService(db),
		secret:     key[:],
		now:        time.Now,
	}
}

func (s *Service) Me(ctx context.Context, userID int) (*MeResponse, error) {
	member, err := s.memberSnapshot(ctx, userID)
	if err != nil {
		return nil, err
	}
	settings, err := s.membership.Settings(ctx)
	if err != nil {
		return nil, err
	}
	freePolicy := policyFor(settings, false)
	memberPolicy := policyFor(settings, true)
	policy := freePolicy
	if member.IsPro {
		policy = memberPolicy
	}
	used, err := s.usedToday(ctx, userID, s.today())
	if err != nil {
		return nil, err
	}
	remaining := policy.DailyQuota - used
	if remaining < 0 {
		remaining = 0
	}
	return &MeResponse{
		Member: MemberInfo{
			IsPro:          member.IsPro,
			PlanName:       member.PlanName,
			Status:         member.Status,
			DailyQuota:     policy.DailyQuota,
			UsedToday:      used,
			QuotaRemaining: remaining,
		},
		MaxLongEdge:  policy.MaxLongEdge,
		Watermark:    policy.Watermark,
		AllowZip:     policy.AllowZip,
		FreePolicy:   exportPolicyInfo(freePolicy),
		MemberPolicy: exportPolicyInfo(memberPolicy),
	}, nil
}

func (s *Service) Authorize(
	ctx context.Context,
	userID int,
	req AuthorizeRequest,
) (*AuthorizeResponse, error) {
	normalized, err := normalizeAuthorizeRequest(req)
	if err != nil {
		return nil, err
	}
	member, err := s.memberSnapshot(ctx, userID)
	if err != nil {
		return nil, err
	}
	settings, err := s.membership.Settings(ctx)
	if err != nil {
		return nil, err
	}
	freePolicy := policyFor(settings, false)
	memberPolicy := policyFor(settings, true)
	policy := freePolicy
	if member.IsPro {
		policy = memberPolicy
	}
	used, err := s.usedToday(ctx, userID, s.today())
	if err != nil {
		return nil, err
	}
	remaining := policy.DailyQuota - used
	if remaining < 0 {
		remaining = 0
	}

	if normalized.WantOriginalQuality && !member.IsPro && !policyAllowsOriginal(freePolicy) {
		return &AuthorizeResponse{
			Allowed:        false,
			MaxLongEdge:    policy.MaxLongEdge,
			Watermark:      policy.Watermark,
			AllowZip:       policy.AllowZip,
			QuotaRemaining: remaining,
			Code:           "upgrade_required",
			Message: fmt.Sprintf(
				"原图画质仅限会员使用，开通会员后可享：%s。",
				describePolicy(memberPolicy),
			),
			UpgradeRequired: true,
		}, nil
	}
	if remaining <= 0 {
		message := fmt.Sprintf(
			"今日免费导出次数已用完（每天 %d 次），开通会员可提升至每天 %d 次。",
			policy.DailyQuota,
			memberPolicy.DailyQuota,
		)
		if member.IsPro {
			message = fmt.Sprintf(
				"今日会员导出次数已用完（每天 %d 次），请联系管理员调整会员额度。",
				policy.DailyQuota,
			)
		}
		return &AuthorizeResponse{
			Allowed:         false,
			MaxLongEdge:     policy.MaxLongEdge,
			Watermark:       policy.Watermark,
			AllowZip:        policy.AllowZip,
			QuotaRemaining:  0,
			Code:            "quota_exhausted",
			Message:         message,
			UpgradeRequired: !member.IsPro,
		}, nil
	}

	now := s.now()
	expiresAt := now.Add(authorizationTTL).Unix()
	tokenID, err := randomTokenID()
	if err != nil {
		return nil, err
	}
	claims := tokenClaims{
		TokenID:             tokenID,
		UserID:              userID,
		Mode:                normalized.Mode,
		TargetWidth:         normalized.TargetWidth,
		TargetHeight:        normalized.TargetHeight,
		GridCount:           normalized.GridCount,
		WantOriginalQuality: normalized.WantOriginalQuality,
		ExpiresAt:           expiresAt,
	}
	token, err := s.signToken(claims)
	if err != nil {
		return nil, err
	}
	record := &Authorization{
		TokenID:             tokenID,
		UserID:              userID,
		Module:              ModuleCutoutGrid,
		ExportMode:          normalized.Mode,
		TargetWidth:         normalized.TargetWidth,
		TargetHeight:        normalized.TargetHeight,
		GridCount:           normalized.GridCount,
		WantOriginalQuality: normalized.WantOriginalQuality,
		IsPro:               member.IsPro,
		MaxLongEdge:         policy.MaxLongEdge,
		AllowZip:            policy.AllowZip,
		WatermarkEnabled:    policy.Watermark.Enabled,
		WatermarkText:       policy.Watermark.Text,
		WatermarkOpacity:    policy.Watermark.Opacity,
		Status:              AuthStatusIssued,
		ExpiresAt:           expiresAt,
		CreatedAt:           now.Format(timeLayout),
	}
	if err := s.db.WithContext(ctx).Create(record).Error; err != nil {
		return nil, err
	}
	return &AuthorizeResponse{
		Allowed:        true,
		Token:          token,
		ExpiresAt:      expiresAt,
		MaxLongEdge:    policy.MaxLongEdge,
		Watermark:      policy.Watermark,
		AllowZip:       policy.AllowZip,
		QuotaRemaining: remaining,
	}, nil
}

func (s *Service) Confirm(
	ctx context.Context,
	userID int,
	token string,
) (*ConfirmResponse, error) {
	claims, err := s.verifyToken(token)
	if err != nil {
		return nil, err
	}
	if claims.UserID != userID {
		return nil, ErrInvalidToken
	}
	now := s.now()
	if claims.ExpiresAt <= now.Unix() {
		return nil, ErrTokenExpired
	}

	var authorization Authorization
	err = s.db.WithContext(ctx).
		Where("token_id = ? AND user_id = ?", claims.TokenID, userID).
		First(&authorization).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, ErrInvalidToken
	}
	if err != nil {
		return nil, err
	}
	if authorization.Status == AuthStatusConfirmed {
		return nil, ErrTokenUsed
	}
	if authorization.Status != AuthStatusIssued ||
		authorization.ExpiresAt <= now.Unix() {
		return nil, ErrTokenExpired
	}
	if !claimsMatchAuthorization(claims, &authorization) {
		return nil, ErrInvalidToken
	}

	nowStr := now.Format(timeLayout)
	today := now.Format(dayLayout)
	settings, err := s.membership.Settings(ctx)
	if err != nil {
		return nil, err
	}
	policy := policyFor(settings, authorization.IsPro)
	quotaRemaining := 0
	err = s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		res := tx.Model(&Authorization{}).
			Where(
				"id = ? AND user_id = ? AND status = ? AND expires_at > ?",
				authorization.ID,
				userID,
				AuthStatusIssued,
				now.Unix(),
			).
			Updates(map[string]any{
				"status":       AuthStatusConfirmed,
				"confirmed_at": nowStr,
			})
		if res.Error != nil {
			return res.Error
		}
		if res.RowsAffected == 0 {
			return ErrTokenUsed
		}

		if err := tx.Exec(
			`INSERT INTO gadget_export_daily_usage
				(user_id, usage_date, used_count, updated_at)
			 VALUES (?, ?, 0, ?)
			 ON DUPLICATE KEY UPDATE user_id = user_id`,
			userID,
			today,
			nowStr,
		).Error; err != nil {
			return err
		}
		increment := tx.Exec(
			`UPDATE gadget_export_daily_usage
			 SET used_count = used_count + 1, updated_at = ?
			 WHERE user_id = ? AND usage_date = ? AND used_count < ?`,
			nowStr,
			userID,
			today,
			policy.DailyQuota,
		)
		if increment.Error != nil {
			return increment.Error
		}
		if increment.RowsAffected == 0 {
			return ErrQuotaExceeded
		}

		var usage DailyUsage
		if err := tx.Where(
			"user_id = ? AND usage_date = ?",
			userID,
			today,
		).First(&usage).Error; err != nil {
			return err
		}
		quotaRemaining = policy.DailyQuota - usage.UsedCount
		if quotaRemaining < 0 {
			quotaRemaining = 0
		}

		logEntry := &ExportLog{
			AuthorizationID:     authorization.ID,
			TokenID:             authorization.TokenID,
			UserID:              userID,
			Module:              authorization.Module,
			ExportMode:          authorization.ExportMode,
			TargetWidth:         authorization.TargetWidth,
			TargetHeight:        authorization.TargetHeight,
			GridCount:           authorization.GridCount,
			WantOriginalQuality: authorization.WantOriginalQuality,
			IsPro:               authorization.IsPro,
			MaxLongEdge:         authorization.MaxLongEdge,
			AllowZip:            authorization.AllowZip,
			WatermarkEnabled:    authorization.WatermarkEnabled,
			WatermarkText:       authorization.WatermarkText,
			WatermarkOpacity:    authorization.WatermarkOpacity,
			CreatedAt:           nowStr,
		}
		return tx.Create(logEntry).Error
	})
	if err != nil {
		return nil, err
	}
	return &ConfirmResponse{
		Confirmed:      true,
		QuotaRemaining: quotaRemaining,
		ExportedAt:     nowStr,
	}, nil
}

func (s *Service) memberSnapshot(ctx context.Context, userID int) (memberSnapshot, error) {
	status, err := s.membership.Status(ctx, userID)
	if err != nil {
		return memberSnapshot{}, err
	}
	return memberSnapshot{
		IsPro:    status.Active || status.SuperAdmin,
		PlanName: status.PlanName,
		Status:   status.Status,
	}, nil
}

func (s *Service) usedToday(ctx context.Context, userID int, day string) (int, error) {
	var usage DailyUsage
	err := s.db.WithContext(ctx).
		Where("user_id = ? AND usage_date = ?", userID, day).
		First(&usage).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return 0, nil
	}
	if err != nil {
		return 0, err
	}
	return usage.UsedCount, nil
}

func (s *Service) today() string {
	return s.now().Format(dayLayout)
}

func policyFor(settings *membership.FeatureSettings, isPro bool) exportPolicy {
	if settings == nil {
		settings = &membership.FeatureSettings{}
	}
	dailyQuota := settings.GadgetFreeDailyQuota
	maxLongEdge := settings.GadgetFreeMaxLongEdge
	allowZip := settings.GadgetFreeAllowZip
	watermarkEnabled := settings.GadgetFreeWatermarkEnabled
	if isPro {
		dailyQuota = settings.GadgetMemberDailyQuota
		maxLongEdge = settings.GadgetMemberMaxLongEdge
		allowZip = settings.GadgetMemberAllowZip
		watermarkEnabled = settings.GadgetMemberWatermarkEnabled
	}
	watermark := WatermarkConfig{Enabled: watermarkEnabled}
	if watermarkEnabled {
		watermark.Text = strings.TrimSpace(settings.GadgetWatermarkText)
		watermark.Opacity = settings.GadgetWatermarkOpacity
	}
	return exportPolicy{
		DailyQuota:  dailyQuota,
		MaxLongEdge: maxLongEdge,
		AllowZip:    allowZip,
		Watermark:   watermark,
	}
}

func exportPolicyInfo(policy exportPolicy) ExportPolicyInfo {
	return ExportPolicyInfo{
		DailyQuota:  policy.DailyQuota,
		MaxLongEdge: policy.MaxLongEdge,
		Watermark:   policy.Watermark,
		AllowZip:    policy.AllowZip,
	}
}

func policyAllowsOriginal(policy exportPolicy) bool {
	return policy.MaxLongEdge == 0 && !policy.Watermark.Enabled
}

func describePolicy(policy exportPolicy) string {
	parts := []string{fmt.Sprintf("每日最多 %d 次导出", policy.DailyQuota)}
	if policy.MaxLongEdge > 0 {
		parts = append(parts, fmt.Sprintf("长边最高 %dpx", policy.MaxLongEdge))
	} else {
		parts = append(parts, "原图最高画质")
	}
	if policy.Watermark.Enabled {
		parts = append(parts, "按会员策略添加水印")
	} else {
		parts = append(parts, "无水印")
	}
	if policy.AllowZip {
		parts = append(parts, "支持 ZIP 打包")
	} else {
		parts = append(parts, "仅支持逐张下载")
	}
	return strings.Join(parts, "、")
}

func normalizeAuthorizeRequest(req AuthorizeRequest) (AuthorizeRequest, error) {
	req.Mode = strings.ToLower(strings.TrimSpace(req.Mode))
	if req.Mode != ModeSingle && req.Mode != ModeNine && req.Mode != ModeCutout {
		return req, fmt.Errorf("%w: mode 只能是 single、nine 或 cutout", ErrInvalidInput)
	}
	if req.TargetWidth < 1 || req.TargetWidth > 20000 ||
		req.TargetHeight < 1 || req.TargetHeight > 20000 {
		return req, fmt.Errorf("%w: targetWidth/targetHeight 超出允许范围", ErrInvalidInput)
	}
	if req.GridCount == 0 {
		req.GridCount = 9
	}
	if req.GridCount != 9 {
		return req, fmt.Errorf("%w: gridCount 必须为 9", ErrInvalidInput)
	}
	return req, nil
}

func claimsMatchAuthorization(claims *tokenClaims, auth *Authorization) bool {
	return claims.TokenID == auth.TokenID &&
		claims.UserID == auth.UserID &&
		claims.Mode == auth.ExportMode &&
		claims.TargetWidth == auth.TargetWidth &&
		claims.TargetHeight == auth.TargetHeight &&
		claims.GridCount == auth.GridCount &&
		claims.WantOriginalQuality == auth.WantOriginalQuality
}

func randomTokenID() (string, error) {
	buffer := make([]byte, 18)
	if _, err := rand.Read(buffer); err != nil {
		return "", err
	}
	return base64.RawURLEncoding.EncodeToString(buffer), nil
}

func (s *Service) signToken(claims tokenClaims) (string, error) {
	payload, err := json.Marshal(claims)
	if err != nil {
		return "", err
	}
	encodedPayload := base64.RawURLEncoding.EncodeToString(payload)
	mac := hmac.New(sha256.New, s.secret)
	_, _ = mac.Write([]byte(encodedPayload))
	encodedSignature := base64.RawURLEncoding.EncodeToString(mac.Sum(nil))
	return encodedPayload + "." + encodedSignature, nil
}

func (s *Service) verifyToken(token string) (*tokenClaims, error) {
	parts := strings.Split(strings.TrimSpace(token), ".")
	if len(parts) != 2 || parts[0] == "" || parts[1] == "" {
		return nil, ErrInvalidToken
	}
	providedSignature, err := base64.RawURLEncoding.DecodeString(parts[1])
	if err != nil {
		return nil, ErrInvalidToken
	}
	mac := hmac.New(sha256.New, s.secret)
	_, _ = mac.Write([]byte(parts[0]))
	expectedSignature := mac.Sum(nil)
	if !hmac.Equal(providedSignature, expectedSignature) {
		return nil, ErrInvalidToken
	}
	payload, err := base64.RawURLEncoding.DecodeString(parts[0])
	if err != nil {
		return nil, ErrInvalidToken
	}
	var claims tokenClaims
	if err := json.Unmarshal(payload, &claims); err != nil {
		return nil, ErrInvalidToken
	}
	if claims.TokenID == "" || claims.UserID <= 0 || claims.ExpiresAt <= 0 {
		return nil, ErrInvalidToken
	}
	if claims.ExpiresAt <= s.now().Unix() {
		return nil, ErrTokenExpired
	}
	return &claims, nil
}
