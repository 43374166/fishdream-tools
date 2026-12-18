package wechatarticle

import (
	"errors"
	"fmt"
	"net/url"
	"strconv"
	"strings"
	"unicode/utf8"

	"golang.org/x/net/html"
	"golang.org/x/net/html/atom"
)

var ErrExternalImage = errors.New("正文图片必须来自微信素材 CDN（mmbiz.qpic.cn）")

var allowedHTMLTags = map[string]bool{
	"section":    true,
	"h1":         true,
	"h2":         true,
	"h3":         true,
	"h4":         true,
	"p":          true,
	"blockquote": true,
	"ul":         true,
	"ol":         true,
	"li":         true,
	"strong":     true,
	"em":         true,
	"u":          true,
	"s":          true,
	"code":       true,
	"pre":        true,
	"a":          true,
	"br":         true,
	"span":       true,
	"img":        true,
	"table":      true,
	"thead":      true,
	"tbody":      true,
	"tfoot":      true,
	"tr":         true,
	"th":         true,
	"td":         true,
}

var droppedHTMLTags = map[string]bool{
	"script":   true,
	"style":    true,
	"link":     true,
	"meta":     true,
	"iframe":   true,
	"object":   true,
	"embed":    true,
	"form":     true,
	"input":    true,
	"button":   true,
	"textarea": true,
	"select":   true,
	"option":   true,
	"svg":      true,
	"math":     true,
	"video":    true,
	"audio":    true,
	"canvas":   true,
	"template": true,
	"noscript": true,
}

// SanitizeHTML cleans article HTML before it is copied to the clipboard. It
// keeps only whitelisted tags and inline CSS properties, strips scripts/styles,
// id/class/event attributes and requires every image to use mmbiz.qpic.cn.
func SanitizeHTML(input string) (string, error) {
	input = strings.TrimSpace(input)
	if input == "" {
		return "", fmt.Errorf("%w: HTML 内容为空", ErrInvalidInput)
	}
	if len(input) > MaxHTMLBytes {
		return "", fmt.Errorf("%w: HTML 内容过大", ErrInvalidInput)
	}

	context := &html.Node{
		Type:     html.ElementNode,
		Data:     "section",
		DataAtom: atom.Section,
	}
	nodes, err := html.ParseFragment(strings.NewReader(input), context)
	if err != nil {
		return "", fmt.Errorf("%w: HTML 解析失败", ErrInvalidInput)
	}

	count := 0
	cleanNodes, err := sanitizeNodeList(nodes, &count)
	if err != nil {
		return "", err
	}
	if len(cleanNodes) == 0 {
		return "", fmt.Errorf("%w: 清洗后没有可复制内容", ErrInvalidInput)
	}

	elementCount := 0
	var onlyElement *html.Node
	for _, node := range cleanNodes {
		if node.Type == html.ElementNode {
			elementCount++
			onlyElement = node
		} else if node.Type == html.TextNode && strings.TrimSpace(node.Data) != "" {
			elementCount += 2
		}
	}
	isSingleSection := elementCount == 1 && onlyElement != nil && onlyElement.Data == "section"

	var out strings.Builder
	if !isSingleSection {
		out.WriteString("<section>")
	}
	for _, node := range cleanNodes {
		if err := html.Render(&out, node); err != nil {
			return "", fmt.Errorf("%w: HTML 输出失败", ErrInvalidInput)
		}
	}
	if !isSingleSection {
		out.WriteString("</section>")
	}
	return out.String(), nil
}

func sanitizeNodeList(nodes []*html.Node, count *int) ([]*html.Node, error) {
	result := make([]*html.Node, 0, len(nodes))
	for _, node := range nodes {
		switch node.Type {
		case html.TextNode:
			result = append(result, node)
		case html.ElementNode:
			(*count)++
			if *count > 5000 {
				return nil, fmt.Errorf("%w: HTML 节点过多", ErrInvalidInput)
			}
			tag := strings.ToLower(node.Data)
			if droppedHTMLTags[tag] {
				continue
			}
			if !allowedHTMLTags[tag] {
				children, err := sanitizeNodeList(nodeChildren(node), count)
				if err != nil {
					return nil, err
				}
				for _, child := range children {
					if child.Parent != nil {
						child.Parent.RemoveChild(child)
					}
				}
				result = append(result, children...)
				continue
			}
			if err := sanitizeElement(node, tag); err != nil {
				return nil, err
			}
			children, err := sanitizeNodeList(nodeChildren(node), count)
			if err != nil {
				return nil, err
			}
			replaceChildren(node, children)
			if tag == "a" && !nodeHasAttribute(node, "href") {
				adopted := nodeChildren(node)
				replaceChildren(node, nil)
				result = append(result, adopted...)
				continue
			}
			result = append(result, node)
		default:
			// Comments and doctype nodes are intentionally discarded.
		}
	}
	return result, nil
}

func sanitizeElement(node *html.Node, tag string) error {
	kept := make([]html.Attribute, 0, len(node.Attr))
	hasSrc := false
	for _, attr := range node.Attr {
		key := strings.ToLower(strings.TrimSpace(attr.Key))
		if key == "style" {
			if style, ok := sanitizeInlineStyle(attr.Val); ok {
				kept = append(kept, html.Attribute{Key: "style", Val: style})
			}
			continue
		}
		if tag == "img" && key == "src" {
			if !IsAllowedWeChatImageURL(attr.Val) {
				return ErrExternalImage
			}
			kept = append(kept, html.Attribute{Key: "src", Val: strings.TrimSpace(attr.Val)})
			hasSrc = true
			continue
		}
		if tag == "img" && key == "alt" {
			value := cleanText(attr.Val, 120)
			if value != "" {
				kept = append(kept, html.Attribute{Key: "alt", Val: value})
			}
			continue
		}
		if tag == "a" && key == "href" {
			value := strings.TrimSpace(attr.Val)
			if isAllowedLinkURL(value) {
				kept = append(kept, html.Attribute{Key: "href", Val: value})
			}
			continue
		}
		if tag == "a" && key == "title" {
			value := cleanText(attr.Val, 160)
			if value != "" {
				kept = append(kept, html.Attribute{Key: "title", Val: value})
			}
			continue
		}
		if (tag == "th" || tag == "td") && (key == "colspan" || key == "rowspan") {
			if value, ok := sanitizeTableSpan(attr.Val); ok {
				kept = append(kept, html.Attribute{Key: key, Val: value})
			}
			continue
		}
		if tag == "th" && key == "scope" {
			if value, ok := sanitizeTableScope(attr.Val); ok {
				kept = append(kept, html.Attribute{Key: "scope", Val: value})
			}
			continue
		}
		if tag == "section" && key == "data-wx-motion" {
			value := strings.ToLower(strings.TrimSpace(attr.Val))
			if value == "divider" || value == "title-mark" {
				kept = append(kept, html.Attribute{Key: "data-wx-motion", Val: value})
			}
			continue
		}
	}
	if tag == "img" && !hasSrc {
		return ErrExternalImage
	}
	if tag == "a" && hasAttribute(kept, "href") && isHTTPLink(kept) {
		kept = append(kept,
			html.Attribute{Key: "target", Val: "_blank"},
			html.Attribute{Key: "rel", Val: "noopener noreferrer"},
		)
	}
	node.Attr = kept
	return nil
}

func isAllowedLinkURL(raw string) bool {
	if raw == "" || len(raw) > 2048 || strings.ContainsAny(raw, "\r\n\t") {
		return false
	}
	parsed, err := url.Parse(raw)
	if err != nil {
		return false
	}
	switch strings.ToLower(parsed.Scheme) {
	case "http", "https":
		return parsed.Hostname() != ""
	case "mailto", "tel":
		return parsed.Opaque != "" || parsed.Path != ""
	default:
		return false
	}
}

func isHTTPLink(attrs []html.Attribute) bool {
	for _, attr := range attrs {
		if attr.Key != "href" {
			continue
		}
		parsed, err := url.Parse(attr.Val)
		if err != nil {
			return false
		}
		scheme := strings.ToLower(parsed.Scheme)
		return scheme == "http" || scheme == "https"
	}
	return false
}

func nodeHasAttribute(node *html.Node, key string) bool {
	return hasAttribute(node.Attr, key)
}

func hasAttribute(attrs []html.Attribute, key string) bool {
	for _, attr := range attrs {
		if attr.Key == key {
			return true
		}
	}
	return false
}

func sanitizeTableSpan(raw string) (string, bool) {
	value, err := strconv.Atoi(strings.TrimSpace(raw))
	if err != nil || value < 1 || value > 50 {
		return "", false
	}
	return strconv.Itoa(value), true
}

func sanitizeTableScope(raw string) (string, bool) {
	value := strings.ToLower(strings.TrimSpace(raw))
	switch value {
	case "row", "col", "rowgroup", "colgroup":
		return value, true
	default:
		return "", false
	}
}

func IsAllowedWeChatImageURL(raw string) bool {
	parsed, err := url.Parse(strings.TrimSpace(raw))
	if err != nil {
		return false
	}
	return strings.EqualFold(parsed.Scheme, "https") &&
		strings.EqualFold(parsed.Hostname(), "mmbiz.qpic.cn") &&
		parsed.Path != "" && parsed.Path != "/"
}

func sanitizeInlineStyle(raw string) (string, bool) {
	declarations := splitCSSDeclarations(raw)
	safe := make([]string, 0, len(declarations))
	for _, declaration := range declarations {
		index := strings.Index(declaration, ":")
		if index <= 0 {
			continue
		}
		prop := strings.ToLower(strings.TrimSpace(declaration[:index]))
		value := strings.TrimSpace(declaration[index+1:])
		value = strings.TrimSpace(strings.TrimSuffix(value, "!important"))
		if !isAllowedStyleProperty(prop) || !isSafeCSSValue(prop, value) {
			continue
		}
		safe = append(safe, prop+": "+value)
	}
	if len(safe) == 0 {
		return "", false
	}
	return strings.Join(safe, "; "), true
}

func splitCSSDeclarations(raw string) []string {
	var result []string
	var current strings.Builder
	var quote rune
	parenDepth := 0
	escaped := false
	for _, r := range raw {
		if escaped {
			current.WriteRune(r)
			escaped = false
			continue
		}
		if r == '\\' {
			escaped = true
			current.WriteRune(r)
			continue
		}
		if quote != 0 {
			current.WriteRune(r)
			if r == quote {
				quote = 0
			}
			continue
		}
		switch r {
		case '\'', '"':
			quote = r
			current.WriteRune(r)
		case '(':
			parenDepth++
			current.WriteRune(r)
		case ')':
			if parenDepth > 0 {
				parenDepth--
			}
			current.WriteRune(r)
		case ';':
			if parenDepth == 0 {
				part := strings.TrimSpace(current.String())
				if part != "" {
					result = append(result, part)
				}
				current.Reset()
			} else {
				current.WriteRune(r)
			}
		default:
			current.WriteRune(r)
		}
	}
	if part := strings.TrimSpace(current.String()); part != "" {
		result = append(result, part)
	}
	return result
}

func isAllowedStyleProperty(prop string) bool {
	switch prop {
	case "color", "background-color",
		"font-family", "font-size", "font-weight", "font-style",
		"line-height", "letter-spacing", "text-align", "text-decoration",
		"text-decoration-line", "text-indent", "word-break", "white-space", "vertical-align",
		"margin", "margin-top", "margin-right", "margin-bottom", "margin-left",
		"padding", "padding-top", "padding-right", "padding-bottom", "padding-left",
		"border", "border-top", "border-right", "border-bottom", "border-left",
		"border-color", "border-width", "border-style", "border-radius",
		"border-collapse", "border-spacing", "table-layout",
		"width", "min-width", "max-width", "height", "box-sizing", "overflow",
		"overflow-x", "overflow-y",
		"list-style-type", "list-style-position", "opacity", "box-shadow", "display":
		return true
	default:
		return false
	}
}

func isSafeCSSValue(prop, value string) bool {
	if value == "" || !utf8.ValidString(value) {
		return false
	}
	lower := strings.ToLower(value)
	if strings.ContainsAny(value, "\\<>") {
		return false
	}
	for _, blocked := range []string{
		"url(", "expression(", "javascript:", "@import", "behavior:", "-moz-binding", "var(",
	} {
		if strings.Contains(lower, blocked) {
			return false
		}
	}
	if prop == "display" {
		switch lower {
		case "block", "inline", "inline-block", "flex", "table", "table-cell", "none":
			return true
		default:
			return false
		}
	}
	return true
}

func nodeChildren(node *html.Node) []*html.Node {
	children := make([]*html.Node, 0)
	for child := node.FirstChild; child != nil; child = child.NextSibling {
		children = append(children, child)
	}
	return children
}

func replaceChildren(node *html.Node, children []*html.Node) {
	for child := node.FirstChild; child != nil; {
		next := child.NextSibling
		node.RemoveChild(child)
		child = next
	}
	for _, child := range children {
		node.AppendChild(child)
	}
}
