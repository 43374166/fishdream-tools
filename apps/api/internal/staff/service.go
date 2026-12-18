package staff

import (
	"context"
	"errors"
	"strings"
	"time"

	"gorm.io/gorm"
)

// 领域错误。
var (
	ErrNotFound     = errors.New("员工不存在")
	ErrMissingID    = errors.New("缺少员工ID")
	ErrInvalidInput = errors.New("参数不合法")
)

// Service 员工业务编排。
type Service struct {
	repo *Repository
}

// NewService 创建员工服务。
func NewService(repo *Repository) *Service { return &Service{repo: repo} }

// ListQuery 列表入参。
type ListQuery struct {
	UserID   int
	PageNum  int
	PageSize int
	Keyword  string
	Status   *int
}

// ListResult 列表结果。
type ListResult struct {
	Rows  []Employee
	Total int64
}

// List 分页查询。
func (s *Service) List(ctx context.Context, q ListQuery) (*ListResult, error) {
	offset := 0
	if q.PageNum > 1 {
		offset = (q.PageNum - 1) * q.PageSize
		if offset < 0 {
			offset = 0
		}
	}
	rows, total, err := s.repo.List(ctx, ListFilter{
		UserID: q.UserID, Keyword: q.Keyword, Status: q.Status,
		Offset: offset, Limit: q.PageSize,
	})
	if err != nil {
		return nil, err
	}
	return &ListResult{Rows: rows, Total: total}, nil
}

// Options 在职员工下拉数据。
func (s *Service) Options(ctx context.Context, userID int) ([]Employee, error) {
	return s.repo.ListActive(ctx, userID)
}

// Create 新增员工。
func (s *Service) Create(ctx context.Context, e *Employee) (*Employee, error) {
	e.ID = nil
	e.Name = strings.TrimSpace(e.Name)
	e.EmployeeNo = strings.TrimSpace(e.EmployeeNo)
	e.Phone = strings.TrimSpace(e.Phone)
	e.Position = strings.TrimSpace(e.Position)
	e.Shift = strings.TrimSpace(e.Shift)
	e.WorkStartTime = normalizeClock(e.WorkStartTime)
	e.WorkEndTime = normalizeClock(e.WorkEndTime)
	if e.ShiftDays < 0 {
		e.ShiftDays = 0
	}
	if e.ShiftDays > 365 {
		e.ShiftDays = 365
	}
	if e.Name == "" {
		return nil, errors.Join(ErrInvalidInput, errors.New("员工姓名不能为空"))
	}
	if e.Status != 0 {
		e.Status = 1
	}
	now := time.Now().Format(TimeLayout)
	e.CreateTime = now
	e.UpdateTime = now
	return e, nil
}

// CreateWithOwner 新增并校验工号唯一（userID 来自令牌）。
func (s *Service) CreateWithOwner(ctx context.Context, e *Employee, userID int) (*Employee, error) {
	e.UserID = userID
	if _, err := s.Create(ctx, e); err != nil {
		return nil, err
	}
	exists, err := s.repo.ExistsNo(ctx, userID, e.EmployeeNo, 0)
	if err != nil {
		return nil, err
	}
	if exists {
		return nil, errors.Join(ErrInvalidInput, errors.New("工号已被使用"))
	}
	if err := s.repo.Create(ctx, e); err != nil {
		return nil, err
	}
	return e, nil
}

// Update 更新员工。
func (s *Service) Update(ctx context.Context, e *Employee, userID int) (*Employee, error) {
	if e.ID == nil || *e.ID == 0 {
		return nil, ErrMissingID
	}
	e.UserID = userID
	e.Name = strings.TrimSpace(e.Name)
	e.EmployeeNo = strings.TrimSpace(e.EmployeeNo)
	e.Phone = strings.TrimSpace(e.Phone)
	e.Position = strings.TrimSpace(e.Position)
	e.Shift = strings.TrimSpace(e.Shift)
	e.WorkStartTime = normalizeClock(e.WorkStartTime)
	e.WorkEndTime = normalizeClock(e.WorkEndTime)
	if e.ShiftDays < 0 {
		e.ShiftDays = 0
	}
	if e.ShiftDays > 365 {
		e.ShiftDays = 365
	}
	if e.Name == "" {
		return nil, errors.Join(ErrInvalidInput, errors.New("员工姓名不能为空"))
	}
	exists, err := s.repo.ExistsNo(ctx, userID, e.EmployeeNo, *e.ID)
	if err != nil {
		return nil, err
	}
	if exists {
		return nil, errors.Join(ErrInvalidInput, errors.New("工号已被使用"))
	}
	e.UpdateTime = time.Now().Format(TimeLayout)
	affected, err := s.repo.Update(ctx, e)
	if err != nil {
		return nil, err
	}
	if affected == 0 {
		return nil, ErrNotFound
	}
	return s.repo.FindByID(ctx, *e.ID, userID)
}

// Delete 删除员工。
func (s *Service) Delete(ctx context.Context, id uint, userID int) error {
	if id == 0 {
		return ErrMissingID
	}
	affected, err := s.repo.Delete(ctx, id, userID)
	if err != nil {
		return err
	}
	if affected == 0 {
		return ErrNotFound
	}
	return nil
}

// Detail 查询单个员工。
func (s *Service) Detail(ctx context.Context, id uint, userID int) (*Employee, error) {
	e, err := s.repo.FindByID(ctx, id, userID)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrNotFound
		}
		return nil, err
	}
	return e, nil
}

// normalizeClock 把前端 TimePicker 可能带秒的 HH:mm:ss 统一成 HH:mm。
// 空值保持为空，非法格式原样返回，交给前端展示，不做过度校验。
func normalizeClock(value string) string {
	value = strings.TrimSpace(value)
	if len(value) >= 5 {
		return value[:5]
	}
	return value
}
