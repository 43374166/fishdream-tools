package imagelibrary

import (
	"bytes"
	"context"
	"crypto/rand"
	"encoding/hex"
	"errors"
	"fmt"
	"image"
	_ "image/gif"
	_ "image/jpeg"
	_ "image/png"
	"io"
	"log/slog"
	"mime/multipart"
	"net/http"
	"path/filepath"
	"strings"
	"time"

	"gorm.io/gorm"

	"FishDreamGo/internal/platform/storage"
)

var (
	ErrInvalidInput = errors.New("参数不合法")
	ErrNotFound     = errors.New("图片不存在")
)

type AssetItem struct {
	ImageID   string `json:"imageId"`
	FileName  string `json:"fileName"`
	URL       string `json:"url"`
	MimeType  string `json:"mimeType"`
	FileSize  int64  `json:"fileSize"`
	Width     int    `json:"width"`
	Height    int    `json:"height"`
	CreatedAt string `json:"createdAt"`
}

type Service struct {
	db     *gorm.DB
	upload storage.Uploader
}

func NewService(db *gorm.DB, upload storage.Uploader) *Service {
	return &Service{db: db, upload: upload}
}

func (s *Service) List(ctx context.Context, userID int) ([]AssetItem, error) {
	if s.db == nil {
		return nil, errors.New("数据库未初始化")
	}
	rows := make([]Asset, 0, 24)
	if err := s.db.WithContext(ctx).
		Where("user_id = ?", userID).
		Order("created_at DESC, id DESC").
		Limit(MaxLibraryItems).
		Find(&rows).Error; err != nil {
		return nil, err
	}
	items := make([]AssetItem, 0, len(rows))
	for _, row := range rows {
		items = append(items, itemFromModel(row))
	}
	return items, nil
}

func (s *Service) Upload(
	ctx context.Context,
	userID int,
	file *multipart.FileHeader,
) (*AssetItem, error) {
	if s.db == nil || s.upload == nil {
		return nil, errors.New("图片存储未就绪")
	}
	if file == nil {
		return nil, fmt.Errorf("%w: 请选择要上传的图片", ErrInvalidInput)
	}
	if file.Size <= 0 {
		return nil, fmt.Errorf("%w: 图片内容为空", ErrInvalidInput)
	}
	if file.Size > MaxImageBytes {
		return nil, fmt.Errorf("%w: 图片不能超过 %dMB", ErrInvalidInput, MaxImageBytes>>20)
	}

	src, err := file.Open()
	if err != nil {
		return nil, fmt.Errorf("%w: 无法读取上传图片", ErrInvalidInput)
	}
	data, readErr := io.ReadAll(io.LimitReader(src, MaxImageBytes+1))
	_ = src.Close()
	if readErr != nil {
		return nil, fmt.Errorf("%w: 读取上传图片失败", ErrInvalidInput)
	}
	if len(data) == 0 {
		return nil, fmt.Errorf("%w: 图片内容为空", ErrInvalidInput)
	}
	if len(data) > MaxImageBytes {
		return nil, fmt.Errorf("%w: 图片不能超过 %dMB", ErrInvalidInput, MaxImageBytes>>20)
	}

	mimeType := http.DetectContentType(data)
	ext, ok := imageExtension(mimeType)
	if !ok {
		return nil, fmt.Errorf("%w: 仅支持 JPG、PNG、GIF、WebP、BMP 图片", ErrInvalidInput)
	}

	width, height := 0, 0
	if mimeType != "image/webp" && mimeType != "image/bmp" {
		cfg, _, decodeErr := image.DecodeConfig(bytes.NewReader(data))
		if decodeErr != nil {
			return nil, fmt.Errorf("%w: 图片文件损坏或无法解析", ErrInvalidInput)
		}
		width, height = cfg.Width, cfg.Height
		if width > MaxImageDimension || height > MaxImageDimension ||
			int64(width)*int64(height) > MaxImagePixels {
			return nil, fmt.Errorf("%w: 图片尺寸过大，最大支持 %d×%d 且不超过 4000 万像素", ErrInvalidInput, MaxImageDimension, MaxImageDimension)
		}
	}

	fileName := normalizeFileName(file.Filename, ext)
	imageID, err := randomImageID()
	if err != nil {
		return nil, err
	}
	saved, err := s.upload.Save(ctx, file, storage.SaveOptions{
		Prefix:     "md-images",
		AllowedExt: []string{ext},
		Extension:  ext,
		MaxSize:    MaxImageBytes,
	})
	if err != nil {
		return nil, fmt.Errorf("保存图片失败: %w", err)
	}

	now := time.Now().Format(timeLayout)
	row := &Asset{
		ImageID:   imageID,
		UserID:    userID,
		FileName:  fileName,
		URL:       saved.URL,
		ObjectKey: saved.ObjectKey,
		MimeType:  mimeType,
		FileSize:  int64(len(data)),
		Width:     width,
		Height:    height,
		CreatedAt: now,
	}
	if err := s.db.WithContext(ctx).Create(row).Error; err != nil {
		_ = s.upload.Delete(ctx, saved.ObjectKey)
		return nil, fmt.Errorf("保存图片记录失败: %w", err)
	}
	item := itemFromModel(*row)
	return &item, nil
}

func (s *Service) Delete(ctx context.Context, userID int, imageID string) error {
	if s.db == nil {
		return errors.New("数据库未初始化")
	}
	imageID = strings.TrimSpace(imageID)
	if imageID == "" {
		return ErrNotFound
	}
	var row Asset
	if err := s.db.WithContext(ctx).
		Where("image_id = ? AND user_id = ?", imageID, userID).
		First(&row).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return ErrNotFound
		}
		return err
	}
	if s.upload != nil && row.ObjectKey != "" {
		if err := s.upload.Delete(ctx, row.ObjectKey); err != nil {
			slog.Warn("删除图片库文件失败，继续删除元数据", "image_id", imageID, "err", err)
		}
	}
	return s.db.WithContext(ctx).Delete(&row).Error
}

func itemFromModel(row Asset) AssetItem {
	return AssetItem{
		ImageID:   row.ImageID,
		FileName:  row.FileName,
		URL:       row.URL,
		MimeType:  row.MimeType,
		FileSize:  row.FileSize,
		Width:     row.Width,
		Height:    row.Height,
		CreatedAt: row.CreatedAt,
	}
}

func imageExtension(mimeType string) (string, bool) {
	switch strings.ToLower(strings.TrimSpace(strings.Split(mimeType, ";")[0])) {
	case "image/jpeg":
		return ".jpg", true
	case "image/png":
		return ".png", true
	case "image/gif":
		return ".gif", true
	case "image/webp":
		return ".webp", true
	case "image/bmp":
		return ".bmp", true
	default:
		return "", false
	}
}

func normalizeFileName(raw, ext string) string {
	name := strings.TrimSpace(filepath.Base(strings.ReplaceAll(raw, "\\", "/")))
	if name == "" || name == "." || name == "/" {
		name = "image" + ext
	}
	name = strings.ReplaceAll(name, "\x00", "")
	runes := []rune(name)
	if len(runes) > 160 {
		name = string(runes[:160])
	}
	return name
}

func randomImageID() (string, error) {
	buffer := make([]byte, 12)
	if _, err := rand.Read(buffer); err != nil {
		return "", fmt.Errorf("生成图片编号失败: %w", err)
	}
	return "img_" + hex.EncodeToString(buffer), nil
}
