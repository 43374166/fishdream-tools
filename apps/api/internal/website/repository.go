package website

import (
	"context"
	"errors"
	"strings"

	"gorm.io/gorm"
)

// ListFilter 留言列表查询条件。
type ListFilter struct {
	Keyword string // 模糊匹配 姓名 / 电话 / 需求类型 / 需求描述
	Status  *int   // nil = 全部
	Offset  int
	Limit   int
}

// Repository 留言数据访问层：全部 SQL 集中于此，便于替换与测试。
type Repository struct {
	db *gorm.DB
}

// NewRepository 创建留言仓储。
func NewRepository(db *gorm.DB) *Repository { return &Repository{db: db} }

// Create 新增一条留言（id 由自增列生成，回填到入参对象）。
func (r *Repository) Create(ctx context.Context, m *Message) error {
	return r.db.WithContext(ctx).Create(m).Error
}

// List 按条件分页查询留言，返回列表与总数。
func (r *Repository) List(ctx context.Context, f ListFilter) ([]Message, int64, error) {
	db := r.db.WithContext(ctx).Model(&Message{})

	if f.Keyword != "" {
		// 转义 LIKE 通配符，让用户输入的 % / _ 按字面量匹配
		like := "%" + escapeLike(f.Keyword) + "%"
		db = db.Where(
			"username LIKE ? OR name LIKE ? OR contact LIKE ? OR phone LIKE ? OR demand_types LIKE ? OR message LIKE ?",
			like, like, like, like, like, like,
		)
	}
	if f.Status != nil {
		db = db.Where("status = ?", *f.Status)
	}

	var total int64
	if err := db.Count(&total).Error; err != nil {
		return nil, 0, err
	}

	rows := make([]Message, 0, f.Limit)
	// 固定按 id 倒序：新留言永远在最前面，避免深分页时的排序不稳定
	if err := db.Order("id DESC").Offset(f.Offset).Limit(f.Limit).Find(&rows).Error; err != nil {
		return nil, 0, err
	}
	return rows, total, nil
}

// GetByID 按主键查询单条留言，未找到返回 ErrNotFound。
func (r *Repository) GetByID(ctx context.Context, id uint) (*Message, error) {
	var m Message
	if err := r.db.WithContext(ctx).First(&m, id).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrNotFound
		}
		return nil, err
	}
	return &m, nil
}

// UpdateStatus 更新处理状态，可选更新跟进备注；返回实际更新行数。
func (r *Repository) UpdateStatus(ctx context.Context, id uint, status int, remark *string, updateTime string) (int64, error) {
	fields := map[string]any{
		"status":      status,
		"update_time": updateTime,
	}
	if remark != nil {
		fields["remark"] = *remark
	}

	res := r.db.WithContext(ctx).
		Model(&Message{}).
		Where("id = ?", id).
		Updates(fields)
	return res.RowsAffected, res.Error
}

// Delete 按主键删除一条留言，返回实际删除行数。
func (r *Repository) Delete(ctx context.Context, id uint) (int64, error) {
	res := r.db.WithContext(ctx).Delete(&Message{}, id)
	return res.RowsAffected, res.Error
}

// CountByStatus 统计指定状态的留言数量。
func (r *Repository) CountByStatus(ctx context.Context, status int) (int64, error) {
	var total int64
	err := r.db.WithContext(ctx).Model(&Message{}).Where("status = ?", status).Count(&total).Error
	return total, err
}

// CountByIPSince 统计某个来源 IP 在 since（含）之后提交的留言数量，用于业务层频次兜底。
func (r *Repository) CountByIPSince(ctx context.Context, ip, since string) (int64, error) {
	var total int64
	err := r.db.WithContext(ctx).Model(&Message{}).
		Where("ip = ? AND create_time >= ?", ip, since).
		Count(&total).Error
	return total, err
}

// CountByUserSince 统计某个登录用户在 since（含）之后提交的反馈数量。
func (r *Repository) CountByUserSince(ctx context.Context, userID int64, since string) (int64, error) {
	if userID <= 0 {
		return 0, nil
	}
	var total int64
	err := r.db.WithContext(ctx).Model(&Message{}).
		Where("user_id = ? AND create_time >= ?", userID, since).
		Count(&total).Error
	return total, err
}

// escapeLike 转义 LIKE 通配符。
func escapeLike(s string) string {
	s = strings.ReplaceAll(s, "\\", "\\\\")
	s = strings.ReplaceAll(s, "%", "\\%")
	s = strings.ReplaceAll(s, "_", "\\_")
	return s
}
