package wechatarticle

import (
	"encoding/json"
	"fmt"
	"strings"
	"unicode"
	"unicode/utf8"
)

const (
	DefaultTheme = "minimal"
	DefaultTone  = "friendly"
)

var themeNames = map[string]string{
	"minimal":   "清爽极简",
	"editorial": "杂志编辑",
	"warm":      "暖纸生活",
	"ocean":     "海盐蓝调",
	"forest":    "森系自然",
	"ink":       "水墨书卷",
	"sunset":    "日落橘光",
	"rose":      "樱花粉雾",
	"latte":     "咖啡拿铁",
	"midnight":  "深色夜读",
	"gold":      "黑金高定",
	"cyber":     "科技霓虹",
	"newspaper": "复古报纸",
	"gradient":  "暖纸随笔",
}

type normalizedGenerateRequest struct {
	Topic   string
	Outline string
	Tone    string
	Theme   string
}

func normalizeGenerateRequest(req GenerateRequest) (normalizedGenerateRequest, error) {
	topic := cleanText(req.Topic, 200)
	if utf8.RuneCountInString(topic) < 2 {
		return normalizedGenerateRequest{}, fmt.Errorf("%w: 请输入至少 2 个字的文章主题", ErrInvalidInput)
	}
	outline := cleanText(req.Outline, 6000)
	tone := normalizeTone(req.Tone)
	theme := normalizeTheme(req.Theme)
	return normalizedGenerateRequest{
		Topic:   topic,
		Outline: outline,
		Tone:    tone,
		Theme:   theme,
	}, nil
}

func normalizeTheme(value string) string {
	value = strings.ToLower(strings.TrimSpace(value))
	if _, ok := themeNames[value]; ok {
		return value
	}
	return DefaultTheme
}

func themeLabel(theme string) string {
	if label, ok := themeNames[theme]; ok {
		return label
	}
	return themeNames[DefaultTheme]
}

func parseAndValidateGeneratedArticle(raw, requestedTheme string) (*ArticleDoc, error) {
	var doc ArticleDoc
	if err := json.Unmarshal([]byte(stripJSONObject(raw)), &doc); err != nil {
		return nil, fmt.Errorf("%w: 返回内容不是合法 JSON", ErrInvalidAIOutput)
	}
	if err := normalizeGeneratedDoc(&doc, requestedTheme); err != nil {
		return nil, err
	}
	return &doc, nil
}

func normalizeGeneratedDoc(doc *ArticleDoc, requestedTheme string) error {
	if doc == nil {
		return fmt.Errorf("%w: 缺少文章数据", ErrInvalidAIOutput)
	}
	doc.Title = cleanText(doc.Title, 80)
	if doc.Title == "" {
		return fmt.Errorf("%w: 缺少文章标题", ErrInvalidAIOutput)
	}
	if len(doc.Blocks) == 0 {
		return fmt.Errorf("%w: 缺少正文内容块", ErrInvalidAIOutput)
	}
	if len(doc.Blocks) > 60 {
		doc.Blocks = doc.Blocks[:60]
	}

	normalized := make([]Block, 0, len(doc.Blocks))
	for index, raw := range doc.Blocks {
		block, err := normalizeGeneratedBlock(raw, index)
		if err != nil {
			return err
		}
		if block != nil {
			normalized = append(normalized, *block)
		}
	}
	if len(normalized) == 0 {
		return fmt.Errorf("%w: 没有有效正文块", ErrInvalidAIOutput)
	}
	doc.Blocks = normalized
	doc.Assets = map[string]AssetItem{}

	requested := normalizeTheme(requestedTheme)
	theme := strings.ToLower(strings.TrimSpace(doc.Theme))
	if requested == "gradient" {
		// theme id 保留为 gradient 以兼容已保存草稿；视觉风格为无渐变暖纸随笔。
		// 自定义配色与圆角保存在草稿的 themeConfig 中，AI 返回其他模板时不覆盖用户选择。
		theme = "gradient"
	} else if _, ok := themeNames[theme]; !ok {
		theme = requested
	}
	doc.Theme = theme
	return nil
}

func normalizeGeneratedBlock(raw Block, index int) (*Block, error) {
	blockType := strings.ToLower(strings.TrimSpace(raw.Type))
	block := Block{
		ID:   fmt.Sprintf("b%d", index+1),
		Type: blockType,
	}
	switch blockType {
	case "heading":
		block.Level = raw.Level
		if block.Level < 1 || block.Level > 3 {
			return nil, fmt.Errorf("%w: 第 %d 个标题级别不正确", ErrInvalidAIOutput, index+1)
		}
		block.Text = cleanText(raw.Text, 160)
		if block.Text == "" {
			return nil, fmt.Errorf("%w: 第 %d 个标题为空", ErrInvalidAIOutput, index+1)
		}
	case "paragraph":
		block.Text = cleanText(raw.Text, 3000)
		if block.Text == "" {
			return nil, fmt.Errorf("%w: 第 %d 个段落为空", ErrInvalidAIOutput, index+1)
		}
	case "quote":
		block.Text = cleanText(raw.Text, 1200)
		if block.Text == "" {
			return nil, fmt.Errorf("%w: 第 %d 个引用为空", ErrInvalidAIOutput, index+1)
		}
	case "list":
		if len(raw.Items) == 0 {
			return nil, fmt.Errorf("%w: 第 %d 个列表没有条目", ErrInvalidAIOutput, index+1)
		}
		for _, item := range raw.Items {
			item = cleanText(item, 400)
			if item != "" {
				block.Items = append(block.Items, item)
			}
			if len(block.Items) >= 20 {
				break
			}
		}
		if len(block.Items) == 0 {
			return nil, fmt.Errorf("%w: 第 %d 个列表条目为空", ErrInvalidAIOutput, index+1)
		}
		ordered := raw.Ordered != nil && *raw.Ordered
		block.Ordered = &ordered
	case "divider":
		// divider has no payload.
	case "image":
		return nil, fmt.Errorf("%w: 当前没有可用素材，模型不得生成图片块", ErrInvalidAIOutput)
	default:
		return nil, fmt.Errorf("%w: 第 %d 个内容块类型不受支持", ErrInvalidAIOutput, index+1)
	}
	return &block, nil
}

func buildMockArticle(req normalizedGenerateRequest) *ArticleDoc {
	title := truncateRunes(req.Topic, 40)
	outlineItems := outlineToItems(req.Outline)
	if len(outlineItems) == 0 {
		outlineItems = []string{
			fmt.Sprintf("先明确“%s”要解决的核心问题，再决定内容表达方式", title),
			"把关键观点拆成读者一眼能看懂的短段落和清单",
			"在结尾给出可立即执行的下一步行动",
		}
	}
	if len(outlineItems) > 6 {
		outlineItems = outlineItems[:6]
	}

	intro := fmt.Sprintf(
		"围绕“%s”，这篇文章从核心判断、关键要点和落地建议三个层面展开，帮助读者快速建立清晰认识，并找到可以马上开始执行的切入点。",
		title,
	)
	if req.Tone == "professional" {
		intro = fmt.Sprintf(
			"围绕“%s”，下文将依次梳理核心判断、执行路径与落地建议，供内容策划与运营执行参考。",
			title,
		)
	} else if req.Tone == "concise" {
		intro = fmt.Sprintf("“%s”可以拆成三步：先看判断，再抓重点，最后落到行动。", title)
	}

	ordered := true
	blocks := []Block{
		{ID: "b1", Type: "paragraph", Text: intro},
		{ID: "b2", Type: "divider"},
		{ID: "b3", Type: "heading", Level: 2, Text: "一、先抓住核心判断"},
		{ID: "b4", Type: "paragraph", Text: fmt.Sprintf("好的内容不是信息堆叠，而是围绕“%s”给出明确观点。先确定读者最关心的问题，再决定哪些信息应该留下、哪些可以删去。", title)},
		{ID: "b5", Type: "quote", Text: "先让观点清晰，再让表达好看；结构永远比装饰更重要。"},
		{ID: "b6", Type: "heading", Level: 2, Text: "二、三个可执行要点"},
		{ID: "b7", Type: "list", Ordered: &ordered, Items: outlineItems},
		{ID: "b8", Type: "heading", Level: 2, Text: "三、把内容变成行动"},
		{ID: "b9", Type: "paragraph", Text: "完成正文后，为文章补充一张与主题直接相关的图片，检查标题层级、段落留白和引用样式，再复制到公众号后台预览。一次只优化一个重点，持续迭代就会比一次做很多更有效。"},
		{ID: "b10", Type: "divider"},
	}
	return &ArticleDoc{
		Title:  title,
		Blocks: blocks,
		Assets: map[string]AssetItem{},
		Theme:  req.Theme,
	}
}

func outlineToItems(outline string) []string {
	if strings.TrimSpace(outline) == "" {
		return nil
	}
	lines := strings.Split(outline, "\n")
	items := make([]string, 0, len(lines))
	for _, line := range lines {
		line = strings.TrimSpace(line)
		line = strings.TrimLeft(line, "-*•·0123456789.、)） ")
		line = strings.TrimSpace(line)
		if line == "" {
			continue
		}
		items = append(items, truncateRunes(line, 120))
	}
	return items
}

func cleanText(value string, limit int) string {
	value = strings.Map(func(r rune) rune {
		switch {
		case r == '\n' || r == '\t':
			return r
		case unicode.IsControl(r):
			return -1
		default:
			return r
		}
	}, value)
	value = strings.ReplaceAll(value, "\r\n", "\n")
	value = strings.ReplaceAll(value, "\r", "\n")
	value = strings.TrimSpace(value)
	return truncateRunes(value, limit)
}

func truncateRunes(value string, limit int) string {
	if limit <= 0 || utf8.RuneCountInString(value) <= limit {
		return value
	}
	return strings.TrimSpace(string([]rune(value)[:limit]))
}
