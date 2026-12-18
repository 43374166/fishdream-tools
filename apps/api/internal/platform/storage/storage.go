// Package storage 提供统一的文件存储抽象。
//
// 背景：审计发现项目里存在三套并行的 OBS 实现（utils/obs_upload.go 读环境变量、
// utils/upload.go 传配置结构、controllers/user.go 与 controllers/order.go 内联 obs.New），
// 各自的对象前缀、超时、Content-Type 处理都不一致。
// 本包把「存到哪」收敛为一个接口：优先 OBS，未配置时回落本地磁盘。
package storage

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

	"FishDreamGo/internal/platform/config"
	"FishDreamGo/internal/utils"
)

// SaveOptions 保存选项。
type SaveOptions struct {
	// Prefix 对象前缀/子目录，例如 avatars、orders（禁止包含 .. 或绝对路径）
	Prefix string
	// AllowedExt 允许的扩展名（含点，小写）。为空表示不限制
	AllowedExt []string
	// Extension 可选扩展名覆盖（由服务端根据文件内容 MIME 推导，避免信任客户端文件名）
	Extension string
	// MaxSize 覆盖默认大小上限（0 表示用配置中的 MAX_UPLOAD_SIZE）
	MaxSize int64
	// KeepOriginalName 是否保留原始文件名（默认使用随机名，避免同名覆盖与路径注入）
	KeepOriginalName bool
}

// Result 保存结果。
type Result struct {
	ObjectKey string // OBS 对象键或本地相对路径
	URL       string // 可访问地址（OBS 为公网 URL，本地为 /uploads/xxx）
	Size      int64
	FileName  string
	Backend   string // "obs" | "local"
}

// Uploader 存储抽象。
type Uploader interface {
	Save(ctx context.Context, file *multipart.FileHeader, opts SaveOptions) (*Result, error)
	Delete(ctx context.Context, objectKey string) error
}

// Service 默认实现：已配置 OBS 时走 OBS，否则写本地磁盘。
type Service struct {
	upload      config.UploadConfig
	obsEnabled  func() bool
	putOBS      func(objectKey string, body io.Reader, contentType string) error
	deleteOBS   func(objectKey string) error
	buildOBSUrl func(objectKey string) string
}

// New 创建存储服务。
func New(upload config.UploadConfig) *Service {
	return &Service{
		upload:      upload,
		obsEnabled:  utils.OBSEnabled,
		putOBS:      utils.PutObjectToOBS,
		deleteOBS:   utils.DeleteObjectFromOBS,
		buildOBSUrl: utils.BuildOBSObjectURL,
	}
}

func (s *Service) isOBSEnabled() bool {
	if s.obsEnabled != nil {
		return s.obsEnabled()
	}
	return utils.OBSEnabled()
}

func (s *Service) putOBSObject(objectKey string, body io.Reader, contentType string) error {
	if s.putOBS != nil {
		return s.putOBS(objectKey, body, contentType)
	}
	return utils.PutObjectToOBS(objectKey, body, contentType)
}

func (s *Service) deleteOBSObject(objectKey string) error {
	if s.deleteOBS != nil {
		return s.deleteOBS(objectKey)
	}
	return utils.DeleteObjectFromOBS(objectKey)
}

func (s *Service) buildOBSObjectURL(objectKey string) string {
	if s.buildOBSUrl != nil {
		return s.buildOBSUrl(objectKey)
	}
	return utils.BuildOBSObjectURL(objectKey)
}

// Backend 返回当前生效的存储后端。
func (s *Service) Backend() string {
	if s.isOBSEnabled() {
		return "obs"
	}
	return "local"
}

// Save 保存文件。
func (s *Service) Save(ctx context.Context, file *multipart.FileHeader, opts SaveOptions) (*Result, error) {
	if file == nil {
		return nil, fmt.Errorf("文件为空")
	}

	// 1) 大小校验
	maxSize := opts.MaxSize
	if maxSize <= 0 {
		maxSize = s.upload.MaxSize
	}
	if maxSize > 0 && file.Size > maxSize {
		return nil, fmt.Errorf("文件超过大小上限（最大 %d MB）", maxSize>>20)
	}

	// 2) 扩展名白名单（fail-closed：配置了白名单就必须命中）
	ext := strings.ToLower(strings.TrimSpace(opts.Extension))
	if ext != "" && !strings.HasPrefix(ext, ".") {
		ext = "." + ext
	}
	if ext == "" {
		ext = strings.ToLower(filepath.Ext(filepath.Base(file.Filename)))
	}
	if len(opts.AllowedExt) > 0 {
		allowed := false
		for _, a := range opts.AllowedExt {
			if strings.EqualFold(a, ext) {
				allowed = true
				break
			}
		}
		if !allowed {
			return nil, fmt.Errorf("不支持的文件类型: %s", ext)
		}
	}

	// 3) 前缀安全校验：前缀由调用方在代码中给出，这里仍做一次防御
	prefix := strings.Trim(strings.TrimSpace(opts.Prefix), "/")
	if prefix == "" || strings.Contains(prefix, "..") {
		return nil, fmt.Errorf("非法的存储前缀")
	}

	// 4) 生成对象键：服务端随机名（不使用客户端文件名，避免路径注入与同名覆盖）
	name := randomName()
	if opts.KeepOriginalName {
		base := filepath.Base(file.Filename)
		if base != "" && base != "." && base != ".." {
			name = strings.TrimSuffix(base, filepath.Ext(base))
			name = sanitize(name)
		}
	}
	objectKey := path.Join(prefix, time.Now().Format("20060102"), name+ext)

	contentType := contentTypeByExt(ext)

	// 5) 优先 OBS；上传失败（例如凭据失效）时自动回落到本地存储，
	// 避免 OBS 的配置问题导致头像、订单图片等基础上传功能整体不可用。
	if s.isOBSEnabled() {
		src, err := file.Open()
		if err != nil {
			return nil, fmt.Errorf("打开上传文件失败: %w", err)
		}
		uploadErr := s.putOBSObject(objectKey, src, contentType)
		_ = src.Close()
		if uploadErr == nil {
			return &Result{
				ObjectKey: objectKey,
				URL:       s.buildOBSObjectURL(objectKey),
				Size:      file.Size,
				FileName:  filepath.Base(file.Filename),
				Backend:   "obs",
			}, nil
		}
		slog.Warn("OBS 上传失败，自动回落到本地存储",
			"object_key", objectKey,
			"err", uploadErr)
	}

	return s.saveLocal(file, objectKey)
}

// saveLocal 将上传文件保存到本地 uploads 目录。
func (s *Service) saveLocal(file *multipart.FileHeader, objectKey string) (*Result, error) {
	relDir := path.Dir(objectKey)
	dstDir := filepath.Join(s.upload.Dir, filepath.FromSlash(relDir))
	if err := os.MkdirAll(dstDir, 0o750); err != nil {
		return nil, fmt.Errorf("创建存储目录失败: %w", err)
	}
	dstPath := filepath.Join(s.upload.Dir, filepath.FromSlash(objectKey))
	src, err := file.Open()
	if err != nil {
		return nil, fmt.Errorf("打开上传文件失败: %w", err)
	}
	defer func() { _ = src.Close() }()

	dst, err := os.OpenFile(dstPath, os.O_CREATE|os.O_EXCL|os.O_WRONLY, 0o640)
	if err != nil {
		return nil, fmt.Errorf("创建文件失败: %w", err)
	}
	if _, err := io.Copy(dst, src); err != nil {
		_ = dst.Close()
		_ = os.Remove(dstPath)
		return nil, fmt.Errorf("写入文件失败: %w", err)
	}
	if err := dst.Close(); err != nil {
		_ = os.Remove(dstPath)
		return nil, fmt.Errorf("关闭文件失败: %w", err)
	}

	return &Result{
		ObjectKey: objectKey,
		URL:       "/uploads/" + objectKey,
		Size:      file.Size,
		FileName:  filepath.Base(file.Filename),
		Backend:   "local",
	}, nil
}

// Delete 删除对象（OBS 对象或本地文件）。
func (s *Service) Delete(ctx context.Context, objectKey string) error {
	if objectKey == "" {
		return nil
	}
	// 防止越权删除：只接受相对键，拒绝 .. 与绝对路径
	clean := path.Clean(strings.ReplaceAll(objectKey, "\\", "/"))
	if strings.HasPrefix(clean, "..") || path.IsAbs(clean) {
		return fmt.Errorf("非法的对象键")
	}
	if s.isOBSEnabled() {
		removed, localErr := s.deleteLocal(clean)
		if localErr != nil {
			return localErr
		}
		if removed {
			return nil
		}
		return s.deleteOBSObject(clean)
	}
	_, err := s.deleteLocal(clean)
	return err
}

// deleteLocal 删除本地 uploads 中的对象，返回是否实际删除了文件。
func (s *Service) deleteLocal(clean string) (bool, error) {
	full := filepath.Join(s.upload.Dir, filepath.FromSlash(clean))
	absRoot, err := filepath.Abs(s.upload.Dir)
	if err != nil {
		return false, err
	}
	absFull, err := filepath.Abs(full)
	if err != nil {
		return false, err
	}
	// 纵深防御：确认目标确实位于上传根目录之内
	if !strings.HasPrefix(absFull, absRoot+string(os.PathSeparator)) {
		return false, fmt.Errorf("非法的删除路径")
	}
	if err := os.Remove(absFull); err != nil {
		if os.IsNotExist(err) {
			return false, nil
		}
		return false, err
	}
	return true, nil
}

// randomName 生成随机文件名。
func randomName() string {
	b := make([]byte, 16)
	if _, err := rand.Read(b); err != nil {
		return fmt.Sprintf("%d", time.Now().UnixNano())
	}
	return hex.EncodeToString(b)
}

// sanitize 只保留安全字符，避免文件名携带路径分隔符或控制字符。
func sanitize(s string) string {
	var b strings.Builder
	for _, r := range s {
		switch {
		case r >= 'a' && r <= 'z', r >= 'A' && r <= 'Z', r >= '0' && r <= '9',
			r == '-', r == '_', r == '.', r > 127:
			b.WriteRune(r)
		}
	}
	out := b.String()
	if out == "" {
		return randomName()
	}
	if len(out) > 64 {
		out = out[:64]
	}
	return out
}

// contentTypeByExt 按扩展名推断 Content-Type；未知类型按二进制流处理。
func contentTypeByExt(ext string) string {
	switch strings.ToLower(ext) {
	case ".jpg", ".jpeg":
		return "image/jpeg"
	case ".png":
		return "image/png"
	case ".gif":
		return "image/gif"
	case ".webp":
		return "image/webp"
	case ".bmp":
		return "image/bmp"
	case ".svg":
		// SVG 可内嵌脚本，按二进制流下发更安全
		return "application/octet-stream"
	case ".pdf":
		return "application/pdf"
	case ".mp4":
		return "video/mp4"
	case ".mp3":
		return "audio/mpeg"
	default:
		return "application/octet-stream"
	}
}
