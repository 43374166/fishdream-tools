package utils

import (
	"errors"
	"sync"

	"FishDreamGo/internal/platform/auth"
)

// 认证组件（由 cmd/server 在启动时注入）。
// 历史代码通过 GenerateToken 使用它，新代码应直接依赖 *auth.Manager。
var (
	authMu      sync.RWMutex
	authManager *auth.Manager
)

// UseAuthManager 注入令牌管理器。
func UseAuthManager(m *auth.Manager) {
	authMu.Lock()
	authManager = m
	authMu.Unlock()
}

func currentAuthManager() (*auth.Manager, error) {
	authMu.RLock()
	m := authManager
	authMu.RUnlock()
	if m == nil {
		return nil, errors.New("认证组件尚未初始化")
	}
	return m, nil
}

/**
 * @param UserId int 用户ID
 * @param ExpiresInAccess int 令牌过期时间（小时）
 * @param ExpiresInRefresh int 刷新令牌过期时间（小时）
 * @return string 访问令牌字符串
 * @return string 刷新令牌字符串
 * @return error 错误信息
 */
func GenerateToken(UserId int, ExpiresInAccess int, ExpiresInRefresh int) (string, string, error) {
	m, err := currentAuthManager()
	if err != nil {
		return "", "", err
	}
	pair, err := m.IssueWithTTL(UserId, ExpiresInAccess, ExpiresInRefresh)
	if err != nil {
		return "", "", err
	}
	return pair.AccessToken, pair.RefreshToken, nil
}
