package license

import (
	"context"
	"strings"

	"gorm.io/gorm"
)

// ListFilter 签发记录列表查询条件。
type ListFilter struct {
	// UserID 只看某个签发人的记录（签发记录绑定签发人：谁签的只能查谁签的）。
	// <=0 表示不限制，仅供内部调用；HTTP 入口由 handler 从令牌注入，不会是 0。
	UserID    int
	Buyer     string
	Machine   string
	Keyword   string
	StartTime string
	EndTime   string
	OrderBy   string // 已过白名单的列名
	SortOrder string // ASC / DESC
	Offset    int
	Limit     int
}

// Repository 签发记录数据访问层：全部 SQL 集中于此，便于替换与测试。
type Repository struct {
	db *gorm.DB
}

// NewRepository 创建签发记录仓储。
func NewRepository(db *gorm.DB) *Repository { return &Repository{db: db} }

// List 按条件分页查询签发记录，返回列表与总数。
func (r *Repository) List(ctx context.Context, f ListFilter) ([]License, int64, error) {
	db := r.db.WithContext(ctx).Model(&License{})
	// 签发人隔离：只返回当前用户签发的记录（放在最前面，后续条件都在这个范围内过滤）
	if f.UserID > 0 {
		db = db.Where("user_id = ?", f.UserID)
	}
	if f.Buyer != "" {
		// 转义 LIKE 通配符，让用户输入的 % / _ 按字面量匹配
		db = db.Where("buyer LIKE ?", "%"+escapeLike(f.Buyer)+"%")
	}
	if f.Machine != "" {
		db = db.Where("machine LIKE ?", "%"+escapeLike(f.Machine)+"%")
	}
	if f.Keyword != "" {
		like := "%" + escapeLike(f.Keyword) + "%"
		db = db.Where("buyer LIKE ? OR name LIKE ? OR machine LIKE ? OR remark LIKE ?", like, like, like, like)
	}
	if f.StartTime != "" {
		db = db.Where("create_time >= ?", f.StartTime)
	}
	if f.EndTime != "" {
		db = db.Where("create_time <= ?", f.EndTime)
	}

	var total int64
	if err := db.Count(&total).Error; err != nil {
		return nil, 0, err
	}

	rows := make([]License, 0, f.Limit)
	orderBy := f.OrderBy
	if orderBy == "" {
		orderBy = "id"
	}
	sortOrder := f.SortOrder
	if sortOrder == "" {
		sortOrder = "DESC"
	}
	if err := db.Order(orderBy + " " + sortOrder).
		Offset(f.Offset).Limit(f.Limit).Find(&rows).Error; err != nil {
		return nil, 0, err
	}
	return rows, total, nil
}

// Create 新增签发记录（每次签发都留痕，id 由自增列生成）。
func (r *Repository) Create(ctx context.Context, rec *License) error {
	return r.db.WithContext(ctx).Create(rec).Error
}

// Delete 按主键删除一条签发记录，返回实际删除行数（与历史一致：删的是留痕记录本身）。
func (r *Repository) Delete(ctx context.Context, id uint) (int64, error) {
	res := r.db.WithContext(ctx).Delete(&License{}, id)
	return res.RowsAffected, res.Error
}

// escapeLike 转义 LIKE 通配符。
func escapeLike(s string) string {
	s = strings.ReplaceAll(s, "\\", "\\\\")
	s = strings.ReplaceAll(s, "%", "\\%")
	s = strings.ReplaceAll(s, "_", "\\_")
	return s
}
