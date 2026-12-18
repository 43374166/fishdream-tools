package order

import (
	"context"
	"errors"
	"strings"
	"time"

	"gorm.io/gorm"
)

// 领域错误：由 handler 映射为业务码，service 不感知 HTTP。
var (
	// ErrNotFound 订单不存在或不属于当前用户
	ErrNotFound = errors.New("订单不存在")
	// ErrMissingID 缺少订单 ID
	ErrMissingID = errors.New("缺少订单ID")
	// ErrInvalidInput 输入不满足业务规则（如缺少必填工艺参数）
	ErrInvalidInput = errors.New("参数不合法")
	// ErrDuplicateOrderNo 订单编号重复
	ErrDuplicateOrderNo = errors.New("订单编号已存在")
)

// Service 订单业务编排：归属校验 + 工艺计算 + 仓储调用。
type Service struct {
	repo *Repository
}

// NewService 创建订单服务。
func NewService(repo *Repository) *Service { return &Service{repo: repo} }

// ListQuery 列表查询入参（由 handler 解析，已含鉴权后的 userID）。
type ListQuery struct {
	UserID    int
	PageNum   int
	PageSize  int
	OrderNo   string
	Model     string
	StartTime string
	EndTime   string
	OrderBy   string
	SortOrder string
}

// ListResult 列表结果。
type ListResult struct {
	Rows  []Order
	Total int64
}

// List 查询订单列表。
func (s *Service) List(ctx context.Context, q ListQuery) (*ListResult, error) {
	offset := 0
	if q.PageNum > 1 {
		offset = (q.PageNum - 1) * q.PageSize
		if offset < 0 {
			offset = 0
		}
	}
	rows, total, err := s.repo.List(ctx, ListFilter{
		UserID:    q.UserID,
		OrderNo:   q.OrderNo,
		Model:     q.Model,
		StartTime: q.StartTime,
		EndTime:   q.EndTime,
		OrderBy:   q.OrderBy,
		SortOrder: q.SortOrder,
		Offset:    offset,
		Limit:     q.PageSize,
	})
	if err != nil {
		return nil, err
	}
	return &ListResult{Rows: rows, Total: total}, nil
}

// Create 创建订单：注入归属与默认工艺参数，执行计算后落库。
func (s *Service) Create(ctx context.Context, in *Order) (*Order, error) {
	// 主键必须由服务端生成，防止客户端传 id 造成「创建」变「覆盖」
	in.ID = nil
	in.OrderNo = strings.TrimSpace(in.OrderNo)
	if in.OrderNo == "" {
		return nil, errors.Join(ErrInvalidInput, errors.New("订单编号不能为空"))
	}
	exists, err := s.repo.ExistsOrderNo(ctx, in.UserID, in.OrderNo, 0)
	if err != nil {
		return nil, err
	}
	if exists {
		return nil, ErrDuplicateOrderNo
	}
	// 保留前端传入的创建时间语义：统一以服务端时间为准
	in.CreateTime = time.Now().Format(TimeLayout)
	in.UpdateTime = in.CreateTime
	// 工艺默认参数（原实现硬编码在 handler 中）
	in.StandardLength = defaultStandardLength
	in.WeightConversion = defaultWeightConversion
	in.TimeDays = defaultTimeDays

	if err := Calculate(in); err != nil {
		return nil, errors.Join(ErrInvalidInput, err)
	}
	if err := s.repo.Create(ctx, in); err != nil {
		return nil, err
	}
	return in, nil
}

// Update 更新订单：要求主键，重新计算工艺字段。
func (s *Service) Update(ctx context.Context, in *Order) (*Order, error) {
	if in.ID == nil || *in.ID == 0 {
		return nil, ErrMissingID
	}
	in.OrderNo = strings.TrimSpace(in.OrderNo)
	if in.OrderNo == "" {
		return nil, errors.Join(ErrInvalidInput, errors.New("订单编号不能为空"))
	}
	exists, err := s.repo.ExistsOrderNo(ctx, in.UserID, in.OrderNo, *in.ID)
	if err != nil {
		return nil, err
	}
	if exists {
		return nil, ErrDuplicateOrderNo
	}
	in.UpdateTime = time.Now().Format(TimeLayout)
	if err := Calculate(in); err != nil {
		return nil, errors.Join(ErrInvalidInput, err)
	}
	affected, err := s.repo.Update(ctx, in)
	if err != nil {
		return nil, err
	}
	if affected == 0 {
		return nil, ErrNotFound
	}
	updated, err := s.repo.FindByID(ctx, *in.ID, in.UserID)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrNotFound
		}
		return nil, err
	}
	return updated, nil
}

// Delete 删除订单：必须显式指定主键，避免退化为按用户全量删除。
func (s *Service) Delete(ctx context.Context, id *uint, userID int) error {
	if id == nil || *id == 0 {
		return ErrMissingID
	}
	affected, err := s.repo.Delete(ctx, *id, userID)
	if err != nil {
		return err
	}
	if affected == 0 {
		return ErrNotFound
	}
	return nil
}

// Detail 查询订单详情（按归属过滤）。
func (s *Service) Detail(ctx context.Context, id string, userID int) (*Order, error) {
	o, err := s.repo.FindByID(ctx, id, userID)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrNotFound
		}
		return nil, err
	}
	return o, nil
}
