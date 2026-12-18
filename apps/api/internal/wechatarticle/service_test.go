package wechatarticle

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"image"
	"image/color"
	"image/png"
	"io"
	"mime/multipart"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestNormalizeGenerateRequest(t *testing.T) {
	req, err := normalizeGenerateRequest(GenerateRequest{
		Topic:   "  公众号运营效率  ",
		Outline: "一、现状\n二、方法",
		Tone:    "unknown",
		Theme:   "not-a-theme",
	})
	if err != nil {
		t.Fatal(err)
	}
	if req.Topic != "公众号运营效率" || req.Tone != DefaultTone || req.Theme != DefaultTheme {
		t.Fatalf("unexpected normalized request: %+v", req)
	}
	if _, err := normalizeGenerateRequest(GenerateRequest{Topic: "a"}); !errors.Is(err, ErrInvalidInput) {
		t.Fatalf("expected short topic to fail, got %v", err)
	}
}

func TestParseGeneratedArticleValidatesSchema(t *testing.T) {
	raw := `{
		"title": "让内容更有结构",
		"blocks": [
			{"id": "x", "type": "heading", "level": 2, "text": "核心观点"},
			{"id": "y", "type": "paragraph", "text": "第一段"},
			{"id": "z", "type": "list", "ordered": true, "items": ["要点一", "要点二"]},
			{"id": "w", "type": "divider"}
		],
		"assets": {},
		"theme": "editorial"
	}`
	doc, err := parseAndValidateGeneratedArticle(raw, "minimal")
	if err != nil {
		t.Fatalf("valid article rejected: %v", err)
	}
	if len(doc.Blocks) != 4 || doc.Blocks[0].ID != "b1" || doc.Theme != "editorial" {
		t.Fatalf("unexpected normalized doc: %+v", doc)
	}
	if doc.Blocks[2].Ordered == nil || !*doc.Blocks[2].Ordered {
		t.Fatal("list ordered flag was not preserved")
	}

	storyDoc, err := parseAndValidateGeneratedArticle(raw, "gradient")
	if err != nil {
		t.Fatalf("story theme article rejected: %v", err)
	}
	if storyDoc.Theme != "gradient" {
		t.Fatalf("requested story theme was overwritten: %q", storyDoc.Theme)
	}

	invalidCases := []string{
		`{"title":"","blocks":[{"type":"paragraph","text":"x"}]}`,
		`{"title":"x","blocks":[{"type":"video","text":"x"}]}`,
		`{"title":"x","blocks":[{"type":"image","assetId":"wa_1"}]}`,
		`{"title":"x","blocks":[{"type":"paragraph","text":""}]}`,
		`not-json`,
	}
	for _, input := range invalidCases {
		if _, err := parseAndValidateGeneratedArticle(input, "minimal"); !errors.Is(err, ErrInvalidAIOutput) {
			t.Fatalf("expected ErrInvalidAIOutput for %s, got %v", input, err)
		}
	}
}

func TestBuildMockArticle(t *testing.T) {
	doc := buildMockArticle(normalizedGenerateRequest{
		Topic:   "如何做好公众号内容规划",
		Outline: "- 明确读者\n- 设计栏目\n- 复盘数据",
		Tone:    "friendly",
		Theme:   "warm",
	})
	if doc.Theme != "warm" || doc.Title == "" || len(doc.Blocks) < 6 {
		t.Fatalf("unexpected mock doc: %+v", doc)
	}
	if err := normalizeGeneratedDoc(doc, "warm"); err != nil {
		t.Fatalf("mock doc must pass the same schema validation: %v", err)
	}
}

func TestSanitizeAssetFilename(t *testing.T) {
	if got := sanitizeAssetFilename(`..\..\威胁 脚本(1).PNG`, "png"); got != "威胁脚本1.png" {
		t.Fatalf("unexpected sanitized filename: %q", got)
	}
	if got := sanitizeAssetFilename("", "jpeg"); got != "image.jpg" {
		t.Fatalf("expected fallback filename, got %q", got)
	}
}

func TestValidateAssetFile(t *testing.T) {
	img := image.NewRGBA(image.Rect(0, 0, 48, 32))
	img.Set(0, 0, color.RGBA{R: 255, G: 100, B: 50, A: 255})
	var encoded bytes.Buffer
	if err := png.Encode(&encoded, img); err != nil {
		t.Fatal(err)
	}
	header := makeMultipartFileHeader(t, "测试 图片.png", encoded.Bytes())
	data, width, height, filename, err := validateAssetFile(header)
	if err != nil {
		t.Fatalf("valid png rejected: %v", err)
	}
	if len(data) == 0 || width != 48 || height != 32 || filename != "测试图片.png" {
		t.Fatalf("unexpected validated asset: w=%d h=%d file=%q", width, height, filename)
	}

	fake := makeMultipartFileHeader(t, "fake.png", []byte("not-an-image"))
	if _, _, _, _, err := validateAssetFile(fake); !errors.Is(err, ErrInvalidInput) {
		t.Fatalf("expected invalid image to fail, got %v", err)
	}
}

func TestWeChatMaterialClientCachesTokenAndNormalizesURL(t *testing.T) {
	tokenCalls := 0
	uploadCalls := 0
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case wechatTokenPath:
			tokenCalls++
			_ = json.NewEncoder(w).Encode(map[string]any{
				"access_token": "token-1",
				"expires_in":   7200,
			})
		case wechatUploadImgPath:
			uploadCalls++
			if r.URL.Query().Get("access_token") != "token-1" {
				t.Errorf("unexpected access token: %q", r.URL.Query().Get("access_token"))
			}
			reader, err := r.MultipartReader()
			if err != nil {
				t.Errorf("multipart reader: %v", err)
				return
			}
			found := false
			for {
				part, err := reader.NextPart()
				if errors.Is(err, io.EOF) {
					break
				}
				if err != nil {
					t.Errorf("next part: %v", err)
					return
				}
				if part.FormName() == "media" {
					found = true
					if part.FileName() != "sample.jpg" {
						t.Errorf("unexpected upload filename: %q", part.FileName())
					}
					content, _ := io.ReadAll(part)
					if string(content) != "image-bytes" {
						t.Errorf("unexpected upload body: %q", content)
					}
				}
			}
			if !found {
				t.Error("media field missing")
			}
			_ = json.NewEncoder(w).Encode(map[string]any{
				"url": "http://mmbiz.qpic.cn/mmbiz_jpg/demo/0",
			})
		default:
			http.NotFound(w, r)
		}
	}))
	defer server.Close()

	client := NewWeChatMaterialClient("wx-app", "wx-secret")
	client.baseURL = server.URL
	client.http = server.Client()

	for i := 0; i < 2; i++ {
		wxURL, err := client.UploadImage(context.Background(), "sample.jpg", []byte("image-bytes"))
		if err != nil {
			t.Fatalf("upload failed: %v", err)
		}
		if wxURL != "https://mmbiz.qpic.cn/mmbiz_jpg/demo/0" {
			t.Fatalf("expected https normalized URL, got %q", wxURL)
		}
	}
	if tokenCalls != 1 {
		t.Fatalf("expected access token to be cached, token calls=%d", tokenCalls)
	}
	if uploadCalls != 2 {
		t.Fatalf("expected two upload calls, got %d", uploadCalls)
	}
}

func TestWeChatMaterialClientRetriesInvalidToken(t *testing.T) {
	tokenCalls := 0
	uploadCalls := 0
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case wechatTokenPath:
			tokenCalls++
			token := "token-1"
			if tokenCalls > 1 {
				token = "token-2"
			}
			_ = json.NewEncoder(w).Encode(map[string]any{
				"access_token": token,
				"expires_in":   7200,
			})
		case wechatUploadImgPath:
			uploadCalls++
			if r.URL.Query().Get("access_token") == "token-1" {
				_ = json.NewEncoder(w).Encode(map[string]any{
					"errcode": 40001,
					"errmsg":  "invalid credential",
				})
				return
			}
			_ = json.NewEncoder(w).Encode(map[string]any{
				"url": "http://mmbiz.qpic.cn/mmbiz_png/demo/retry",
			})
		default:
			http.NotFound(w, r)
		}
	}))
	defer server.Close()

	client := NewWeChatMaterialClient("wx-app", "wx-secret")
	client.baseURL = server.URL
	client.http = server.Client()

	wxURL, err := client.UploadImage(context.Background(), "sample.png", []byte("image-bytes"))
	if err != nil {
		t.Fatalf("upload retry failed: %v", err)
	}
	if !strings.HasPrefix(wxURL, "https://mmbiz.qpic.cn/") {
		t.Fatalf("unexpected URL: %s", wxURL)
	}
	if tokenCalls != 2 || uploadCalls != 2 {
		t.Fatalf("expected token/upload retries, token=%d upload=%d", tokenCalls, uploadCalls)
	}
}

func makeMultipartFileHeader(t *testing.T, filename string, data []byte) *multipart.FileHeader {
	t.Helper()
	var body bytes.Buffer
	writer := multipart.NewWriter(&body)
	part, err := writer.CreateFormFile("file", filename)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := part.Write(data); err != nil {
		t.Fatal(err)
	}
	if err := writer.Close(); err != nil {
		t.Fatal(err)
	}
	req := httptest.NewRequest(http.MethodPost, "/", &body)
	req.Header.Set("Content-Type", writer.FormDataContentType())
	if err := req.ParseMultipartForm(1 << 20); err != nil {
		t.Fatal(err)
	}
	return req.MultipartForm.File["file"][0]
}
