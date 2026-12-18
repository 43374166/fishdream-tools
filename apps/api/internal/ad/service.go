package ad

import (
	"context"
	"errors"
	"fmt"
	"strconv"
	"strings"
	"time"
	"unicode/utf8"
)

// 领域错误：由 handler 映射为业务码，service 不感知 HTTP。
var (
	// ErrNotFound 广告不存在
	ErrNotFound = errors.New("广告不存在")
	// ErrInvalidID 路径里的广告 ID 不是合法的正整数
	ErrInvalidID = errors.New("无效的ID格式")
	// ErrInvalidInput 输入不满足业务规则（标题、图片地址、投放时间等）
	ErrInvalidInput = errors.New("参数不合法")
	// ErrSave 校验通过但入库失败
	ErrSave = errors.New("广告保存失败")
	// ErrInternal 其它服务端内部错误
	ErrInternal = errors.New("服务内部错误")
)

// 字段长度上限，与 internal/ad/model.go 的列定义保持一致。
const (
	maxTitleLen  = 128
	maxURLLen    = 512
	maxRemarkLen = 255
	// maxSort 排序值上限：只是为了防止把 int 写溢出，业务上远用不到
	maxSort = 999999

	// 公开接口的条数限制：默认 5 条，最多 20 条（避免一次拉走整张表）
	defaultPublicLimit = 5
	maxPublicLimit     = 20
)

// adStore 广告存储行为，由 *Repository 实现。
//
// 抽成接口的目的：让「校验 → 落库」的用例可以在没有 MySQL 的情况下跑完整条链路
// （测试里注入假实现），生产路径注入的仍然是 *Repository。
type adStore interface {
	Create(ctx context.Context, ad *Ad) error
	Update(ctx context.Context, ad *Ad) error
	GetByID(ctx context.Context, id uint) (*Ad, error)
	List(ctx context.Context, f ListFilter) ([]Ad, int64, error)
	ListActive(ctx context.Context, position, now string, limit int) ([]Ad, error)
	UpdateStatus(ctx context.Context, id uint, status int, updateTime string) (int64, error)
	Delete(ctx context.Context, id uint) (int64, error)
}

// Service 广告业务编排：入参校验 + 数据访问。
type Service struct {
	repo adStore
}

// NewService 创建广告服务。
func NewService(repo *Repository) *Service { return newServiceWithStore(repo) }

// newServiceWithStore 供本包测试注入假存储。
func newServiceWithStore(store adStore) *Service { return &Service{repo: store} }

// Positions 返回全部合法广告位（后台下拉框使用）。
func (s *Service) Positions() []PositionOption { return PositionOptions }

// List 后台分页查询。
func (s *Service) List(ctx context.Context, q ListQuery) (*ListResult, error) {
	if q.Status != nil && !IsValidStatus(*q.Status) {
		return nil, fmt.Errorf("%w: 状态只能是 0（停用）或 1（启用）", ErrInvalidInput)
	}
	if q.Position != "" && !IsValidPosition(q.Position) {
		return nil, fmt.Errorf("%w: 未知的广告位 %s", ErrInvalidInput, q.Position)
	}

	rows, total, err := s.repo.List(ctx, ListFilter{
		Keyword:  strings.TrimSpace(q.Keyword),
		Position: strings.TrimSpace(q.Position),
		Status:   q.Status,
		Offset:   offsetOf(q.PageNum, q.PageSize),
		Limit:    q.PageSize,
	})
	if err != nil {
		return nil, fmt.Errorf("%w: 查询广告列表失败: %s", ErrInternal, err.Error())
	}
	return &ListResult{Rows: rows, Total: total}, nil
}

// Detail 查询单条广告。
func (s *Service) Detail(ctx context.Context, rawID string) (*Ad, error) {
	id, err := parseID(rawID)
	if err != nil {
		return nil, err
	}
	record, err := s.repo.GetByID(ctx, id)
	if err != nil {
		if errors.Is(err, ErrNotFound) {
			return nil, ErrNotFound
		}
		return nil, fmt.Errorf("%w: 查询广告失败: %s", ErrInternal, err.Error())
	}
	return record, nil
}

// Create 新增广告。
func (s *Service) Create(ctx context.Context, p SaveParams) (*Ad, error) {
	norm, err := normalizeSave(p)
	if err != nil {
		return nil, err
	}

	now := time.Now().Format(TimeLayout)
	record := &Ad{
		Title:      norm.Title,
		ImageURL:   norm.ImageURL,
		LinkURL:    norm.LinkURL,
		Position:   norm.Position,
		Sort:       norm.Sort,
		Status:     norm.Status,
		StartTime:  norm.StartTime,
		EndTime:    norm.EndTime,
		Remark:     norm.Remark,
		CreateTime: now,
		UpdateTime: now,
	}
	if err := s.repo.Create(ctx, record); err != nil {
		return nil, fmt.Errorf("%w: 写入广告失败: %s", ErrSave, err.Error())
	}
	return record, nil
}

// Update 修改广告。
func (s *Service) Update(ctx context.Context, rawID string, p SaveParams) error {
	id, err := parseID(rawID)
	if err != nil {
		return err
	}
	norm, err := normalizeSave(p)
	if err != nil {
		return err
	}
	// 先确认存在，避免「更新了 0 行」被当成成功
	if _, err := s.repo.GetByID(ctx, id); err != nil {
		if errors.Is(err, ErrNotFound) {
			return ErrNotFound
		}
		return fmt.Errorf("%w: 查询广告失败: %s", ErrInternal, err.Error())
	}

	record := &Ad{
		ID:         &id,
		Title:      norm.Title,
		ImageURL:   norm.ImageURL,
		LinkURL:    norm.LinkURL,
		Position:   norm.Position,
		Sort:       norm.Sort,
		Status:     norm.Status,
		StartTime:  norm.StartTime,
		EndTime:    norm.EndTime,
		Remark:     norm.Remark,
		UpdateTime: time.Now().Format(TimeLayout),
	}
	if err := s.repo.Update(ctx, record); err != nil {
		return fmt.Errorf("%w: 更新广告失败: %s", ErrSave, err.Error())
	}
	return nil
}

// UpdateStatus 单独切换启用 / 停用。
func (s *Service) UpdateStatus(ctx context.Context, rawID string, status int) error {
	id, err := parseID(rawID)
	if err != nil {
		return err
	}
	if !IsValidStatus(status) {
		return fmt.Errorf("%w: 状态只能是 0（停用）或 1（启用）", ErrInvalidInput)
	}

	rows, err := s.repo.UpdateStatus(ctx, id, status, time.Now().Format(TimeLayout))
	if err != nil {
		return fmt.Errorf("%w: 更新广告状态失败: %s", ErrSave, err.Error())
	}
	if rows == 0 {
		return ErrNotFound
	}
	return nil
}

// Delete 删除广告。
func (s *Service) Delete(ctx context.Context, rawID string) error {
	id, err := parseID(rawID)
	if err != nil {
		return err
	}
	rows, err := s.repo.Delete(ctx, id)
	if err != nil {
		return fmt.Errorf("%w: 删除广告失败: %s", ErrSave, err.Error())
	}
	if rows == 0 {
		return ErrNotFound
	}
	return nil
}

// PublicList 公开接口：按广告位返回当前生效的广告。
//
// 只返回启用且在投放时间窗内的记录；只暴露展示需要的字段（见 publicAd）。
func (s *Service) PublicList(ctx context.Context, p PublicListParams) ([]publicAd, error) {
	position := strings.TrimSpace(p.Position)
	if position == "" {
		position = PositionAppBanner
	}
	if !IsValidPosition(position) {
		return nil, fmt.Errorf("%w: 未知的广告位 %s", ErrInvalidInput, position)
	}

	limit := p.Limit
	if limit <= 0 {
		limit = defaultPublicLimit
	}
	if limit > maxPublicLimit {
		limit = maxPublicLimit
	}

	rows, err := s.repo.ListActive(ctx, position, time.Now().Format(TimeLayout), limit)
	if err != nil {
		return nil, fmt.Errorf("%w: 查询广告失败: %s", ErrInternal, err.Error())
	}

	out := make([]publicAd, 0, len(rows))
	for _, row := range rows {
		id := uint(0)
		if row.ID != nil {
			id = *row.ID
		}
		out = append(out, publicAd{
			ID:       id,
			Title:    row.Title,
			ImageURL: row.ImageURL,
			LinkURL:  row.LinkURL,
			Position: row.Position,
			Sort:     row.Sort,
		})
	}
	return out, nil
}

// publicAd 公开接口暴露的字段：刻意不含 remark / status / 时间戳等内部信息。
type publicAd struct {
	ID       uint   `json:"id"`
	Title    string `json:"title"`
	ImageURL string `json:"imageUrl"`
	LinkURL  string `json:"linkUrl"`
	Position string `json:"position"`
	Sort     int    `json:"sort"`
}

// normalizedAd 校验并规范化后的可写字段。
type normalizedAd struct {
	Title     string
	ImageURL  string
	LinkURL   string
	Position  string
	Sort      int
	Status    int
	StartTime string
	EndTime   string
	Remark    string
}

// normalizeSave 校验并规范化新增 / 修改入参。
func normalizeSave(p SaveParams) (*normalizedAd, error) {
	title := strings.TrimSpace(p.Title)
	if title == "" {
		return nil, fmt.Errorf("%w: 请填写广告标题", ErrInvalidInput)
	}
	if utf8.RuneCountInString(title) > maxTitleLen {
		return nil, fmt.Errorf("%w: 广告标题不能超过 %d 个字", ErrInvalidInput, maxTitleLen)
	}

	imageURL, err := normalizeURL(p.ImageURL, true)
	if err != nil {
		return nil, err
	}
	linkURL, err := normalizeURL(p.LinkURL, false)
	if err != nil {
		return nil, err
	}

	position := strings.TrimSpace(p.Position)
	if position == "" {
		position = PositionAppBanner
	}
	if !IsValidPosition(position) {
		return nil, fmt.Errorf("%w: 未知的广告位 %s", ErrInvalidInput, position)
	}

	if p.Sort < 0 || p.Sort > maxSort {
		return nil, fmt.Errorf("%w: 排序值必须在 0 - %d 之间", ErrInvalidInput, maxSort)
	}

	status := p.Status
	if !IsValidStatus(status) {
		return nil, fmt.Errorf("%w: 状态只能是 0（停用）或 1（启用）", ErrInvalidInput)
	}

	startTime, err := normalizeTime(p.StartTime)
	if err != nil {
		return nil, fmt.Errorf("%w: 投放开始时间格式不正确（应为 2026-09-27 12:00:00）", ErrInvalidInput)
	}
	endTime, err := normalizeTime(p.EndTime)
	if err != nil {
		return nil, fmt.Errorf("%w: 投放结束时间格式不正确（应为 2026-09-27 12:00:00）", ErrInvalidInput)
	}
	if startTime != "" && endTime != "" && endTime < startTime {
		return nil, fmt.Errorf("%w: 投放结束时间不能早于开始时间", ErrInvalidInput)
	}

	remark := strings.TrimSpace(p.Remark)
	if utf8.RuneCountInString(remark) > maxRemarkLen {
		return nil, fmt.Errorf("%w: 备注不能超过 %d 个字", ErrInvalidInput, maxRemarkLen)
	}

	return &normalizedAd{
		Title:     title,
		ImageURL:  imageURL,
		LinkURL:   linkURL,
		Position:  position,
		Sort:      p.Sort,
		Status:    status,
		StartTime: startTime,
		EndTime:   endTime,
		Remark:    remark,
	}, nil
}

// normalizeURL 校验图片 / 跳转地址：允许 http(s) 绝对地址或 / 开头的站内路径。
func normalizeURL(raw string, required bool) (string, error) {
	value := strings.TrimSpace(raw)
	if value == "" {
		if required {
			return "", fmt.Errorf("%w: 请填写广告图片地址", ErrInvalidInput)
		}
		return "", nil
	}
	if utf8.RuneCountInString(value) > maxURLLen {
		return "", fmt.Errorf("%w: 地址长度不能超过 %d 个字符", ErrInvalidInput, maxURLLen)
	}
	if strings.ContainsAny(value, " \t\r\n") {
		return "", fmt.Errorf("%w: 地址里不能包含空格或换行", ErrInvalidInput)
	}

	lower := strings.ToLower(value)
	if strings.HasPrefix(lower, "http://") || strings.HasPrefix(lower, "https://") {
		return value, nil
	}
	// 站内相对路径（例如 /uploads/20260927/xxx.png）必须紧跟斜杠且不能是协议相对地址
	if strings.HasPrefix(value, "/") && !strings.HasPrefix(value, "//") {
		return value, nil
	}
	return "", fmt.Errorf(
		"%w: 地址必须以 http:// 或 https:// 开头，或以 / 开头的站内路径",
		ErrInvalidInput,
	)
}

// normalizeTime 规范化投放时间：空字符串表示不限定。
func normalizeTime(raw string) (string, error) {
	value := strings.TrimSpace(raw)
	if value == "" {
		return "", nil
	}
	layouts := []string{
		TimeLayout,
		"2006-01-02T15:04:05",
		"2006-01-02 15:04",
		"2006-01-02",
	}
	for _, layout := range layouts {
		parsed, err := time.ParseInLocation(layout, value, time.Local)
		if err == nil {
			return parsed.Format(TimeLayout), nil
		}
	}
	return "", fmt.Errorf("时间格式不正确: %s", value)
}

// parseID 解析路径参数里的主键。
func parseID(raw string) (uint, error) {
	value := strings.TrimSpace(raw)
	if value == "" {
		return 0, ErrInvalidID
	}
	parsed, err := strconv.ParseUint(value, 10, 32)
	if err != nil || parsed == 0 {
		return 0, ErrInvalidID
	}
	return uint(parsed), nil
}

// offsetOf 计算 SQL offset，并做整型溢出保护。
func offsetOf(pageNum, pageSize int) int {
	if pageNum < 1 || pageSize < 1 {
		return 0
	}
	offset := (pageNum - 1) * pageSize
	if offset < 0 {
		return 0
	}
	return offset
}
