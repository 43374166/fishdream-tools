package storage

import (
	"bytes"
	"context"
	"errors"
	"io"
	"mime/multipart"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"FishDreamGo/internal/platform/config"
)

func TestSaveFallsBackToLocalWhenOBSFails(t *testing.T) {
	dir := t.TempDir()
	svc := New(config.UploadConfig{Dir: dir, MaxSize: 5 << 20})
	svc.obsEnabled = func() bool { return true }
	svc.putOBS = func(string, io.Reader, string) error {
		return errors.New("InvalidAccessKeyId")
	}
	svc.buildOBSUrl = func(key string) string {
		return "https://obs.example/" + key
	}

	file := newTestFileHeader(t, "avatar.jpg", "fake-jpeg-content")
	result, err := svc.Save(context.Background(), file, SaveOptions{
		Prefix:     "avatars",
		AllowedExt: []string{".jpg"},
		MaxSize:    5 << 20,
	})
	if err != nil {
		t.Fatalf("Save() should fall back to local storage: %v", err)
	}
	if result.Backend != "local" {
		t.Fatalf("Backend = %q, want local", result.Backend)
	}
	if !strings.HasPrefix(result.URL, "/uploads/avatars/") {
		t.Fatalf("URL = %q, want local /uploads/avatars/ URL", result.URL)
	}

	localPath := filepath.Join(dir, filepath.FromSlash(result.ObjectKey))
	data, err := os.ReadFile(localPath)
	if err != nil {
		t.Fatalf("read fallback file: %v", err)
	}
	if string(data) != "fake-jpeg-content" {
		t.Fatalf("fallback content = %q", string(data))
	}

	deleteOBSCalled := false
	svc.deleteOBS = func(string) error {
		deleteOBSCalled = true
		return nil
	}
	if err := svc.Delete(context.Background(), result.ObjectKey); err != nil {
		t.Fatalf("Delete() fallback file: %v", err)
	}
	if deleteOBSCalled {
		t.Fatal("Delete() should remove a local fallback file without calling OBS")
	}
	if _, err := os.Stat(localPath); !os.IsNotExist(err) {
		t.Fatalf("fallback file still exists, stat err = %v", err)
	}
}

func TestSaveUsesOBSWhenAvailable(t *testing.T) {
	dir := t.TempDir()
	svc := New(config.UploadConfig{Dir: dir, MaxSize: 5 << 20})
	svc.obsEnabled = func() bool { return true }
	uploaded := false
	svc.putOBS = func(key string, body io.Reader, contentType string) error {
		uploaded = true
		if !strings.HasPrefix(key, "avatars/") {
			t.Fatalf("unexpected object key: %q", key)
		}
		if contentType != "image/jpeg" {
			t.Fatalf("content type = %q, want image/jpeg", contentType)
		}
		_, _ = io.Copy(io.Discard, body)
		return nil
	}
	svc.buildOBSUrl = func(key string) string {
		return "https://obs.example/" + key
	}

	result, err := svc.Save(context.Background(), newTestFileHeader(t, "avatar.jpg", "content"), SaveOptions{
		Prefix:     "avatars",
		AllowedExt: []string{".jpg"},
	})
	if err != nil {
		t.Fatalf("Save() to OBS: %v", err)
	}
	if !uploaded {
		t.Fatal("OBS uploader was not called")
	}
	if result.Backend != "obs" || !strings.HasPrefix(result.URL, "https://obs.example/avatars/") {
		t.Fatalf("unexpected OBS result: %+v", result)
	}
}

func newTestFileHeader(t *testing.T, filename, content string) *multipart.FileHeader {
	t.Helper()
	var buf bytes.Buffer
	writer := multipart.NewWriter(&buf)
	part, err := writer.CreateFormFile("file", filename)
	if err != nil {
		t.Fatalf("create form file: %v", err)
	}
	if _, err := part.Write([]byte(content)); err != nil {
		t.Fatalf("write form file: %v", err)
	}
	if err := writer.Close(); err != nil {
		t.Fatalf("close multipart writer: %v", err)
	}
	form, err := multipart.NewReader(&buf, writer.Boundary()).ReadForm(1 << 20)
	if err != nil {
		t.Fatalf("parse form: %v", err)
	}
	t.Cleanup(func() { _ = form.RemoveAll() })
	files := form.File["file"]
	if len(files) != 1 {
		t.Fatalf("parsed files = %d, want 1", len(files))
	}
	return files[0]
}
