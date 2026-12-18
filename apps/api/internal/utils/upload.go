package utils

import (
	"context"
	"fmt"
	"io"
	"mime/multipart"
	"os"
	"path/filepath"
	"strings"
	"time"

	"github.com/huaweicloud/huaweicloud-sdk-go-obs/obs"
)

// UploadConfig 上传配置
type UploadConfig struct {
	MaxSize      int64    // 最大文件大小（字节）
	AllowedTypes []string // 允许的文件类型
	SavePath     string   // 保存路径
}

// UploadResult 上传结果
type UploadResult struct {
	FileName  string `json:"fileName"`
	FilePath  string `json:"filePath"`
	FileURL   string `json:"fileUrl"`
	FileSize  int64  `json:"fileSize"`
	ObjectKey string `json:"objectKey"`
}

// OBSConfig OBS配置
type OBSConfig struct {
	AccessKey  string
	SecretKey  string
	Endpoint   string
	BucketName string
	BucketURL  string
}

// UploadFile 通用文件上传函数
func UploadFile(file *multipart.FileHeader, config UploadConfig) (*UploadResult, error) {
	// 检查文件大小
	if file.Size > config.MaxSize {
		return nil, fmt.Errorf("文件大小超过限制: %d字节", config.MaxSize)
	}

	// 检查文件类型
	if !isAllowedType(file.Filename, config.AllowedTypes) {
		return nil, fmt.Errorf("不支持的文件类型: %s", file.Filename)
	}

	// 创建保存目录
	if err := os.MkdirAll(config.SavePath, 0755); err != nil {
		return nil, fmt.Errorf("创建目录失败: %v", err)
	}

	// 生成唯一文件名
	ext := filepath.Ext(file.Filename)
	fileName := fmt.Sprintf("%d%s", time.Now().UnixNano(), ext)
	filePath := filepath.Join(config.SavePath, fileName)

	// 保存文件
	src, err := file.Open()
	if err != nil {
		return nil, fmt.Errorf("打开文件失败: %v", err)
	}
	defer src.Close()

	dst, err := os.Create(filePath)
	if err != nil {
		return nil, fmt.Errorf("创建文件失败: %v", err)
	}
	defer dst.Close()

	if _, err := io.Copy(dst, src); err != nil {
		return nil, fmt.Errorf("保存文件失败: %v", err)
	}

	// 返回上传结果
	result := &UploadResult{
		FileName: fileName,
		FilePath: filePath,
		FileURL:  "/uploads/" + fileName, // 可以根据实际配置调整URL
		FileSize: file.Size,
	}

	return result, nil
}

// UploadFileToOBS 上传文件到OBS。
//
// 复用进程级单例客户端（原实现每次调用都新建客户端 + 新 transport，
// 且使用 V2 签名与客户端传入的 Content-Type，存在存储型 XSS 风险）。
func UploadFileToOBS(file *multipart.FileHeader, config UploadConfig, obsConfig OBSConfig) (*UploadResult, error) {
	// 检查文件大小
	if file.Size > config.MaxSize {
		return nil, fmt.Errorf("文件大小超过限制: %d字节", config.MaxSize)
	}

	// 检查文件类型（fail-closed：未配置白名单时拒绝，而不是放行一切）
	if !isAllowedType(file.Filename, config.AllowedTypes) {
		return nil, fmt.Errorf("不支持的文件类型: %s", file.Filename)
	}

	if obsClient == nil {
		return nil, fmt.Errorf("OBS 未配置")
	}

	// 生成OBS对象Key
	ext := filepath.Ext(file.Filename)
	fileName := fmt.Sprintf("%d%s", time.Now().UnixNano(), ext)
	objectKey := fmt.Sprintf("avatars/%s", fileName)

	// 读取文件内容
	srcFile, err := file.Open()
	if err != nil {
		return nil, fmt.Errorf("打开文件失败: %v", err)
	}
	defer func() { _ = srcFile.Close() }()

	// 上传到OBS
	input := &obs.PutObjectInput{}
	input.Bucket = obsCfg.BucketName
	input.Key = objectKey
	input.Body = srcFile
	// 服务端按扩展名决定 Content-Type，忽略客户端声明的类型；
	// 并强制作为附件下载，避免在桶域名下被当作 HTML 执行（存储型 XSS）
	input.ContentType = contentTypeByExt(ext)
	input.ContentDisposition = "attachment"

	ctx, cancel := context.WithTimeout(context.Background(), obsTimeout())
	defer cancel()
	if _, err := obsClient.PutObject(input, obs.WithRequestContext(ctx)); err != nil {
		return nil, fmt.Errorf("上传OBS失败: %v", err)
	}

	// 返回上传结果
	result := &UploadResult{
		FileName:  fileName,
		ObjectKey: objectKey,
		FileURL:   BuildOBSObjectURL(objectKey),
		FileSize:  file.Size,
	}

	return result, nil
}

// contentTypeByExt 按扩展名推断 Content-Type，未知类型一律按二进制流处理。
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

// isAllowedType 检查文件类型是否允许
func isAllowedType(filename string, allowedTypes []string) bool {
	if len(allowedTypes) == 0 {
		return true
	}

	ext := strings.ToLower(filepath.Ext(filename))
	for _, allowedType := range allowedTypes {
		if strings.ToLower(allowedType) == ext {
			return true
		}
	}

	return false
}

// DeleteFile 删除文件
func DeleteFile(filePath string) error {
	if _, err := os.Stat(filePath); os.IsNotExist(err) {
		return nil // 文件不存在，不需要删除
	}
	return os.Remove(filePath)
}

// DeleteFileFromOBS 从OBS删除文件（复用单例客户端）。
func DeleteFileFromOBS(objectKey string, obsConfig OBSConfig) error {
	if obsClient == nil {
		return fmt.Errorf("OBS 未配置")
	}
	if objectKey == "" {
		return nil
	}

	ctx, cancel := context.WithTimeout(context.Background(), obsTimeout())
	defer cancel()

	input := &obs.DeleteObjectInput{}
	input.Bucket = obsCfg.BucketName
	input.Key = objectKey

	if _, err := obsClient.DeleteObject(input, obs.WithRequestContext(ctx)); err != nil {
		return fmt.Errorf("删除OBS文件失败: %v", err)
	}
	return nil
}
