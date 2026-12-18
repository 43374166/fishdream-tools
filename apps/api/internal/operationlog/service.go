package operationlog

import (
	"context"
	"errors"
	"fmt"
	"strings"
)

// 领域错误：由 handler 映射为业务码。
var (
	// ErrNotFound 日志不存在。
	ErrNotFound = errors.New("日志不存在")
	// ErrInvalidInput 入参不合法。
	ErrInvalidInput = errors.New("参数不合法")
)

// 批量删除上限，避免一条请求删掉整张表。
const maxBatchIDs = 500

// Service 操作日志业务编排。
type Service struct {
	repo *Repository
}

// NewService 创建操作日志服务。
func NewService(repo *Repository) *Service { return &Service{repo: repo} }

// List 分页查询日志。
func (s *Service) List(ctx context.Context, q ListQuery) (*ListResult, error) {
	q.PageNum, q.PageSize = normalizePage(q.PageNum, q.PageSize)
	rows, total, err := s.repo.List(ctx, q)
	if err != nil {
		return nil, err
	}
	if rows == nil {
		rows = []Log{}
	}
	return &ListResult{Rows: rows, Total: total}, nil
}

// Detail 查询单条日志。
func (s *Service) Detail(ctx context.Context, id int64) (*Log, error) {
	if id <= 0 {
		return nil, fmt.Errorf("%w: 日志ID不合法", ErrInvalidInput)
	}
	entry, err := s.repo.FindByID(ctx, id)
	if err != nil {
		return nil, ErrNotFound
	}
	return entry, nil
}

// Delete 批量删除日志，返回删除行数。
func (s *Service) Delete(ctx context.Context, ids []int64) (int64, error) {
	clean, err := normalizeIDs(ids)
	if err != nil {
		return 0, err
	}
	return s.repo.DeleteByIDs(ctx, clean)
}

// Clear 清空日志（可按时间点只删更早的）。
func (s *Service) Clear(ctx context.Context, before string) (int64, error) {
	return s.repo.Clear(ctx, strings.TrimSpace(before))
}

// normalizeIDs 去重、去非法值并限制批量大小。
func normalizeIDs(ids []int64) ([]int64, error) {
	if len(ids) == 0 {
		return nil, fmt.Errorf("%w: 缺少日志ID", ErrInvalidInput)
	}
	if len(ids) > maxBatchIDs {
		return nil, fmt.Errorf("%w: 单次最多删除 %d 条", ErrInvalidInput, maxBatchIDs)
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
		return nil, fmt.Errorf("%w: 缺少日志ID", ErrInvalidInput)
	}
	return out, nil
}

// normalizePage 页码从 1 开始，单页上限 100。
func normalizePage(pageNum, pageSize int) (int, int) {
	if pageNum <= 0 {
		pageNum = 1
	}
	if pageSize <= 0 {
		pageSize = 10
	}
	if pageSize > 100 {
		pageSize = 100
	}
	return pageNum, pageSize
}
