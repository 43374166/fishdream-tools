package auth

import (
	"context"
	"errors"
	"log/slog"
	"strings"
	"sync"
	"time"

	"golang.org/x/crypto/bcrypt"
	"gorm.io/gorm"

	"FishDreamGo/internal/platform/config"
)

var (
	// ErrInvalidCredentials 用户名或密码错误（对外统一返回，避免账号枚举）
	ErrInvalidCredentials = errors.New("用户名或密码错误")
	// ErrUserDisabled 账号已被停用
	ErrUserDisabled = errors.New("账号已停用")
	// ErrTooManyFailures 失败次数过多，暂时锁定
	ErrTooManyFailures = errors.New("登录失败次数过多，请稍后再试")
)

// User 登录用到的用户信息。
//
// 注意：本项目 GORM 使用 NamingStrategy.NoLowerCase=true，未显式声明 column 的字段
// 会按 Go 字段名映射列名（Username/Password），与库中的 snake_case 不一致会导致
// 扫描结果为空。因此这里必须显式声明列名。
type User struct {
	ID       int    `gorm:"column:id"`
	Username string `gorm:"column:username"`
	Password string `gorm:"column:password"`
	Status   int8   `gorm:"column:status"`
}

// Authenticator 负责账号密码校验与登录失败锁定。
type Authenticator struct {
	db          *gorm.DB
	bcryptCost  int
	maxFailures int
	lockout     time.Duration

	mu       sync.Mutex
	failures map[string]*failureRecord
}

type failureRecord struct {
	count    int
	lockedTo time.Time
	lastSeen time.Time
}

// NewAuthenticator 创建认证器。
func NewAuthenticator(db *gorm.DB, cfg *config.Config) *Authenticator {
	cost := cfg.JWT.BcryptCost
	if cost < bcrypt.MinCost || cost > bcrypt.MaxCost {
		cost = bcrypt.DefaultCost
	}
	maxFail := cfg.JWT.MaxLoginFailure
	if maxFail <= 0 {
		maxFail = 5
	}
	return &Authenticator{
		db:          db,
		bcryptCost:  cost,
		maxFailures: maxFail,
		lockout:     cfg.JWT.LockoutDuration,
		failures:    make(map[string]*failureRecord),
	}
}

// BcryptCost 暴露代价因子，供改密接口复用。
func (a *Authenticator) BcryptCost() int { return a.bcryptCost }

// HashPassword 生成密码哈希。
func (a *Authenticator) HashPassword(plain string) (string, error) {
	h, err := bcrypt.GenerateFromPassword([]byte(plain), a.bcryptCost)
	if err != nil {
		return "", err
	}
	return string(h), nil
}

// Authenticate 校验账号密码。
//
// 安全约定（对应审计发现）：
//   - 用户不存在与密码错误返回同一个错误，避免账号枚举；
//   - 账号停用单独返回（便于前端提示），但不透露其它信息；
//   - 连续失败达到阈值后临时锁定，抵御在线爆破。
func (a *Authenticator) Authenticate(ctx context.Context, username, password string) (*User, error) {
	username = strings.TrimSpace(username)
	if username == "" || password == "" {
		return nil, ErrInvalidCredentials
	}
	if a.isLocked(username) {
		return nil, ErrTooManyFailures
	}

	var u User
	err := a.db.WithContext(ctx).Table("sys_users").
		Select("id, username, password, status").
		Where("username = ? OR email = ? OR phone = ?", username, username, username).
		Take(&u).Error
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			a.recordFailure(username)
			return nil, ErrInvalidCredentials
		}
		return nil, err
	}

	if bcrypt.CompareHashAndPassword([]byte(u.Password), []byte(password)) != nil {
		a.recordFailure(username)
		return nil, ErrInvalidCredentials
	}

	// status: 1 启用 / 0 禁用
	if u.Status != 1 {
		return nil, ErrUserDisabled
	}

	a.clearFailures(username)
	return &u, nil
}

// isLocked 是否处于锁定窗口。
func (a *Authenticator) isLocked(username string) bool {
	a.mu.Lock()
	defer a.mu.Unlock()
	rec, ok := a.failures[username]
	if !ok {
		return false
	}
	if time.Now().Before(rec.lockedTo) {
		return true
	}
	if rec.count >= a.maxFailures {
		// 锁定窗口已过，重置计数
		delete(a.failures, username)
	}
	return false
}

func (a *Authenticator) recordFailure(username string) {
	a.mu.Lock()
	defer a.mu.Unlock()
	rec, ok := a.failures[username]
	if !ok {
		rec = &failureRecord{}
		a.failures[username] = rec
	}
	rec.count++
	rec.lastSeen = time.Now()
	if rec.count >= a.maxFailures {
		rec.lockedTo = time.Now().Add(a.lockout)
		slog.Warn("账号因连续登录失败被临时锁定", "username", username, "failures", rec.count, "lockout", a.lockout)
	}
	// 摊销清理，避免 map 无限增长（无需后台 goroutine）
	if len(a.failures) > 10000 {
		for k, v := range a.failures {
			if time.Since(v.lastSeen) > 24*time.Hour {
				delete(a.failures, k)
			}
		}
	}
}

func (a *Authenticator) clearFailures(username string) {
	a.mu.Lock()
	delete(a.failures, username)
	a.mu.Unlock()
}

// TouchLastLogin 记录最后登录时间（失败只记日志，不影响登录结果）。
func (a *Authenticator) TouchLastLogin(ctx context.Context, userID int) {
	if err := a.db.WithContext(ctx).Table("sys_users").
		Where("id = ?", userID).Update("lastLoginTime", time.Now()).Error; err != nil {
		slog.Warn("更新最后登录时间失败", "user_id", userID, "err", err)
	}
}
