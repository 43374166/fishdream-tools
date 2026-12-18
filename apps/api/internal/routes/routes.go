package routes

import (
	"time"

	"github.com/gin-gonic/gin"
	"golang.org/x/time/rate"
	"gorm.io/gorm"

	"FishDreamGo/internal/ad"
	"FishDreamGo/internal/ai"
	"FishDreamGo/internal/auth"
	"FishDreamGo/internal/contract"
	"FishDreamGo/internal/dashboard"
	"FishDreamGo/internal/dataanalysis"
	"FishDreamGo/internal/dict"
	"FishDreamGo/internal/file"
	"FishDreamGo/internal/gadgetexport"
	"FishDreamGo/internal/imagelibrary"
	"FishDreamGo/internal/license"
	"FishDreamGo/internal/machine"
	"FishDreamGo/internal/mailcenter"
	"FishDreamGo/internal/markdownai"
	"FishDreamGo/internal/membership"
	"FishDreamGo/internal/menu"
	"FishDreamGo/internal/middleware"
	"FishDreamGo/internal/notification"
	"FishDreamGo/internal/operationlog"
	"FishDreamGo/internal/order"
	"FishDreamGo/internal/plan"
	platformauth "FishDreamGo/internal/platform/auth"
	"FishDreamGo/internal/platform/config"
	"FishDreamGo/internal/platform/cryptoutil"
	"FishDreamGo/internal/platform/storage"
	"FishDreamGo/internal/ppt"
	"FishDreamGo/internal/realtime"
	"FishDreamGo/internal/staff"
	"FishDreamGo/internal/system"
	"FishDreamGo/internal/user"
	"FishDreamGo/internal/videoplan"
	"FishDreamGo/internal/website"
	"FishDreamGo/internal/wechatarticle"
)

// Deps 路由注册所需的依赖（已迁移到 internal/* 的领域从这里注入）。
type Deps struct {
	DB     *gorm.DB
	Upload config.UploadConfig
	// Website 反馈意见 / 官网留言配置（提交接口的限流参数与业务层频次兜底）
	Website  config.WebsiteConfig
	AI       config.AIConfig
	AISecret string
	SMTP     config.SMTPConfig
	AuthFlow config.AuthFlowConfig
	// 认证与授权组件
	Authenticator     *platformauth.Authenticator
	TokenManager      *platformauth.Manager
	PermStore         *platformauth.Store
	WeChat            config.WeChatConfig
	BcryptCost        int
	RBACEnabled       bool
	SuperAdminRoleKey string
	// LoginKeyring 登录口令传输加密的密钥环（nil = 只接受明文口令）
	LoginKeyring *cryptoutil.Keyring
	// LoginEncryptRequired 是否拒绝明文口令（LOGIN_ENCRYPT_REQUIRED）
	LoginEncryptRequired bool
}

// APIPrefix 是全部业务接口的版本前缀。
//
// 规则：公开接口与鉴权接口都挂在它下面（健康检查 /metrics 等运维端点、
// /uploads 静态文件除外）。main.go 用它创建路由组，因此这里是唯一源头。
//
// ⚠️ 改这里必须同步改 Nginx：
//   - md2card/nginx.conf：/prod-api/** 归一化到 /v1/**（主站、官网、api 子域）；
//   - api.fishdream.xyz：/v1/** 反代到本机 8899；
//   - 前端 dev 代理：md2card/.env.dev 的 VITE_SERVICE_BASE_URL（末尾要带 /v1）。
const APIPrefix = "/v1"

// SetupAuthRoutes 注册公开路由（不经过鉴权中间件）。
//
// 参数使用 gin.IRouter，便于调用方传入 *gin.Engine 或带中间件的 *gin.RouterGroup。
// 调用方负责传入版本前缀路由组（见 APIPrefix），本函数按相对路径注册。
func SetupAuthRoutes(router gin.IRouter, deps Deps) {
	// 认证领域（登录 / 微信登录 / 刷新令牌 / 登录公钥），公开访问
	auth.RegisterRoutes(router, auth.Deps{
		DB:                deps.DB,
		Authenticator:     deps.Authenticator,
		Manager:           deps.TokenManager,
		WeChat:            deps.WeChat,
		Keyring:           deps.LoginKeyring,
		EncryptRequired:   deps.LoginEncryptRequired,
		SMTP:              deps.SMTP,
		AuthFlow:          deps.AuthFlow,
		SecretKey:         deps.AISecret,
		SuperAdminRoleKey: deps.SuperAdminRoleKey,
	})
	auth.RegisterFlowRoutes(router, auth.Deps{
		DB:            deps.DB,
		Authenticator: deps.Authenticator,
		Manager:       deps.TokenManager,
		SMTP:          deps.SMTP,
		AuthFlow:      deps.AuthFlow,
		SecretKey:     deps.AISecret,
	})
	auth.RegisterQQPublicRoutes(router, auth.Deps{
		DB:            deps.DB,
		Authenticator: deps.Authenticator,
		Manager:       deps.TokenManager,
		SecretKey:     deps.AISecret,
	})
	membership.RegisterPublicRoutes(router, membership.Deps{DB: deps.DB})

	// WebSocket 性能监控
	router.GET("/ws/performance", realtime.PerformanceWebSocket)

	// 包纱智造大屏 - 静态模拟数据，公开访问
	router.GET("/dashboard/overview", dashboard.OverviewHandler)

	// 广告位读取 —— 客户端（文件找回）与官网匿名读取的轮播广告。
	//
	// 与留言提交同理：这是公开只读接口，放在鉴权中间件之外；
	// 后台的增删改仍在 SetupRoutes 下要求 ad:manage:* 权限。
	// 不加独立限流：读接口不写库，全局限流（RATE_LIMIT_*）已经足够。
	ad.RegisterPublicRoutes(router, ad.Deps{DB: deps.DB})

	// 官网联系留言提交 —— 允许**匿名写入**的公开接口（工具内反馈走登录接口 /feedback/submit）。
	//
	// 使用独立的更严格限流（默认 5 秒 / 次、突发 3 次），与全局 RATE_LIMIT_*（100 rps）
	// 解耦：全局限流对表单来说太宽松，而这个接口会直接写库。
	// 通知服务：匿名留言提交成功后给后台投递一条站内通知
	notifSvc := notification.NewService(notification.NewRepository(deps.DB))

	website.RegisterPublicRoutes(router, website.Deps{
		DB:              deps.DB,
		MaxPerIPPerHour: deps.Website.MaxPerIPPerHour,
		Notifier:        notifSvc,
	}, middleware.NewRateLimiter(middleware.RateLimiterOptions{
		RPS:     contactRPS(deps.Website.ContactInterval),
		Burst:   max(deps.Website.ContactBurst, 1),
		TTL:     10 * time.Minute,
		Message: "提交过于频繁，请稍后再试或直接致电联系我们",
	}))

	// 故事感拍照策划分享：只按随机 token 授权，不依赖登录态。
	// readToken 只能 GET，collabToken 才能 PUT；有效期与权限在 plan 服务内校验。
	plan.RegisterPublicRoutes(router, plan.Deps{
		DB: deps.DB, Upload: deps.Upload, AI: deps.AI, SecretKey: deps.AISecret,
	})
	videoplan.RegisterPublicRoutes(router, videoplan.Deps{
		DB: deps.DB, AI: deps.AI, SecretKey: deps.AISecret,
	})
}

// contactRPS 把「两次提交之间的最小间隔」换算成令牌桶补充速率。
func contactRPS(interval time.Duration) rate.Limit {
	if interval <= 0 {
		interval = 5 * time.Second
	}
	return rate.Limit(1 / interval.Seconds())
}

// SetupRoutes 注册需要登录的业务路由，并按最小权限原则标注所需权限。
//
// 调用方负责传入版本前缀路由组（见 APIPrefix），本函数按相对路径注册。
//
// 权限标识与 sys_menu.perms 对应（超级管理员拥有 *:*:*，恒放行）：
//   - system:menu:*    菜单管理
//   - system:dict:*    字典管理
//   - file:manage:*    文件库/回收站
//   - file:upload:*    上传
//   - order:*          工厂订单
//   - license:*        激活码签发
//   - ad:manage:*      广告位管理（客户端 / 官网轮播广告）
//   - website:message:* 反馈意见
//
// 用户/角色/部门管理没有对应菜单项，无法通过菜单授权，因此限定超级管理员。
func SetupRoutes(r gin.IRouter, deps Deps) {
	// 存储抽象（OBS 优先，未配置时回落本地磁盘），供已迁移的领域复用
	store := storage.New(deps.Upload)
	notifSvc := notification.NewService(notification.NewRepository(deps.DB))

	// 工具内反馈意见：所有已登录用户都可以提交，后台在「反馈意见」中查看处理。
	website.RegisterAuthenticatedRoutes(r, website.Deps{
		DB:              deps.DB,
		MaxPerIPPerHour: deps.Website.MaxPerIPPerHour,
		Notifier:        notifSvc,
	})

	auth.RegisterAuthenticatedFlowRoutes(r, auth.Deps{
		DB:            deps.DB,
		Authenticator: deps.Authenticator,
		Manager:       deps.TokenManager,
		SMTP:          deps.SMTP,
		AuthFlow:      deps.AuthFlow,
		SecretKey:     deps.AISecret,
	})
	auth.RegisterQQAuthenticatedRoutes(r, auth.Deps{
		DB:            deps.DB,
		Authenticator: deps.Authenticator,
		Manager:       deps.TokenManager,
		SecretKey:     deps.AISecret,
	})

	membership.RegisterRoutes(r, membership.Deps{DB: deps.DB})
	membership.RegisterAdminRoutes(
		r,
		membership.Deps{DB: deps.DB},
		middleware.RequireSuperAdmin(),
	)
	// MD 转图等浏览器工具的个人图片库：所有已登录用户可用，数据按用户隔离。
	imagelibrary.RegisterRoutes(r, imagelibrary.Deps{
		DB: deps.DB, Upload: deps.Upload, Store: store,
	})
	// 本地预览工具的导出授权：会员校验、配额、水印配置与导出日志。
	// 图片和人物图层始终留在浏览器本地，导出接口只接收元数据。
	gadgetexport.RegisterRoutes(r, gadgetexport.Deps{
		DB:     deps.DB,
		Secret: deps.AISecret,
	})

	// AI 核心能力对所有已登录用户开放，具体数据按用户隔离。
	ai.RegisterRoutes(r, ai.Deps{
		DB: deps.DB, Upload: deps.Upload, AI: deps.AI, SecretKey: deps.AISecret,
	})
	// 合同库同样对所有已登录用户开放，服务层始终按 user_id 隔离数据。
	contract.RegisterRoutes(r, contract.Deps{
		DB: deps.DB, Upload: deps.Upload, AI: deps.AI, SecretKey: deps.AISecret,
	})
	ppt.RegisterRoutes(r, ppt.Deps{
		DB: deps.DB, Upload: deps.Upload, AI: deps.AI, SecretKey: deps.AISecret,
	})
	markdownai.RegisterRoutes(r, markdownai.Deps{
		DB: deps.DB, AI: deps.AI, SecretKey: deps.AISecret,
	})
	// 公众号 AI 排版：结构化生成、素材代理上传、用户素材库与 HTML 清洗。
	wechatarticle.RegisterRoutes(r, wechatarticle.Deps{
		DB: deps.DB, AI: deps.AI, SecretKey: deps.AISecret, WeChat: deps.WeChat,
	})
	// 故事感拍照策划：拥有者项目管理、两阶段生成、二维码分享与参考图上传。
	plan.RegisterRoutes(r, plan.Deps{
		DB: deps.DB, Upload: deps.Upload, AI: deps.AI, SecretKey: deps.AISecret,
	})
	videoplan.RegisterRoutes(r, videoplan.Deps{
		DB: deps.DB, AI: deps.AI, SecretKey: deps.AISecret,
	})
	dataanalysis.RegisterRoutes(r, dataanalysis.Deps{
		DB: deps.DB, AI: deps.AI, SecretKey: deps.AISecret,
	})
	ai.RegisterAdminRoutes(r, ai.Deps{
		DB: deps.DB, Upload: deps.Upload, AI: deps.AI, SecretKey: deps.AISecret,
	}, middleware.RequireSuperAdmin())
	mailcenter.RegisterAdminRoutes(r, mailcenter.Deps{
		DB: deps.DB, SMTP: deps.SMTP, SecretKey: deps.AISecret,
	}, middleware.RequireSuperAdmin())
	auth.RegisterQQAdminRoutes(r, auth.Deps{
		DB:            deps.DB,
		Authenticator: deps.Authenticator,
		Manager:       deps.TokenManager,
		SecretKey:     deps.AISecret,
	}, middleware.RequireSuperAdmin())

	// ── 系统管理（菜单 / 字典 / 部门 / 角色 / 系统用户，均已迁移到 internal/*）──
	// 注意：权限中间件在各领域包内部按路由精确施加，这里**不能**再传一遍，
	// 否则会把「任何登录用户都要能拿到的 /system/user/getRoutes」也一起挡掉。
	menu.RegisterRoutes(r, menu.Deps{DB: deps.DB})
	dict.RegisterRoutes(r, dict.Deps{DB: deps.DB})

	// ── 站内通知 ─────────────────────────────────────────────────────────
	// 任意登录用户只能读 / 改自己的已读状态；发布、删除需要 system:notice:*。
	notification.RegisterRoutes(r, notifSvc)

	// ── 操作日志 ─────────────────────────────────────────────────────────
	// 记录由 main.go 挂载的 operationlog.Middleware 完成，这里只注册查询与清理接口。
	operationlog.RegisterRoutes(r, operationlog.Deps{DB: deps.DB})
	system.RegisterRoutes(r, system.Deps{
		DB:         deps.DB,
		PermStore:  deps.PermStore,
		TokenMgr:   deps.TokenManager,
		BcryptCost: deps.BcryptCost,
	}, middleware.RequireSuperAdmin())

	// ── 当前用户自助（已迁移到 internal/user，任何已登录用户）────────────
	user.RegisterRoutes(r, user.Deps{DB: deps.DB, Storage: store, BcryptCost: deps.BcryptCost})

	// ── 工厂订单（已迁移到 internal/order，分层：handler/service/repository/calc）──
	order.RegisterRoutes(r, order.Deps{DB: deps.DB, Storage: store}, middleware.RequirePerms("order:*"))

	// ── 纺织车间人员档案与机台监管（纺织订单目录下的两个新功能）──────────
	// 与订单同属生产管理，复用 order:* 权限；也接受独立的 textile:* 权限标识。
	staff.RegisterRoutes(r, staff.Deps{DB: deps.DB}, middleware.RequirePerms("order:*", "textile:*", "staff:*"))
	machine.RegisterRoutes(r, machine.Deps{DB: deps.DB}, middleware.RequirePerms("order:*", "textile:*", "machine:*"))

	// ── 文件库（已迁移到 internal/file，分层：handler/service/repository/fs）──
	// 说明：历史遗留的 /obs/* 四条路由已删除。它们存在任意文件写入（路径穿越）
	// 漏洞，且前端自 upload.ts 起已全部改用 /file/* 系列接口。
	file.RegisterRoutes(r, file.Deps{DB: deps.DB, Upload: deps.Upload, Storage: store},
		middleware.RequirePerms("file:manage:*", "file:upload:*"))

	// ── 激活码签发（已迁移到 internal/license）──────────────────────────
	license.RegisterRoutes(r, license.Deps{DB: deps.DB}, middleware.RequirePerms("license:*"))

	// ── 广告位管理（internal/ad，公开读取 + 后台维护）────────────────────
	// 公开的 GET /ad/list 在 SetupAuthRoutes 中注册；这里只注册后台管理接口。
	ad.RegisterRoutes(r, ad.Deps{DB: deps.DB}, middleware.RequirePerms("ad:manage:*"))

	// ── 反馈意见（复用 internal/website：工具内反馈 + 官网联系留言）──────
	// 公开提交接口在 SetupAuthRoutes 中注册；这里只注册后台管理接口。
	website.RegisterRoutes(r, website.Deps{
		DB:              deps.DB,
		MaxPerIPPerHour: deps.Website.MaxPerIPPerHour,
		Notifier:        notifSvc,
	}, middleware.RequirePerms("website:message:*"))
}
