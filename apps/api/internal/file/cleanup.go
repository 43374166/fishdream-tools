package file

import (
	"context"
	"log/slog"
	"time"

	"FishDreamGo/internal/platform/config"
)

// 后台清理：回收站过期文件 + 孤儿临时分片。
//
// 与旧实现（controllers.StartRecycleAutoDelete）的差异：
//   - 配置从 config 读取，不再各自 os.Getenv；
//   - 支持 context 取消，可随服务优雅停机退出；
//   - 带 recover，单次清理 panic 不会终止整个进程；
//   - 清理分批执行，并在批次之间检查 context；
//   - 保留「孤儿临时分片」回收（旧实现的临时目录只增不减）。

// 清理参数缺省值。
const (
	defaultRecycleDays  = 7
	recycleBatchSize    = 200
	cleanupIntervalHour = time.Hour
)

// StartCleanup 启动回收站与临时分片的定时清理协程（由 cmd/server 在启动时调用）。
func StartCleanup(ctx context.Context, deps Deps) {
	svc := NewServiceFromDeps(deps)
	cfg := deps.Upload

	go func() {
		defer func() {
			if r := recover(); r != nil {
				slog.Error("文件清理协程 panic", "recover", r)
			}
		}()

		interval := cfg.RecycleInterval
		if interval <= 0 {
			interval = cleanupIntervalHour
		}
		tick := time.NewTicker(interval)
		defer tick.Stop()

		svc.cleanupSafely(ctx, cfg)
		for {
			select {
			case <-ctx.Done():
				slog.Info("文件清理协程已退出")
				return
			case <-tick.C:
				svc.cleanupSafely(ctx, cfg)
			}
		}
	}()
}

// cleanupSafely 执行一轮清理并吞掉 panic：单轮失败不影响后续轮次与整个进程。
func (s *Service) cleanupSafely(ctx context.Context, cfg config.UploadConfig) {
	defer func() {
		if r := recover(); r != nil {
			slog.Error("文件清理任务 panic", "recover", r)
		}
	}()
	s.CleanupOnce(ctx, cfg)
}

// CleanupOnce 执行一轮清理：回收站过期文件 + 孤儿临时分片。
func (s *Service) CleanupOnce(ctx context.Context, cfg config.UploadConfig) {
	s.CleanRecycle(ctx, cfg.RecycleDays)
	if removed := s.fs.CleanOrphanChunks(ctx, cfg.TmpChunkTTL); removed > 0 {
		slog.Info("已清理超期未完成的上传分片", "count", removed, "ttl", cfg.TmpChunkTTL)
	}
}

// CleanRecycle 物理删除超过保留期的回收站文件（分批，避免一次性载入全部记录）。
func (s *Service) CleanRecycle(ctx context.Context, retentionDays int) {
	if retentionDays <= 0 {
		retentionDays = defaultRecycleDays
	}
	cutoff := time.Now().AddDate(0, 0, -retentionDays).Format(TimeLayout)

	for {
		if ctx.Err() != nil {
			return
		}
		files, err := s.repo.ListRecycleExpired(ctx, cutoff, recycleBatchSize)
		if err != nil {
			slog.Warn("回收站清理查询失败", "err", err)
			return
		}
		if len(files) == 0 {
			return
		}

		deleted := 0
		for i := range files {
			if ctx.Err() != nil {
				return
			}
			if err := s.deletePhysical(ctx, &files[i]); err == nil {
				deleted++
			} else {
				slog.Warn("回收站文件物理删除失败", "id", files[i].ID, "err", err)
			}
		}
		// 一整批都没能删除（例如数据库不可写）时必须退出，否则会空转
		if deleted == 0 {
			slog.Warn("回收站清理未能删除任何记录，本轮终止", "batch", len(files))
			return
		}
		if len(files) < recycleBatchSize {
			return
		}
	}
}
