package staff

import (
	"context"
	"strings"

	"gorm.io/gorm"
)

// ListFilter 员工列表查询条件。
type ListFilter struct {
	UserID  int
	Keyword string
	Status  *int
	Offset  int
	Limit   int
}

// Repository 员工数据访问层。
type Repository struct {
	db *gorm.DB
}

// NewRepository 创建员工仓储。
func NewRepository(db *gorm.DB) *Repository { return &Repository{db: db} }

// List 分页查询员工。
func (r *Repository) List(ctx context.Context, f ListFilter) ([]Employee, int64, error) {
	db := r.db.WithContext(ctx).Model(&Employee{}).Where("user_id = ?", f.UserID)
	if kw := strings.TrimSpace(f.Keyword); kw != "" {
		like := "%" + escapeLike(kw) + "%"
		db = db.Where("(name LIKE ? OR employee_no LIKE ? OR phone LIKE ?)", like, like, like)
	}
	if f.Status != nil {
		db = db.Where("status = ?", *f.Status)
	}

	var total int64
	if err := db.Count(&total).Error; err != nil {
		return nil, 0, err
	}

	rows := make([]Employee, 0, f.Limit)
	if err := db.
		Order("status DESC, id ASC").
		Offset(f.Offset).Limit(f.Limit).
		Find(&rows).Error; err != nil {
		return nil, 0, err
	}
	return rows, total, nil
}

// ListActive 查询全部在职员工（供下拉选择）。
func (r *Repository) ListActive(ctx context.Context, userID int) ([]Employee, error) {
	rows := make([]Employee, 0, 64)
	if err := r.db.WithContext(ctx).
		Where("user_id = ? AND status = 1", userID).
		Order("id ASC").
		Find(&rows).Error; err != nil {
		return nil, err
	}
	return rows, nil
}

// FindByID 按主键 + 归属查询。
func (r *Repository) FindByID(ctx context.Context, id uint, userID int) (*Employee, error) {
	var e Employee
	if err := r.db.WithContext(ctx).
		Where("id = ? AND user_id = ?", id, userID).
		First(&e).Error; err != nil {
		return nil, err
	}
	return &e, nil
}

// ExistsNo 判断工号是否已被同用户占用（exceptID=0 表示新增）。
func (r *Repository) ExistsNo(ctx context.Context, userID int, no string, exceptID uint) (bool, error) {
	if strings.TrimSpace(no) == "" {
		return false, nil
	}
	var count int64
	db := r.db.WithContext(ctx).Model(&Employee{}).
		Where("user_id = ? AND employee_no = ?", userID, strings.TrimSpace(no))
	if exceptID > 0 {
		db = db.Where("id <> ?", exceptID)
	}
	if err := db.Count(&count).Error; err != nil {
		return false, err
	}
	return count > 0, nil
}

// Create 新增员工。
func (r *Repository) Create(ctx context.Context, e *Employee) error {
	return r.db.WithContext(ctx).Create(e).Error
}

// Update 按主键 + 归属更新员工。
func (r *Repository) Update(ctx context.Context, e *Employee) (int64, error) {
	res := r.db.WithContext(ctx).Model(&Employee{}).
		Where("id = ? AND user_id = ?", *e.ID, e.UserID).
		UpdateColumns(e)
	return res.RowsAffected, res.Error
}

// Delete 按主键 + 归属删除员工。
func (r *Repository) Delete(ctx context.Context, id uint, userID int) (int64, error) {
	res := r.db.WithContext(ctx).
		Where("id = ? AND user_id = ?", id, userID).
		Delete(&Employee{})
	return res.RowsAffected, res.Error
}

// NamesByIDs 把逗号分隔的员工 ID 解析为姓名列表（用于机器/订单展示时兜底）。
func (r *Repository) NamesByIDs(ctx context.Context, userID int, ids []uint) (map[uint]string, error) {
	out := make(map[uint]string, len(ids))
	if len(ids) == 0 {
		return out, nil
	}
	var rows []Employee
	if err := r.db.WithContext(ctx).
		Where("user_id = ? AND id IN ?", userID, ids).
		Find(&rows).Error; err != nil {
		return nil, err
	}
	for _, e := range rows {
		out[*e.ID] = e.Name
	}
	return out, nil
}

func escapeLike(s string) string {
	s = strings.ReplaceAll(s, "\\", "\\\\")
	s = strings.ReplaceAll(s, "%", "\\%")
	s = strings.ReplaceAll(s, "_", "\\_")
	return s
}
