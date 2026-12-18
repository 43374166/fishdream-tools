package config

import (
	"fmt"
	"strings"
	"time"

	"github.com/joho/godotenv"
)

// Env 运行环境。
type Env string

const (
	EnvDevelopment Env = "development"
	EnvTest        Env = "test"
	EnvProduction  Env = "production"
)

// IsProduction 是否生产环境。
func (e Env) IsProduction() bool { return e == EnvProduction }

// Config 应用全量配置。字段分组与 .env.example 一一对应。
type Config struct {
	Env       Env
	App       AppConfig
	HTTP      HTTPConfig
	Log       LogConfig
	DB        DBConfig
	JWT       JWTConfig
	RBAC      RBACConfig
	CORS      CORSConfig
	RateLimit RateLimitConfig
	Upload    UploadConfig
	OBS       OBSConfig
	WeChat    WeChatConfig
	License   LicenseConfig
	Ad        AdConfig
	Website   WebsiteConfig
	Crypto    CryptoConfig
	AI        AIConfig
	SMTP      SMTPConfig
	AuthFlow  AuthFlowConfig
}

// AppConfig 应用级配置。
type AppConfig struct {
	Name string
	Port int
}

// Addr 返回 HTTP 监听地址。
func (a AppConfig) Addr() string { return fmt.Sprintf(":%d", a.Port) }

// HTTPConfig HTTP 服务参数。
type HTTPConfig struct {
	ReadHeaderTimeout time.Duration
	ReadTimeout       time.Duration
	WriteTimeout      time.Duration
	IdleTimeout       time.Duration
	ShutdownTimeout   time.Duration
	MaxMultipartMem   int64
	TrustedProxies    []string
	GinAccessLog      bool
}

// LogConfig 日志配置。
type LogConfig struct {
	Level  string // debug|info|warn|error
	Format string // text|json
	File   string // 为空只写 stdout
}

// DBConfig 数据库配置。
type DBConfig struct {
	Host            string
	Port            int
	User            string
	Password        string
	Name            string
	MaxOpenConns    int
	MaxIdleConns    int
	ConnMaxLifetime time.Duration
	ConnMaxIdleTime time.Duration
	QueryTimeout    time.Duration
	ReadTimeout     time.Duration
	WriteTimeout    time.Duration
	DialTimeout     time.Duration
	SlowThreshold   time.Duration
	AutoMigrate     bool
	// AutoMigrateStrict 迁移出错时是否中断启动。
	// 默认 false：迁移问题（例如列名仅大小写不同导致的 1060）不应阻止服务启动，
	// 因为这类情况查询本身是正常的。需要严格门禁时置 true。
	AutoMigrateStrict bool
	// ParseTime 是否让驱动把 DATETIME 解析为 time.Time。
	// 当前模型仍用 string 存时间，开启后 database/sql 会以 RFC3339 格式化，
	// 会改变接口返回的时间格式，因此在模型全部改为 time.Time 之前保持 false。
	ParseTime bool
}

// DSN 拼装 MySQL DSN。
func (d DBConfig) DSN() string {
	params := []string{
		"charset=utf8mb4",
		"loc=Local",
		fmt.Sprintf("timeout=%s", d.DialTimeout),
	}
	if d.ParseTime {
		params = append(params, "parseTime=true")
	}
	if d.ReadTimeout > 0 {
		params = append(params, fmt.Sprintf("readTimeout=%s", d.ReadTimeout))
	}
	if d.WriteTimeout > 0 {
		params = append(params, fmt.Sprintf("writeTimeout=%s", d.WriteTimeout))
	}
	return fmt.Sprintf("%s:%s@tcp(%s:%d)/%s?%s",
		d.User, d.Password, d.Host, d.Port, d.Name, strings.Join(params, "&"))
}

// RedactedDSN 用于日志输出，隐藏口令。
func (d DBConfig) RedactedDSN() string {
	return fmt.Sprintf("%s:***@tcp(%s:%d)/%s", d.User, d.Host, d.Port, d.Name)
}

// JWTConfig 令牌配置。
type JWTConfig struct {
	Secret          string
	Issuer          string
	AccessTTL       time.Duration
	RefreshTTL      time.Duration
	BcryptCost      int
	MaxLoginFailure int
	LockoutDuration time.Duration
}

// RBACConfig 接口级鉴权配置。
type RBACConfig struct {
	// Enabled 是否启用接口级鉴权。关闭后退化为「仅校验登录」，等同历史行为（应急开关）
	Enabled bool
	// Seed 启动时幂等补齐超级管理员角色/用户/菜单授权（首次部署必须开启）
	Seed bool
	// SuperAdminRoleKey 超级管理员角色标识（sys_role.role_key）
	SuperAdminRoleKey string
	// SuperAdminRoleIDs 视为超级管理员的历史角色 ID（兼容既有数据：原实现硬编码 role_id=2）
	SuperAdminRoleIDs []int64
	// SuperAdminUsernames 启动时被确保拥有超级管理员角色的用户名
	SuperAdminUsernames []string
	// CacheTTL 权限缓存时长，避免每个请求都查库
	CacheTTL time.Duration
}

// CORSConfig 跨域配置。
type CORSConfig struct {
	AllowOrigins []string
	MaxAge       time.Duration
}

// AllowAll 是否允许任意来源（仅开发环境建议）。
func (c CORSConfig) AllowAll() bool { return len(c.AllowOrigins) == 0 }

// RateLimitConfig 限流配置。
type RateLimitConfig struct {
	Enabled    bool
	RPS        float64
	Burst      int
	LoginRPS   float64
	LoginBurst int
	TTL        time.Duration
}

// UploadConfig 上传与文件管理配置。
type UploadConfig struct {
	Dir             string
	TmpDir          string
	MaxSize         int64
	ChunkSize       int64
	AllowedExt      []string
	StaticEnabled   bool
	StaticPrefix    string
	OBSPrefix       string
	RecycleDays     int
	RecycleInterval time.Duration
	TmpChunkTTL     time.Duration
	WriteBufferSize int
	MergeBufferSize int
}

// OBSConfig 华为云对象存储配置。
type OBSConfig struct {
	Endpoint       string
	AccessKeyID    string
	SecretKey      string
	BucketName     string
	BucketURL      string
	ConnectTimeout time.Duration
	SocketTimeout  time.Duration
	MaxRetry       int
}

// Enabled 是否已配置可用的 OBS 凭据。
func (o OBSConfig) Enabled() bool {
	return o.AccessKeyID != "" && o.SecretKey != "" && o.BucketName != "" && o.Endpoint != ""
}

// WeChatConfig 微信登录与公众号素材配置。
type WeChatConfig struct {
	AppID             string
	AppSecret         string
	MaterialAppID     string
	MaterialAppSecret string
}

// Enabled 是否已配置微信登录。
func (w WeChatConfig) Enabled() bool { return w.AppID != "" && w.AppSecret != "" }

// MaterialCredentials 返回公众号素材接口凭据。WX_APP_ID / WX_APP_SECRET
// 属于小程序登录凭据，不能用于公众号 media/uploadimg，因此这里只读取
// 公众号专用配置；未配置时由调用方进入 mock 模式。
func (w WeChatConfig) MaterialCredentials() (string, string) {
	return strings.TrimSpace(w.MaterialAppID), strings.TrimSpace(w.MaterialAppSecret)
}

// LicenseConfig 激活码签发配置。
type LicenseConfig struct {
	SeedMenu bool
}

// AdConfig 广告位（客户端 / 官网轮播广告）配置。
//
// 广告内容本身存在数据库（表 ads，后台「设置 -> 广告管理」维护），
// 这里只有一个启动期开关：是否幂等补齐后台菜单。
type AdConfig struct {
	// SeedMenu 启动时幂等补齐「设置 -> 广告管理」菜单并授权给超级管理员
	SeedMenu bool
}

// WebsiteConfig 官网留言（官网联系表单）配置。
//
// 官网提交接口是唯一允许匿名写入的接口，因此限流参数独立于全局 RATE_LIMIT_*：
// 全局限流按「每秒 100 次」放行整个站点，对表单提交来说太宽松。
type WebsiteConfig struct {
	// SeedMenu 启动时幂等补齐「官网留言」菜单并授权给超级管理员
	SeedMenu bool
	// ContactInterval 同一来源两次提交之间的最小间隔（令牌桶补充速率 = 1/间隔）
	ContactInterval time.Duration
	// ContactBurst 允许的突发提交次数（令牌桶容量）
	ContactBurst int
	// MaxPerIPPerHour 业务层兜底：同一 IP 每小时最多留下几条留言（<=0 不限制）
	MaxPerIPPerHour int
}

// CryptoConfig 登录口令传输加密（internal/platform/cryptoutil）配置。
type CryptoConfig struct {
	// LoginEncrypt 是否启用登录口令传输加密。关闭时服务端只接受明文口令
	// （前端 /auth/login-key 会收到 algorithm=none，自动降级为明文提交）。
	LoginEncrypt bool
	// LoginKeyRotate RSA 密钥轮换周期。太短会让「打开登录页后停留一会儿再提交」
	// 频繁失败，太长则密文可用窗口变大；默认 30m。
	LoginKeyRotate time.Duration
	// LoginEncryptRequired 是否拒绝明文口令。
	//
	// 默认 false（记 warn 日志后放行），原因：前端在「取公钥失败」时会主动降级为
	// 明文提交以保证登录可用，一旦硬性拒绝，公钥接口抖一下就会把所有人挡在门外。
	// 等确认所有调用方都已升级（看日志里不再有 warn）后，再在线上打开这个开关。
	LoginEncryptRequired bool
}

// AIConfig 是大语言模型服务的服务端配置。密钥只从后端配置读取，禁止下发给 Web/Flutter。
type AIConfig struct {
	DeepSeekAPIKey  string
	DeepSeekBaseURL string
	DeepSeekModel   string
	RequestTimeout  time.Duration
	MaxInputChars   int
}

type SMTPConfig struct {
	Host     string
	Port     int
	Username string
	Password string
	From     string
}

func (s SMTPConfig) Enabled() bool {
	return strings.TrimSpace(s.Host) != "" &&
		s.Port > 0 &&
		strings.TrimSpace(s.Username) != "" &&
		strings.TrimSpace(s.Password) != "" &&
		strings.TrimSpace(s.From) != ""
}

type AuthFlowConfig struct {
	RequireEmailCode bool
	CodeTTL          time.Duration
	QRSessionTTL     time.Duration
}

// Enabled 表示是否已经配置可调用的 DeepSeek 凭据。
func (a AIConfig) Enabled() bool {
	return strings.TrimSpace(a.DeepSeekAPIKey) != "" && strings.TrimSpace(a.DeepSeekBaseURL) != ""
}

// Load 从环境变量（以及本地 .env）加载并校验配置。
// envFiles 为候选 .env 路径，按顺序加载，不存在的文件会被忽略。
func Load(envFiles ...string) (*Config, error) {
	if len(envFiles) == 0 {
		envFiles = []string{"conf/.env"}
	}
	for _, f := range envFiles {
		// 文件不存在不是错误：生产环境通常由 secret 注入真实环境变量
		_ = godotenv.Load(f)
	}
	return loadFrom(osEnv)
}

// LoadFrom 从自定义读取函数加载（测试用）。
func LoadFrom(get func(string) (string, bool)) (*Config, error) {
	return loadFrom(get)
}

func loadFrom(get envGetter) (*Config, error) {
	r := &reader{get: get}

	env := Env(strings.ToLower(r.String(string(EnvDevelopment), "APP_ENV", "GIN_MODE")))
	switch env {
	case EnvDevelopment, EnvTest, EnvProduction:
	default:
		r.markErr("APP_ENV 取值非法: %q（可选 development/test/production）", env)
		env = EnvDevelopment
	}

	cfg := &Config{
		Env: env,
		App: AppConfig{
			Name: r.String("鱼梦工具", "APP_NAME"),
			Port: r.Int(8899, "APP_PORT"),
		},
		HTTP: HTTPConfig{
			ReadHeaderTimeout: r.Duration(10*time.Second, "HTTP_READ_HEADER_TIMEOUT"),
			ReadTimeout:       r.Duration(60*time.Second, "HTTP_READ_TIMEOUT"),
			WriteTimeout:      r.Duration(300*time.Second, "HTTP_WRITE_TIMEOUT"),
			IdleTimeout:       r.Duration(120*time.Second, "HTTP_IDLE_TIMEOUT"),
			ShutdownTimeout:   r.Duration(20*time.Second, "HTTP_SHUTDOWN_TIMEOUT"),
			// 单位是 MB，需换算为字节
			MaxMultipartMem: r.Int64(8, "MAX_MULTIPART_MEMORY_MB") << 20,
			TrustedProxies:  r.csv("TRUSTED_PROXIES"),
			GinAccessLog:    r.Bool(true, "GIN_ACCESS_LOG"),
		},
		Log: LogConfig{
			Level:  strings.ToLower(r.String("info", "LOG_LEVEL")),
			Format: strings.ToLower(r.String("text", "LOG_FORMAT")),
			File:   r.String("", "LOG_FILE"),
		},
		DB: DBConfig{
			Host:              r.String("127.0.0.1", "DB_HOST"),
			Port:              r.Int(3306, "DB_PORT"),
			User:              r.String("root", "DB_USER", "DB_USERNAME"), // DB_USERNAME 为历史别名
			Password:          r.String("", "DB_PASSWORD"),
			Name:              r.String("fd_website", "DB_NAME"),
			MaxOpenConns:      r.Int(50, "DB_MAX_OPEN_CONNS"),
			MaxIdleConns:      r.Int(10, "DB_MAX_IDLE_CONNS"),
			ConnMaxLifetime:   r.Duration(time.Hour, "DB_CONN_MAX_LIFETIME"),
			ConnMaxIdleTime:   r.Duration(10*time.Minute, "DB_CONN_MAX_IDLE_TIME"),
			QueryTimeout:      r.Duration(5*time.Second, "DB_QUERY_TIMEOUT"),
			ReadTimeout:       r.Duration(60*time.Second, "DB_READ_TIMEOUT"),
			WriteTimeout:      r.Duration(60*time.Second, "DB_WRITE_TIMEOUT"),
			DialTimeout:       r.Duration(5*time.Second, "DB_DIAL_TIMEOUT"),
			SlowThreshold:     r.Duration(500*time.Millisecond, "DB_SLOW_THRESHOLD"),
			AutoMigrate:       r.Bool(true, "DB_AUTO_MIGRATE"),
			AutoMigrateStrict: r.Bool(false, "DB_AUTO_MIGRATE_STRICT"),
			ParseTime:         r.Bool(false, "DB_PARSE_TIME"),
		},
		JWT: JWTConfig{
			Secret:          r.RequiredMin(32, "生成方式: openssl rand -base64 48", "JWT_SECRET"),
			Issuer:          r.String("fishdream", "JWT_ISSUER"),
			AccessTTL:       r.Duration(2*time.Hour, "JWT_ACCESS_TTL"),
			RefreshTTL:      r.Duration(168*time.Hour, "JWT_REFRESH_TTL"),
			BcryptCost:      r.Int(10, "BCRYPT_COST"),
			MaxLoginFailure: r.Int(5, "AUTH_MAX_LOGIN_FAILURES"),
			LockoutDuration: r.Duration(15*time.Minute, "AUTH_LOCKOUT_MINUTES"),
		},
		RBAC: RBACConfig{
			Enabled:             r.Bool(true, "RBAC_ENABLED"),
			Seed:                r.Bool(true, "RBAC_SEED"),
			SuperAdminRoleKey:   r.String("superadmin", "SUPER_ADMIN_ROLE_KEY"),
			SuperAdminRoleIDs:   superRoleIDs(r),
			SuperAdminUsernames: superUsernames(r),
			CacheTTL:            r.Duration(time.Minute, "RBAC_CACHE_TTL"),
		},
		CORS: CORSConfig{
			AllowOrigins: r.csv("CORS_ALLOW_ORIGINS"),
			MaxAge:       r.Duration(12*time.Hour, "CORS_MAX_AGE"),
		},
		RateLimit: RateLimitConfig{
			Enabled:    r.Bool(true, "RATE_LIMIT_ENABLED"),
			RPS:        float64(r.Int(100, "RATE_LIMIT_RPS")),
			Burst:      r.Int(200, "RATE_LIMIT_BURST"),
			LoginRPS:   float64(r.Int(2, "RATE_LIMIT_LOGIN_RPS")),
			LoginBurst: r.Int(5, "RATE_LIMIT_LOGIN_BURST"),
			TTL:        r.Duration(10*time.Minute, "RATE_LIMIT_TTL"),
		},
		Upload: UploadConfig{
			Dir:             r.String("./uploads", "UPLOAD_DIR"),
			TmpDir:          r.String("./tmp/uploads", "UPLOAD_TMP_DIR"),
			MaxSize:         r.Int64(100<<20, "MAX_UPLOAD_SIZE"),
			ChunkSize:       r.Int64(5<<20, "CHUNK_SIZE"),
			AllowedExt:      normalizeExt(r.csv("UPLOAD_ALLOWED_EXT")),
			StaticEnabled:   r.Bool(true, "UPLOAD_STATIC_ENABLED"),
			StaticPrefix:    r.String("/uploads", "UPLOAD_STATIC_PREFIX"),
			OBSPrefix:       r.String("md2card-files", "OBS_UPLOAD_PREFIX"),
			RecycleDays:     r.Int(7, "RECYCLE_RETENTION_DAYS"),
			RecycleInterval: r.Duration(time.Hour, "RECYCLE_CLEAN_INTERVAL_HOURS"),
			TmpChunkTTL:     r.Duration(24*time.Hour, "TMP_CHUNK_TTL_HOURS"),
			WriteBufferSize: 256 << 10,
			MergeBufferSize: 1 << 20,
		},
		OBS: OBSConfig{
			Endpoint:       r.String("", "OBS_ENDPOINT"),
			AccessKeyID:    r.String("", "OBS_ACCESS_KEY_ID"),
			SecretKey:      r.String("", "OBS_SECRET_KEY"),
			BucketName:     r.String("", "OBS_BUCKET_NAME"),
			BucketURL:      strings.TrimRight(r.String("", "OBS_BUCKET_URL"), "/"),
			ConnectTimeout: r.Duration(5*time.Second, "OBS_CONNECT_TIMEOUT"),
			SocketTimeout:  r.Duration(60*time.Second, "OBS_SOCKET_TIMEOUT"),
			MaxRetry:       r.Int(3, "OBS_MAX_RETRY"),
		},
		WeChat: WeChatConfig{
			AppID:             r.String("", "WX_APP_ID"),
			AppSecret:         r.String("", "WX_APP_SECRET"),
			MaterialAppID:     r.String("", "WECHAT_MP_APP_ID"),
			MaterialAppSecret: r.String("", "WECHAT_MP_APP_SECRET"),
		},
		License: LicenseConfig{
			SeedMenu: r.Bool(true, "LICENSE_SEED_MENU"),
		},
		Ad: AdConfig{
			SeedMenu: r.Bool(true, "AD_SEED_MENU"),
		},
		Website: WebsiteConfig{
			SeedMenu:        r.Bool(true, "WEBSITE_SEED_MENU"),
			ContactInterval: r.Duration(5*time.Second, "WEBSITE_CONTACT_INTERVAL"),
			ContactBurst:    r.Int(3, "WEBSITE_CONTACT_BURST"),
			MaxPerIPPerHour: r.Int(10, "WEBSITE_MAX_PER_IP_HOUR"),
		},
		Crypto: CryptoConfig{
			// 默认开启：前端拿到公钥才加密，关掉只是退回明文，没有兼容风险
			LoginEncrypt:         r.Bool(true, "LOGIN_ENCRYPT"),
			LoginKeyRotate:       r.Duration(30*time.Minute, "LOGIN_KEY_ROTATE"),
			LoginEncryptRequired: r.Bool(false, "LOGIN_ENCRYPT_REQUIRED"),
		},
		AI: AIConfig{
			DeepSeekAPIKey:  r.String("", "DEEPSEEK_API_KEY"),
			DeepSeekBaseURL: strings.TrimRight(r.String("https://api.deepseek.com", "DEEPSEEK_BASE_URL"), "/"),
			DeepSeekModel:   r.String("deepseek-chat", "DEEPSEEK_MODEL"),
			RequestTimeout:  r.Duration(180*time.Second, "DEEPSEEK_TIMEOUT"),
			MaxInputChars:   r.Int(72000, "AI_MAX_INPUT_CHARS"),
		},
		SMTP: SMTPConfig{
			Host:     r.String("", "SMTP_HOST"),
			Port:     r.Int(587, "SMTP_PORT"),
			Username: r.String("", "SMTP_USERNAME"),
			Password: r.String("", "SMTP_PASSWORD"),
			From:     r.String("", "SMTP_FROM"),
		},
		AuthFlow: AuthFlowConfig{
			RequireEmailCode: r.Bool(true, "AUTH_REGISTER_REQUIRE_EMAIL_CODE"),
			CodeTTL:          r.Duration(10*time.Minute, "AUTH_EMAIL_CODE_TTL"),
			QRSessionTTL:     r.Duration(2*time.Minute, "AUTH_QR_SESSION_TTL"),
		},
	}

	// RECYCLE_CLEAN_INTERVAL_HOURS 是没有单位后缀的「小时数」，单独处理
	if v, ok := r.raw("RECYCLE_CLEAN_INTERVAL_HOURS"); ok {
		var hours int
		if _, err := fmt.Sscanf(v, "%d", &hours); err == nil && hours > 0 {
			cfg.Upload.RecycleInterval = time.Duration(hours) * time.Hour
		} else {
			r.markErr("配置 RECYCLE_CLEAN_INTERVAL_HOURS 不是合法小时数: %q", v)
		}
	}
	if v, ok := r.raw("TMP_CHUNK_TTL_HOURS"); ok {
		var hours int
		if _, err := fmt.Sscanf(v, "%d", &hours); err == nil && hours > 0 {
			cfg.Upload.TmpChunkTTL = time.Duration(hours) * time.Hour
		} else {
			r.markErr("配置 TMP_CHUNK_TTL_HOURS 不是合法小时数: %q", v)
		}
	}

	if err := cfg.validate(r); err != nil {
		return nil, err
	}
	return cfg, nil
}

// superRoleIDs 解析视为超级管理员的历史角色 ID，默认 2（与原实现一致）。
func superRoleIDs(r *reader) []int64 {
	if ids := r.csvInt64("SUPER_ADMIN_ROLE_IDS"); len(ids) > 0 {
		return ids
	}
	return []int64{2}
}

// superUsernames 解析启动时需确保拥有超级管理员角色的用户名，默认 admin。
func superUsernames(r *reader) []string {
	if names := r.csv("SUPER_ADMIN_USERNAMES"); len(names) > 0 {
		return names
	}
	return []string{"admin"}
}

// normalizeExt 规范化扩展名列表：统一小写并补前导点。
func normalizeExt(in []string) []string {
	out := make([]string, 0, len(in))
	for _, e := range in {
		e = strings.ToLower(strings.TrimSpace(e))
		if e == "" {
			continue
		}
		if !strings.HasPrefix(e, ".") {
			e = "." + e
		}
		out = append(out, e)
	}
	return out
}

func (c *Config) validate(r *reader) error {
	if c.App.Port <= 0 || c.App.Port > 65535 {
		r.markErr("APP_PORT 非法: %d", c.App.Port)
	}
	if c.HTTP.ShutdownTimeout <= 0 {
		r.markErr("HTTP_SHUTDOWN_TIMEOUT 必须大于 0")
	}
	switch c.Log.Level {
	case "debug", "info", "warn", "error":
	default:
		r.markErr("LOG_LEVEL 取值非法: %q（可选 debug/info/warn/error）", c.Log.Level)
	}
	switch c.Log.Format {
	case "text", "json":
	default:
		r.markErr("LOG_FORMAT 取值非法: %q（可选 text/json）", c.Log.Format)
	}
	if c.DB.MaxOpenConns <= 0 {
		r.markErr("DB_MAX_OPEN_CONNS 必须大于 0")
	}
	if c.DB.MaxIdleConns > c.DB.MaxOpenConns {
		r.markErr("DB_MAX_IDLE_CONNS(%d) 不能大于 DB_MAX_OPEN_CONNS(%d)", c.DB.MaxIdleConns, c.DB.MaxOpenConns)
	}
	if c.JWT.BcryptCost < 10 || c.JWT.BcryptCost > 15 {
		r.markErr("BCRYPT_COST 建议在 10~15 之间，当前 %d", c.JWT.BcryptCost)
	}
	if c.Upload.ChunkSize <= 0 {
		r.markErr("CHUNK_SIZE 必须大于 0")
	}
	if c.Upload.MaxSize < c.Upload.ChunkSize {
		r.markErr("MAX_UPLOAD_SIZE(%d) 不能小于 CHUNK_SIZE(%d)", c.Upload.MaxSize, c.Upload.ChunkSize)
	}
	if c.AI.MaxInputChars <= 0 {
		r.markErr("AI_MAX_INPUT_CHARS 必须大于 0")
	}
	if c.Env.IsProduction() {
		if c.CORS.AllowAll() {
			r.markErr("生产环境必须显式配置 CORS_ALLOW_ORIGINS，不允许留空")
		}
		if !c.RateLimit.Enabled {
			r.markErr("生产环境不建议关闭 RATE_LIMIT_ENABLED")
		}
	}
	return r.err
}

// Summary 返回可安全打印的配置摘要（敏感值一律脱敏）。
func (c *Config) Summary() string {
	var b strings.Builder
	fmt.Fprintf(&b, "env=%s app=%s port=%d\n", c.Env, c.App.Name, c.App.Port)
	fmt.Fprintf(&b, "db=%s pool(max_open=%d,max_idle=%d,lifetime=%s) auto_migrate=%t\n",
		c.DB.RedactedDSN(), c.DB.MaxOpenConns, c.DB.MaxIdleConns, c.DB.ConnMaxLifetime, c.DB.AutoMigrate)
	fmt.Fprintf(&b, "log(level=%s,format=%s,file=%q) gin_access_log=%t\n",
		c.Log.Level, c.Log.Format, c.Log.File, c.HTTP.GinAccessLog)
	fmt.Fprintf(&b, "jwt(issuer=%s,access_ttl=%s,refresh_ttl=%s,secret=%s)\n",
		c.JWT.Issuer, c.JWT.AccessTTL, c.JWT.RefreshTTL, maskSecret(c.JWT.Secret))
	cors := "ALLOW_ALL(dev only)"
	if !c.CORS.AllowAll() {
		cors = strings.Join(c.CORS.AllowOrigins, ",")
	}
	fmt.Fprintf(&b, "cors=%s rate_limit(enabled=%t,rps=%.0f,burst=%d)\n",
		cors, c.RateLimit.Enabled, c.RateLimit.RPS, c.RateLimit.Burst)
	fmt.Fprintf(&b, "upload(dir=%s,tmp=%s,chunk=%d,max=%d,obs_prefix=%s,obs_enabled=%t)\n",
		c.Upload.Dir, c.Upload.TmpDir, c.Upload.ChunkSize, c.Upload.MaxSize, c.Upload.OBSPrefix, c.OBS.Enabled())
	fmt.Fprintf(&b, "wechat_enabled=%t license_seed_menu=%t ad_seed_menu=%t website_seed_menu=%t trusted_proxies=%v",
		c.WeChat.Enabled(), c.License.SeedMenu, c.Ad.SeedMenu, c.Website.SeedMenu, c.HTTP.TrustedProxies)
	fmt.Fprintf(&b, "\nai(provider=deepseek enabled=%t model=%s timeout=%s max_input_chars=%d)",
		c.AI.Enabled(), c.AI.DeepSeekModel, c.AI.RequestTimeout, c.AI.MaxInputChars)
	fmt.Fprintf(&b, " smtp_enabled=%t register_email_code=%t",
		c.SMTP.Enabled(), c.AuthFlow.RequireEmailCode)
	return b.String()
}

func maskSecret(s string) string {
	if s == "" {
		return "(unset)"
	}
	if len(s) <= 8 {
		return "***"
	}
	return s[:4] + "***" + s[len(s)-4:]
}
