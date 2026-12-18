package wechatarticle

import (
	"errors"
	"strings"
	"testing"
)

func TestSanitizeHTMLStripsDangerousContent(t *testing.T) {
	input := `<section id="root" class="theme" onclick="alert(1)" style="position:absolute;color:#333;background-image:url(https://evil.example/a.png);display:grid;font-size:16px;padding:12px">
<style>.x{color:red}</style><script>alert(1)</script><link rel="stylesheet" href="https://evil.example/a.css">
<div><p id="p1" onmouseover="x()" class="lead">正文 <strong>重点</strong></p></div>
<img src="https://mmbiz.qpic.cn/mmbiz_jpg/demo/0" alt="示例图" onerror="bad()" id="hero">
</section>`

	output, err := SanitizeHTML(input)
	if err != nil {
		t.Fatalf("SanitizeHTML returned error: %v", err)
	}
	for _, forbidden := range []string{
		"<script", "<style", "<link", "<iframe", "onclick", "onmouseover", "onerror",
		`id="`, `class="`, "position:", "url(", "display: grid", "<div",
	} {
		if strings.Contains(strings.ToLower(output), strings.ToLower(forbidden)) {
			t.Fatalf("sanitized HTML still contains %q:\n%s", forbidden, output)
		}
	}
	for _, required := range []string{
		"<section", "color: #333", "font-size: 16px", "padding: 12px",
		"<strong>重点</strong>",
		`src="https://mmbiz.qpic.cn/mmbiz_jpg/demo/0"`,
		`alt="示例图"`,
	} {
		if !strings.Contains(output, required) {
			t.Fatalf("sanitized HTML lost %q:\n%s", required, output)
		}
	}
}

func TestSanitizeHTMLAllowsMockWeChatImage(t *testing.T) {
	input := `<section style="color:#222"><p>内容</p><img src="https://mmbiz.qpic.cn/mock/wa_demo/640" alt="模拟图"></section>`
	output, err := SanitizeHTML(input)
	if err != nil {
		t.Fatalf("mock image should be allowed: %v", err)
	}
	if !strings.Contains(output, "mmbiz.qpic.cn/mock/wa_demo/640") {
		t.Fatalf("mock image URL missing: %s", output)
	}
}

func TestSanitizeHTMLAllowsWechatStoryMotion(t *testing.T) {
	input := `<section style="background-color: #fbf8f4; background-image: linear-gradient(135deg, #b8622a, #e6ddd2);">
<section data-wx-motion="divider" onclick="bad()" style="background-color: #e6ddd2;"></section>
<section data-wx-motion="evil" style="background-image: url(https://evil.example/a.png);"></section>
</section>`
	output, err := SanitizeHTML(input)
	if err != nil {
		t.Fatalf("SanitizeHTML returned error: %v", err)
	}
	for _, required := range []string{
		"background-color: #fbf8f4",
		"background-color: #e6ddd2",
		`data-wx-motion="divider"`,
	} {
		if !strings.Contains(output, required) {
			t.Fatalf("sanitized HTML lost %q:\n%s", required, output)
		}
	}
	for _, forbidden := range []string{"onclick", `data-wx-motion="evil"`, "background-image", "url("} {
		if strings.Contains(strings.ToLower(output), strings.ToLower(forbidden)) {
			t.Fatalf("sanitized HTML still contains %q:\n%s", forbidden, output)
		}
	}
}

func TestSanitizeHTMLRejectsExternalImages(t *testing.T) {
	cases := []string{
		`<section><img src="https://example.com/a.jpg" alt="x"></section>`,
		`<section><img src="http://mmbiz.qpic.cn/mmbiz_jpg/demo/0"></section>`,
		`<section><img src="data:image/png;base64,AAAA"></section>`,
		`<section><img alt="missing"></section>`,
	}
	for _, input := range cases {
		if _, err := SanitizeHTML(input); !errors.Is(err, ErrExternalImage) {
			t.Fatalf("expected ErrExternalImage for %s, got %v", input, err)
		}
	}
}

func TestSanitizeHTMLWrapsBareContent(t *testing.T) {
	output, err := SanitizeHTML(`<p style="color:#111">第一段</p><p>第二段</p>`)
	if err != nil {
		t.Fatalf("SanitizeHTML returned error: %v", err)
	}
	if !strings.HasPrefix(output, "<section>") || !strings.HasSuffix(output, "</section>") {
		t.Fatalf("expected bare content to be wrapped in section: %s", output)
	}
}

func TestSanitizeHTMLPreservesRichFormatting(t *testing.T) {
	input := `<section style="color: #123456; background-color: #ffffff">
<p style="text-align: center"><u>下划线</u><s>删除线</s><span style="color: #be123c; background-color: #fff3bf; font-family: SimSun; font-size: 20px">彩色文字</span><a href="https://example.com/a?b=1" target="_self" rel="opener" onclick="bad()">超链接</a><code>const x = 1</code></p>
<pre class="theme-code"><code>line 1
line 2</code></pre>
<section class="theme-table"><table><thead><tr><th scope="col" colspan="2">标题</th></tr></thead><tbody><tr><td rowspan="2" style="text-align: right">内容</td></tr></tbody></table></section>
</section>`

	output, err := SanitizeHTML(input)
	if err != nil {
		t.Fatalf("SanitizeHTML returned error: %v", err)
	}
	for _, required := range []string{
		"<u>下划线</u>",
		"<s>删除线</s>",
		"color: #be123c",
		"background-color: #fff3bf",
		"font-family: SimSun",
		"font-size: 20px",
		`href="https://example.com/a?b=1"`,
		`target="_blank"`,
		`rel="noopener noreferrer"`,
		"<code>const x = 1</code>",
		"<pre><code>line 1",
		"<table>",
		`scope="col"`,
		`colspan="2"`,
		`rowspan="2"`,
		`style="text-align: right"`,
	} {
		if !strings.Contains(output, required) {
			t.Fatalf("sanitized HTML lost %q:\n%s", required, output)
		}
	}
	for _, forbidden := range []string{"onclick", "theme-code", "theme-table", `rel="opener"`} {
		if strings.Contains(output, forbidden) {
			t.Fatalf("sanitized HTML still contains %q:\n%s", forbidden, output)
		}
	}
}

func TestSanitizeHTMLDropsUnsafeLinks(t *testing.T) {
	input := `<section><p><a href="javascript:alert(1)">坏链接</a><a href="data:text/html,boom">数据链接</a><a href="https://example.com/ok">正常链接</a></p></section>`
	output, err := SanitizeHTML(input)
	if err != nil {
		t.Fatalf("SanitizeHTML returned error: %v", err)
	}
	for _, forbidden := range []string{"javascript:", "data:text", "坏链接</a>", "数据链接</a>"} {
		if strings.Contains(strings.ToLower(output), strings.ToLower(forbidden)) {
			t.Fatalf("sanitized HTML still contains %q:\n%s", forbidden, output)
		}
	}
	if strings.Count(output, "<a ") != 1 || !strings.Contains(output, `href="https://example.com/ok"`) {
		t.Fatalf("expected only the safe link to remain:\n%s", output)
	}
	for _, text := range []string{"坏链接", "数据链接"} {
		if !strings.Contains(output, text) {
			t.Fatalf("link text should be preserved when href is removed: %s", output)
		}
	}
}

func TestIsAllowedWeChatImageURL(t *testing.T) {
	if !IsAllowedWeChatImageURL("https://mmbiz.qpic.cn/mmbiz_jpg/a/0") {
		t.Fatal("expected real WeChat CDN URL to be allowed")
	}
	if !IsAllowedWeChatImageURL("https://mmbiz.qpic.cn/mock/wa_1/640") {
		t.Fatal("expected explicit mock URL to be allowed")
	}
	if IsAllowedWeChatImageURL("http://mmbiz.qpic.cn/mmbiz_jpg/a/0") {
		t.Fatal("plain http URL must be rejected")
	}
	if IsAllowedWeChatImageURL("https://mmbiz.qpic.cn.evil.example/a.jpg") {
		t.Fatal("lookalike host must be rejected")
	}
}
