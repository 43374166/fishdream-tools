// FishDreamGo 后端服务入口。
//
// 职责仅限「装配」：读取配置 → 初始化日志/数据库 → 组装路由与中间件 →
// 启动 HTTP 服务与后台任务 → 等待信号并优雅停机。
// 业务逻辑一律放在 controllers / internal 下的各领域包中。
package main

import (
	"bufio"
	"context"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"syscall"

	"github.com/gin-gonic/gin"
	"golang.org/x/time/rate"

	"FishDreamGo/internal/bootstrap"
	"FishDreamGo/internal/file"
	"FishDreamGo/internal/middleware"
	"FishDreamGo/internal/operationlog"
	"FishDreamGo/internal/platform/auth"
	"FishDreamGo/internal/platform/config"
	"FishDreamGo/internal/platform/cryptoutil"
	platformdb "FishDreamGo/internal/platform/database"
	"FishDreamGo/internal/platform/logger"
	"FishDreamGo/internal/platform/observability"
	"FishDreamGo/internal/platform/storage"
	"FishDreamGo/internal/realtime"
	"FishDreamGo/internal/routes"
	"FishDreamGo/internal/utils"
)

// @title			FishDreamGo
// @version		1.0
// @description	This is a FishDreamVue3 Management server for Your FishDreamGo.
// @contact.name	API Support
// @license.name	Apache 2.0
// @license.url	http://www.apache.org/licenses/LICENSE-2.0.html
// @host			localhost:8899
// @BasePath		/v1
func main() {
	if err := run(); err != nil {
		fmt.Fprintln(os.Stderr, "启动失败:", err)
		os.Exit(1)
	}
}

func run() error {
	// ── 1. 配置（缺失必填项直接失败，绝不带病启动）────────────────────────
	cfg, err := config.Load()
	if err != nil {
		return fmt.Errorf("配置校验失败:\n%w", err)
	}

	// ── 2. 日志 ────────────────────────────────────────────────────────
	cleanupLog, err := logger.Setup(cfg)
	if err != nil {
		return err
	}
	defer func() { _ = cleanupLog() }()
	slog.Info("配置加载完成")
	if !cfg.Env.IsProduction() {
		printBanner(cfg)
	}

	// ── 3. 对象存储（单例；未配置凭据时自动回落本地存储）────────────────
	if err := utils.InitOBS(cfg.OBS); err != nil {
		slog.Warn("OBS 初始化异常，文件将只保存在本地", "err", err)
	}
	defer utils.CloseOBS()

	// ── 4. 数据库 ──────────────────────────────────────────────────────
	db, err := platformdb.Open(cfg)
	if err != nil {
		return err
	}
	defer func() { _ = db.Close() }()

	if cfg.DB.AutoMigrate {
		if cfg.Env.IsProduction() {
			// 生产环境开着 AutoMigrate 是危险组合：它会真的执行 ALTER（加列/改类型/加索引），
			// 而 GORM 不会删列也不会回滚。仅告警不阻断，避免误伤已经稳定运行的部署。
			slog.Warn("生产环境仍开启 AutoMigrate（DB_AUTO_MIGRATE=true），" +
				"它会对线上表执行 ALTER；建议改为 false 并用 sql/ 或 migrations/ 的脚本管理表结构")
		}
		if err := bootstrap.Migrate(db.DB); err != nil {
			if cfg.DB.AutoMigrateStrict {
				return fmt.Errorf("数据库结构迁移失败（DB_AUTO_MIGRATE_STRICT=true 时中断启动）: %w", err)
			}
			// 默认不中断：迁移失败常见于「列名仅大小写不同」这类查询不受影响的情况，
			// 让服务继续提供能力，同时把问题显式暴露在日志里。
			slog.Error("数据库结构迁移存在问题，服务继续启动；请检查上面的日志。" +
				"生产环境建议设 DB_AUTO_MIGRATE=false 并改用版本化脚本管理表结构")
		} else {
			slog.Info("数据库结构迁移完成（GORM AutoMigrate）")
		}
	} else {
		slog.Info("已跳过 AutoMigrate（DB_AUTO_MIGRATE=false）")
	}
	if err := bootstrap.EnsureLicenseMenu(db.DB, cfg.License.SeedMenu, cfg.RBAC.SuperAdminRoleKey); err != nil {
		// 菜单写入失败不影响服务启动
		slog.Warn("激活码签发菜单写入失败（不影响签发接口）", "err", err)
	}
	if err := bootstrap.EnsureWebsiteMenu(db.DB, cfg.Website.SeedMenu, cfg.RBAC.SuperAdminRoleKey); err != nil {
		// 菜单写入失败不影响服务启动，反馈提交与后台查询仍可正常使用
		slog.Warn("反馈意见菜单写入失败（不影响反馈接口）", "err", err)
	}
	if err := bootstrap.EnsureAdMenu(db.DB, cfg.Ad.SeedMenu, cfg.RBAC.SuperAdminRoleKey); err != nil {
		// 菜单写入失败不影响服务启动，广告接口与客户端轮播位仍可正常使用
		slog.Warn("广告管理菜单写入失败（不影响 /v1/ad/list）", "err", err)
	}
	// 纺织订单目录：工厂订单 / 机器监管 / 人员添加。失败不影响业务接口，
	// 前端仍有静态兜底菜单（但正常部署应看到数据库驱动的目录）。
	if err := bootstrap.EnsureTextileMenu(db.DB); err != nil {
		slog.Warn("纺织订单菜单写入失败（不影响订单/机台/人员接口）", "err", err)
	}
	if err := bootstrap.EnsureAIMenu(db.DB, cfg.RBAC.SuperAdminRoleKey); err != nil {
		slog.Warn("AI 平台菜单初始化失败（不影响核心 AI 接口）", "err", err)
	}

	// ── 5. 认证与授权 ──────────────────────────────────────────────────
	authMgr := auth.NewManager(cfg)
	permStore := auth.NewStore(db.DB, cfg.RBAC)
	authenticator := auth.NewAuthenticator(db.DB, cfg)
	utils.UseAuthManager(authMgr) // 兼容层：历史 utils.GenerateToken

	if cfg.RBAC.Enabled && cfg.RBAC.Seed {
		if err := auth.EnsureRBAC(db.DB, cfg, permStore); err != nil {
			// 初始化失败不阻断启动，但必须显式告警
			slog.Error("RBAC 初始化失败，权限判定可能不准确", "err", err)
		}
	}

	// 登录口令传输加密的密钥环：私钥只存在于本进程内存，按 LOGIN_KEY_ROTATE 轮换。
	// 生成失败不阻断启动（降级为明文口令 + 日志告警），避免「密钥生成异常导致全站登不进去」。
	var loginKeyring *cryptoutil.Keyring
	if cfg.Crypto.LoginEncrypt {
		kr, err := cryptoutil.NewKeyring(cfg.Crypto.LoginKeyRotate)
		if err != nil {
			slog.Error("登录加密密钥环初始化失败，本次以明文口令模式运行", "err", err)
		} else {
			loginKeyring = kr
		}
	} else {
		slog.Warn("登录口令传输加密已关闭（LOGIN_ENCRYPT=false），口令将以明文提交")
	}

	// ── 6. HTTP 引擎与中间件 ────────────────────────────────────────────
	// 登录接口使用独立的更严格限流（必须在注册路由前配置）
	middleware.ConfigureLoginRateLimit(middleware.RateLimiterOptions{
		RPS:   rate.Limit(cfg.RateLimit.LoginRPS),
		Burst: cfg.RateLimit.LoginBurst,
		TTL:   cfg.RateLimit.TTL,
	})
	// WebSocket 来源白名单（生产环境按 CORS 白名单校验，防跨站 WebSocket 劫持）
	realtime.Configure(cfg.CORS.AllowOrigins)

	engine, err := buildEngine(cfg, authMgr, permStore)
	if err != nil {
		return err
	}

	// ── 7. 路由注册（业务接口统一挂在 /v1 版本前缀下）────────────────────
	routeDeps := routes.Deps{
		DB: db.DB, Upload: cfg.Upload, Website: cfg.Website, AI: cfg.AI,
		AISecret: cfg.JWT.Secret,
		SMTP:     cfg.SMTP, AuthFlow: cfg.AuthFlow,
		Authenticator: authenticator, TokenManager: authMgr, PermStore: permStore,
		WeChat: cfg.WeChat, BcryptCost: cfg.JWT.BcryptCost, RBACEnabled: cfg.RBAC.Enabled,
		SuperAdminRoleKey:    cfg.RBAC.SuperAdminRoleKey,
		LoginKeyring:         loginKeyring,
		LoginEncryptRequired: cfg.Crypto.LoginEncryptRequired,
	}

	// 公共路由：健康检查与指标。不带鉴权、也不带版本前缀，供 LB / Prometheus 抓取。
	observability.RegisterRoutes(engine, observability.Deps{DB: db.DB})

	// 业务接口统一前缀（routes.APIPrefix = /v1）：
	// Nginx 把 /prod-api/**（主站、官网）与 api.fishdream.xyz 的 /v1/** 都指到这里。
	v1 := engine.Group(routes.APIPrefix)

	// 注意顺序：公共路由在前，鉴权中间件只作用于其后注册的路由组。
	routes.SetupAuthRoutes(v1, routeDeps)

	if cfg.Upload.StaticEnabled {
		engine.Static(cfg.Upload.StaticPrefix, cfg.Upload.Dir)
	}

	authed := v1.Group("", middleware.NewAuthMiddleware(authMgr, permStore, cfg.RBAC.Enabled))
	// 操作日志：必须挂在鉴权之后，才能拿到 userId / username。
	// 只记录写请求，异步落库，不阻塞响应。
	authed.Use(operationlog.Middleware(db.DB))
	routes.SetupRoutes(authed, routeDeps)

	// ── 7. 后台任务（与 HTTP 生命周期绑定）────────────────────────────────
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	realtime.StartPerformanceService()
	// 文件库的后台清理（回收站过期文件 + 孤儿临时分片）已随领域迁移到 internal/file
	file.StartCleanup(ctx, file.Deps{DB: db.DB, Upload: cfg.Upload, Storage: storage.New(cfg.Upload)})
	defer realtime.StopPerformanceService()

	// ── 8. 启动服务并等待退出信号 ──────────────────────────────────────
	srv := &http.Server{
		Addr:              cfg.App.Addr(),
		Handler:           engine,
		ReadHeaderTimeout: cfg.HTTP.ReadHeaderTimeout,
		ReadTimeout:       cfg.HTTP.ReadTimeout,
		WriteTimeout:      cfg.HTTP.WriteTimeout,
		IdleTimeout:       cfg.HTTP.IdleTimeout,
	}

	serveErr := make(chan error, 1)
	go func() {
		slog.Info("HTTP 服务已启动", "addr", srv.Addr, "env", string(cfg.Env))
		if err := srv.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
			serveErr <- err
		}
	}()

	select {
	case err := <-serveErr:
		return fmt.Errorf("HTTP 服务异常退出: %w", err)
	case <-ctx.Done():
		slog.Info("收到退出信号，开始优雅停机", "timeout", cfg.HTTP.ShutdownTimeout)
	}

	shutdownCtx, cancel := context.WithTimeout(context.Background(), cfg.HTTP.ShutdownTimeout)
	defer cancel()
	if err := srv.Shutdown(shutdownCtx); err != nil {
		slog.Error("优雅停机超时，强制退出", "err", err)
		return err
	}
	slog.Info("服务已安全退出")
	return nil
}

// buildEngine 创建 Gin 引擎并装配公共中间件。
func buildEngine(cfg *config.Config, authMgr *auth.Manager, permStore *auth.Store) (*gin.Engine, error) {
	if cfg.Env.IsProduction() {
		gin.SetMode(gin.ReleaseMode)
		gin.DisableConsoleColor()
	} else {
		gin.SetMode(gin.DebugMode)
		gin.ForceConsoleColor()
	}

	// 不使用 gin.Default()：显式控制中间件顺序，避免「限流装在路由之后」这类问题
	engine := gin.New()

	// multipart 表单内存阈值：超出部分落临时文件，避免并发上传时内存放大
	engine.MaxMultipartMemory = cfg.HTTP.MaxMultipartMem

	// 可信代理：为空表示不信任任何代理，ClientIP 取直连地址，
	// 否则所有请求会被算到反向代理同一个 IP 上（限流形同虚设）。
	if err := engine.SetTrustedProxies(cfg.HTTP.TrustedProxies); err != nil {
		return nil, fmt.Errorf("设置可信代理失败: %w", err)
	}

	// 中间件顺序：Recovery → 可观测性（请求ID/访问日志/指标）→ CORS → 限流
	engine.Use(gin.Recovery())
	engine.Use(observability.Middleware())
	if cfg.HTTP.GinAccessLog {
		// gin.Logger 输出的非结构化文本仅作为兜底；结构化访问日志由 observability 提供
		engine.Use(gin.LoggerWithConfig(gin.LoggerConfig{SkipPaths: []string{"/healthz", "/readyz", "/metrics"}}))
	}
	engine.Use(middleware.NewCORS(cfg.CORS.AllowOrigins, cfg.CORS.MaxAge))

	if cfg.RateLimit.Enabled {
		engine.Use(middleware.NewRateLimiter(middleware.RateLimiterOptions{
			RPS:   rate.Limit(cfg.RateLimit.RPS),
			Burst: cfg.RateLimit.Burst,
			TTL:   cfg.RateLimit.TTL,
		}))
	}
	return engine, nil
}

// printBanner 打印启动横幅与脱敏配置摘要（仅非生产环境）。
func printBanner(cfg *config.Config) {
	if f, err := os.Open("banner.txt"); err == nil {
		scanner := bufio.NewScanner(f)
		for scanner.Scan() {
			fmt.Println(scanner.Text())
		}
		_ = f.Close()
	}
	fmt.Println("──────────────── 配置摘要（敏感项已脱敏）────────────────")
	fmt.Println(cfg.Summary())
	fmt.Println("────────────────────────────────────────────────────────")
}
