package auth

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strings"
	"time"
)

const (
	defaultQQOAuthBase = "https://graph.qq.com"
	defaultQQGraphBase = "https://graph.qq.com"
	qqHTTPTimeout      = 12 * time.Second
	qqMaxResponseBytes = 512 << 10
)

type QQUserProfile struct {
	Nickname  string `json:"nickname"`
	AvatarURL string `json:"avatarUrl"`
	Gender    string `json:"gender"`
}

func (p QQUserProfile) GenderCode() int8 {
	switch strings.TrimSpace(p.Gender) {
	case "男":
		return 1
	case "女":
		return 2
	default:
		return 0
	}
}

type QQClient struct {
	settings   QQRuntimeSettings
	httpClient *http.Client
	oauthBase  string
	graphBase  string
}

func NewQQClient(settings QQRuntimeSettings) *QQClient {
	return &QQClient{
		settings:   settings,
		httpClient: &http.Client{Timeout: qqHTTPTimeout},
		oauthBase:  defaultQQOAuthBase,
		graphBase:  defaultQQGraphBase,
	}
}

func (c *QQClient) AuthorizeURL(state string) (string, error) {
	base := strings.TrimRight(c.oauthBase, "/") + "/oauth2.0/authorize"
	u, err := url.Parse(base)
	if err != nil {
		return "", err
	}
	q := u.Query()
	q.Set("response_type", "code")
	q.Set("client_id", c.settings.AppID)
	q.Set("redirect_uri", c.settings.RedirectURI)
	q.Set("state", state)
	q.Set("scope", c.settings.Scope)
	u.RawQuery = q.Encode()
	return u.String(), nil
}

func (c *QQClient) ExchangeCode(ctx context.Context, code string) (string, error) {
	base := strings.TrimRight(c.oauthBase, "/") + "/oauth2.0/token"
	u, err := url.Parse(base)
	if err != nil {
		return "", err
	}
	q := u.Query()
	q.Set("grant_type", "authorization_code")
	q.Set("client_id", c.settings.AppID)
	q.Set("client_secret", c.settings.AppKey)
	q.Set("code", strings.TrimSpace(code))
	q.Set("redirect_uri", c.settings.RedirectURI)
	q.Set("fmt", "json")
	u.RawQuery = q.Encode()
	body, err := c.get(ctx, u.String())
	if err != nil {
		return "", err
	}
	return parseQQTokenResponse(body)
}

func (c *QQClient) GetOpenID(ctx context.Context, accessToken string) (string, error) {
	base := strings.TrimRight(c.oauthBase, "/") + "/oauth2.0/me"
	u, err := url.Parse(base)
	if err != nil {
		return "", err
	}
	q := u.Query()
	q.Set("access_token", strings.TrimSpace(accessToken))
	q.Set("fmt", "json")
	u.RawQuery = q.Encode()
	body, err := c.get(ctx, u.String())
	if err != nil {
		return "", err
	}
	return parseQQOpenIDResponse(body)
}

func (c *QQClient) GetUserInfo(
	ctx context.Context,
	accessToken string,
	openID string,
) (*QQUserProfile, error) {
	base := strings.TrimRight(c.graphBase, "/") + "/user/get_user_info"
	u, err := url.Parse(base)
	if err != nil {
		return nil, err
	}
	q := u.Query()
	q.Set("access_token", strings.TrimSpace(accessToken))
	q.Set("oauth_consumer_key", c.settings.AppID)
	q.Set("openid", strings.TrimSpace(openID))
	q.Set("fmt", "json")
	u.RawQuery = q.Encode()
	body, err := c.get(ctx, u.String())
	if err != nil {
		return nil, err
	}
	return parseQQUserInfo(body)
}

func (c *QQClient) get(ctx context.Context, endpoint string) ([]byte, error) {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, endpoint, nil)
	if err != nil {
		return nil, fmt.Errorf("创建 QQ 请求失败: %w", err)
	}
	req.Header.Set("Accept", "application/json, text/plain;q=0.9, */*;q=0.8")
	client := c.httpClient
	if client == nil {
		client = &http.Client{Timeout: qqHTTPTimeout}
	}
	resp, err := client.Do(req)
	if err != nil {
		return nil, fmt.Errorf("请求 QQ 服务失败: %w", err)
	}
	defer func() { _ = resp.Body.Close() }()
	body, err := io.ReadAll(io.LimitReader(resp.Body, qqMaxResponseBytes+1))
	if err != nil {
		return nil, fmt.Errorf("读取 QQ 响应失败: %w", err)
	}
	if len(body) > qqMaxResponseBytes {
		return nil, errors.New("QQ 响应内容过大")
	}
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return nil, fmt.Errorf("QQ 服务返回 HTTP %d", resp.StatusCode)
	}
	return body, nil
}

func parseQQTokenResponse(body []byte) (string, error) {
	payload := normalizeQQJSON(body)
	var token struct {
		AccessToken      string `json:"access_token"`
		Error            any    `json:"error"`
		ErrorDescription string `json:"error_description"`
	}
	if json.Unmarshal(payload, &token) == nil && strings.TrimSpace(token.AccessToken) != "" {
		return strings.TrimSpace(token.AccessToken), nil
	}
	if values, err := url.ParseQuery(strings.TrimSpace(string(body))); err == nil {
		if accessToken := strings.TrimSpace(values.Get("access_token")); accessToken != "" {
			return accessToken, nil
		}
	}
	if token.ErrorDescription != "" {
		return "", fmt.Errorf("QQ 授权失败: %s", token.ErrorDescription)
	}
	return "", errors.New("QQ 未返回有效的 access_token")
}

func parseQQOpenIDResponse(body []byte) (string, error) {
	payload := normalizeQQJSON(body)
	var data struct {
		OpenID           string `json:"openid"`
		Error            any    `json:"error"`
		ErrorDescription string `json:"error_description"`
	}
	if err := json.Unmarshal(payload, &data); err != nil {
		return "", fmt.Errorf("解析 QQ OpenID 失败: %w", err)
	}
	openID := strings.TrimSpace(data.OpenID)
	if openID == "" {
		if data.ErrorDescription != "" {
			return "", fmt.Errorf("QQ OpenID 获取失败: %s", data.ErrorDescription)
		}
		return "", errors.New("QQ 未返回有效 OpenID")
	}
	return openID, nil
}

func parseQQUserInfo(body []byte) (*QQUserProfile, error) {
	payload := normalizeQQJSON(body)
	var data struct {
		Ret          int    `json:"ret"`
		Msg          string `json:"msg"`
		Nickname     string `json:"nickname"`
		FigureURLQQ  string `json:"figureurl_qq"`
		FigureURLQQ1 string `json:"figureurl_qq_1"`
		FigureURLQQ2 string `json:"figureurl_qq_2"`
		Gender       string `json:"gender"`
	}
	if err := json.Unmarshal(payload, &data); err != nil {
		return nil, fmt.Errorf("解析 QQ 用户信息失败: %w", err)
	}
	if data.Ret != 0 {
		message := strings.TrimSpace(data.Msg)
		if message == "" {
			message = fmt.Sprintf("ret=%d", data.Ret)
		}
		return nil, fmt.Errorf("获取 QQ 用户信息失败: %s", message)
	}
	avatar := strings.TrimSpace(data.FigureURLQQ2)
	if avatar == "" {
		avatar = strings.TrimSpace(data.FigureURLQQ1)
	}
	if avatar == "" {
		avatar = strings.TrimSpace(data.FigureURLQQ)
	}
	return &QQUserProfile{
		Nickname:  strings.TrimSpace(data.Nickname),
		AvatarURL: normalizeQQAvatarURL(avatar),
		Gender:    strings.TrimSpace(data.Gender),
	}, nil
}

func normalizeQQJSON(body []byte) []byte {
	trimmed := strings.TrimSpace(string(body))
	if strings.HasPrefix(trimmed, "{") || strings.HasPrefix(trimmed, "[") {
		return []byte(trimmed)
	}
	start := strings.Index(trimmed, "{")
	end := strings.LastIndex(trimmed, "}")
	if start >= 0 && end > start {
		return []byte(trimmed[start : end+1])
	}
	return []byte(trimmed)
}

func normalizeQQAvatarURL(raw string) string {
	raw = strings.TrimSpace(raw)
	if strings.HasPrefix(raw, "http://") &&
		(strings.Contains(raw, "qlogo.cn") || strings.Contains(raw, "qpic.cn")) {
		raw = "https://" + strings.TrimPrefix(raw, "http://")
	}
	return raw
}
