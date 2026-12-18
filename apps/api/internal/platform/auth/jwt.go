// Package auth 提供认证与授权基础设施：令牌签发/校验、权限加载、登录校验、RBAC 初始化。
//
// 安全要点（对应审计发现）：
//   - 使用维护中的 github.com/golang-jwt/jwt/v5，替换已废弃且带 CVE 的 dgrijalva/jwt-go；
//   - 校验签名算法白名单（WithValidMethods），杜绝 alg 混淆 / alg=none；
//   - access / refresh 通过 typ 声明区分，避免用 access token 直接刷新；
//   - 支持按用户吊销（改密/停用后旧令牌立即失效）。
package auth

import (
	"errors"
	"fmt"
	"sync"
	"time"

	"github.com/golang-jwt/jwt/v5"

	"FishDreamGo/internal/platform/config"
)

// TokenType 令牌类型。
type TokenType string

const (
	// TokenAccess 访问令牌，用于业务接口
	TokenAccess TokenType = "access"
	// TokenRefresh 刷新令牌，仅用于换取新的访问令牌
	TokenRefresh TokenType = "refresh"
)

var (
	// ErrInvalidToken 令牌无效或已过期
	ErrInvalidToken = errors.New("令牌无效或已过期")
	// ErrWrongTokenType 令牌类型不符（例如用 access token 调刷新接口）
	ErrWrongTokenType = errors.New("令牌类型不正确")
	// ErrTokenRevoked 令牌已被吊销
	ErrTokenRevoked = errors.New("令牌已失效，请重新登录")
)

// Claims 自定义声明。
type Claims struct {
	UserID int       `json:"userId"`
	Typ    TokenType `json:"typ"`
	jwt.RegisteredClaims
}

// TokenPair 登录成功后返回的令牌对。
type TokenPair struct {
	AccessToken  string
	RefreshToken string
}

// Manager 令牌管理器。
type Manager struct {
	secret     []byte
	issuer     string
	accessTTL  time.Duration
	refreshTTL time.Duration

	// revokedBefore 记录每个用户「在此时间之前签发的令牌一律失效」。
	// 改密、停用、删除角色后调用 Revoke 即可让旧令牌立刻作废。
	// 注意：单实例内存实现；多实例部署需替换为 Redis 等共享存储。
	mu            sync.RWMutex
	revokedBefore map[int]time.Time
}

// NewManager 依据配置创建令牌管理器。
func NewManager(cfg *config.Config) *Manager {
	return &Manager{
		secret:        []byte(cfg.JWT.Secret),
		issuer:        cfg.JWT.Issuer,
		accessTTL:     cfg.JWT.AccessTTL,
		refreshTTL:    cfg.JWT.RefreshTTL,
		revokedBefore: make(map[int]time.Time),
	}
}

// Issue 为指定用户签发令牌对。
func (m *Manager) Issue(userID int) (*TokenPair, error) {
	access, err := m.sign(userID, TokenAccess, m.accessTTL)
	if err != nil {
		return nil, err
	}
	refresh, err := m.sign(userID, TokenRefresh, m.refreshTTL)
	if err != nil {
		return nil, err
	}
	return &TokenPair{AccessToken: access, RefreshToken: refresh}, nil
}

// IssueWithTTL 签发自定义有效期的访问令牌（历史接口兼容用，单位小时）。
func (m *Manager) IssueWithTTL(userID int, accessHours, refreshHours int) (*TokenPair, error) {
	if accessHours <= 0 {
		accessHours = int(m.accessTTL.Hours())
	}
	if refreshHours <= 0 {
		refreshHours = int(m.refreshTTL.Hours())
	}
	access, err := m.sign(userID, TokenAccess, time.Duration(accessHours)*time.Hour)
	if err != nil {
		return nil, err
	}
	refresh, err := m.sign(userID, TokenRefresh, time.Duration(refreshHours)*time.Hour)
	if err != nil {
		return nil, err
	}
	return &TokenPair{AccessToken: access, RefreshToken: refresh}, nil
}

func (m *Manager) sign(userID int, typ TokenType, ttl time.Duration) (string, error) {
	now := time.Now()
	claims := Claims{
		UserID: userID,
		Typ:    typ,
		RegisteredClaims: jwt.RegisteredClaims{
			Issuer:    m.issuer,
			Subject:   fmt.Sprintf("%d", userID),
			IssuedAt:  jwt.NewNumericDate(now),
			NotBefore: jwt.NewNumericDate(now),
			ExpiresAt: jwt.NewNumericDate(now.Add(ttl)),
		},
	}
	token := jwt.NewWithClaims(jwt.SigningMethodHS256, claims)
	return token.SignedString(m.secret)
}

// Parse 校验令牌并返回声明。want 为空表示不限制类型。
func (m *Manager) Parse(tokenString string, want TokenType) (*Claims, error) {
	claims := &Claims{}
	token, err := jwt.ParseWithClaims(tokenString, claims, func(t *jwt.Token) (interface{}, error) {
		// 算法白名单：只接受 HS256，杜绝 alg 混淆与 alg=none
		if _, ok := t.Method.(*jwt.SigningMethodHMAC); !ok {
			return nil, fmt.Errorf("非预期的签名算法: %v", t.Header["alg"])
		}
		return m.secret, nil
	},
		jwt.WithValidMethods([]string{jwt.SigningMethodHS256.Alg()}),
		jwt.WithIssuer(m.issuer),
	)
	if err != nil || !token.Valid {
		return nil, ErrInvalidToken
	}
	if claims.UserID <= 0 {
		return nil, ErrInvalidToken
	}
	if want != "" && claims.Typ != want {
		return nil, ErrWrongTokenType
	}
	if m.isRevoked(claims) {
		return nil, ErrTokenRevoked
	}
	return claims, nil
}

// Revoke 使该用户当前及此前签发的所有令牌失效（改密/停用/改角色时调用）。
//
// 注意 `iat` 的精度问题：jwt/v5 的 NumericDate 会被截断到秒，
// 因此吊销时刻必须一并截断到秒再比较，否则同一秒内新签发的令牌
// 会因为 `iat == 吊销秒` 而被误判为已失效（表现为「刚改完角色就登录不上」）。
func (m *Manager) Revoke(userID int) {
	m.mu.Lock()
	defer m.mu.Unlock()
	m.revokedBefore[userID] = time.Now().Truncate(time.Second)
}

func (m *Manager) isRevoked(claims *Claims) bool {
	m.mu.RLock()
	defer m.mu.RUnlock()
	at, ok := m.revokedBefore[claims.UserID]
	if !ok {
		return false
	}
	// iat 缺失 => 无法判断签发时间，按失效处理
	if claims.IssuedAt == nil {
		return true
	}
	// 只有「严格早于吊销秒」的令牌才失效；同一秒内签发的令牌放行，
	// 代价是吊销生效存在最多 1 秒窗口，换取不会误伤刚签发的令牌。
	return claims.IssuedAt.Time.Before(at)
}
