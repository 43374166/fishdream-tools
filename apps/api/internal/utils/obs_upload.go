package utils

import (
	"context"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"

	obs "github.com/huaweicloud/huaweicloud-sdk-go-obs/obs"

	"FishDreamGo/internal/platform/config"
)

// OBS 客户端与配置。
//
// 审计发现的性能问题：原实现每次上传/删除都 obs.New(...) 建一个新客户端
// （各自持有 transport 与连接池），回收站清理循环里就是 N 次建连；
// 且不配置任何超时，SDK 默认 socket 60s、finalTimeout 600s，单次请求最坏可挂 10 分钟。
// 现在改为进程级单例，并显式设置超时/重试/连接数。

var (
	obsOnce   sync.Once
	obsClient *obs.ObsClient
	obsCfg    config.OBSConfig
	obsErr    error
)

// InitOBS 用配置初始化 OBS 单例（启动时调用一次；未配置凭据时为空操作）。
func InitOBS(cfg config.OBSConfig) error {
	obsOnce.Do(func() {
		obsCfg = cfg
		if !cfg.Enabled() {
			slog.Info("未配置 OBS 凭据，将仅使用本地存储")
			return
		}
		client, err := obs.New(cfg.AccessKeyID, cfg.SecretKey, cfg.Endpoint,
			obs.WithSignature(obs.SignatureV4),
			obs.WithConnectTimeout(int(cfg.ConnectTimeout.Seconds())),
			obs.WithSocketTimeout(int(cfg.SocketTimeout.Seconds())),
			obs.WithHeaderTimeout(15),
			obs.WithIdleConnTimeout(30),
			obs.WithMaxRetryCount(cfg.MaxRetry),
			obs.WithMaxConnections(100),
		)
		if err != nil {
			obsErr = fmt.Errorf("OBS 客户端初始化失败: %w", err)
			slog.Error("OBS 客户端初始化失败，文件将回落到本地存储", "err", err)
			return
		}
		obsClient = client
		slog.Info("OBS 客户端已初始化", "endpoint", cfg.Endpoint, "bucket", cfg.BucketName, "signature", "V4")
	})
	return obsErr
}

// CloseOBS 关闭 OBS 客户端（优雅停机时调用）。
func CloseOBS() {
	if obsClient != nil {
		obsClient.Close() // SDK 的 Close 无返回值
		obsClient = nil
	}
}

// OBSEnabled 是否已具备可用的 OBS 客户端。
func OBSEnabled() bool { return obsClient != nil }

// UploadLocalFileToOBS 将本地文件上传到 OBS, 返回可访问 URL。
// objectKey 为空时自动生成(images/日期/时间戳.扩展名)。
func UploadLocalFileToOBS(localPath, objectKey string) (string, error) {
	if obsClient == nil {
		return "", errors.New("OBS 未配置")
	}
	if objectKey == "" {
		objectKey = fmt.Sprintf("images/%s/%d%s", time.Now().Format("20060102"), time.Now().UnixNano(), strings.ToLower(filepath.Ext(localPath)))
	}

	f, err := os.Open(localPath)
	if err != nil {
		return "", fmt.Errorf("打开文件失败: %w", err)
	}
	defer func() { _ = f.Close() }()

	input := &obs.PutObjectInput{}
	input.Bucket = obsCfg.BucketName
	input.Key = objectKey
	input.Body = f
	// 显式带上超时上下文，客户端断开后可及时取消
	ctx, cancel := context.WithTimeout(context.Background(), obsTimeout())
	defer cancel()
	if _, err := obsClient.PutObject(input, obs.WithRequestContext(ctx)); err != nil {
		return "", fmt.Errorf("上传OBS失败: %w", err)
	}

	return strings.TrimRight(obsCfg.BucketURL, "/") + "/" + objectKey, nil
}

// PutObjectToOBS 以流式方式上传任意 Reader 到 OBS（供 storage 抽象层统一调用）。
func PutObjectToOBS(objectKey string, body io.Reader, contentType string) error {
	if obsClient == nil {
		return errors.New("OBS 未配置")
	}
	if contentType == "" {
		contentType = "application/octet-stream"
	}
	ctx, cancel := context.WithTimeout(context.Background(), obsTimeout())
	defer cancel()

	input := &obs.PutObjectInput{}
	input.Bucket = obsCfg.BucketName
	input.Key = objectKey
	input.Body = body
	// 服务端决定 Content-Type 并强制附件下载，避免公网桶内被当作 HTML 执行
	input.ContentType = contentType
	input.ContentDisposition = "attachment"
	if _, err := obsClient.PutObject(input, obs.WithRequestContext(ctx)); err != nil {
		return fmt.Errorf("上传OBS失败: %w", err)
	}
	return nil
}

// DeleteObjectFromOBS 从 OBS 删除指定对象。
func DeleteObjectFromOBS(objectKey string) error {
	if obsClient == nil {
		return errors.New("OBS 未配置")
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
		return fmt.Errorf("删除OBS对象失败: %w", err)
	}
	return nil
}

// BuildOBSObjectURL 拼接对象公网地址（统一处理斜杠与编码）。
func BuildOBSObjectURL(objectKey string) string {
	base := strings.TrimRight(obsCfg.BucketURL, "/")
	if base == "" {
		return objectKey
	}
	u, err := url.JoinPath(base, objectKey)
	if err != nil {
		return base + "/" + objectKey
	}
	return u
}

func obsTimeout() time.Duration {
	t := obsCfg.SocketTimeout
	if t <= 0 {
		t = 60 * time.Second
	}
	return t
}
