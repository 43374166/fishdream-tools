package website

import (
	"bytes"
	"encoding/json"
	"strings"
)

// SubmitParams 官网提交留言的请求体（公开接口，字段名即官网前端契约）。
type SubmitParams struct {
	Name        string     `json:"name"`
	Phone       string     `json:"phone"`
	Company     string     `json:"company"`
	DemandTypes StringList `json:"demandTypes"`
	Message     string     `json:"message"`
	Source      string     `json:"source"`
	PageURL     string     `json:"pageUrl"`
	// Website 是**蜜罐字段**：正常访客看不到、也不会填写（官网表单里用 CSS 隐藏）。
	// 一旦非空即判定为机器人：仍返回成功，但不落库、不留任何反馈信号。
	Website string `json:"website"`
}

// SubmitResult 提交成功后返回的内容。
type SubmitResult struct {
	// ID 新留言的主键；命中蜜罐时为 0（不落库）
	ID uint `json:"id"`
	// Status 入库后的初始状态，便于前端提示「我们会尽快联系您」
	Status int `json:"status"`
}

// FeedbackSubmitParams 工具内反馈意见提交参数（已登录用户）。
type FeedbackSubmitParams struct {
	Type    string `json:"type"`
	Message string `json:"message"`
	Contact string `json:"contact"`
	PageURL string `json:"pageUrl"`
	// Website 同样是蜜罐字段，正常前端不会填写。
	Website string `json:"website"`
}

// UpdateStatusParams 后台更新处理状态。
//
// Remark 用指针：nil 表示「本次不修改备注」，避免只改状态时把已有跟进备注清空。
type UpdateStatusParams struct {
	Status int     `json:"status"`
	Remark *string `json:"remark"`
}

// ListQuery 列表查询条件（已由 handler 规范化的分页参数）。
type ListQuery struct {
	PageNum  int
	PageSize int
	Keyword  string // 模糊匹配 姓名 / 电话 / 需求描述
	Status   *int   // nil = 全部
}

// ListResult 列表查询结果。
type ListResult struct {
	Rows  []Message
	Total int64
}

// SubmitInput 校验并规范化后的提交入参（service 的对外入参）。
type SubmitInput struct {
	Name        string
	Phone       string
	Company     string
	DemandTypes []string
	Message     string
	Source      string
	PageURL     string
	IP          string
	UserAgent   string
	// Honeypot 非空表示疑似机器人
	Honeypot string
}

// FeedbackInput 校验并规范化后的反馈入参。
type FeedbackInput struct {
	UserID    int64
	Username  string
	Type      string
	Message   string
	Contact   string
	PageURL   string
	Source    string
	IP        string
	UserAgent string
	Honeypot  string
}

// StringList 兼容两种写法：JSON 数组 ["Web","小程序"] 与逗号字符串 "Web,小程序"。
//
// 之所以要兼容：官网前端历史上可以传数组，而后台列表回显的是逗号字符串，
// 若有人直接拿列表里的值回填重新提交，字符串形式也必须能解析成功。
type StringList []string

// UnmarshalJSON 实现两种形态的解析。
func (s *StringList) UnmarshalJSON(data []byte) error {
	trimmed := bytes.TrimSpace(data)
	switch {
	case len(trimmed) == 0, bytes.Equal(trimmed, []byte("null")):
		*s = nil
		return nil
	case trimmed[0] == '[':
		var arr []string
		if err := json.Unmarshal(trimmed, &arr); err != nil {
			return err
		}
		*s = arr
		return nil
	default:
		var str string
		if err := json.Unmarshal(trimmed, &str); err != nil {
			return err
		}
		*s = SplitList(str)
		return nil
	}
}

// String 以逗号拼接，便于日志与存储。
func (s StringList) String() string { return strings.Join(s, ",") }

// SplitList 把逗号 / 顿号 / 分号分隔的字符串拆成去空去重的切片。
func SplitList(raw string) []string {
	fields := strings.FieldsFunc(raw, func(r rune) bool {
		return r == ',' || r == '，' || r == '、' || r == ';' || r == '；'
	})

	out := make([]string, 0, len(fields))
	seen := make(map[string]struct{}, len(fields))
	for _, f := range fields {
		v := strings.TrimSpace(f)
		if v == "" {
			continue
		}
		if _, ok := seen[v]; ok {
			continue
		}
		seen[v] = struct{}{}
		out = append(out, v)
	}
	return out
}
