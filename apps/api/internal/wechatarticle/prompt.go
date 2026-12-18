package wechatarticle

import (
	"fmt"
	"strings"
)

func buildGenerateUserPrompt(req normalizedGenerateRequest) string {
	outline := req.Outline
	if outline == "" {
		outline = "（用户未提供大纲，请自行组织清晰结构）"
	}
	return fmt.Sprintf(
		"文章主题：%s\n\n可选大纲：\n%s\n\n语气风格：%s\n指定主题模板：%s（%s）\n\n请生成 6-14 个内容块，包含开篇、分节标题、正文、引用或列表，以及收束段落；不要输出图片块。",
		req.Topic,
		outline,
		toneLabel(req.Tone),
		req.Theme,
		themeLabel(req.Theme),
	)
}

func toneLabel(tone string) string {
	switch tone {
	case "professional":
		return "专业克制，逻辑清晰，适合行业分析与方法论"
	case "story":
		return "有故事感和代入感，但事实克制，适合品牌与人物内容"
	case "concise":
		return "简洁高效，短句为主，重点突出"
	default:
		return "亲切自然，像一位有经验的编辑在与读者交流"
	}
}

func stripJSONObject(raw string) string {
	raw = strings.TrimSpace(raw)
	raw = strings.TrimPrefix(raw, "```json")
	raw = strings.TrimPrefix(raw, "```JSON")
	raw = strings.TrimPrefix(raw, "```")
	raw = strings.TrimSuffix(raw, "```")
	start := strings.Index(raw, "{")
	end := strings.LastIndex(raw, "}")
	if start >= 0 && end > start {
		raw = raw[start : end+1]
	}
	return strings.TrimSpace(raw)
}
