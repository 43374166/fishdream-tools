package machine

import (
	"context"
	"strconv"
	"strings"
	"time"

	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

// Repository 机台数据访问层。
type Repository struct {
	db *gorm.DB
}

// NewRepository 创建机台仓储。
func NewRepository(db *gorm.DB) *Repository { return &Repository{db: db} }

// EnsureSeeded 确保当前用户拥有 1-37 号机台（幂等）。
func (r *Repository) EnsureSeeded(ctx context.Context, userID int) error {
	var count int64
	if err := r.db.WithContext(ctx).Model(&Machine{}).
		Where("user_id = ?", userID).Count(&count).Error; err != nil {
		return err
	}
	if count >= 37 {
		return nil
	}

	now := time.Now().Format(TimeLayout)
	rows := make([]Machine, 0, 37)
	for no := 1; no <= 37; no++ {
		model, spindles, zone := ModelForNo(no)
		rows = append(rows, Machine{
			UserID: userID, MachineNo: no, Model: model, SpindleCount: spindles,
			Zone: zone, Status: StatusIdle, EmployeeIDs: "",
			CreateTime: now, UpdateTime: now,
		})
	}
	return r.db.WithContext(ctx).
		Clauses(clause.OnConflict{DoNothing: true}).
		CreateInBatches(rows, 50).Error
}

// List 查询用户全部机台。
func (r *Repository) List(ctx context.Context, userID int) ([]Machine, error) {
	rows := make([]Machine, 0, 37)
	if err := r.db.WithContext(ctx).
		Where("user_id = ?", userID).
		Order("machine_no ASC").
		Find(&rows).Error; err != nil {
		return nil, err
	}
	return rows, nil
}

// FindByID 按主键 + 归属查询。
func (r *Repository) FindByID(ctx context.Context, id uint, userID int) (*Machine, error) {
	var m Machine
	if err := r.db.WithContext(ctx).
		Where("id = ? AND user_id = ?", id, userID).
		First(&m).Error; err != nil {
		return nil, err
	}
	return &m, nil
}

// UpdateColumns 只更新指定列（避免整行覆盖 + 保护归属）。
func (r *Repository) UpdateColumns(ctx context.Context, id uint, userID int, values map[string]any) (int64, error) {
	values["update_time"] = time.Now().Format(TimeLayout)
	res := r.db.WithContext(ctx).Model(&Machine{}).
		Where("id = ? AND user_id = ?", id, userID).
		UpdateColumns(values)
	return res.RowsAffected, res.Error
}

// OrderBrief 订单摘要（用于机台展示当前订单号/规格）。
type OrderBrief struct {
	ID            uint   `gorm:"column:id"`
	OrderNo       string `gorm:"column:order_no"`
	Specification string `gorm:"column:specification"`
	SpindleSpeed  int    `gorm:"column:spindle_speed"`
}

// FindOrder 查询归属于当前用户的订单。
func (r *Repository) FindOrder(ctx context.Context, orderID uint, userID int) (*OrderBrief, error) {
	var o OrderBrief
	if err := r.db.WithContext(ctx).Table("orders").
		Select("id, order_no, specification, spindle_speed").
		Where("id = ? AND user_id = ?", orderID, userID).
		Take(&o).Error; err != nil {
		return nil, err
	}
	return &o, nil
}

// CountEmployees 校验员工 ID 是否都属于当前用户。
func (r *Repository) CountEmployees(ctx context.Context, userID int, ids []uint) (int64, error) {
	if len(ids) == 0 {
		return 0, nil
	}
	var count int64
	if err := r.db.WithContext(ctx).Table("textile_employees").
		Where("user_id = ? AND id IN ?", userID, ids).
		Count(&count).Error; err != nil {
		return 0, err
	}
	return count, nil
}

// idsToString 把员工 ID 列表转成逗号分隔字符串（与前端一致）。
func idsToString(ids []uint) string {
	parts := make([]string, 0, len(ids))
	for _, id := range ids {
		parts = append(parts, strconv.FormatUint(uint64(id), 10))
	}
	return strings.Join(parts, ",")
}

// parseIDs 解析逗号/空格分隔的 ID 串，去重并保持顺序。
func parseIDs(raw string) (string, []uint, error) {
	raw = strings.ReplaceAll(raw, "，", ",")
	fields := strings.FieldsFunc(raw, func(r rune) bool {
		return r == ',' || r == ' ' || r == '\t' || r == '\n' || r == ';'
	})
	seen := make(map[uint]struct{}, len(fields))
	ids := make([]uint, 0, len(fields))
	for _, f := range fields {
		v, err := strconv.ParseUint(strings.TrimSpace(f), 10, 32)
		if err != nil || v == 0 {
			return "", nil, ErrInvalidEmployeeIDs
		}
		id := uint(v)
		if _, ok := seen[id]; ok {
			continue
		}
		seen[id] = struct{}{}
		ids = append(ids, id)
	}
	return idsToString(ids), ids, nil
}
