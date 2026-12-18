// dbtool 是开发/运维辅助命令：初始化本地开发数据库、检查连通性与表结构。
//
// 用法：
//
//	go run ./cmd/dbtool -check                 # 检查连通性 + 列出表
//	go run ./cmd/dbtool -init                  # 建库 + 按顺序导入 sql/*.sql
//	go run ./cmd/dbtool -init -force           # 已存在也重新导入（会 DROP 表，慎用）
//	go run ./cmd/dbtool -cleanup-menus -dry-run # 预览已下线功能的孤儿菜单
//	go run ./cmd/dbtool -cleanup-menus         # 清理它们（幂等）
//
// 连接参数与主程序共用同一套环境变量（见 .env / .env.example）。
package main

import (
	"database/sql"
	"flag"
	"fmt"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"time"

	_ "github.com/go-sql-driver/mysql"
	"github.com/joho/godotenv"
	"golang.org/x/crypto/bcrypt"

	"FishDreamGo/internal/platform/auth"
	"FishDreamGo/internal/platform/config"
	"FishDreamGo/internal/utils"
)

// sqlFilesToImport 本地初始化时按顺序导入的 SQL 文件（相对 sql/ 目录）。
// Dump20251031.sql 是最新的完整结构与种子数据；其余为增量建立表。
var sqlFilesToImport = []string{
	"Dump20251031.sql",       // 基础结构 + 种子数据（菜单/角色/字典/用户/订单）
	"license.sql",            // 激活码签发记录 + 菜单
	"website_messages.sql",   // 反馈意见 / 官网留言表 + 「反馈意见」菜单
	"alter_file_recycle.sql", // file_info 回收站字段（表由 AutoMigrate 创建，失败可忽略）
	"contracts.sql",          // 合同管理表
	"reuse_cache.sql",        // 通用历史结果复用缓存
	"gadget_export.sql",      // 小工具导出授权、每日配额与导出日志
	"wechat_article.sql",     // 公众号 AI 排版用户素材库
}

type dbConf struct {
	Host, Port, User, Password, Name string
}

// loadConf 读取数据库连接配置。
// 优先使用真实环境变量；本地开发再回退到 .env（与主程序共用同一份配置来源）。
func loadConf() dbConf {
	// 不存在 .env 不是错误（生产环境通常靠 secret 注入）
	_ = godotenv.Load()

	get := func(k, def string) string {
		if v := strings.TrimSpace(os.Getenv(k)); v != "" {
			return v
		}
		return def
	}
	user := get("DB_USER", "")
	if user == "" {
		user = get("DB_USERNAME", "root")
	}
	return dbConf{
		Host:     get("DB_HOST", "127.0.0.1"),
		Port:     get("DB_PORT", "3306"),
		User:     user,
		Password: get("DB_PASSWORD", ""),
		Name:     get("DB_NAME", "fd_website"),
	}
}

// dsn 拼装 DSN；withDB=false 时不指定库名（用于建库）。
func (c dbConf) dsn(withDB bool, multi bool) string {
	db := ""
	if withDB {
		db = c.Name
	}
	params := "charset=utf8mb4&parseTime=true&loc=Local&timeout=5s"
	if multi {
		params += "&multiStatements=true"
	}
	return fmt.Sprintf("%s:%s@tcp(%s:%s)/%s?%s", c.User, c.Password, c.Host, c.Port, db, params)
}

func main() {
	var (
		check    = flag.Bool("check", false, "检查数据库连通性与表清单")
		init     = flag.Bool("init", false, "创建数据库并导入 sql/*.sql")
		force    = flag.Bool("force", false, "库已存在时仍然导入（整表重建，会丢数据）")
		sqlDir   = flag.String("sql-dir", "sql", "SQL 文件目录")
		token    = flag.Bool("token", false, "生成一个本地联调用 access token（与主程序共用 JWT_SECRET）")
		uid      = flag.Int("uid", 1, "配合 -token：令牌所属用户 ID")
		accessHr = flag.Int("access-hours", 2, "配合 -token：access token 有效期（小时）")
		username = flag.String("username", "", "配合 -ensure-user：用户名")
		password = flag.String("password", "", "配合 -ensure-user：明文密码（仅本地/应急使用）")
		ensure   = flag.Bool("ensure-user", false, "创建用户或重置其密码（离线应急改密，可离线执行）")
		cleanMen = flag.Bool("cleanup-menus", false, "清理已下线功能遗留的孤儿菜单与角色授权（幂等）")
		dryRun   = flag.Bool("dry-run", false, "配合 -cleanup-menus：只打印将清理的行，不写库")
	)
	flag.Parse()

	if *token {
		if err := runToken(*uid, *accessHr); err != nil {
			fmt.Fprintln(os.Stderr, "生成令牌失败:", err)
			os.Exit(1)
		}
		return
	}

	conf := loadConf()

	if *cleanMen {
		if err := runCleanupMenus(conf, *dryRun); err != nil {
			fmt.Fprintln(os.Stderr, "清理菜单失败:", err)
			os.Exit(1)
		}
		return
	}

	if *ensure {
		if err := runEnsureUser(*username, *password); err != nil {
			fmt.Fprintln(os.Stderr, "创建/重置用户失败:", err)
			os.Exit(1)
		}
		return
	}

	fmt.Printf("目标数据库: %s@%s:%s/%s\n", conf.User, conf.Host, conf.Port, conf.Name)

	if *init {
		if err := runInit(conf, *sqlDir, *force); err != nil {
			fmt.Fprintln(os.Stderr, "初始化失败:", err)
			os.Exit(1)
		}
	}
	if *check || !*init {
		if err := runCheck(conf); err != nil {
			fmt.Fprintln(os.Stderr, "检查失败:", err)
			os.Exit(1)
		}
	}
}

func open(dsn string) (*sql.DB, error) {
	db, err := sql.Open("mysql", dsn)
	if err != nil {
		return nil, err
	}
	db.SetMaxOpenConns(4)
	db.SetConnMaxLifetime(time.Minute)
	if err := db.Ping(); err != nil {
		_ = db.Close()
		return nil, err
	}
	return db, nil
}

// runToken 生成一个本地联调用的 access token，直接复用主程序的配置与签名实现，
// 避免手工拼 JWT 时密钥/算法不一致。
func runToken(uid, accessHours int) error {
	cfg, err := config.Load()
	if err != nil {
		return err
	}
	utils.UseAuthManager(auth.NewManager(cfg))
	access, _, err := utils.GenerateToken(uid, accessHours, int(cfg.JWT.RefreshTTL.Hours()))
	if err != nil {
		return err
	}
	fmt.Println(access)
	return nil
}

// runEnsureUser 创建用户或重置密码。
//
// 用途：本地开发造账号；线上忘记管理员密码时的离线应急改密（需要数据库凭据，
// 与直接改库等价，因此不再额外引入 Web 后门）。
func runEnsureUser(username, password string) error {
	username = strings.TrimSpace(username)
	if username == "" || password == "" {
		return fmt.Errorf("必须提供 -username 与 -password")
	}
	if len(password) < 8 {
		return fmt.Errorf("密码长度至少 8 位")
	}

	cfg, err := config.Load()
	if err != nil {
		return err
	}
	hash, err := bcrypt.GenerateFromPassword([]byte(password), cfg.JWT.BcryptCost)
	if err != nil {
		return err
	}

	conf := loadConf()
	db, err := open(conf.dsn(true, false))
	if err != nil {
		return err
	}
	defer db.Close()

	var id int64
	err = db.QueryRow("SELECT id FROM sys_users WHERE username = ? LIMIT 1", username).Scan(&id)
	switch {
	case err == sql.ErrNoRows:
		res, ierr := db.Exec("INSERT INTO sys_users (username, password, status) VALUES (?, ?, 1)", username, string(hash))
		if ierr != nil {
			return ierr
		}
		id, _ = res.LastInsertId()
		fmt.Printf("已创建用户 %s (id=%d)\n", username, id)
	case err != nil:
		return err
	default:
		if _, uerr := db.Exec("UPDATE sys_users SET password = ? WHERE id = ?", string(hash), id); uerr != nil {
			return uerr
		}
		fmt.Printf("已重置用户 %s (id=%d) 的密码\n", username, id)
	}
	return nil
}

// removedMenuComponents 已下线功能在 sys_menu.component 里的取值（= 前端 pages 下的目录名）。
//
// 背景：这些功能的前后端已于 2026-09 一并删除，但菜单行存在于数据库与种子 SQL 里，
// 删包不会连带删库，残留菜单会让侧边栏点到 404。这里做一次性、可重复执行的清理。
var removedMenuComponents = []string{
	"HeartfeltWords", // 心里话
	"GeoMap",         // 数字孪生地图
	"Pixabay",        // 图片瀑布流
	"TextDisplay",    // 心里话分享页
	"MindMap",        // 思维导图
	"Music",          // 音乐
	"English",        // 英文页
	"Echart",         // 图表（历史拼写，无 s）
	"Echarts",        // 图表
}

// removedMenuURLs 已下线功能的前端路由（sys_menu.url，按前缀匹配）。
var removedMenuURLs = []string{
	"/heartfelt-words", "/geo-map", "/pixabay", "/text-display",
	"/mind-map", "/music", "/english", "/echarts",
}

// removedMenuPerms 已下线功能的权限标识（sys_menu.perms，LIKE 模式）。
var removedMenuPerms = []string{"heartfelt:%", "geomap:%"}

// menuCleanupMaxDepth 连带清理子菜单的最大层数（防脏数据成环导致死循环）。
const menuCleanupMaxDepth = 5

// removedMenuCondition 拼出「命中已下线功能」的 WHERE 片段与参数。
func removedMenuCondition() (string, []any) {
	var conds []string
	var args []any

	if len(removedMenuComponents) > 0 {
		conds = append(conds, "component IN ("+placeholders(len(removedMenuComponents))+")")
		for _, c := range removedMenuComponents {
			args = append(args, c)
		}
	}
	for _, u := range removedMenuURLs {
		conds = append(conds, "url LIKE ?")
		args = append(args, u+"%")
	}
	for _, p := range removedMenuPerms {
		conds = append(conds, "perms LIKE ?")
		args = append(args, p)
	}
	return strings.Join(conds, " OR "), args
}

// placeholders 生成 n 个 SQL 占位符（"?,?,?"）。
func placeholders(n int) string {
	if n <= 0 {
		return ""
	}
	return strings.TrimSuffix(strings.Repeat("?,", n), ",")
}

func anySlice[T any](in []T) []any {
	out := make([]any, 0, len(in))
	for _, v := range in {
		out = append(out, v)
	}
	return out
}

// runCleanupMenus 清理已下线功能遗留的菜单及其角色授权。
//
// 幂等：已清理过再执行不会报错，也不会误删在用的菜单。
// 安全性：只匹配 component/perms 精确命中「已下线功能」的菜单，并连带其子菜单
// （父菜单被删后子菜单会变成孤儿）。
func runCleanupMenus(conf dbConf, dryRun bool) error {
	db, err := open(conf.dsn(true, false))
	if err != nil {
		return err
	}
	defer db.Close()

	ids, err := collectRemovedMenuIDs(db)
	if err != nil {
		return err
	}
	if len(ids) == 0 {
		fmt.Println("没有发现已下线功能遗留的菜单，无需清理。")
		return nil
	}

	if err := printMenus(db, ids); err != nil {
		return err
	}

	if dryRun {
		fmt.Printf("\n[dry-run] 将删除 %d 条菜单及其角色授权，未写库。去掉 -dry-run 即执行。\n", len(ids))
		return nil
	}

	tx, err := db.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback() //nolint:errcheck // 提交成功后 Rollback 是空操作

	ph := placeholders(len(ids))
	args := anySlice(ids)

	resRole, err := tx.Exec("DELETE FROM sys_role_menu WHERE menu_id IN ("+ph+")", args...)
	if err != nil {
		return err
	}
	resMenu, err := tx.Exec("DELETE FROM sys_menu WHERE id IN ("+ph+")", args...)
	if err != nil {
		return err
	}
	if err := tx.Commit(); err != nil {
		return err
	}

	nRole, _ := resRole.RowsAffected()
	nMenu, _ := resMenu.RowsAffected()
	fmt.Printf("\n已删除菜单 %d 条、角色授权 %d 条。\n", nMenu, nRole)
	return nil
}

// collectRemovedMenuIDs 找出「已下线功能」的菜单 ID，并连带其子菜单。
func collectRemovedMenuIDs(db *sql.DB) ([]int64, error) {
	where, whereArgs := removedMenuCondition()
	rows, err := db.Query("SELECT id FROM sys_menu WHERE "+where, whereArgs...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	seen := map[int64]bool{}
	for rows.Next() {
		var id int64
		if err := rows.Scan(&id); err != nil {
			return nil, err
		}
		seen[id] = true
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	if len(seen) == 0 {
		return nil, nil
	}

	// 逐层补上子菜单：父菜单被删后子菜单会失去挂载点
	frontier := keysOf(seen)
	for depth := 0; depth < menuCleanupMaxDepth && len(frontier) > 0; depth++ {
		childRows, err := db.Query(
			"SELECT id FROM sys_menu WHERE parentId IN ("+placeholders(len(frontier))+")",
			anySlice(frontier)...)
		if err != nil {
			return nil, err
		}
		var next []int64
		for childRows.Next() {
			var id int64
			if err := childRows.Scan(&id); err != nil {
				childRows.Close()
				return nil, err
			}
			if !seen[id] {
				seen[id] = true
				next = append(next, id)
			}
		}
		if err := childRows.Err(); err != nil {
			childRows.Close()
			return nil, err
		}
		childRows.Close()
		frontier = next
	}

	ids := keysOf(seen)
	sort.Slice(ids, func(i, j int) bool { return ids[i] < ids[j] })
	return ids, nil
}

func keysOf(m map[int64]bool) []int64 {
	out := make([]int64, 0, len(m))
	for id := range m {
		out = append(out, id)
	}
	return out
}

// printMenus 打印将被清理的菜单，便于人工复核。
func printMenus(db *sql.DB, ids []int64) error {
	rows, err := db.Query(
		"SELECT id, parentId, component, name, url, perms FROM sys_menu WHERE id IN ("+
			placeholders(len(ids))+") ORDER BY id",
		anySlice(ids)...)
	if err != nil {
		return err
	}
	defer rows.Close()

	fmt.Println("发现以下已下线功能的残留菜单：")
	fmt.Printf("  %-6s %-9s %-16s %-14s %-16s %s\n", "id", "parentId", "component", "name", "url", "perms")
	for rows.Next() {
		var id, parentID int64
		var component, name, url, perms string
		if err := rows.Scan(&id, &parentID, &component, &name, &url, &perms); err != nil {
			return err
		}
		fmt.Printf("  %-6d %-9d %-16s %-14s %-16s %s\n", id, parentID, component, name, url, perms)
	}
	return rows.Err()
}

func runCheck(conf dbConf) error {
	db, err := open(conf.dsn(true, false))
	if err != nil {
		return err
	}
	defer db.Close()

	var version, dbName string
	if err := db.QueryRow("SELECT VERSION(), DATABASE()").Scan(&version, &dbName); err != nil {
		return err
	}
	fmt.Printf("连接成功: MySQL %s, database=%s\n", version, dbName)

	rows, err := db.Query(`SELECT table_name, table_rows FROM information_schema.tables
		WHERE table_schema = ? ORDER BY table_name`, conf.Name)
	if err != nil {
		return err
	}
	defer rows.Close()
	var n int
	for rows.Next() {
		var name string
		var cnt sql.NullInt64
		if err := rows.Scan(&name, &cnt); err != nil {
			return err
		}
		fmt.Printf("  - %-24s ~%d 行\n", name, cnt.Int64)
		n++
	}
	fmt.Printf("共 %d 张表\n", n)
	return rows.Err()
}

func runInit(conf dbConf, sqlDir string, force bool) error {
	// 1) 建库（用户可能没有 CREATE 权限，此时给出明确提示）
	admin, err := open(conf.dsn(false, true))
	if err != nil {
		return fmt.Errorf("连接 MySQL 失败（不指定库名）: %w", err)
	}
	createSQL := fmt.Sprintf("CREATE DATABASE IF NOT EXISTS `%s` DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci", conf.Name)
	if _, err := admin.Exec(createSQL); err != nil {
		_ = admin.Close()
		return fmt.Errorf("建库失败（需要 CREATE 权限）: %w", err)
	}
	_ = admin.Close()
	fmt.Printf("数据库 %s 就绪\n", conf.Name)

	// 2) 判断是否需要导入
	db, err := open(conf.dsn(true, true))
	if err != nil {
		return err
	}
	defer db.Close()

	var existing int
	if err := db.QueryRow(`SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = ?`, conf.Name).Scan(&existing); err != nil {
		return err
	}
	if existing > 0 && !force {
		fmt.Printf("库中已有 %d 张表，跳过导入（如需重建请加 -force）\n", existing)
		return runCheck(conf)
	}

	// 3) 按顺序导入
	files, err := resolveSQLFiles(sqlDir)
	if err != nil {
		return err
	}
	for _, f := range files {
		content, err := os.ReadFile(f)
		if err != nil {
			return err
		}
		if _, err := db.Exec(string(content)); err != nil {
			// alter_file_recycle.sql 依赖 AutoMigrate 创建的 file_info，缺失时跳过不算失败
			if strings.Contains(filepath.Base(f), "alter_file_recycle") {
				fmt.Printf("  跳过 %s（依赖表尚未创建，AutoMigrate 会自动补列）\n", filepath.Base(f))
				continue
			}
			return fmt.Errorf("导入 %s 失败: %w", filepath.Base(f), err)
		}
		fmt.Printf("  已导入 %s\n", filepath.Base(f))
	}

	fmt.Println("初始化完成，表清单：")
	return runCheck(conf)
}

func resolveSQLFiles(dir string) ([]string, error) {
	// 仅导入白名单中的文件；不存在则跳过（例如开发者只保留了 dump）
	var out []string
	for _, name := range sqlFilesToImport {
		p := filepath.Join(dir, name)
		if _, err := os.Stat(p); err == nil {
			out = append(out, p)
		}
	}
	if len(out) == 0 {
		// 兜底：目录下所有 .sql 按名字排序
		entries, err := filepath.Glob(filepath.Join(dir, "*.sql"))
		if err != nil {
			return nil, err
		}
		sort.Strings(entries)
		out = entries
	}
	if len(out) == 0 {
		return nil, fmt.Errorf("在 %s 下没有找到任何 .sql 文件", dir)
	}
	return out, nil
}
