package auth

import (
	"errors"
	"log/slog"
	"strings"
	"time"

	"gorm.io/gorm"

	"FishDreamGo/internal/platform/config"
)

// menuPermSeed 为既有菜单补齐权限标识。
//
// 背景：数据库中 sys_menu.perms 全部为空字符串，导致「按权限标识授权」无法落地：
// 任何角色即使被授予了菜单，也拿不到任何 perm。这里按 component 幂等补齐，
// 只填空白项，不覆盖管理员手工配置过的值。
var menuPermSeed = map[string]string{
	"Dict":           "system:dict:*",
	"Menu":           "system:menu:*",
	"Dept":           "system:dept:*",
	"Role":           "system:role:*",
	"User":           "system:user:*",
	"Upload":         "file:upload:*",
	"File":           "file:manage:*",
	"FactoryOrders":  "order:*",
	"MachineMonitor": "order:*",
	"Staff":          "order:*",
	"License":        "license:*",
	"Dashboard":      "dashboard:*",
}

// EnsureRBAC 幂等初始化权限体系：
//  1. 确保存在超级管理员角色（sys_role.role_key = SUPER_ADMIN_ROLE_KEY）；
//  2. 为该角色授权全部菜单；
//  3. 为既有菜单补齐 perms（仅填空值）；
//  4. 确保配置中的用户名拥有超级管理员角色。
//
// 任一步失败只记日志不阻断启动（除非连幂等查询都失败），避免把服务卡死。
func EnsureRBAC(db *gorm.DB, cfg *config.Config, store *Store) error {
	if !cfg.RBAC.Seed {
		slog.Info("已跳过 RBAC 初始化（RBAC_SEED=false）")
		return nil
	}

	roleID, err := ensureSuperAdminRole(db, cfg)
	if err != nil {
		return err
	}
	if err := grantAllMenus(db, roleID); err != nil {
		slog.Warn("为目标角色授予全部菜单失败", "role_id", roleID, "err", err)
	}
	if err := seedMenuPerms(db); err != nil {
		slog.Warn("补齐菜单权限标识失败", "err", err)
	}
	assigned, err := assignSuperAdminUsers(db, cfg, roleID)
	if err != nil {
		slog.Warn("为超级管理员用户分配角色失败", "err", err)
	}

	if store != nil {
		store.InvalidateAll()
	}

	// 兜底告警：如果整个系统没有任何超级管理员，后台将无人可管理
	var superCount int64
	if err := db.Table("sys_user_role").Where("role_id = ?", roleID).Count(&superCount).Error; err == nil && superCount == 0 {
		slog.Error("系统中没有任何超级管理员！请设置 SUPER_ADMIN_USERNAMES 指向已存在的用户名（当前配置: " +
			strings.Join(cfg.RBAC.SuperAdminUsernames, ",") + "），或通过角色管理页面分配该角色")
	} else {
		slog.Info("RBAC 初始化完成",
			"super_admin_role_id", roleID,
			"role_key", cfg.RBAC.SuperAdminRoleKey,
			"assigned_users", assigned)
	}

	// 无角色用户诊断：这类账号登录后菜单树为空（前端表现为「侧边栏空白、路由查询返回空」），
	// 但接口调用不会报错，排查时很容易误判成后端坏了。启动时直接把名单打出来。
	logUsersWithoutRole(db)
	return nil
}

// logUsersWithoutRole 列出没有任何角色的账号。
// 启用 RBAC 后这类账号登录后将看不到任何菜单，也无法访问业务接口。
func logUsersWithoutRole(db *gorm.DB) {
	var names []string
	if err := db.Table("sys_users AS u").
		Select("u.username").
		Where("NOT EXISTS (SELECT 1 FROM sys_user_role ur WHERE ur.user_id = u.id)").
		Order("u.id ASC").
		Limit(20).
		Pluck("u.username", &names).Error; err != nil {
		return
	}
	if len(names) == 0 {
		return
	}
	slog.Warn("以下账号未分配任何角色，登录后将看不到任何菜单（也无法调用业务接口）。"+
		"处理方式：把它们加入 SUPER_ADMIN_USERNAMES 后重启，或在「用户管理 → 分配角色」中授权",
		"usernames", strings.Join(names, ","))
}

// ensureSuperAdminRole 返回超级管理员角色 ID，不存在则创建。
func ensureSuperAdminRole(db *gorm.DB, cfg *config.Config) (int64, error) {
	key := strings.TrimSpace(cfg.RBAC.SuperAdminRoleKey)
	if key == "" {
		key = "superadmin"
	}

	var roleID int64
	err := db.Table("sys_role").
		Where("role_key = ? AND del_flag = '0'", key).
		Order("role_id ASC").Limit(1).
		Pluck("role_id", &roleID).Error
	if err != nil {
		return 0, err
	}
	if roleID > 0 {
		return roleID, nil
	}

	now := time.Now()
	row := map[string]interface{}{
		"role_name":   "超级管理员",
		"role_key":    key,
		"role_sort":   0,
		"data_scope":  "1",
		"status":      "0", // 0 正常
		"del_flag":    "0",
		"create_by":   "system",
		"create_time": now,
		"update_by":   "system",
		"update_time": now,
		"remark":      "系统初始化自动创建：拥有全部权限",
	}
	if err := db.Table("sys_role").Create(row).Error; err != nil {
		// 并发启动时可能已被其它实例创建，重新查询一次
		if e2 := db.Table("sys_role").Where("role_key = ? AND del_flag = '0'", key).
			Order("role_id ASC").Limit(1).Pluck("role_id", &roleID).Error; e2 == nil && roleID > 0 {
			return roleID, nil
		}
		return 0, err
	}
	if err := db.Table("sys_role").Where("role_key = ? AND del_flag = '0'", key).
		Order("role_id ASC").Limit(1).Pluck("role_id", &roleID).Error; err != nil {
		return 0, err
	}
	slog.Info("已创建超级管理员角色", "role_id", roleID, "role_key", key)
	return roleID, nil
}

// grantAllMenus 把全部菜单授予该角色（幂等：INSERT IGNORE 语义）。
func grantAllMenus(db *gorm.DB, roleID int64) error {
	var menuIDs []int64
	if err := db.Table("sys_menu").Pluck("id", &menuIDs).Error; err != nil {
		return err
	}
	if len(menuIDs) == 0 {
		return nil
	}

	var existing []int64
	if err := db.Table("sys_role_menu").Where("role_id = ?", roleID).Pluck("menu_id", &existing).Error; err != nil {
		return err
	}
	have := make(map[int64]struct{}, len(existing))
	for _, id := range existing {
		have[id] = struct{}{}
	}

	rows := make([]map[string]interface{}, 0, len(menuIDs))
	for _, id := range menuIDs {
		if _, ok := have[id]; ok {
			continue
		}
		rows = append(rows, map[string]interface{}{"role_id": roleID, "menu_id": id})
	}
	if len(rows) == 0 {
		return nil
	}
	return db.Table("sys_role_menu").CreateInBatches(rows, 200).Error
}

// seedMenuPerms 仅补齐 perms 为空的菜单，不覆盖已有配置。
func seedMenuPerms(db *gorm.DB) error {
	for component, perm := range menuPermSeed {
		res := db.Table("sys_menu").
			Where("component = ? AND (perms IS NULL OR perms = '')", component).
			Update("perms", perm)
		if res.Error != nil {
			return res.Error
		}
		if res.RowsAffected > 0 {
			slog.Info("已为菜单补齐权限标识", "component", component, "perms", perm)
		}
	}
	return nil
}

// assignSuperAdminUsers 确保配置中的用户名拥有超级管理员角色。
func assignSuperAdminUsers(db *gorm.DB, cfg *config.Config, roleID int64) (int, error) {
	assigned := 0
	for _, name := range cfg.RBAC.SuperAdminUsernames {
		name = strings.TrimSpace(name)
		if name == "" {
			continue
		}
		var userID int64
		err := db.Table("sys_users").Where("username = ?", name).Limit(1).Pluck("id", &userID).Error
		if err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				continue
			}
			return assigned, err
		}
		if userID == 0 {
			slog.Warn("SUPER_ADMIN_USERNAMES 中的用户不存在，已跳过", "username", name)
			continue
		}

		var exists int64
		if err := db.Table("sys_user_role").
			Where("user_id = ? AND role_id = ?", userID, roleID).Count(&exists).Error; err != nil {
			return assigned, err
		}
		if exists > 0 {
			continue
		}
		if err := db.Table("sys_user_role").
			Create(map[string]interface{}{"user_id": userID, "role_id": roleID}).Error; err != nil {
			return assigned, err
		}
		slog.Info("已为用户分配超级管理员角色", "username", name, "user_id", userID, "role_id", roleID)
		assigned++
	}
	return assigned, nil
}
