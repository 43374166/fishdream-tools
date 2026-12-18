package order

import (
	"context"
	"strings"

	"gorm.io/gorm"
)

// ListFilter 订单列表查询条件。
type ListFilter struct {
	UserID    int
	OrderNo   string
	Model     string
	StartTime string
	EndTime   string
	OrderBy   string // 已过白名单的列名
	SortOrder string // ASC / DESC
	Offset    int
	Limit     int
}

// Repository 订单数据访问层：全部 SQL 集中于此，便于替换与测试。
type Repository struct {
	db *gorm.DB
}

// NewRepository 创建订单仓储。
func NewRepository(db *gorm.DB) *Repository { return &Repository{db: db} }

// List 按条件分页查询订单，返回列表与总数。
func (r *Repository) List(ctx context.Context, f ListFilter) ([]Order, int64, error) {
	// Unscoped：orders 表没有软删除语义，显式声明避免未来引入 gorm.DeletedAt 时行为变化
	db := r.db.WithContext(ctx).Model(&Order{}).Unscoped().Where("user_id = ?", f.UserID)
	if f.OrderNo != "" {
		db = db.Where("order_no LIKE ?", "%"+escapeLike(f.OrderNo)+"%")
	}
	if f.Model != "" {
		db = db.Where("model = ?", f.Model)
	}
	if f.StartTime != "" {
		db = db.Where("start_time >= ?", f.StartTime)
	}
	if f.EndTime != "" {
		db = db.Where("end_time <= ?", f.EndTime)
	}

	var total int64
	if err := db.Count(&total).Error; err != nil {
		return nil, 0, err
	}

	orders := make([]Order, 0, f.Limit)
	orderBy := f.OrderBy
	if orderBy == "" {
		orderBy = "id"
	}
	sortOrder := f.SortOrder
	if sortOrder == "" {
		sortOrder = "DESC"
	}
	if err := db.Order(orderBy + " " + sortOrder).
		Offset(f.Offset).Limit(f.Limit).Find(&orders).Error; err != nil {
		return nil, 0, err
	}
	return orders, total, nil
}

// FindByID 查询指定用户的订单（归属校验在 SQL 层完成）。
func (r *Repository) FindByID(ctx context.Context, id any, userID int) (*Order, error) {
	var o Order
	if err := r.db.WithContext(ctx).Where("id = ? AND user_id = ?", id, userID).First(&o).Error; err != nil {
		return nil, err
	}
	return &o, nil
}

// Create 新增订单。
func (r *Repository) Create(ctx context.Context, o *Order) error {
	return r.db.WithContext(ctx).Create(o).Error
}

// ExistsOrderNo 判断订单编号是否已被同一用户占用（exceptID=0 表示新增）。
func (r *Repository) ExistsOrderNo(ctx context.Context, userID int, orderNo string, exceptID uint) (bool, error) {
	var count int64
	db := r.db.WithContext(ctx).Model(&Order{}).
		Where("user_id = ? AND order_no = ?", userID, orderNo)
	if exceptID > 0 {
		db = db.Where("id <> ?", exceptID)
	}
	if err := db.Count(&count).Error; err != nil {
		return false, err
	}
	return count > 0, nil
}

// Update 按 id + user_id 更新订单（列白名单由 service 通过 UpdateColumns 语义保证）。
func (r *Repository) Update(ctx context.Context, o *Order) (int64, error) {
	res := r.db.WithContext(ctx).Model(&Order{}).
		Where("id = ? AND user_id = ?", *o.ID, o.UserID).
		UpdateColumns(o)
	return res.RowsAffected, res.Error
}

// Delete 按 id + user_id 删除订单，返回实际删除行数。
func (r *Repository) Delete(ctx context.Context, id uint, userID int) (int64, error) {
	res := r.db.WithContext(ctx).
		Where("id = ? AND user_id = ?", id, userID).
		Delete(&Order{})
	return res.RowsAffected, res.Error
}

// escapeLike 转义 LIKE 通配符。
func escapeLike(s string) string {
	s = strings.ReplaceAll(s, "\\", "\\\\")
	s = strings.ReplaceAll(s, "%", "\\%")
	s = strings.ReplaceAll(s, "_", "\\_")
	return s
}
