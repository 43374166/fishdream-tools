package menu

import (
	"context"
	"fmt"

	"gorm.io/gorm"

	"FishDreamGo/internal/models"
)

// Repository 菜单数据访问层：全部 SQL（含事务）集中于此，便于替换与测试。
type Repository struct {
	db *gorm.DB
}

// NewRepository 创建菜单仓储。
func NewRepository(db *gorm.DB) *Repository { return &Repository{db: db} }

// ListAll 查询全部菜单，按 orderNum ASC, id ASC 稳定排序。
//
// orderNum 相同时用 id 二级排序：否则同级菜单顺序会随查询计划变化，
// 前端侧边栏顺序会「随机跳动」。
func (r *Repository) ListAll(ctx context.Context) ([]models.Menu, error) {
	menus := make([]models.Menu, 0, 64)
	if err := r.db.WithContext(ctx).Order("orderNum ASC, id ASC").Find(&menus).Error; err != nil {
		return nil, err
	}
	return menus, nil
}

// FindByID 按主键查询菜单。
func (r *Repository) FindByID(ctx context.Context, id int64) (*models.Menu, error) {
	var m models.Menu
	if err := r.db.WithContext(ctx).Where("id = ?", id).First(&m).Error; err != nil {
		return nil, err
	}
	return &m, nil
}

// Exists 判断菜单是否存在。
func (r *Repository) Exists(ctx context.Context, id int64) (bool, error) {
	var count int64
	if err := r.db.WithContext(ctx).Model(&models.Menu{}).Where("id = ?", id).Count(&count).Error; err != nil {
		return false, err
	}
	return count > 0, nil
}

// ChildIDs 查询直接子菜单 ID（按 orderNum, id 稳定排序）。
func (r *Repository) ChildIDs(ctx context.Context, parentID int64) ([]int64, error) {
	ids := make([]int64, 0, 16)
	if err := r.db.WithContext(ctx).Model(&models.Menu{}).
		Where("parentId = ?", parentID).
		Order("orderNum ASC, id ASC").
		Pluck("id", &ids).Error; err != nil {
		return nil, err
	}
	return ids, nil
}

// DescendantIDs 递归查询全部后代菜单 ID（不含自身）。
//
// 安全整改：visited 去重 + 深度上限，数据成环（父菜单指向自己或后代）时不会
// 无限递归 —— Go 的栈溢出是 fatal error，recover 拦不住，会直接终止进程。
func (r *Repository) DescendantIDs(ctx context.Context, rootID int64) ([]int64, error) {
	out := make([]int64, 0, 16)
	visited := map[int64]struct{}{rootID: {}}
	if err := r.collectDescendants(ctx, rootID, visited, &out, 0); err != nil {
		return nil, err
	}
	return out, nil
}

// collectDescendants 深度优先收集后代 ID。
func (r *Repository) collectDescendants(ctx context.Context, parentID int64, visited map[int64]struct{}, out *[]int64, depth int) error {
	if depth >= maxMenuTreeDepth {
		return fmt.Errorf("菜单层级超过 %d 层，请检查是否存在循环父子关系", maxMenuTreeDepth)
	}
	childIDs, err := r.ChildIDs(ctx, parentID)
	if err != nil {
		return err
	}
	for _, childID := range childIDs {
		if _, seen := visited[childID]; seen {
			continue // 已访问过：存在环，跳过
		}
		visited[childID] = struct{}{}
		*out = append(*out, childID)
		if err := r.collectDescendants(ctx, childID, visited, out, depth+1); err != nil {
			return err
		}
	}
	return nil
}

// Create 新增菜单：fields 是显式列名映射（由 service 构造，永不包含 id），返回自增主键。
//
// 用 map 写入而不是 Create(&struct)：客户端传来的 id/createTime 等字段不可能进入 SQL。
// INSERT 与 LAST_INSERT_ID() 放在同一事务里，保证两条语句走同一条连接。
func (r *Repository) Create(ctx context.Context, fields map[string]any) (int64, error) {
	var id int64
	err := r.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if err := tx.Model(&models.Menu{}).Create(fields).Error; err != nil {
			return err
		}
		return tx.Raw("SELECT LAST_INSERT_ID()").Scan(&id).Error
	})
	if err != nil {
		return 0, err
	}
	return id, nil
}

// Update 按主键更新显式字段，返回受影响行数。
//
// 不使用 Updates(&struct)：GORM 会跳过结构体中的零值字段，
// 「把排序改成 0」「把状态改成 0（停用）」会静默失效。
func (r *Repository) Update(ctx context.Context, id int64, fields map[string]any) (int64, error) {
	res := r.db.WithContext(ctx).Model(&models.Menu{}).Where("id = ?", id).Updates(fields)
	return res.RowsAffected, res.Error
}

// DeleteCascade 事务内删除菜单（含全部后代）并清理 sys_role_menu 映射，返回删除的菜单行数。
//
// 角色菜单映射必须一起清理：否则 sys_role_menu 会残留指向已删除菜单的脏数据，
// 下次给角色分配权限时会把已删除的菜单 ID 又写回去。
func (r *Repository) DeleteCascade(ctx context.Context, ids []int64) (int64, error) {
	var affected int64
	err := r.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		res := tx.Where("id IN ?", ids).Delete(&models.Menu{})
		if res.Error != nil {
			return res.Error
		}
		affected = res.RowsAffected
		if affected == 0 {
			return nil // 菜单不存在：无需清理角色映射
		}
		return tx.Table("sys_role_menu").Where("menu_id IN ?", ids).Delete(&models.RoleMenu{}).Error
	})
	return affected, err
}

// RoleIDsByUser 查询用户拥有的角色 ID。
func (r *Repository) RoleIDsByUser(ctx context.Context, userID int) ([]int64, error) {
	roleIDs := make([]int64, 0, 8)
	if err := r.db.WithContext(ctx).Table("sys_user_role").
		Where("user_id = ?", userID).Pluck("role_id", &roleIDs).Error; err != nil {
		return nil, err
	}
	return roleIDs, nil
}

// MenuIDsByRoles 查询角色集合拥有的菜单 ID（去重）。
func (r *Repository) MenuIDsByRoles(ctx context.Context, roleIDs []int64) ([]int64, error) {
	menuIDs := make([]int64, 0, 64)
	if err := r.db.WithContext(ctx).Table("sys_role_menu").
		Where("role_id IN ?", roleIDs).
		Distinct().Pluck("menu_id", &menuIDs).Error; err != nil {
		return nil, err
	}
	return menuIDs, nil
}
