package plan

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"fmt"
	"io"
	"log/slog"
	"mime/multipart"
	"os"
	"path"
	"path/filepath"
	"strings"
	"time"

	"FishDreamGo/internal/platform/storage"
)

// saveReferenceFile prefers the shared storage abstraction (OBS or local).
// If an existing environment has stale OBS credentials, the plan module
// degrades to the already-supported local uploads directory instead of making
// reference images unusable.
func (s *Service) saveReferenceFile(
	ctx context.Context,
	file *multipart.FileHeader,
	prefix string,
	ext string,
	maxSize int64,
) (*storage.Result, string, error) {
	result, err := s.uploader.Save(ctx, file, storage.SaveOptions{
		Prefix:     prefix,
		AllowedExt: []string{ext},
		MaxSize:    maxSize,
	})
	if err == nil {
		backend := strings.TrimSpace(result.Backend)
		if backend == "" {
			if strings.HasPrefix(result.URL, "/uploads/") {
				backend = "local"
			} else {
				backend = "obs"
			}
		}
		return result, backend, nil
	}
	slog.Warn("共享存储写入参考图失败，回落本地 uploads 目录", "err", err)
	result, localErr := s.saveLocalReferenceFile(file, prefix, ext, maxSize)
	if localErr != nil {
		return nil, "", fmt.Errorf("共享存储失败（%v），本地回落也失败: %w", err, localErr)
	}
	return result, "local", nil
}

func (s *Service) saveLocalReferenceFile(
	file *multipart.FileHeader,
	prefix string,
	ext string,
	maxSize int64,
) (*storage.Result, error) {
	if file == nil {
		return nil, fmt.Errorf("文件为空")
	}
	if maxSize > 0 && file.Size > maxSize {
		return nil, fmt.Errorf("文件超过大小上限")
	}
	prefix = strings.Trim(strings.TrimSpace(prefix), "/")
	if prefix == "" || strings.Contains(prefix, "..") {
		return nil, fmt.Errorf("非法的存储前缀")
	}
	ext = strings.ToLower(strings.TrimSpace(ext))
	if ext != ".jpg" && ext != ".jpeg" && ext != ".png" && ext != ".webp" {
		return nil, fmt.Errorf("不支持的图片类型")
	}
	root := strings.TrimSpace(s.uploadConfig.Dir)
	if root == "" {
		root = "./uploads"
	}
	objectKey := path.Join(prefix, time.Now().Format("20060102"), randomPlanObjectName()+ext)
	dstDir := filepath.Join(root, filepath.FromSlash(path.Dir(objectKey)))
	if err := os.MkdirAll(dstDir, 0o750); err != nil {
		return nil, fmt.Errorf("创建参考图目录失败: %w", err)
	}
	src, err := file.Open()
	if err != nil {
		return nil, fmt.Errorf("打开参考图失败: %w", err)
	}
	defer func() { _ = src.Close() }()
	dstPath := filepath.Join(root, filepath.FromSlash(objectKey))
	dst, err := os.OpenFile(dstPath, os.O_CREATE|os.O_EXCL|os.O_WRONLY, 0o640)
	if err != nil {
		return nil, fmt.Errorf("创建参考图失败: %w", err)
	}
	written, copyErr := io.Copy(dst, src)
	closeErr := dst.Close()
	if copyErr != nil {
		_ = os.Remove(dstPath)
		return nil, fmt.Errorf("写入参考图失败: %w", copyErr)
	}
	if closeErr != nil {
		_ = os.Remove(dstPath)
		return nil, fmt.Errorf("关闭参考图失败: %w", closeErr)
	}
	return &storage.Result{
		ObjectKey: objectKey,
		URL:       "/uploads/" + objectKey,
		Size:      written,
		FileName:  filepath.Base(file.Filename),
		Backend:   "local",
	}, nil
}

func randomPlanObjectName() string {
	buffer := make([]byte, 16)
	if _, err := rand.Read(buffer); err != nil {
		return fmt.Sprintf("%d", time.Now().UnixNano())
	}
	return hex.EncodeToString(buffer)
}

func (s *Service) deleteStoredReference(ctx context.Context, key, backend string) {
	key = strings.TrimSpace(key)
	if key == "" {
		return
	}
	if backend == "local" || strings.HasPrefix(key, "/uploads/") {
		s.deleteLocalReference(key)
		return
	}
	s.deleteStoredAsset(ctx, key)
}

func (s *Service) deleteLocalReference(key string) {
	root := strings.TrimSpace(s.uploadConfig.Dir)
	if root == "" {
		root = "./uploads"
	}
	clean := path.Clean(strings.ReplaceAll(strings.TrimPrefix(key, "/uploads/"), "\\", "/"))
	if clean == "." || strings.HasPrefix(clean, "..") || path.IsAbs(clean) {
		slog.Warn("拒绝删除非法本地参考图路径", "key", key)
		return
	}
	absRoot, err := filepath.Abs(root)
	if err != nil {
		slog.Warn("解析上传目录失败", "err", err)
		return
	}
	absFull, err := filepath.Abs(filepath.Join(root, filepath.FromSlash(clean)))
	if err != nil {
		slog.Warn("解析参考图路径失败", "err", err)
		return
	}
	if !strings.HasPrefix(absFull, absRoot+string(os.PathSeparator)) {
		slog.Warn("拒绝删除上传目录之外的参考图", "key", key)
		return
	}
	if err := os.Remove(absFull); err != nil && !os.IsNotExist(err) {
		slog.Warn("删除本地参考图失败", "key", key, "err", err)
	}
}
