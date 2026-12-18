package notification

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"time"
	"unicode/utf8"
)

// 领域错误：由 handler 映射为业务码，service 不感知 HTTP。
var (
	// ErrNotFound 通知不存在。
	ErrNotFound = errors.New("通知不存在")
	// ErrInvalidInput 入参不满足业务规则。
	ErrInvalidInput = errors.New("参数不合法")
)

// 长度上限与数据库列宽保持一致（按字符数而非字节数校验，中文不会被误判）。
const (
	maxTitleLen   = 200
	maxContentLen = 1000
	maxLinkLen    = 255
	maxBatchIDs   = 200
)

// Service 通知业务编排：校验、默认值、分页兜底。
type Service struct {
	repo *Repository
}

// NewService 创建通知服务。
func NewService(repo *Repository) *Service { return &Service{repo: repo} }

// Publish 投递一条通知（供 website / order / license 等领域调用）。
//
// 只做业务校验，不回读数据库；调用方可以忽略返回的通知对象。
func (s *Service) Publish(ctx context.Context, in PublishInput) (*Notification, error) {
	title := strings.TrimSpace(in.Title)
	if title == "" {
		return nil, fmt.Errorf("%w: 通知标题不能为空", ErrInvalidInput)
	}
	if utf8.RuneCountInString(title) > maxTitleLen {
		return nil, fmt.Errorf("%w: 通知标题不能超过 %d 字", ErrInvalidInput, maxTitleLen)
	}

	content := strings.TrimSpace(in.Content)
	if utf8.RuneCountInString(content) > maxContentLen {
		return nil, fmt.Errorf("%w: 通知内容不能超过 %d 字", ErrInvalidInput, maxContentLen)
	}

	link := strings.TrimSpace(in.Link)
	if utf8.RuneCountInString(link) > maxLinkLen {
		return nil, fmt.Errorf("%w: 跳转地址不能超过 %d 字符", ErrInvalidInput, maxLinkLen)
	}

	n := &Notification{
		Title:       title,
		Content:     content,
		Type:        normalizeType(in.Type),
		Level:       normalizeLevel(in.Level),
		BizType:     strings.TrimSpace(in.BizType),
		BizID:       strings.TrimSpace(in.BizID),
		Link:        link,
		PublisherID: in.PublisherID,
		Publisher:   strings.TrimSpace(in.Publisher),
		CreateTime:  time.Now().Format(TimeLayout),
	}
	if err := s.repo.Create(ctx, n); err != nil {
		return nil, err
	}
	return n, nil
}

// Create 后台手动发布通知。
func (s *Service) Create(ctx context.Context, req CreateRequest, publisherID int64, publisher string) (*Notification, error) {
	return s.Publish(ctx, PublishInput{
		Title:       req.Title,
		Content:     req.Content,
		Type:        req.Type,
		Level:       req.Level,
		BizType:     "manual",
		Link:        req.Link,
		PublisherID: publisherID,
		Publisher:   publisher,
	})
}

// List 当前用户的通知列表。
func (s *Service) List(ctx context.Context, userID int64, q ListQuery) (*ListResult, error) {
	if userID <= 0 {
		return nil, fmt.Errorf("%w: 缺少用户身份", ErrInvalidInput)
	}
	q.PageNum, q.PageSize = normalizePage(q.PageNum, q.PageSize)
	rows, total, err := s.repo.List(ctx, userID, q)
	if err != nil {
		return nil, err
	}
	if rows == nil {
		rows = []Item{}
	}
	return &ListResult{Rows: rows, Total: total}, nil
}

// UnreadCount 当前用户未读数。
func (s *Service) UnreadCount(ctx context.Context, userID int64) (int64, error) {
	if userID <= 0 {
		return 0, fmt.Errorf("%w: 缺少用户身份", ErrInvalidInput)
	}
	return s.repo.UnreadCount(ctx, userID)
}

// MarkRead 批量标记已读。
func (s *Service) MarkRead(ctx context.Context, userID int64, ids []int64) error {
	clean, err := normalizeIDs(ids)
	if err != nil {
		return err
	}
	return s.repo.MarkRead(ctx, userID, clean)
}

// MarkAllRead 全部标记已读。
func (s *Service) MarkAllRead(ctx context.Context, userID int64) error {
	if userID <= 0 {
		return fmt.Errorf("%w: 缺少用户身份", ErrInvalidInput)
	}
	return s.repo.MarkAllRead(ctx, userID)
}

// Hide 批量隐藏（「清空」单条）。
func (s *Service) Hide(ctx context.Context, userID int64, ids []int64) error {
	clean, err := normalizeIDs(ids)
	if err != nil {
		return err
	}
	return s.repo.Hide(ctx, userID, clean)
}

// HideAll 清空当前用户的全部通知。
func (s *Service) HideAll(ctx context.Context, userID int64) error {
	if userID <= 0 {
		return fmt.Errorf("%w: 缺少用户身份", ErrInvalidInput)
	}
	return s.repo.HideAll(ctx, userID)
}

// Delete 后台删除一条通知（所有用户都不再可见）。
func (s *Service) Delete(ctx context.Context, id int64) error {
	if id <= 0 {
		return fmt.Errorf("%w: 缺少通知ID", ErrInvalidInput)
	}
	affected, err := s.repo.Delete(ctx, id)
	if err != nil {
		return err
	}
	if affected == 0 {
		return ErrNotFound
	}
	return nil
}

// normalizeType 白名单之外的类型一律按 system 处理，避免脏数据让前端渲染出未知标签。
func normalizeType(t string) string {
	switch strings.TrimSpace(t) {
	case TypeWebsite:
		return TypeWebsite
	case TypeOrder:
		return TypeOrder
	case TypeSecurity:
		return TypeSecurity
	case TypeSystem:
		return TypeSystem
	default:
		return TypeSystem
	}
}

// normalizeLevel 同上，未知级别按 info 处理。
func normalizeLevel(l string) string {
	switch strings.TrimSpace(l) {
	case LevelSuccess:
		return LevelSuccess
	case LevelWarning:
		return LevelWarning
	case LevelDanger:
		return LevelDanger
	case LevelInfo:
		return LevelInfo
	default:
		return LevelInfo
	}
}

// normalizeIDs 去重、去非法值并限制批量大小。
func normalizeIDs(ids []int64) ([]int64, error) {
	if len(ids) == 0 {
		return nil, fmt.Errorf("%w: 缺少通知ID", ErrInvalidInput)
	}
	if len(ids) > maxBatchIDs {
		return nil, fmt.Errorf("%w: 单次最多操作 %d 条", ErrInvalidInput, maxBatchIDs)
	}
	seen := make(map[int64]struct{}, len(ids))
	out := make([]int64, 0, len(ids))
	for _, id := range ids {
		if id <= 0 {
			continue
		}
		if _, ok := seen[id]; ok {
			continue
		}
		seen[id] = struct{}{}
		out = append(out, id)
	}
	if len(out) == 0 {
		return nil, fmt.Errorf("%w: 缺少通知ID", ErrInvalidInput)
	}
	return out, nil
}

// normalizePage 页码从 1 开始，单页上限 50，异常值回落到默认值。
func normalizePage(pageNum, pageSize int) (int, int) {
	if pageNum <= 0 {
		pageNum = 1
	}
	if pageSize <= 0 {
		pageSize = 10
	}
	if pageSize > 50 {
		pageSize = 50
	}
	return pageNum, pageSize
}
