package ai

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"strings"
	"time"

	"FishDreamGo/internal/platform/config"
)

var (
	ErrProviderNotConfigured = errors.New("DeepSeek 服务尚未配置，请在服务端设置 DEEPSEEK_API_KEY")
	ErrProviderUnavailable   = errors.New("DeepSeek 服务暂时不可用，请稍后重试")
)

type Usage struct {
	PromptTokens     int
	CompletionTokens int
}

// DeepSeekClient is the only place that knows the DeepSeek wire protocol.
// Business services receive normalized text + usage and never see the API key.
type DeepSeekClient struct {
	cfg  config.AIConfig
	http *http.Client
}

func NewDeepSeekClient(cfg config.AIConfig) *DeepSeekClient {
	timeout := cfg.RequestTimeout
	if timeout <= 0 {
		timeout = 180 * time.Second
	}
	return &DeepSeekClient{
		cfg:  cfg,
		http: &http.Client{Timeout: timeout},
	}
}

func (c *DeepSeekClient) Enabled() bool {
	return c != nil && c.cfg.Enabled()
}

func (c *DeepSeekClient) Model() string {
	if c == nil {
		return ""
	}
	return c.cfg.DeepSeekModel
}

type deepSeekMessage struct {
	Role    string `json:"role"`
	Content string `json:"content"`
}

type deepSeekRequest struct {
	Model          string            `json:"model"`
	Messages       []deepSeekMessage `json:"messages"`
	Temperature    float64           `json:"temperature"`
	MaxTokens      int               `json:"max_tokens,omitempty"`
	ResponseFormat map[string]string `json:"response_format,omitempty"`
	Stream         bool              `json:"stream"`
}

type deepSeekResponse struct {
	Choices []struct {
		Message struct {
			Content string `json:"content"`
		} `json:"message"`
		FinishReason string `json:"finish_reason"`
	} `json:"choices"`
	Usage struct {
		PromptTokens     int `json:"prompt_tokens"`
		CompletionTokens int `json:"completion_tokens"`
	} `json:"usage"`
	Error *struct {
		Message string `json:"message"`
		Type    string `json:"type"`
		Code    any    `json:"code"`
	} `json:"error"`
}

// ChatJSON requests one JSON object from DeepSeek. Retries are limited to
// transient status codes; authentication and validation failures fail fast.
func (c *DeepSeekClient) ChatJSON(ctx context.Context, systemPrompt, userPrompt string, maxTokens int) (string, Usage, error) {
	if !c.Enabled() {
		return "", Usage{}, ErrProviderNotConfigured
	}
	if maxTokens <= 0 {
		maxTokens = 8192
	}

	payload := deepSeekRequest{
		Model: c.cfg.DeepSeekModel,
		Messages: []deepSeekMessage{
			{Role: "system", Content: systemPrompt},
			{Role: "user", Content: userPrompt},
		},
		Temperature:    0.15,
		MaxTokens:      maxTokens,
		ResponseFormat: map[string]string{"type": "json_object"},
		Stream:         false,
	}
	body, err := json.Marshal(payload)
	if err != nil {
		return "", Usage{}, fmt.Errorf("序列化 DeepSeek 请求失败: %w", err)
	}

	endpoint := strings.TrimRight(c.cfg.DeepSeekBaseURL, "/") + "/chat/completions"
	var lastStatus int
	for attempt := 0; attempt < 3; attempt++ {
		req, err := http.NewRequestWithContext(ctx, http.MethodPost, endpoint, bytes.NewReader(body))
		if err != nil {
			return "", Usage{}, fmt.Errorf("创建 DeepSeek 请求失败: %w", err)
		}
		req.Header.Set("Authorization", "Bearer "+c.cfg.DeepSeekAPIKey)
		req.Header.Set("Content-Type", "application/json")
		req.Header.Set("Accept", "application/json")

		resp, err := c.http.Do(req)
		if err != nil {
			if attempt < 2 {
				time.Sleep(time.Duration(attempt+1) * 500 * time.Millisecond)
				continue
			}
			return "", Usage{}, fmt.Errorf("%w: %v", ErrProviderUnavailable, err)
		}
		raw, readErr := io.ReadAll(io.LimitReader(resp.Body, 4<<20))
		_ = resp.Body.Close()
		if readErr != nil {
			return "", Usage{}, fmt.Errorf("读取 DeepSeek 响应失败: %w", readErr)
		}
		lastStatus = resp.StatusCode

		if resp.StatusCode == http.StatusTooManyRequests || resp.StatusCode >= 500 {
			if attempt < 2 {
				time.Sleep(time.Duration(attempt+1) * 800 * time.Millisecond)
				continue
			}
		}
		if resp.StatusCode < 200 || resp.StatusCode >= 300 {
			var apiResp deepSeekResponse
			_ = json.Unmarshal(raw, &apiResp)
			message := strings.TrimSpace(string(raw))
			if apiResp.Error != nil && apiResp.Error.Message != "" {
				message = apiResp.Error.Message
			}
			if len(message) > 500 {
				message = message[:500]
			}
			return "", Usage{}, fmt.Errorf("DeepSeek 返回 HTTP %d: %s", resp.StatusCode, message)
		}

		var decoded deepSeekResponse
		if err := json.Unmarshal(raw, &decoded); err != nil {
			return "", Usage{}, fmt.Errorf("解析 DeepSeek 响应失败: %w", err)
		}
		if decoded.Error != nil {
			return "", Usage{}, fmt.Errorf("DeepSeek 错误: %s", decoded.Error.Message)
		}
		if len(decoded.Choices) == 0 || strings.TrimSpace(decoded.Choices[0].Message.Content) == "" {
			return "", Usage{}, errors.New("DeepSeek 未返回有效内容")
		}
		return decoded.Choices[0].Message.Content, Usage{
			PromptTokens:     decoded.Usage.PromptTokens,
			CompletionTokens: decoded.Usage.CompletionTokens,
		}, nil
	}
	return "", Usage{}, fmt.Errorf("%w: HTTP %d", ErrProviderUnavailable, lastStatus)
}
