package website

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"net"
	"strconv"
	"strings"
	"sync"
	"time"
	"unicode/utf8"
)

// 领域错误：由 handler 映射为业务码，service 不感知 HTTP。
var (
	// ErrNotFound 反馈不存在
	ErrNotFound = errors.New("反馈不存在")
	// ErrInvalidID 路径里的留言 ID 不是合法的正整数
	ErrInvalidID = errors.New("无效的ID格式")
	// ErrInvalidInput 输入不满足业务规则（姓名、电话、需求描述等）
	ErrInvalidInput = errors.New("参数不合法")
	// ErrTooMany 同一来源提交过于频繁（业务层兜底，与限流中间件互补）
	ErrTooMany = errors.New("提交过于频繁")
	// ErrSave 校验通过但入库失败
	ErrSave = errors.New("反馈保存失败")
	// ErrInternal 其它服务端内部错误
	ErrInternal = errors.New("服务内部错误")
)

// 字段长度上限，与 internal/website/model.go 的列定义保持一致。
const (
	maxNameLen    = 64
	maxPhoneLen   = 32
	maxCompanyLen = 128
	maxDemandLen  = 255
	maxMessageLen = 1000
	maxSourceLen  = 64
	maxPageURLLen = 512
	maxUALen      = 255
	maxContactLen = 128

	// maxDemandItems 需求类型最多几个（官网表单只有 5 个选项）
	maxDemandItems = 8
	// minMessageLen 需求描述最少几个字，太短无法跟进
	minMessageLen  = 5
	minFeedbackLen = 2
	maxFeedbackLen = 1000
	// minPhoneDigits / maxPhoneDigits 电话号码里的数字个数区间
	minPhoneDigits = 5
	maxPhoneDigits = 20

	// defaultSource 官网未传来源时的默认值
	defaultSource  = "官网"
	feedbackSource = "鱼梦工具"
)

// messageStore 留言存储行为，由 *Repository 实现。
//
// 抽成接口的目的：让「校验 → 落库」的用例可以在没有 MySQL 的情况下跑完整条链路
// （测试里注入假实现），生产路径注入的仍然是 *Repository。
type messageStore interface {
	Create(ctx context.Context, m *Message) error
	List(ctx context.Context, f ListFilter) ([]Message, int64, error)
	GetByID(ctx context.Context, id uint) (*Message, error)
	UpdateStatus(ctx context.Context, id uint, status int, remark *string, updateTime string) (int64, error)
	Delete(ctx context.Context, id uint) (int64, error)
	CountByStatus(ctx context.Context, status int) (int64, error)
	CountByIPSince(ctx context.Context, ip, since string) (int64, error)
	CountByUserSince(ctx context.Context, userID int64, since string) (int64, error)
}

// Service 留言业务编排：入参校验 + 防滥用兜底 + 数据访问。
type Service struct {
	repo messageStore
	// maxPerIPPerHour 同一来源 IP 每小时最多提交多少条；<=0 表示不限制
	maxPerIPPerHour int
}

// NewService 创建留言服务。
func NewService(repo *Repository, maxPerIPPerHour int) *Service {
	return newServiceWithStore(repo, maxPerIPPerHour)
}

// newServiceWithStore 供本包测试注入假存储。
func newServiceWithStore(store messageStore, maxPerIPPerHour int) *Service {
	return &Service{repo: store, maxPerIPPerHour: maxPerIPPerHour}
}

// Submit 处理官网表单提交：校验 → 蜜罐判定 → 频次兜底 → 落库。
//
// 安全约定：本方法不向调用方泄露「蜜罐命中」这一事实，命中时同样返回成功，
// 只是不会写入数据库，避免机器人通过响应差异试探。
func (s *Service) Submit(ctx context.Context, in SubmitInput) (*SubmitResult, error) {
	norm, err := normalizeSubmitInput(in)
	if err != nil {
		return nil, err
	}

	// 蜜罐字段被填写：直接丢弃，但对外表现与成功一致
	if strings.TrimSpace(in.Honeypot) != "" {
		slog.Warn("官网留言命中蜜罐字段，按机器人丢弃", "ip", norm.IP, "name", norm.Name)
		return &SubmitResult{ID: 0, Status: StatusPending}, nil
	}

	// 频次兜底：限流中间件按秒放行，这里再按小时收口，防止「慢速刷接口」
	if s.maxPerIPPerHour > 0 && isPublicIP(norm.IP) {
		since := time.Now().Add(-time.Hour).Format(TimeLayout)
		count, err := s.repo.CountByIPSince(ctx, norm.IP, since)
		if err != nil {
			return nil, fmt.Errorf("%w: 统计提交频次失败: %s", ErrInternal, err.Error())
		}
		if count >= int64(s.maxPerIPPerHour) {
			return nil, fmt.Errorf("%w: 同一来源一小时内最多提交 %d 条，请直接致电联系我们",
				ErrTooMany, s.maxPerIPPerHour)
		}
	}

	now := time.Now().Format(TimeLayout)
	record := &Message{
		Name:        norm.Name,
		Phone:       norm.Phone,
		Company:     norm.Company,
		DemandTypes: strings.Join(norm.DemandTypes, ","),
		Message:     norm.Message,
		Source:      norm.Source,
		PageURL:     norm.PageURL,
		IP:          norm.IP,
		UserAgent:   norm.UserAgent,
		Status:      StatusPending,
		Remark:      "",
		CreateTime:  now,
		UpdateTime:  now,
	}

	if err := s.repo.Create(ctx, record); err != nil {
		return nil, fmt.Errorf("%w: %s", ErrSave, err.Error())
	}

	var id uint
	if record.ID != nil {
		id = *record.ID
	}
	slog.Info("收到官网留言", "id", id, "name", record.Name, "phone", record.Phone,
		"demandTypes", record.DemandTypes, "ip", record.IP)

	return &SubmitResult{ID: id, Status: record.Status}, nil
}

// SubmitFeedback 处理已登录用户在工具内提交的反馈意见。
func (s *Service) SubmitFeedback(ctx context.Context, in FeedbackInput) (*SubmitResult, error) {
	norm, err := normalizeFeedbackInput(in)
	if err != nil {
		return nil, err
	}
	if strings.TrimSpace(in.Honeypot) != "" {
		slog.Warn("用户反馈命中蜜罐字段，按机器人丢弃", "user_id", norm.UserID, "ip", norm.IP)
		return &SubmitResult{ID: 0, Status: StatusPending}, nil
	}
	if s.maxPerIPPerHour > 0 {
		since := time.Now().Add(-time.Hour).Format(TimeLayout)
		count, err := s.repo.CountByUserSince(ctx, norm.UserID, since)
		if err != nil {
			return nil, fmt.Errorf("%w: 统计反馈频次失败: %s", ErrInternal, err.Error())
		}
		if count >= int64(s.maxPerIPPerHour) {
			return nil, fmt.Errorf("%w: 反馈提交过于频繁，请稍后再试", ErrTooMany)
		}
	}

	now := time.Now().Format(TimeLayout)
	record := &Message{
		UserID:      norm.UserID,
		Username:    norm.Username,
		Name:        norm.Username,
		Contact:     norm.Contact,
		DemandTypes: norm.Type,
		Message:     norm.Message,
		Source:      norm.Source,
		PageURL:     norm.PageURL,
		IP:          norm.IP,
		UserAgent:   norm.UserAgent,
		Status:      StatusPending,
		Remark:      "",
		CreateTime:  now,
		UpdateTime:  now,
	}
	if err := s.repo.Create(ctx, record); err != nil {
		return nil, fmt.Errorf("%w: %s", ErrSave, err.Error())
	}
	var id uint
	if record.ID != nil {
		id = *record.ID
	}
	slog.Info("收到用户反馈", "id", id, "user_id", record.UserID, "username", record.Username,
		"type", record.DemandTypes, "ip", record.IP)
	return &SubmitResult{ID: id, Status: record.Status}, nil
}

// List 分页查询留言。
func (s *Service) List(ctx context.Context, q ListQuery) (*ListResult, error) {
	filter := ListFilter{
		Keyword: strings.TrimSpace(q.Keyword),
		Status:  q.Status,
		Offset:  (max(q.PageNum, 1) - 1) * max(q.PageSize, 1),
		Limit:   max(q.PageSize, 1),
	}

	rows, total, err := s.repo.List(ctx, filter)
	if err != nil {
		return nil, fmt.Errorf("%w: %s", ErrInternal, err.Error())
	}
	return &ListResult{Rows: rows, Total: total}, nil
}

// Detail 查询单条留言。
func (s *Service) Detail(ctx context.Context, rawID string) (*Message, error) {
	id, err := parseID(rawID)
	if err != nil {
		return nil, err
	}
	return s.repo.GetByID(ctx, id)
}

// UpdateStatus 更新处理状态（可选更新备注）。
func (s *Service) UpdateStatus(ctx context.Context, rawID string, in UpdateStatusParams) error {
	id, err := parseID(rawID)
	if err != nil {
		return err
	}
	if !IsValidStatus(in.Status) {
		return fmt.Errorf("%w: 状态只能是 0（待跟进）/ 1（已联系）/ 2（已关闭）", ErrInvalidInput)
	}

	var remark *string
	if in.Remark != nil {
		v := truncateRunes(strings.TrimSpace(*in.Remark), maxMessageLen)
		remark = &v
	}

	affected, err := s.repo.UpdateStatus(ctx, id, in.Status, remark, time.Now().Format(TimeLayout))
	if err != nil {
		return fmt.Errorf("%w: %s", ErrInternal, err.Error())
	}
	if affected == 0 {
		return ErrNotFound
	}
	return nil
}

// Delete 删除一条留言。
func (s *Service) Delete(ctx context.Context, rawID string) error {
	id, err := parseID(rawID)
	if err != nil {
		return err
	}

	affected, err := s.repo.Delete(ctx, id)
	if err != nil {
		return fmt.Errorf("%w: %s", ErrInternal, err.Error())
	}
	if affected == 0 {
		return ErrNotFound
	}
	return nil
}

// UnreadCount 统计待跟进（未处理）的留言数量，用于后台角标。
func (s *Service) UnreadCount(ctx context.Context) (int64, error) {
	count, err := s.repo.CountByStatus(ctx, StatusPending)
	if err != nil {
		return 0, fmt.Errorf("%w: %s", ErrInternal, err.Error())
	}
	return count, nil
}

// normalizeSubmitInput 校验并规范化表单入参。
//
// 公开接口的入参一律按「不可信」处理：长度截断、类型收敛、错误文案可直接展示给用户。
func normalizeSubmitInput(in SubmitInput) (SubmitInput, error) {
	name := strings.TrimSpace(in.Name)
	if name == "" {
		return SubmitInput{}, fmt.Errorf("%w: 请填写您的姓名", ErrInvalidInput)
	}
	if utf8.RuneCountInString(name) > maxNameLen {
		return SubmitInput{}, fmt.Errorf("%w: 姓名过长（最多 %d 字）", ErrInvalidInput, maxNameLen)
	}

	phone, err := normalizePhone(in.Phone)
	if err != nil {
		return SubmitInput{}, err
	}

	company := truncateRunes(strings.TrimSpace(in.Company), maxCompanyLen)

	demands := make([]string, 0, len(in.DemandTypes))
	seenDemand := make(map[string]struct{}, len(in.DemandTypes))
	for _, item := range in.DemandTypes {
		v := truncateRunes(strings.TrimSpace(item), 32)
		if v == "" {
			continue
		}
		// 去重按大小写不敏感比较（"Web" 与 "web" 视为同一项），但保留用户输入的原始写法
		key := strings.ToLower(v)
		if _, ok := seenDemand[key]; ok {
			continue
		}
		seenDemand[key] = struct{}{}
		demands = append(demands, v)
		if len(demands) >= maxDemandItems {
			break
		}
	}
	if joined := strings.Join(demands, ","); utf8.RuneCountInString(joined) > maxDemandLen {
		return SubmitInput{}, fmt.Errorf("%w: 需求类型过多", ErrInvalidInput)
	}

	message := strings.TrimSpace(in.Message)
	if utf8.RuneCountInString(message) < minMessageLen {
		return SubmitInput{}, fmt.Errorf("%w: 请把需求描述得更具体一些（至少 %d 个字）", ErrInvalidInput, minMessageLen)
	}
	if utf8.RuneCountInString(message) > maxMessageLen {
		return SubmitInput{}, fmt.Errorf("%w: 需求描述过长（最多 %d 字）", ErrInvalidInput, maxMessageLen)
	}

	source := truncateRunes(strings.TrimSpace(in.Source), maxSourceLen)
	if source == "" {
		source = defaultSource
	}

	return SubmitInput{
		Name:        name,
		Phone:       phone,
		Company:     company,
		DemandTypes: demands,
		Message:     message,
		Source:      source,
		PageURL:     truncateRunes(strings.TrimSpace(in.PageURL), maxPageURLLen),
		IP:          truncateRunes(strings.TrimSpace(in.IP), 64),
		UserAgent:   truncateRunes(strings.TrimSpace(in.UserAgent), maxUALen),
		Honeypot:    "",
	}, nil
}

func normalizeFeedbackInput(in FeedbackInput) (FeedbackInput, error) {
	if in.UserID <= 0 {
		return FeedbackInput{}, fmt.Errorf("%w: 请先登录后再提交反馈", ErrInvalidInput)
	}
	username := truncateRunes(strings.TrimSpace(in.Username), maxNameLen)
	if username == "" {
		username = fmt.Sprintf("用户%d", in.UserID)
	}
	feedbackType := truncateRunes(strings.TrimSpace(in.Type), 32)
	if feedbackType == "" {
		feedbackType = "其他"
	}
	message := strings.TrimSpace(in.Message)
	if utf8.RuneCountInString(message) < minFeedbackLen {
		return FeedbackInput{}, fmt.Errorf("%w: 请填写至少 %d 个字的反馈内容", ErrInvalidInput, minFeedbackLen)
	}
	if utf8.RuneCountInString(message) > maxFeedbackLen {
		return FeedbackInput{}, fmt.Errorf("%w: 反馈内容过长（最多 %d 字）", ErrInvalidInput, maxFeedbackLen)
	}
	contact := truncateRunes(strings.TrimSpace(in.Contact), maxContactLen)
	source := truncateRunes(strings.TrimSpace(in.Source), maxSourceLen)
	if source == "" {
		source = feedbackSource
	}
	pageURL := truncateRunes(strings.TrimSpace(in.PageURL), maxPageURLLen)
	if !strings.HasPrefix(pageURL, "http://") && !strings.HasPrefix(pageURL, "https://") {
		pageURL = ""
	}
	return FeedbackInput{
		UserID:    in.UserID,
		Username:  username,
		Type:      feedbackType,
		Message:   message,
		Contact:   contact,
		PageURL:   pageURL,
		Source:    source,
		IP:        truncateRunes(strings.TrimSpace(in.IP), 64),
		UserAgent: truncateRunes(strings.TrimSpace(in.UserAgent), maxUALen),
		Honeypot:  "",
	}, nil
}

// normalizePhone 校验联系电话：允许数字与 - + ( ) 空格，数字个数需在合理区间。
func normalizePhone(raw string) (string, error) {
	v := strings.TrimSpace(raw)
	if v == "" {
		return "", fmt.Errorf("%w: 请填写联系电话", ErrInvalidInput)
	}
	if utf8.RuneCountInString(v) > maxPhoneLen {
		return "", fmt.Errorf("%w: 联系电话过长", ErrInvalidInput)
	}

	digits := 0
	for _, r := range v {
		switch {
		case r >= '0' && r <= '9':
			digits++
		case r == '-' || r == ' ' || r == '+' || r == '(' || r == ')' || r == '（' || r == '）':
			// 允许的分隔符
		default:
			return "", fmt.Errorf("%w: 联系电话只能包含数字与 - + ( ) 符号", ErrInvalidInput)
		}
	}
	if digits < minPhoneDigits || digits > maxPhoneDigits {
		return "", fmt.Errorf("%w: 请填写正确的联系电话", ErrInvalidInput)
	}
	return v, nil
}

// parseID 解析路径参数里的留言 ID。
func parseID(raw string) (uint, error) {
	v := strings.TrimSpace(raw)
	id, err := strconv.ParseUint(v, 10, 64)
	if err != nil || id == 0 {
		return 0, ErrInvalidID
	}
	return uint(id), nil
}

// truncateRunes 按字符（而非字节）截断，避免把多字节字符切成半个。
func truncateRunes(s string, limit int) string {
	if limit <= 0 || utf8.RuneCountInString(s) <= limit {
		return s
	}
	return string([]rune(s)[:limit])
}

// warnedProxyIP 只在进程内提示一次「来源 IP 不是公网地址」，避免日志被刷爆。
var warnedProxyIP sync.Once

// isPublicIP 判断来源地址是否为公网地址。
//
// 为什么需要这个判断：后端 TRUSTED_PROXIES 为空时（默认值）gin 不信任任何代理，
// ClientIP() 取的是**直连地址**。官网走 nginx 反向代理后，直连地址就是 nginx 自己的
// 内网 IP —— 所有人共用一个来源，按 IP 每小时限流会退化成「全站每小时只能提交 N 条」，
// 真实客户会被静默挡在门外。
//
// 因此：只有公网来源才施加「每 IP 每小时」的封顶；内网/回环来源直接放行，
// 同时提示一次「请把 nginx 地址加入 TRUSTED_PROXIES」。全局限流中间件仍然生效，
// 接口不会因此失去保护。
func isPublicIP(raw string) bool {
	ip := net.ParseIP(strings.TrimSpace(raw))
	if ip == nil {
		// 解析不出来（例如空值）：不做每小时封顶，交给限流中间件兜底
		return false
	}
	isPublic := !(ip.IsLoopback() || ip.IsPrivate() || ip.IsLinkLocalUnicast() ||
		ip.IsLinkLocalMulticast() || ip.IsUnspecified() || ip.IsMulticast())
	if !isPublic {
		warnedProxyIP.Do(func() {
			slog.Warn("官网留言来源 IP 不是公网地址，已跳过分小时封顶；"+
				"如后端位于 nginx 之后，请把 nginx 地址加入 TRUSTED_PROXIES，否则所有访客会共用一个来源",
				"clientIP", raw)
		})
	}
	return isPublic
}
