package dict

import (
	"context"
	"strings"

	"gorm.io/gorm"

	"FishDreamGo/internal/models"
)

// Repository 字典数据访问层：全部 SQL（含事务）集中于此，便于替换与测试。
type Repository struct {
	db *gorm.DB
}

// NewRepository 创建字典仓储。
func NewRepository(db *gorm.DB) *Repository { return &Repository{db: db} }

// TypeFilter 字典类型列表查询条件。
type TypeFilter struct {
	Keyword   string // 名称/编码 OR 模糊搜索（原始值，仓储内转义）
	DictName  string
	DictType  string
	OrderBy   string // 已过白名单的列名
	SortOrder string // ASC / DESC
	Offset    int
	Limit     int
}

// DataFilter 字典数据列表查询条件。
type DataFilter struct {
	// DictTypeID 显式过滤：0 也是合法条件，绝不能用结构体条件把它丢掉
	DictTypeID int
	DictLabel  string
	OrderBy    string
	SortOrder  string
	Offset     int
	Limit      int
}

// ListTypes 分页查询字典类型，返回列表与总数。
func (r *Repository) ListTypes(ctx context.Context, f TypeFilter) ([]models.DictType, int64, error) {
	db := r.db.WithContext(ctx).Table("sys_dict_type")
	if f.Keyword != "" {
		// keyword 是「名称 or 编码」的模糊搜索，两侧通配符都要转义，
		// 否则用户输入的 % / _ 会被当成通配符（搜 "a_b" 会命中 "axb"）
		like := "%" + escapeLike(f.Keyword) + "%"
		db = db.Where("dictName LIKE ? OR dictType LIKE ?", like, like)
	}
	if f.DictName != "" {
		db = db.Where("dictName LIKE ?", "%"+escapeLike(f.DictName)+"%")
	}
	if f.DictType != "" {
		db = db.Where("dictType LIKE ?", "%"+escapeLike(f.DictType)+"%")
	}

	var total int64
	// 计数与查询各开一个 session：GORM 的链式调用共享同一个 Statement，
	// 复用同一个 *gorm.DB 连续执行 COUNT 与 SELECT 时，第二条语句会沿用第一条的 SQL 缓冲。
	if err := db.Session(&gorm.Session{}).Count(&total).Error; err != nil {
		return nil, 0, err
	}

	rows := make([]models.DictType, 0, f.Limit)
	// 默认按 id 升序：sys_dict_type 没有 dictId 列，历史实现的 Order("dictId ASC")
	// 会直接报 Unknown column
	if err := db.Session(&gorm.Session{}).Order(orderClause(f.OrderBy, f.SortOrder, "id ASC")).
		Offset(f.Offset).Limit(f.Limit).Find(&rows).Error; err != nil {
		return nil, 0, err
	}
	return rows, total, nil
}

// ListData 分页查询某字典类型下的字典项，返回列表与总数。
func (r *Repository) ListData(ctx context.Context, f DataFilter) ([]models.DictData, int64, error) {
	// 注意：不能写成 Where(&models.DictData{DictTypeId: f.DictTypeID})。
	// GORM 会忽略结构体中的零值字段，dictTypeId=0 时条件被整个丢弃，等于返回全表。
	db := r.db.WithContext(ctx).Table("sys_dict_data").Where("dictTypeId = ?", f.DictTypeID)
	if f.DictLabel != "" {
		db = db.Where("dictLabel LIKE ?", "%"+escapeLike(f.DictLabel)+"%")
	}

	var total int64
	// 同 ListTypes：COUNT 与 SELECT 各开一个 session，避免沿用彼此的 SQL 缓冲
	if err := db.Session(&gorm.Session{}).Count(&total).Error; err != nil {
		return nil, 0, err
	}

	rows := make([]models.DictData, 0, f.Limit)
	if err := db.Session(&gorm.Session{}).Order(orderClause(f.OrderBy, f.SortOrder, "dictSort ASC, id ASC")).
		Offset(f.Offset).Limit(f.Limit).Find(&rows).Error; err != nil {
		return nil, 0, err
	}
	return rows, total, nil
}

// FindTypeByID 按主键查询字典类型。
func (r *Repository) FindTypeByID(ctx context.Context, id int) (*models.DictType, error) {
	var t models.DictType
	if err := r.db.WithContext(ctx).Table("sys_dict_type").Where("id = ?", id).First(&t).Error; err != nil {
		return nil, err
	}
	return &t, nil
}

// FindTypeByCode 按字典编码查询字典类型。
func (r *Repository) FindTypeByCode(ctx context.Context, dictType string) (*models.DictType, error) {
	var t models.DictType
	if err := r.db.WithContext(ctx).Table("sys_dict_type").Where("dictType = ?", dictType).First(&t).Error; err != nil {
		return nil, err
	}
	return &t, nil
}

// TypeExists 判断字典类型是否存在（新增/编辑字典项前校验，避免撞外键报错）。
func (r *Repository) TypeExists(ctx context.Context, id int) (bool, error) {
	var count int64
	if err := r.db.WithContext(ctx).Table("sys_dict_type").Where("id = ?", id).Count(&count).Error; err != nil {
		return false, err
	}
	return count > 0, nil
}

// CreateType 新增字典类型：fields 是显式列名映射（永不包含 id），返回自增主键。
//
// INSERT 与 LAST_INSERT_ID() 放在同一事务里，保证两条语句走同一条连接。
func (r *Repository) CreateType(ctx context.Context, fields map[string]any) (int, error) {
	var id int
	err := r.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if err := tx.Table("sys_dict_type").Create(fields).Error; err != nil {
			return err
		}
		return tx.Raw("SELECT LAST_INSERT_ID()").Scan(&id).Error
	})
	if err != nil {
		return 0, err
	}
	return id, nil
}

// UpdateType 按主键更新显式字段，返回受影响行数。
//
// 不使用 Updates(&struct)：GORM 会跳过零值字段，「清空备注」这类修改会静默失效。
func (r *Repository) UpdateType(ctx context.Context, id int, fields map[string]any) (int64, error) {
	res := r.db.WithContext(ctx).Table("sys_dict_type").Where("id = ?", id).Updates(fields)
	return res.RowsAffected, res.Error
}

// DeleteType 按主键删除字典类型，返回受影响行数。
//
// sys_dict_data.dictTypeId 上有 ON DELETE CASCADE 外键，字典项会随类型一起删除。
func (r *Repository) DeleteType(ctx context.Context, id int) (int64, error) {
	res := r.db.WithContext(ctx).Table("sys_dict_type").Where("id = ?", id).Delete(&models.DictType{})
	return res.RowsAffected, res.Error
}

// FindDataByID 按主键查询字典项。
func (r *Repository) FindDataByID(ctx context.Context, id int) (*models.DictData, error) {
	var d models.DictData
	if err := r.db.WithContext(ctx).Table("sys_dict_data").Where("id = ?", id).First(&d).Error; err != nil {
		return nil, err
	}
	return &d, nil
}

// ListDataByTypeID 查询某字典类型下的全部字典项（按 dictSort, id 稳定排序）。
func (r *Repository) ListDataByTypeID(ctx context.Context, typeID int) ([]models.DictData, error) {
	rows := make([]models.DictData, 0, 32)
	if err := r.db.WithContext(ctx).Table("sys_dict_data").
		Where("dictTypeId = ?", typeID).
		Order("dictSort ASC, id ASC").Find(&rows).Error; err != nil {
		return nil, err
	}
	return rows, nil
}

// CreateData 新增字典项：fields 是显式列名映射（永不包含 id），返回自增主键。
func (r *Repository) CreateData(ctx context.Context, fields map[string]any) (int, error) {
	var id int
	err := r.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if err := tx.Table("sys_dict_data").Create(fields).Error; err != nil {
			return err
		}
		return tx.Raw("SELECT LAST_INSERT_ID()").Scan(&id).Error
	})
	if err != nil {
		return 0, err
	}
	return id, nil
}

// UpdateData 按主键更新显式字段，返回受影响行数。
func (r *Repository) UpdateData(ctx context.Context, id int, fields map[string]any) (int64, error) {
	res := r.db.WithContext(ctx).Table("sys_dict_data").Where("id = ?", id).Updates(fields)
	return res.RowsAffected, res.Error
}

// DeleteData 按主键删除字典项，返回受影响行数。
func (r *Repository) DeleteData(ctx context.Context, id int) (int64, error) {
	res := r.db.WithContext(ctx).Table("sys_dict_data").Where("id = ?", id).Delete(&models.DictData{})
	return res.RowsAffected, res.Error
}

// orderClause 组装 ORDER BY：列名必须来自 handler 的白名单，方向只允许 ASC/DESC。
//
// 选到列时方向缺省按 DESC（前端 isAsc 只有 asc/desc 两种取值）。
func orderClause(column, direction, fallback string) string {
	if column == "" {
		return fallback
	}
	if strings.EqualFold(direction, "ASC") {
		return column + " ASC"
	}
	return column + " DESC"
}

// escapeLike 转义 LIKE 通配符，让用户输入的 % 和 _ 按字面量匹配。
// 注意：调用方仍需使用参数占位符（`LIKE ?`），本函数只处理通配符语义。
func escapeLike(s string) string {
	s = strings.ReplaceAll(s, "\\", "\\\\")
	s = strings.ReplaceAll(s, "%", "\\%")
	s = strings.ReplaceAll(s, "_", "\\_")
	return s
}
