package ad

import (
	"context"
	"errors"
	"strings"

	"gorm.io/gorm"
)

// ListFilter 后台列表查询条件（由 service 规范化后传入）。
type ListFilter struct {
	Keyword  string
	Position string
	Status   *int
	Offset   int
	Limit    int
}

// Repository 广告数据访问层：全部 SQL 集中于此，便于替换与测试。
type Repository struct {
	db *gorm.DB
}

// NewRepository 创建广告仓储。
func NewRepository(db *gorm.DB) *Repository { return &Repository{db: db} }

// Create 新增一条广告（id 由自增列生成，回填到入参对象）。
func (r *Repository) Create(ctx context.Context, ad *Ad) error {
	return r.db.WithContext(ctx).Create(ad).Error
}

// Update 按主键更新广告的可编辑字段。
func (r *Repository) Update(ctx context.Context, ad *Ad) error {
	return r.db.WithContext(ctx).
		Model(&Ad{}).
		Where("id = ?", ad.ID).
		Updates(map[string]any{
			"title":       ad.Title,
			"image_url":   ad.ImageURL,
			"link_url":    ad.LinkURL,
			"position":    ad.Position,
			"sort":        ad.Sort,
			"status":      ad.Status,
			"start_time":  ad.StartTime,
			"end_time":    ad.EndTime,
			"remark":      ad.Remark,
			"update_time": ad.UpdateTime,
		}).Error
}

// GetByID 按主键查询单条广告，未找到返回 ErrNotFound。
func (r *Repository) GetByID(ctx context.Context, id uint) (*Ad, error) {
	var record Ad
	if err := r.db.WithContext(ctx).First(&record, id).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrNotFound
		}
		return nil, err
	}
	return &record, nil
}

// List 按条件分页查询广告，返回列表与总数。
func (r *Repository) List(ctx context.Context, f ListFilter) ([]Ad, int64, error) {
	db := r.db.WithContext(ctx).Model(&Ad{})

	if f.Keyword != "" {
		// 转义 LIKE 通配符，让用户输入的 % / _ 按字面量匹配
		like := "%" + escapeLike(f.Keyword) + "%"
		db = db.Where("title LIKE ? OR image_url LIKE ? OR link_url LIKE ?", like, like, like)
	}
	if f.Position != "" {
		db = db.Where("position = ?", f.Position)
	}
	if f.Status != nil {
		db = db.Where("status = ?", *f.Status)
	}

	var total int64
	if err := db.Count(&total).Error; err != nil {
		return nil, 0, err
	}

	rows := make([]Ad, 0, f.Limit)
	// 排序：同一广告位内按 sort 升序，其次新广告在前（保证分页稳定）
	if err := db.Order("sort ASC, id DESC").Offset(f.Offset).Limit(f.Limit).Find(&rows).Error; err != nil {
		return nil, 0, err
	}
	return rows, total, nil
}

// ListActive 查询某个广告位当前生效的广告（启用 + 在投放时间窗内），供公开接口使用。
//
// now 由 service 传入统一的服务器时间，避免同一次请求里时间漂移。
func (r *Repository) ListActive(ctx context.Context, position, now string, limit int) ([]Ad, error) {
	rows := make([]Ad, 0, limit)
	err := r.db.WithContext(ctx).
		Model(&Ad{}).
		// 空字符串表示「不限时间」，因此用 OR 兼容两种写法；
		// 括号显式写出，避免 GORM 拼接多个 Where 时的优先级歧义。
		Where("position = ? AND status = ? AND (start_time = '' OR start_time <= ?) AND (end_time = '' OR end_time >= ?)",
			position, StatusEnabled, now, now).
		Order("sort ASC, id DESC").
		Limit(limit).
		Find(&rows).Error
	return rows, err
}

// UpdateStatus 只更新启用状态，返回实际更新行数。
func (r *Repository) UpdateStatus(ctx context.Context, id uint, status int, updateTime string) (int64, error) {
	res := r.db.WithContext(ctx).
		Model(&Ad{}).
		Where("id = ?", id).
		Updates(map[string]any{"status": status, "update_time": updateTime})
	return res.RowsAffected, res.Error
}

// Delete 按主键删除一条广告，返回实际删除行数。
func (r *Repository) Delete(ctx context.Context, id uint) (int64, error) {
	res := r.db.WithContext(ctx).Delete(&Ad{}, id)
	return res.RowsAffected, res.Error
}

// escapeLike 转义 LIKE 通配符。
func escapeLike(s string) string {
	s = strings.ReplaceAll(s, "\\", "\\\\")
	s = strings.ReplaceAll(s, "%", "\\%")
	s = strings.ReplaceAll(s, "_", "\\_")
	return s
}
