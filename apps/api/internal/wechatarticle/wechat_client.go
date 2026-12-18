package wechatarticle

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"mime/multipart"
	"net/http"
	"net/url"
	"strings"
	"sync"
	"time"
)

const (
	defaultWeChatBaseURL = "https://api.weixin.qq.com"
	wechatTokenPath      = "/cgi-bin/token"
	wechatUploadImgPath  = "/cgi-bin/media/uploadimg"
)

// WeChatMaterialClient talks to the Official Account material API. Access
// tokens are cached in memory and never returned to the frontend.
type WeChatMaterialClient struct {
	appID     string
	appSecret string
	baseURL   string
	http      *http.Client
	now       func() time.Time

	mu        sync.Mutex
	token     string
	expiresAt time.Time
}

func NewWeChatMaterialClient(appID, appSecret string) *WeChatMaterialClient {
	return &WeChatMaterialClient{
		appID:     strings.TrimSpace(appID),
		appSecret: strings.TrimSpace(appSecret),
		baseURL:   defaultWeChatBaseURL,
		http:      &http.Client{Timeout: 30 * time.Second},
		now:       time.Now,
	}
}

func (c *WeChatMaterialClient) Enabled() bool {
	return c != nil && c.appID != "" && c.appSecret != ""
}

func (c *WeChatMaterialClient) UploadImage(
	ctx context.Context,
	filename string,
	data []byte,
) (string, error) {
	if !c.Enabled() {
		return "", errors.New("微信素材接口凭据未配置")
	}
	if len(data) == 0 {
		return "", errors.New("图片内容为空")
	}

	body, contentType, err := buildWeChatUploadBody(filename, data)
	if err != nil {
		return "", err
	}

	for attempt := 0; attempt < 2; attempt++ {
		token, err := c.accessToken(ctx, attempt > 0)
		if err != nil {
			return "", err
		}
		wxURL, errCode, err := c.uploadImageOnce(ctx, token, body, contentType)
		if errCode == 40001 || errCode == 40014 || errCode == 42001 {
			c.invalidateToken(token)
			if attempt == 0 {
				continue
			}
		}
		if err != nil {
			return "", err
		}
		return normalizeWeChatImageURL(wxURL)
	}
	return "", errors.New("微信素材上传授权失败，请检查公众号 AppID/AppSecret")
}

func (c *WeChatMaterialClient) accessToken(ctx context.Context, force bool) (string, error) {
	c.mu.Lock()
	defer c.mu.Unlock()

	now := c.now()
	if !force && c.token != "" && now.Before(c.expiresAt) {
		return c.token, nil
	}

	endpoint, err := url.Parse(strings.TrimRight(c.baseURL, "/") + wechatTokenPath)
	if err != nil {
		return "", errors.New("微信接口地址无效")
	}
	query := endpoint.Query()
	query.Set("grant_type", "client_credential")
	query.Set("appid", c.appID)
	query.Set("secret", c.appSecret)
	endpoint.RawQuery = query.Encode()

	req, err := http.NewRequestWithContext(ctx, http.MethodGet, endpoint.String(), nil)
	if err != nil {
		return "", errors.New("创建微信授权请求失败")
	}
	resp, err := c.http.Do(req)
	if err != nil {
		return "", errors.New("微信素材授权服务暂时不可用，请稍后重试")
	}
	defer resp.Body.Close()
	raw, err := io.ReadAll(io.LimitReader(resp.Body, 1<<20))
	if err != nil {
		return "", errors.New("读取微信授权响应失败")
	}
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return "", fmt.Errorf("微信素材授权服务返回 HTTP %d", resp.StatusCode)
	}
	var payload struct {
		AccessToken string `json:"access_token"`
		ExpiresIn   int    `json:"expires_in"`
		ErrCode     int    `json:"errcode"`
		ErrMsg      string `json:"errmsg"`
	}
	if err := json.Unmarshal(raw, &payload); err != nil {
		return "", errors.New("解析微信授权响应失败")
	}
	if payload.ErrCode != 0 {
		return "", fmt.Errorf("微信授权失败（%d）：%s", payload.ErrCode, safeWeChatMessage(payload.ErrMsg))
	}
	if strings.TrimSpace(payload.AccessToken) == "" {
		return "", errors.New("微信授权未返回 access_token")
	}

	ttl := time.Duration(payload.ExpiresIn-300) * time.Second
	if ttl < 60*time.Second {
		ttl = 60 * time.Second
	}
	c.token = payload.AccessToken
	c.expiresAt = now.Add(ttl)
	return c.token, nil
}

func (c *WeChatMaterialClient) uploadImageOnce(
	ctx context.Context,
	token string,
	body []byte,
	contentType string,
) (string, int, error) {
	endpoint := strings.TrimRight(c.baseURL, "/") + wechatUploadImgPath
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, endpoint, bytes.NewReader(body))
	if err != nil {
		return "", 0, errors.New("创建微信素材上传请求失败")
	}
	query := req.URL.Query()
	query.Set("access_token", token)
	req.URL.RawQuery = query.Encode()
	req.Header.Set("Content-Type", contentType)

	resp, err := c.http.Do(req)
	if err != nil {
		return "", 0, errors.New("微信素材上传服务暂时不可用，请稍后重试")
	}
	defer resp.Body.Close()
	raw, err := io.ReadAll(io.LimitReader(resp.Body, 1<<20))
	if err != nil {
		return "", 0, errors.New("读取微信素材上传响应失败")
	}
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return "", 0, fmt.Errorf("微信素材上传返回 HTTP %d", resp.StatusCode)
	}
	var payload struct {
		URL     string `json:"url"`
		ErrCode int    `json:"errcode"`
		ErrMsg  string `json:"errmsg"`
	}
	if err := json.Unmarshal(raw, &payload); err != nil {
		return "", 0, errors.New("解析微信素材上传响应失败")
	}
	if payload.ErrCode != 0 {
		return "", payload.ErrCode, fmt.Errorf(
			"微信素材上传失败（%d）：%s",
			payload.ErrCode,
			safeWeChatMessage(payload.ErrMsg),
		)
	}
	if strings.TrimSpace(payload.URL) == "" {
		return "", 0, errors.New("微信素材接口未返回图片地址")
	}
	return strings.TrimSpace(payload.URL), 0, nil
}

func (c *WeChatMaterialClient) invalidateToken(token string) {
	c.mu.Lock()
	defer c.mu.Unlock()
	if c.token == token {
		c.token = ""
		c.expiresAt = time.Time{}
	}
}

func buildWeChatUploadBody(filename string, data []byte) ([]byte, string, error) {
	var body bytes.Buffer
	writer := multipart.NewWriter(&body)
	part, err := writer.CreateFormFile("media", filename)
	if err != nil {
		return nil, "", errors.New("创建微信素材表单失败")
	}
	if _, err := part.Write(data); err != nil {
		return nil, "", errors.New("写入微信素材表单失败")
	}
	if err := writer.Close(); err != nil {
		return nil, "", errors.New("关闭微信素材表单失败")
	}
	return body.Bytes(), writer.FormDataContentType(), nil
}

func normalizeWeChatImageURL(raw string) (string, error) {
	parsed, err := url.Parse(strings.TrimSpace(raw))
	if err != nil || parsed.Host == "" {
		return "", errors.New("微信素材接口返回的图片地址无效")
	}
	if !strings.EqualFold(parsed.Hostname(), "mmbiz.qpic.cn") {
		return "", errors.New("微信素材接口返回了非 mmbiz.qpic.cn 的图片地址")
	}
	parsed.Scheme = "https"
	parsed.Host = "mmbiz.qpic.cn"
	return parsed.String(), nil
}

func safeWeChatMessage(message string) string {
	message = strings.TrimSpace(message)
	if message == "" {
		return "未知错误"
	}
	return truncateRunes(message, 180)
}

func mockWxURL(assetID string) string {
	return "https://mmbiz.qpic.cn/mock/" + assetID + "/640"
}
