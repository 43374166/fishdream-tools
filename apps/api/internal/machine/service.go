package machine

import (
	"context"
	"errors"
	"time"

	"gorm.io/gorm"
)

// 领域错误。
var (
	ErrNotFound           = errors.New("机台不存在")
	ErrMissingID          = errors.New("缺少机台ID")
	ErrInvalidInput       = errors.New("参数不合法")
	ErrInvalidStatus      = errors.New("无效的机台状态")
	ErrOrderNotFound      = errors.New("订单不存在或不属于当前用户")
	ErrInvalidEmployeeIDs = errors.New("分配员工不存在或不属于当前用户")
)

// Service 机台业务编排。
type Service struct {
	repo *Repository
}

// NewService 创建机台服务。
func NewService(repo *Repository) *Service { return &Service{repo: repo} }

// StartInput 开机（同时派单/分配员工）入参。
type StartInput struct {
	ID          uint
	OrderID     *uint
	EmployeeIDs string
	Remark      string
}

// AssignOrderInput 换单/派单入参。
type AssignOrderInput struct {
	ID      uint
	OrderID uint
}

// AssignEmployeesInput 分配员工入参。
type AssignEmployeesInput struct {
	ID          uint
	EmployeeIDs string
}

// UpdateStatusInput 状态变更入参。
type UpdateStatusInput struct {
	ID     uint
	Status string
	Note   string
}

// List 查询用户全部机台（首次访问自动播种 37 台）。
func (s *Service) List(ctx context.Context, userID int) ([]Machine, error) {
	if err := s.repo.EnsureSeeded(ctx, userID); err != nil {
		return nil, err
	}
	return s.repo.List(ctx, userID)
}

// Start 开机：设置运行状态，可选派单与分配员工。
func (s *Service) Start(ctx context.Context, userID int, in StartInput) (*Machine, error) {
	if in.ID == 0 {
		return nil, ErrMissingID
	}
	if _, err := s.repo.FindByID(ctx, in.ID, userID); err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrNotFound
		}
		return nil, err
	}

	normalized, ids, err := parseIDs(in.EmployeeIDs)
	if err != nil {
		return nil, err
	}
	if err := s.validateEmployees(ctx, userID, ids); err != nil {
		return nil, err
	}

	now := time.Now().Format(TimeLayout)
	values := map[string]any{
		"status":         StatusRunning,
		"status_note":    in.Remark,
		"employee_ids":   normalized,
		"run_started_at": now,
	}

	if in.OrderID != nil && *in.OrderID > 0 {
		o, err := s.repo.FindOrder(ctx, *in.OrderID, userID)
		if err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return nil, ErrOrderNotFound
			}
			return nil, err
		}
		values["current_order_id"] = o.ID
		values["current_order_no"] = o.OrderNo
		values["current_order_spec"] = o.Specification
		values["speed"] = o.SpindleSpeed
	} else {
		// 开机但不派单：清掉旧订单，避免机台显示上一单
		values["current_order_id"] = nil
		values["current_order_no"] = ""
		values["current_order_spec"] = ""
		values["speed"] = 0
	}

	if _, err := s.repo.UpdateColumns(ctx, in.ID, userID, values); err != nil {
		return nil, err
	}
	return s.repo.FindByID(ctx, in.ID, userID)
}

// AssignOrder 给机台派单/换单。
func (s *Service) AssignOrder(ctx context.Context, userID int, in AssignOrderInput) (*Machine, error) {
	if in.ID == 0 {
		return nil, ErrMissingID
	}
	if in.OrderID == 0 {
		return nil, errors.Join(ErrInvalidInput, errors.New("请选择要分发的订单"))
	}
	m, err := s.repo.FindByID(ctx, in.ID, userID)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrNotFound
		}
		return nil, err
	}
	o, err := s.repo.FindOrder(ctx, in.OrderID, userID)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrOrderNotFound
		}
		return nil, err
	}

	values := map[string]any{
		"current_order_id":   o.ID,
		"current_order_no":   o.OrderNo,
		"current_order_spec": o.Specification,
		"speed":              0,
	}
	// 闲置机台派单即视为开机；故障/保养机台保留原状态，修好后再恢复运行。
	if m.Status == StatusIdle || m.Status == "" {
		values["status"] = StatusRunning
		values["run_started_at"] = time.Now().Format(TimeLayout)
		values["status_note"] = ""
		values["speed"] = o.SpindleSpeed
	} else if m.Status == StatusRunning {
		values["speed"] = o.SpindleSpeed
	}
	if _, err := s.repo.UpdateColumns(ctx, in.ID, userID, values); err != nil {
		return nil, err
	}
	return s.repo.FindByID(ctx, in.ID, userID)
}

// AssignEmployees 给机台分配员工。
func (s *Service) AssignEmployees(ctx context.Context, userID int, in AssignEmployeesInput) (*Machine, error) {
	if in.ID == 0 {
		return nil, ErrMissingID
	}
	normalized, ids, err := parseIDs(in.EmployeeIDs)
	if err != nil {
		return nil, err
	}
	if err := s.validateEmployees(ctx, userID, ids); err != nil {
		return nil, err
	}
	if _, err := s.repo.UpdateColumns(ctx, in.ID, userID, map[string]any{
		"employee_ids": normalized,
	}); err != nil {
		return nil, err
	}
	return s.repo.FindByID(ctx, in.ID, userID)
}

// UpdateStatus 变更机台状态。
func (s *Service) UpdateStatus(ctx context.Context, userID int, in UpdateStatusInput) (*Machine, error) {
	if in.ID == 0 {
		return nil, ErrMissingID
	}
	if !IsValidStatus(in.Status) {
		return nil, ErrInvalidStatus
	}
	m, err := s.repo.FindByID(ctx, in.ID, userID)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrNotFound
		}
		return nil, err
	}

	values := map[string]any{
		"status":      in.Status,
		"status_note": in.Note,
	}
	switch in.Status {
	case StatusIdle:
		// 停机结束当前订单，但保留机台分配的人员，便于下次开机沿用
		values["current_order_id"] = nil
		values["current_order_no"] = ""
		values["current_order_spec"] = ""
		values["speed"] = 0
		values["run_started_at"] = ""
	case StatusFault, StatusMaintenance:
		values["speed"] = 0
	case StatusRunning:
		values["status_note"] = ""
		// 从故障/保养恢复时，按当前订单把锭速补回来（故障时会清零）
		if m.CurrentOrderID != nil {
			if o, err := s.repo.FindOrder(ctx, *m.CurrentOrderID, userID); err == nil {
				values["speed"] = o.SpindleSpeed
			}
		}
	}
	if _, err := s.repo.UpdateColumns(ctx, in.ID, userID, values); err != nil {
		return nil, err
	}
	return s.repo.FindByID(ctx, in.ID, userID)
}

func (s *Service) validateEmployees(ctx context.Context, userID int, ids []uint) error {
	if len(ids) == 0 {
		return nil
	}
	count, err := s.repo.CountEmployees(ctx, userID, ids)
	if err != nil {
		return err
	}
	if int(count) != len(ids) {
		return ErrInvalidEmployeeIDs
	}
	return nil
}
