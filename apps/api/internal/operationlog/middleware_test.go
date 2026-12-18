package operationlog

import (
	"bytes"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"unicode/utf8"

	"github.com/gin-gonic/gin"
)

func testContext(body io.Reader, contentLength int64) *gin.Context {
	gin.SetMode(gin.TestMode)
	recorder := httptest.NewRecorder()
	ctx, _ := gin.CreateTestContext(recorder)
	request := httptest.NewRequest(http.MethodPost, "/v1/ppt/generate", body)
	request.Header.Set("Content-Type", "application/json")
	request.ContentLength = contentLength
	ctx.Request = request
	return ctx
}

func TestCaptureBodyRestoresFullBodyLargerThanLogLimit(t *testing.T) {
	payload := `{"title":"测试","sourceText":"` + strings.Repeat("合同内容", 3000) + `"}`
	original := []byte(payload)
	ctx := testContext(bytes.NewReader(original), int64(len(original)))

	captured := captureBody(ctx)
	if len(captured) == 0 {
		t.Fatal("expected a truncated log preview")
	}
	if utf8.RuneCountInString(captured) > maxBodyBytes {
		t.Fatalf("captured log unexpectedly large: %d runes", utf8.RuneCountInString(captured))
	}

	restored, err := io.ReadAll(ctx.Request.Body)
	if err != nil {
		t.Fatal(err)
	}
	if !bytes.Equal(restored, original) {
		t.Fatalf("request body was modified: got %d bytes, want %d", len(restored), len(original))
	}
}

func TestCaptureBodyRestoresChunkedBodyLargerThanCaptureLimit(t *testing.T) {
	original := []byte(strings.Repeat("a", maxCaptureBytes+8192))
	ctx := testContext(bytes.NewReader(original), -1)

	if captured := captureBody(ctx); captured != "" {
		t.Fatalf("oversized body should not be logged, got %d bytes", len(captured))
	}
	restored, err := io.ReadAll(ctx.Request.Body)
	if err != nil {
		t.Fatal(err)
	}
	if !bytes.Equal(restored, original) {
		t.Fatalf("chunked body was modified: got %d bytes, want %d", len(restored), len(original))
	}
}
