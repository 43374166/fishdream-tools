// Package bootstrap 是装配层的一部分：负责启动期的数据库迁移与幂等种子数据。
//
// 之所以独立成包：platform/database 只应提供连接与事务能力，不应反向依赖具体领域；
// 而迁移与种子天然需要引用各领域的实体，放在组合根（cmd/server）附近最合适。
package bootstrap

import (
	"errors"
	"fmt"
	"log/slog"
	"strings"
	"time"

	"gorm.io/gorm"

	"FishDreamGo/internal/ad"
	"FishDreamGo/internal/ai"
	"FishDreamGo/internal/auth"
	"FishDreamGo/internal/contract"
	"FishDreamGo/internal/file"
	"FishDreamGo/internal/gadgetexport"
	"FishDreamGo/internal/imagelibrary"
	"FishDreamGo/internal/license"
	"FishDreamGo/internal/machine"
	"FishDreamGo/internal/mailcenter"
	"FishDreamGo/internal/membership"
	"FishDreamGo/internal/models"
	"FishDreamGo/internal/order"
	"FishDreamGo/internal/plan"
	"FishDreamGo/internal/reusecache"
	"FishDreamGo/internal/staff"
	"FishDreamGo/internal/videoplan"
	"FishDreamGo/internal/website"
	"FishDreamGo/internal/wechatarticle"
)

// timeLayout 与接口返回、数据库字段一致的时间格式。
const timeLayout = "2006-01-02 15:04:05"

// migration 一张表的迁移目标（附带表名便于日志定位）。
type migration struct {
	model any
	table string
}

// Migrate 迁移本项目自己管理的表结构。
//
// 与直接调用 db.AutoMigrate(...) 的差异（都是为了线上可维护性）：
//   - **逐表执行、失败继续**：某张表迁移失败不会再连累后面的表。
//     旧写法是一口气传三张表，第一张失败就整批中断，`file_info`/`license_records`
//     可能因此长期没被迁移。
//   - **区分「列名仅大小写不同」的伪失败**：MySQL 列名大小写不敏感（查询没问题），
//     但 GORM 用 information_schema 比对时区分大小写，于是会发出
//     ALTER TABLE ... ADD <小写列名> 并被 MySQL 以 1060 拒绝。
//     这种情况只告警不报错，并提示如何处理。
//
// 注意：GORM AutoMigrate 只做增量补齐（建表/加列/加索引），不会删列或改类型，也无法回滚。
// 生产环境建议 DB_AUTO_MIGRATE=false，改用 migrations/ 下的版本化脚本。
func Migrate(db *gorm.DB) error {
	if err := prepareAuthFlowTables(db); err != nil {
		return fmt.Errorf("auth flow schema preparation: %w", err)
	}
	migrations := []migration{
		{&ai.Task{}, "ai_tasks"},
		{&ai.Settings{}, "ai_settings"},
		{&mailcenter.Settings{}, "mail_settings"},
		{&contract.Contract{}, "contracts"},
		{&reusecache.Entry{}, "reuse_cache"},
		{&wechatarticle.Asset{}, "wechat_article_assets"},
		{&wechatarticle.Draft{}, "wechat_article_drafts"},
		{&wechatarticle.Generation{}, "wechat_article_generations"},
		{&plan.ProjectRow{}, "photo_plan_projects"},
		{&plan.GenerationRow{}, "photo_plan_generations"},
		{&videoplan.ProjectRow{}, "video_plan_projects"},
		{&videoplan.GenerationRow{}, "video_plan_generations"},
		{&gadgetexport.Authorization{}, "gadget_export_authorizations"},
		{&gadgetexport.DailyUsage{}, "gadget_export_daily_usage"},
		{&gadgetexport.ExportLog{}, "gadget_export_logs"},
		{&imagelibrary.Asset{}, "image_library_assets"},
		{&membership.Membership{}, "membership_users"},
		{&membership.Settings{}, "membership_settings"},
		{&auth.VerificationCode{}, "auth_verification_codes"},
		{&auth.QRSession{}, "auth_qr_sessions"},
		{&auth.QQSettings{}, "auth_qq_settings"},
		{&auth.OAuthState{}, "auth_oauth_states"},
		{&auth.QQQRSession{}, "auth_qq_qr_sessions"},
		{&auth.OAuthTicket{}, "auth_oauth_tickets"},
		{&auth.OAuthBinding{}, "auth_oauth_bindings"},
		{&ad.Ad{}, "ads"},
		{&file.FileInfo{}, "file_info"},
		{&license.License{}, "license_records"},
		{&website.Message{}, "website_messages"},
		// 纺织车间人员档案
		{&staff.Employee{}, "textile_employees"},
		// 纺织车间机台实时状态（37 台，按用户隔离）
		{&machine.Machine{}, "textile_machines"},
	}

	var failed []error
	for _, m := range migrations {
		if err := db.AutoMigrate(m.model); err != nil {
			if isDuplicateColumnErr(err) {
				slog.Warn("表已存在同名但大小写不同的列，跳过该表的迁移（查询不受影响，可忽略）",
					"table", m.table, "err", err,
					"hint", "如需彻底消除该提示，可执行 ALTER TABLE "+m.table+
						" RENAME COLUMN <旧列名> TO <新列名>（MySQL 8.0）统一列名大小写")
				continue
			}
			slog.Error("表结构迁移失败，已跳过该表", "table", m.table, "err", err)
			failed = append(failed, fmt.Errorf("%s: %w", m.table, err))
		}
	}

	// orders 是历史表：早期列名大小写不统一（如 A1），直接对整表 AutoMigrate 会因
	// Duplicate column name 'a1' 整表跳过，导致新列永远加不上。这里只补必要的列。
	if err := ensureOrderEmployeeIDs(db); err != nil {
		failed = append(failed, fmt.Errorf("orders.employee_ids: %w", err))
	}
	if err := ensureFileOwnerHashIndex(db); err != nil {
		failed = append(failed, fmt.Errorf("file_info.owner_hash: %w", err))
	}
	return errors.Join(failed...)
}

// prepareAuthFlowTables replaces the initial timestamp-based prototypes with
// Unix-second columns. Both tables contain only short-lived login challenges,
// so clearing them during this in-place upgrade is safe.
func prepareAuthFlowTables(db *gorm.DB) error {
	if !db.Migrator().HasTable("auth_qr_sessions") {
		return nil
	}
	var dataType string
	row := db.Raw(`
		SELECT data_type
		FROM information_schema.columns
		WHERE table_schema = DATABASE()
		  AND table_name = 'auth_qr_sessions'
		  AND column_name = 'expires_at'
		LIMIT 1
	`).Row()
	if err := row.Scan(&dataType); err != nil {
		return err
	}
	if dataType == "" || dataType == "bigint" {
		return nil
	}
	if err := db.Migrator().DropTable("auth_qr_sessions", "auth_verification_codes"); err != nil {
		return err
	}
	slog.Info("已重建短时认证挑战表，以适配 Unix 时间字段")
	return nil
}

// ensureFileOwnerHashIndex removes the legacy global unique hash index.
// AI files are logical user resources: two users may own identical content
// without one user discovering the other through instant upload.
func ensureFileOwnerHashIndex(db *gorm.DB) error {
	if !db.Migrator().HasTable("file_info") {
		return nil
	}
	var legacyUnique int64
	if err := db.Raw(`
		SELECT COUNT(*)
		FROM information_schema.statistics
		WHERE table_schema = DATABASE()
		  AND table_name = 'file_info'
		  AND index_name = 'file_hash'
		  AND non_unique = 0
	`).Scan(&legacyUnique).Error; err != nil {
		return err
	}
	if legacyUnique > 0 {
		if err := db.Exec("ALTER TABLE `file_info` DROP INDEX `file_hash`").Error; err != nil {
			return err
		}
		slog.Info("已移除 file_info 全局唯一 hash 索引，改为按用户隔离")
	}
	return nil
}

// ensureOrderEmployeeIDs 幂等补 orders.employee_ids（订单分配员工）。
func ensureOrderEmployeeIDs(db *gorm.DB) error {
	if db.Migrator().HasColumn(&order.Order{}, "employee_ids") {
		return nil
	}
	err := db.Exec("ALTER TABLE `orders` ADD COLUMN `employee_ids` varchar(255) NULL").Error
	if err != nil && !isDuplicateColumnErr(err) {
		return err
	}
	return nil
}

// isDuplicateColumnErr 判断是否为「列已存在（仅大小写不同）」导致的 ALTER 失败。
func isDuplicateColumnErr(err error) bool {
	if err == nil {
		return false
	}
	msg := strings.ToLower(err.Error())
	return strings.Contains(msg, "duplicate column name") || strings.Contains(msg, "error 1060")
}

// EnsureLicenseMenu 幂等写入「小工具 -> 激活码签发」菜单，并授权给超级管理员角色。
//
// enabled=false 时直接跳过；找不到「小工具」父目录或超级管理员角色时也跳过
// （不硬编码任何菜单/角色 ID）。
//
// 安全说明：原实现把授权目标硬编码为 role_id=2。启用 RBAC 后 2 号角色完全可能
// 是任意业务角色，那样等于把「激活码签发」入口白送给它（实测会把该菜单发给新建的
// 运营角色）。现在按 role_key 语义解析真正的超级管理员角色，解析不到就不授权。
func EnsureLicenseMenu(db *gorm.DB, enabled bool, superAdminRoleKey string) error {
	if !enabled {
		return nil
	}
	if superAdminRoleKey == "" {
		superAdminRoleKey = "superadmin"
	}

	var gadgets models.Menu
	if err := db.Table("sys_menu").
		Where("component = ?", "Gadgets").
		First(&gadgets).Error; err != nil {
		return nil
	}

	var roleID int64
	if err := db.Table("sys_role").
		Where("role_key = ? AND del_flag = '0'", superAdminRoleKey).
		Order("role_id ASC").Limit(1).
		Pluck("role_id", &roleID).Error; err != nil || roleID == 0 {
		slog.Warn("未找到超级管理员角色，跳过激活码菜单授权", "role_key", superAdminRoleKey)
		return nil
	}

	var existMenu int64
	if err := db.Table("sys_menu").
		Where("component = ? AND parentId = ?", "License", gadgets.Id).
		Count(&existMenu).Error; err != nil {
		return err
	}
	if existMenu > 0 {
		return nil
	}

	now := time.Now().Format(timeLayout)
	return db.Transaction(func(tx *gorm.DB) error {
		if err := tx.Table("sys_menu").Create(map[string]interface{}{
			"parentId":   gadgets.Id,
			"component":  "License",
			"name":       "激活码签发",
			"url":        "/license",
			"perms":      "license:*",
			"type":       "M",
			"icon":       "",
			"orderNum":   10,
			"isShow":     1,
			"status":     1,
			"createTime": now,
			"updateTime": now,
			"remark":     "激活码签发（ECDSA P-256 / SHA-256，裸 r||s）",
		}).Error; err != nil {
			return err
		}

		var menuID int64
		if err := tx.Table("sys_menu").
			Where("component = ? AND parentId = ?", "License", gadgets.Id).
			Pluck("id", &menuID).Error; err != nil {
			return err
		}

		// 只授权给真正的超级管理员角色（见函数注释：不再硬编码 role_id）
		var existRoleMenu int64
		if err := tx.Table("sys_role_menu").
			Where("role_id = ? AND menu_id = ?", roleID, menuID).
			Count(&existRoleMenu).Error; err != nil {
			return err
		}
		if existRoleMenu == 0 {
			if err := tx.Table("sys_role_menu").
				Create(map[string]interface{}{"role_id": roleID, "menu_id": menuID}).Error; err != nil {
				return err
			}
		}
		slog.Info("激活码签发菜单已写入数据库（小工具 -> 激活码签发）",
			"menu_id", menuID, "granted_role_id", roleID, "role_key", superAdminRoleKey)
		return nil
	})
}

// 反馈意见菜单的固定取值（管理后台页面：src/pages/Website/Message/index.tsx → /website/message）。
const (
	websiteMenuURL  = "/website/message"
	websiteMenuName = "反馈意见"
	// websiteMenuComponent 与既有约定一致：取页面目录的最后一段（如 Gadgets/License -> License）
	websiteMenuComponent = "Message"
	websiteMenuPerms     = "website:message:*"
	websiteMenuRemark    = "用户反馈意见与官网联系留言（POST /feedback/submit、/website/contact）"
)

// EnsureWebsiteMenu 幂等写入/更新「反馈意见」一级菜单，并授权给超级管理员角色。
//
// 与 EnsureLicenseMenu 的差异：本菜单是**一级**菜单，父节点是 sys_menu 中的根目录
// （parentId = 0 的 Root 节点）。为了不硬编码任何菜单 ID，这里先按 component='Root'
// 解析根目录，失败再退化为「parentId = 0 中 id 最小的那条」；都找不到就跳过。
//
// enabled=false 时直接跳过；菜单已存在时不重复写入，但会把旧的「官网留言」
// 显示名称更新为「反馈意见」，让已有部署无需手工改菜单。
func EnsureWebsiteMenu(db *gorm.DB, enabled bool, superAdminRoleKey string) error {
	if !enabled {
		return nil
	}
	if superAdminRoleKey == "" {
		superAdminRoleKey = "superadmin"
	}
	now := time.Now().Format(timeLayout)

	var existing models.Menu
	found := true
	if err := db.Table("sys_menu").
		Where("url = ? OR component = ?", websiteMenuURL, websiteMenuComponent).
		Order("id ASC").
		First(&existing).Error; err != nil {
		if !errors.Is(err, gorm.ErrRecordNotFound) {
			return err
		}
		found = false
	}
	if found {
		if err := db.Table("sys_menu").
			Where("id = ?", existing.Id).
			Updates(map[string]interface{}{
				"name":       websiteMenuName,
				"remark":     websiteMenuRemark,
				"updateTime": now,
			}).Error; err != nil {
			return err
		}
	}

	rootID := int64(0)
	if !found {
		rootID = resolveRootMenuID(db)
		if rootID == 0 {
			slog.Warn("未找到菜单根目录（sys_menu.parentId = 0），跳过反馈意见菜单写入")
			return nil
		}
	}

	var roleID int64
	if err := db.Table("sys_role").
		Where("role_key = ? AND del_flag = '0'", superAdminRoleKey).
		Order("role_id ASC").Limit(1).
		Pluck("role_id", &roleID).Error; err != nil || roleID == 0 {
		slog.Warn("未找到超级管理员角色，跳过反馈意见菜单授权", "role_key", superAdminRoleKey)
		return nil
	}

	return db.Transaction(func(tx *gorm.DB) error {
		menuID := existing.Id
		if !found {
			if err := tx.Table("sys_menu").Create(map[string]interface{}{
				"parentId":   rootID,
				"component":  websiteMenuComponent,
				"name":       websiteMenuName,
				"url":        websiteMenuURL,
				"perms":      websiteMenuPerms,
				"type":       "M",
				"icon":       "",
				"orderNum":   6,
				"isShow":     1,
				"status":     1,
				"createTime": now,
				"updateTime": now,
				"remark":     websiteMenuRemark,
			}).Error; err != nil {
				return err
			}
			if err := tx.Table("sys_menu").
				Where("url = ?", websiteMenuURL).
				Pluck("id", &menuID).Error; err != nil {
				return err
			}
		}

		// 只授权给真正的超级管理员角色（同 EnsureLicenseMenu：不硬编码 role_id）
		var existRoleMenu int64
		if err := tx.Table("sys_role_menu").
			Where("role_id = ? AND menu_id = ?", roleID, menuID).
			Count(&existRoleMenu).Error; err != nil {
			return err
		}
		if existRoleMenu == 0 {
			if err := tx.Table("sys_role_menu").
				Create(map[string]interface{}{"role_id": roleID, "menu_id": menuID}).Error; err != nil {
				return err
			}
		}

		slog.Info("反馈意见菜单已就绪（一级菜单：反馈意见）",
			"menu_id", menuID, "parent_id", rootID,
			"granted_role_id", roleID, "role_key", superAdminRoleKey)
		return nil
	})
}

// 广告管理菜单的固定取值（前端页面：src/pages/Ad/index.tsx → /ad，一级菜单）。
const (
	adMenuURL       = "/ad"
	adMenuName      = "广告管理"
	adMenuComponent = "Ad"
	adMenuPerms     = "ad:manage:*"
)

// EnsureAdMenu 幂等写入「广告管理」菜单，并授权给超级管理员角色。
//
// 历史坑：旧实现把菜单写成「设置 -> 广告管理」，url=/system/ad，但前端实际页面是
// src/pages/Ad → /ad（一级菜单）。它按 url=/system/ad 判断是否已存在，与库里已有的
// /ad 菜单对不上，于是每次启动/恢复数据库后都会再插一条“设置里的广告管理”。
// 现在改为：
//   - 只要已经存在 component=Ad（或 /ad、/system/ad）的菜单，就直接跳过；
//   - 新建时挂到根目录下，url=/ad，与真实前端路由一致。
func EnsureAdMenu(db *gorm.DB, enabled bool, superAdminRoleKey string) error {
	if !enabled {
		return nil
	}
	if superAdminRoleKey == "" {
		superAdminRoleKey = "superadmin"
	}

	rootID := resolveRootMenuID(db)
	if rootID == 0 {
		slog.Warn("未找到菜单根目录，跳过广告管理菜单写入")
		return nil
	}

	var existMenu int64
	if err := db.Table("sys_menu").
		Where("component = ? OR url IN ?", adMenuComponent, []string{"/ad", "/system/ad"}).
		Count(&existMenu).Error; err != nil {
		return err
	}
	if existMenu > 0 {
		return nil
	}

	var roleID int64
	if err := db.Table("sys_role").
		Where("role_key = ? AND del_flag = '0'", superAdminRoleKey).
		Order("role_id ASC").Limit(1).
		Pluck("role_id", &roleID).Error; err != nil || roleID == 0 {
		slog.Warn("未找到超级管理员角色，跳过广告管理菜单授权", "role_key", superAdminRoleKey)
		return nil
	}

	now := time.Now().Format(timeLayout)
	return db.Transaction(func(tx *gorm.DB) error {
		if err := tx.Table("sys_menu").Create(map[string]interface{}{
			"parentId":   rootID,
			"component":  adMenuComponent,
			"name":       adMenuName,
			"url":        adMenuURL,
			"perms":      adMenuPerms,
			"type":       "M",
			"icon":       "",
			"orderNum":   10,
			"isShow":     1,
			"status":     1,
			"createTime": now,
			"updateTime": now,
			"remark":     "轮播广告位（一级菜单，客户端 GET /ad/list 匿名读取）",
		}).Error; err != nil {
			return err
		}

		var menuID int64
		if err := tx.Table("sys_menu").
			Where("url = ?", adMenuURL).
			Pluck("id", &menuID).Error; err != nil {
			return err
		}

		// 只授权给真正的超级管理员角色（同 EnsureLicenseMenu：不硬编码 role_id）
		var existRoleMenu int64
		if err := tx.Table("sys_role_menu").
			Where("role_id = ? AND menu_id = ?", roleID, menuID).
			Count(&existRoleMenu).Error; err != nil {
			return err
		}
		if existRoleMenu == 0 {
			if err := tx.Table("sys_role_menu").
				Create(map[string]interface{}{"role_id": roleID, "menu_id": menuID}).Error; err != nil {
				return err
			}
		}

		slog.Info("广告管理菜单已写入数据库（一级菜单 /ad）",
			"menu_id", menuID, "parent_id", rootID,
			"granted_role_id", roleID, "role_key", superAdminRoleKey)
		return nil
	})
}

// EnsureTextileMenu 幂等写入「纺织订单」目录，并把原「工厂订单」挂到该目录下。
//
// 菜单最终仍由 sys_menu 驱动（md2card 侧边栏 / 手机抽屉都读它），所以这里
// 把老的 FactoryOrders 菜单原地移动，而不是再建一个重复入口：
//
//	纺织订单（目录）
//	├── 工厂订单  /factory-orders
//	├── 机器监管  /machines
//	└── 人员添加  /staff
//
// 授权策略：复制「拥有工厂订单菜单的角色」的授权给新菜单，保证原来能看订单的
// 运营角色不会升级后突然看不到机器/人员；真正的超管会在随后的 EnsureRBAC 中
// 通过 grantAllMenus 再兜底一次。
func EnsureTextileMenu(db *gorm.DB) error {
	rootID := resolveRootMenuID(db)
	if rootID == 0 {
		slog.Warn("未找到菜单根目录，跳过纺织订单菜单写入")
		return nil
	}

	now := time.Now().Format(timeLayout)
	return db.Transaction(func(tx *gorm.DB) error {
		parentID, err := upsertBootstrapMenu(tx, "Textile", "/textile", map[string]interface{}{
			"parentId":   rootID,
			"name":       "纺织订单",
			"url":        "",
			"perms":      "",
			"type":       "C",
			"icon":       "semi:IconFolderOpen",
			"orderNum":   0,
			"isShow":     1,
			"status":     1,
			"remark":     "纺织订单目录：工厂订单 / 机器监管 / 人员添加",
			"updateTime": now,
		})
		if err != nil {
			return err
		}

		factoryID, err := upsertBootstrapMenu(tx, "FactoryOrders", "/factory-orders", map[string]interface{}{
			"parentId":   parentID,
			"name":       "工厂订单",
			"url":        "/factory-orders",
			"perms":      "order:*",
			"type":       "M",
			"icon":       "semi:IconList",
			"orderNum":   1,
			"isShow":     1,
			"status":     1,
			"updateTime": now,
		})
		if err != nil {
			return err
		}

		machineID, err := upsertBootstrapMenu(tx, "MachineMonitor", "/machines", map[string]interface{}{
			"parentId":   parentID,
			"name":       "机器监管",
			"url":        "/machines",
			"perms":      "order:*",
			"type":       "M",
			"icon":       "semi:IconServer",
			"orderNum":   2,
			"isShow":     1,
			"status":     1,
			"remark":     "37 台机台 3D/2D 监管、开机派单与员工分配",
			"updateTime": now,
		})
		if err != nil {
			return err
		}

		staffID, err := upsertBootstrapMenu(tx, "Staff", "/staff", map[string]interface{}{
			"parentId":   parentID,
			"name":       "人员添加",
			"url":        "/staff",
			"perms":      "order:*",
			"type":       "M",
			"icon":       "semi:IconUser",
			"orderNum":   3,
			"isShow":     1,
			"status":     1,
			"remark":     "员工档案，可被订单与机台分配",
			"updateTime": now,
		})
		if err != nil {
			return err
		}

		// 复制既有工厂订单的授权，避免老角色升级后看不到新入口。
		// INSERT IGNORE 需要 sys_role_menu 上的唯一索引；该表已有主键/唯一约束。
		for _, menuID := range []int64{parentID, machineID, staffID} {
			if menuID == factoryID {
				continue
			}
			if err := tx.Exec(
				"INSERT IGNORE INTO sys_role_menu (role_id, menu_id) "+
					"SELECT role_id, ? FROM sys_role_menu WHERE menu_id = ?",
				menuID, factoryID,
			).Error; err != nil {
				return err
			}
		}

		slog.Info("纺织订单菜单已就绪（纺织订单 -> 工厂订单 / 机器监管 / 人员添加）",
			"parent_id", parentID, "factory_id", factoryID,
			"machine_id", machineID, "staff_id", staffID)
		return nil
	})
}

// upsertBootstrapMenu 按 component 查菜单；存在则更新，不存在则创建。
// url 只作为辅助匹配（兼容历史上 component 被改过的数据）。
func upsertBootstrapMenu(tx *gorm.DB, component, url string, values map[string]interface{}) (int64, error) {
	var menuID int64
	query := tx.Table("sys_menu").Where("component = ?", component)
	if url != "" {
		query = tx.Table("sys_menu").Where("component = ? OR url = ?", component, url)
	}
	if err := query.Order("id ASC").Limit(1).Pluck("id", &menuID).Error; err != nil {
		return 0, err
	}

	values["component"] = component
	if menuID > 0 {
		if err := tx.Table("sys_menu").Where("id = ?", menuID).Updates(values).Error; err != nil {
			return 0, err
		}
		return menuID, nil
	}

	values["createTime"] = time.Now().Format(timeLayout)
	if err := tx.Table("sys_menu").Create(values).Error; err != nil {
		return 0, err
	}
	if err := tx.Table("sys_menu").
		Where("component = ?", component).
		Order("id ASC").Limit(1).Pluck("id", &menuID).Error; err != nil {
		return 0, err
	}
	return menuID, nil
}

// EnsureAIMenu provisions the new platform's primary navigation without
// disturbing legacy menu rows. The original project can continue using them.
func EnsureAIMenu(db *gorm.DB, superAdminRoleKey string) error {
	rootID := resolveRootMenuID(db)
	if rootID == 0 {
		return nil
	}
	if superAdminRoleKey == "" {
		superAdminRoleKey = "superadmin"
	}
	var roleID int64
	if err := db.Table("sys_role").
		Where("role_key = ? AND del_flag = '0'", superAdminRoleKey).
		Order("role_id ASC").Limit(1).
		Pluck("role_id", &roleID).Error; err != nil || roleID == 0 {
		slog.Warn("未找到超级管理员角色，跳过 AI 菜单授权", "role_key", superAdminRoleKey)
		return nil
	}

	now := time.Now().Format(timeLayout)
	menus := []struct {
		component string
		url       string
		name      string
		perms     string
		icon      string
		order     int
		remark    string
	}{
		{"ContractManagement", "/contracts", "合同管理", "ai:*", "semi:IconEdit", 1, "合同起草、AI 辅助、文件导入与版本管理"},
		{"ContractReview", "/contract-review", "合同审计", "ai:*", "semi:IconFile", 2, "合同解析、风险审计与报告"},
		{"MindMap", "/mind-map", "思维导图", "ai:*", "semi:IconList", 3, "多导图编辑、折叠、缩放与导出"},
		{"MarkdownImage", "/markdown-image", "MD 转图", "ai:*", "semi:IconImage", 4, "Markdown 实时预览与图片导出"},
		{"MarkdownDocument", "/markdown-document", "MD 转文档", "ai:*", "semi:IconFile", 5, "Markdown 转 Word、PDF 与正式文档排版"},
		{"PptGenerator", "/ppt-generator", "PPT制作", "ai:*", "semi:IconApps", 6, "上传 PDF、Word、Markdown 或输入主题，由 AI 生成可编辑 PPT"},
		{"WechatArticle", "/wechat-article", "公众号 AI 排版", "ai:*", "semi:IconArticle", 7, "AI 生成公众号文章、模板排版、素材上传与富文本复制"},
		{"PhotoPlan", "/photo-plan", "故事感拍照策划", "ai:*", "semi:IconImage", 8, "角色驱动的拍摄剧本、故事板、现场视图与二维码分享"},
		{"VideoPlan", "/video-plan", "视频策划", "ai:*", "semi:IconVideo", 9, "AI 视频剧本、机位占位、角色台词、表情动作与现场执行"},
		{"DataAnalysis", "/data-analysis", "数据分析", "ai:*", "semi:IconHistogram", 10, "上传 Excel/CSV，自动统计、ECharts 图表与可选 AI 深度分析"},
		{"AIAdmin", "/admin/ai", "AI 与提示词管理", "system:ai:*", "semi:IconSetting", 13, "模型、API Key、全部用户端提示词与连接测试"},
		{"AdminUsers", "/admin/users", "用户管理", "system:user:list", "semi:IconUserGroup", 11, "查看本软件注册用户、角色、会员状态与 AI 使用情况"},
		{"MailAdmin", "/admin/mail", "邮件服务", "system:mail:*", "semi:IconMail", 12, "SMTP 配置、测试发信与后台群发通知"},
		{"MembershipAdmin", "/admin/membership", "会员设置", "system:membership:*", "semi:IconUser", 14, "注册赠送、功能额度与会员权益设置"},
		{"MembershipUsersAdmin", "/admin/membership/users", "会员用户", "system:membership:*", "semi:IconUserGroup", 15, "查看会员用户并开通、调整或取消会员"},
		{"QQLoginAdmin", "/admin/qq-login", "QQ 登录", "system:qq:*", "semi:IconUser", 16, "QQ OAuth 登录配置"},
	}
	return db.Transaction(func(tx *gorm.DB) error {
		for _, item := range menus {
			menuID, err := upsertBootstrapMenu(tx, item.component, item.url, map[string]interface{}{
				"parentId":   rootID,
				"name":       item.name,
				"url":        item.url,
				"perms":      item.perms,
				"type":       "M",
				"icon":       item.icon,
				"orderNum":   item.order,
				"isShow":     1,
				"status":     1,
				"remark":     item.remark,
				"updateTime": now,
			})
			if err != nil {
				return err
			}
			if err := tx.Exec(
				"INSERT IGNORE INTO sys_role_menu (role_id, menu_id) VALUES (?, ?)",
				roleID, menuID,
			).Error; err != nil {
				return err
			}
		}
		// 合同管理与合同审计同属普通登录用户可用的 AI 能力。把已有审计入口
		// 的角色同步授予合同管理，避免升级后只有超级管理员能进入新工作台。
		var contractMenuID int64
		var reviewMenuID int64
		var pptMenuID int64
		var wechatMenuID int64
		var photoPlanMenuID int64
		var videoPlanMenuID int64
		var dataAnalysisMenuID int64
		if err := tx.Table("sys_menu").
			Where("component = ?", "ContractManagement").
			Pluck("id", &contractMenuID).Error; err != nil {
			return err
		}
		if err := tx.Table("sys_menu").
			Where("component = ?", "ContractReview").
			Pluck("id", &reviewMenuID).Error; err != nil {
			return err
		}
		if err := tx.Table("sys_menu").
			Where("component = ?", "PptGenerator").
			Pluck("id", &pptMenuID).Error; err != nil {
			return err
		}
		if err := tx.Table("sys_menu").
			Where("component = ?", "WechatArticle").
			Pluck("id", &wechatMenuID).Error; err != nil {
			return err
		}
		if err := tx.Table("sys_menu").
			Where("component = ?", "PhotoPlan").
			Pluck("id", &photoPlanMenuID).Error; err != nil {
			return err
		}
		if err := tx.Table("sys_menu").
			Where("component = ?", "VideoPlan").
			Pluck("id", &videoPlanMenuID).Error; err != nil {
			return err
		}
		if err := tx.Table("sys_menu").
			Where("component = ?", "DataAnalysis").
			Pluck("id", &dataAnalysisMenuID).Error; err != nil {
			return err
		}
		if reviewMenuID > 0 {
			for _, menuID := range []int64{contractMenuID, pptMenuID, wechatMenuID, photoPlanMenuID, videoPlanMenuID, dataAnalysisMenuID} {
				if menuID <= 0 {
					continue
				}
				if err := tx.Exec(
					"INSERT IGNORE INTO sys_role_menu (role_id, menu_id) "+
						"SELECT role_id, ? FROM sys_role_menu WHERE menu_id = ?",
					menuID,
					reviewMenuID,
				).Error; err != nil {
					return err
				}
			}
		}
		if err := tx.Table("sys_menu").
			Where("component IN ?", []string{"AIHome", "AIHistory", "OCRStudio", "FileManage"}).
			Updates(map[string]interface{}{
				"isShow":     0,
				"updateTime": now,
			}).Error; err != nil {
			return err
		}
		slog.Info("AI 平台主菜单已就绪", "role_id", roleID)
		return nil
	})
}

// resolveRootMenuID 解析菜单根目录 ID（parentId = 0 的 Root 节点）。
func resolveRootMenuID(db *gorm.DB) int64 {
	var id int64
	// 首选 component = 'Root' 的节点（与既有种子数据一致）
	if err := db.Table("sys_menu").
		Where("parentId = 0 AND component = ?", "Root").
		Order("id ASC").Limit(1).Pluck("id", &id).Error; err == nil && id != 0 {
		return id
	}

	// 兜底：parentId = 0 中 id 最小的那条
	id = 0
	if err := db.Table("sys_menu").
		Where("parentId = 0").
		Order("id ASC").Limit(1).Pluck("id", &id).Error; err != nil {
		return 0
	}
	return id
}
