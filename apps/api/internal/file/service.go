package file

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"mime"
	"path/filepath"
	"strconv"
	"strings"
	"time"

	"gorm.io/gorm"

	"FishDreamGo/internal/platform/config"
	"FishDreamGo/internal/platform/storage"
	"FishDreamGo/internal/utils"
)

// 领域错误：由 handler 映射为业务码，service 不感知 HTTP。
var (
	// ErrNotFound 文件不存在
	ErrNotFound = errors.New("文件不存在")
	// ErrInvalidID 文件 ID 非法
	ErrInvalidID = errors.New("非法的文件ID")
	// ErrInvalidInput 输入不满足业务规则（fileKey/fileHash/分片/大小等）
	ErrInvalidInput = errors.New("参数不合法")
	// ErrInternal 服务端内部错误（磁盘 / 数据库 / 对象存储），handler 映射为 500
	ErrInternal = errors.New("文件处理失败")
)

// TimeLayout 统一的时间字符串格式（与接口返回、数据库字段一致）。
const TimeLayout = "2006-01-02 15:04:05"

// badRequest 包装为「参数不合法」类错误；handler 会剥离前缀后原样返回给前端。
func badRequest(format string, args ...any) error {
	return fmt.Errorf("%w: %s", ErrInvalidInput, fmt.Sprintf(format, args...))
}

// internal 包装为服务端内部错误；handler 记录日志后返回 500。
func internal(format string, args ...any) error {
	return fmt.Errorf("%w: %s", ErrInternal, fmt.Sprintf(format, args...))
}

// Service 文件领域业务编排：校验 + 分片存取 + 秒传判定 + 合并落盘 + 回收站。
type Service struct {
	repo   *Repository
	fs     *FS
	upload storage.Uploader
	// obsPrefix 对象存储前缀：StorePath 带该前缀说明文件已镜像到 OBS
	obsPrefix string
}

// NewService 创建文件领域服务。
func NewService(repo *Repository, fs *FS, upload storage.Uploader, cfg config.UploadConfig) *Service {
	return &Service{repo: repo, fs: fs, upload: upload, obsPrefix: cfg.OBSPrefix}
}

// NewServiceFromDeps 按依赖装配文件领域服务（路由注册与后台清理共用）。
func NewServiceFromDeps(deps Deps) *Service {
	return NewService(NewRepository(deps.DB), NewFS(deps.Upload), deps.Storage, deps.Upload)
}

// UploadChunk 上传单个分片：校验 fileKey / 索引 / 分片大小与 MD5，原子落盘。
func (s *Service) UploadChunk(_ context.Context, ownerID int, in ChunkUpload) (*ChunkResult, error) {
	if in.Chunk == nil {
		return nil, badRequest("获取分片失败")
	}
	if !ValidFileKey(in.FileKey) {
		return nil, badRequest("非法的 fileKey")
	}
	index, err := strconv.Atoi(strings.TrimSpace(in.Index))
	if err != nil || index < 0 || index >= maxChunkIndex {
		return nil, badRequest("非法的分片索引")
	}
	// 单分片大小硬上限：不加校验的话，配合无 TTL 的临时目录可无限占用磁盘
	if in.Chunk.Size > s.fs.ChunkLimit() {
		return nil, badRequest("分片超过上限（最大 %d KB）", s.fs.ChunkSize()>>10)
	}

	src, err := in.Chunk.Open()
	if err != nil {
		return nil, internal("打开分片失败: %v", err)
	}
	defer func() { _ = src.Close() }()

	written, existed, err := s.fs.SaveChunk(scopedFileKey(ownerID, in.FileKey), index, src, strings.ToLower(strings.TrimSpace(in.Hash)))
	if err != nil {
		return nil, err
	}
	return &ChunkResult{Index: index, Size: written, Existed: existed}, nil
}

// UploadedChunks 查询指定文件已上传的分片索引（断点续传）。
func (s *Service) UploadedChunks(_ context.Context, ownerID int, fileKey string) ([]int, error) {
	if !ValidFileKey(fileKey) {
		return nil, badRequest("非法的 fileKey")
	}
	return s.fs.UploadedChunks(scopedFileKey(ownerID, fileKey)), nil
}

// DeleteChunks 清理临时分片（秒传命中 / 取消上传）。
func (s *Service) DeleteChunks(_ context.Context, ownerID int, fileKey string) error {
	if !ValidFileKey(fileKey) {
		return badRequest("非法的 fileKey")
	}
	if err := s.fs.RemoveChunks(scopedFileKey(ownerID, fileKey)); err != nil {
		return internal("清理临时分片失败: %v", err)
	}
	return nil
}

// Check 秒传检测：根据文件 MD5 判断是否已入库。
//
// 查询失败一律按「不存在」返回，让前端回落到正常上传流程（与原实现一致）。
func (s *Service) Check(ctx context.Context, ownerID int, fileHash string) (*CheckResult, error) {
	hash := strings.ToLower(strings.TrimSpace(fileHash))
	if !ValidFileHash(hash) {
		return nil, badRequest("非法的 fileHash")
	}

	f, err := s.repo.FindByOwnerHash(ctx, hash, int64(ownerID))
	if err != nil {
		if !errors.Is(err, gorm.ErrRecordNotFound) {
			slog.Warn("秒传检测查询失败，按不存在处理", "file_hash", hash, "err", err)
		}
		return &CheckResult{Exists: false, File: nil}, nil
	}
	if f.IsDeleted != 0 {
		// 同一用户重新上传回收站中的相同文件时直接恢复原记录，复用它已保存的内容。
		if _, err := s.repo.Restore(ctx, f.ID); err != nil {
			slog.Warn("恢复回收站文件失败，按不存在处理", "id", f.ID, "err", err)
			return &CheckResult{Exists: false, File: nil}, nil
		}
		f.IsDeleted = 0
		f.DeletedAt = ""
	}
	return &CheckResult{Exists: true, File: f}, nil
}

// Merge 合并分片：校验完整性 → 流式合并并复算全文 MD5 → 原子落盘 → 写库。
//
// 命中秒传（hash 已入库）时只清理临时分片并返回既有记录，不做重复落盘。
func (s *Service) Merge(ctx context.Context, req MergeRequest) (*MergeResult, error) {
	if !ValidFileKey(req.FileKey) {
		return nil, badRequest("非法的 fileKey")
	}
	fileHash := strings.ToLower(strings.TrimSpace(req.FileHash))
	if !ValidFileHash(fileHash) {
		return nil, badRequest("非法的 fileHash")
	}
	if req.FileSize <= 0 {
		return nil, badRequest("非法的文件大小")
	}
	// 单文件大小上限（MAX_UPLOAD_SIZE）：不校验则可被超大文件打满磁盘
	if req.FileSize > s.fs.MaxSize() {
		return nil, badRequest("文件超过上限（最大 %d MB）", s.fs.MaxSize()>>20)
	}
	// 分片数上限，避免异常索引打满磁盘
	expected := s.fs.ExpectedChunks(req.FileSize)
	if expected > maxChunkIndex {
		return nil, badRequest("分片数量超过上限")
	}

	// 秒传兜底：hash 已入库直接返回，同时清理临时分片
	if exist, err := s.repo.FindByOwnerHash(ctx, fileHash, req.OwnerID); err == nil {
		if exist.IsDeleted != 0 {
			if _, err := s.repo.Restore(ctx, exist.ID); err != nil {
				return nil, internal("恢复已有文件失败: %v", err)
			}
			exist.IsDeleted = 0
			exist.DeletedAt = ""
		}
		_ = s.fs.RemoveChunks(scopedFileKey(int(req.OwnerID), req.FileKey))
		return &MergeResult{File: exist, Instant: true}, nil
	} else if !errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, internal("查询文件信息失败: %v", err)
	}

	merged, err := s.fs.Merge(scopedFileKey(int(req.OwnerID), req.FileKey), expected, req.FileSize, fileHash, req.FileName)
	if err != nil {
		return nil, err
	}

	mimeType := strings.TrimSpace(req.MimeType)
	if mimeType == "" {
		mimeType = mime.TypeByExtension(merged.Ext)
	}
	if mimeType == "" {
		mimeType = "application/octet-stream"
	}

	// filepath.Base 剥掉客户端可能携带的目录部分（纵深防御，StorePath 不使用该值）
	fileName := filepath.Base(req.FileName)
	info := &FileInfo{
		FileName:   fileName,
		FileHash:   fileHash,
		FileSize:   merged.Size,
		MimeType:   mimeType,
		Ext:        merged.Ext,
		StorePath:  merged.StorePath,
		URL:        merged.URL,
		CreateTime: time.Now().Format(TimeLayout),
	}
	// 归属留痕：文件库是全站共享的资源库（前端 FilePicker 依赖），
	// 因此不做按用户过滤，但记录上传者便于审计与后续按归属收缩
	info.OwnerID = req.OwnerID

	// 若已配置 OBS，把合并后的文件再上传到 OBS，对外返回 OBS 可访问地址。
	// 使用独立对象前缀（OBS_UPLOAD_PREFIX），与其它业务的对象目录分开。
	//
	// 说明：storage.Uploader 只有「保存 multipart 文件」与「删除对象」两种能力，
	// 没有「本地上传后的文件直传对象存储」入口，而 internal/platform/* 不在本次迁移
	// 的改动范围内，因此这里沿用 utils 的既有能力（与迁移前完全一致）。
	obsKey := merged.StorePath
	if s.obsPrefix != "" {
		obsKey = s.obsPrefix + "/" + merged.StorePath
	}
	if obsURL, err := utils.UploadLocalFileToOBS(merged.LocalPath, obsKey); err == nil {
		info.URL = obsURL
		info.StorePath = obsKey
	}

	// 入库：hash 唯一，重复则刷新元数据
	if err := s.repo.UpsertByHash(ctx, info); err != nil {
		return nil, internal("保存文件信息失败: %v", err)
	}
	return &MergeResult{File: info}, nil
}

// List 文件列表：分页 + 文件名模糊搜索 + 类型过滤；deleted=1 查询回收站。
func (s *Service) List(ctx context.Context, q ListQuery) (*ListResult, error) {
	offset := 0
	if q.PageNum > 1 {
		offset = (q.PageNum - 1) * q.PageSize
		if offset < 0 {
			offset = 0
		}
	}

	deleted := 0
	if q.Deleted == "1" {
		deleted = 1
	}

	// 回收站默认按删除时间倒序，文件库按上传时间倒序
	orderBy, sortOrder := q.OrderBy, q.SortOrder
	if orderBy == "" {
		orderBy = "id"
	}
	if sortOrder == "" {
		sortOrder = "DESC"
	}
	if deleted == 1 && !q.OrderByExplicit {
		orderBy, sortOrder = "deleted_at", "DESC"
	}

	rows, total, err := s.repo.List(ctx, ListFilter{
		OwnerID:   int64(q.OwnerID),
		Deleted:   deleted,
		Keyword:   q.Keyword,
		FileType:  q.FileType,
		OrderBy:   orderBy,
		SortOrder: sortOrder,
		Offset:    offset,
		Limit:     q.PageSize,
	})
	if err != nil {
		return nil, err
	}
	return &ListResult{Rows: rows, Total: total}, nil
}

// SoftDelete 软删除：移入回收站（is_deleted=1 并记录进入时间）。
func (s *Service) SoftDelete(ctx context.Context, ownerID int, id string) error {
	fileID, err := parseID(id)
	if err != nil {
		return err
	}
	f, err := s.findByIDForOwner(ctx, fileID, int64(ownerID))
	if err != nil {
		return err
	}
	affected, err := s.repo.SoftDelete(ctx, f.ID, time.Now().Format(TimeLayout))
	if err != nil {
		return internal("移入回收站失败: %v", err)
	}
	if affected == 0 {
		return ErrNotFound
	}
	return nil
}

// Restore 从回收站恢复文件。
func (s *Service) Restore(ctx context.Context, ownerID int, id string) error {
	fileID, err := parseID(id)
	if err != nil {
		return err
	}
	f, err := s.findByIDForOwner(ctx, fileID, int64(ownerID))
	if err != nil {
		return err
	}
	affected, err := s.repo.Restore(ctx, f.ID)
	if err != nil {
		return internal("恢复文件失败: %v", err)
	}
	if affected == 0 {
		return ErrNotFound
	}
	return nil
}

// DeletePermanent 永久删除：删除 OBS 对象 / 本地文件，并删除数据库记录。
func (s *Service) DeletePermanent(ctx context.Context, ownerID int, id string) error {
	fileID, err := parseID(id)
	if err != nil {
		return err
	}
	f, err := s.findByIDForOwner(ctx, fileID, int64(ownerID))
	if err != nil {
		return err
	}
	return s.deletePhysical(ctx, f)
}

// findByID 按主键取文件，未找到统一转换为 ErrNotFound。
func (s *Service) findByID(ctx context.Context, id uint) (*FileInfo, error) {
	f, err := s.repo.FindByID(ctx, id)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrNotFound
		}
		return nil, err
	}
	return f, nil
}

func (s *Service) findByIDForOwner(ctx context.Context, id uint, ownerID int64) (*FileInfo, error) {
	f, err := s.findByID(ctx, id)
	if err != nil {
		return nil, err
	}
	if f.OwnerID != ownerID {
		return nil, ErrNotFound
	}
	return f, nil
}

// deletePhysical 物理删除：尽力删除 OBS 对象与本地文件，并删除数据库记录。
func (s *Service) deletePhysical(ctx context.Context, f *FileInfo) error {
	// StorePath 带对象前缀说明该文件已镜像到对象存储
	if s.isObsStorePath(f.StorePath) {
		if err := s.upload.Delete(ctx, f.StorePath); err != nil {
			// 对象存储删除失败不阻断数据库清理，但必须留痕
			slog.Warn("删除对象存储文件失败", "id", f.ID, "object", f.StorePath, "err", err)
		}
	}
	// 本地副本（仅当 URL 是 /uploads/ 前缀时存在）
	s.fs.RemoveLocalByURL(f.URL)

	affected, err := s.repo.Delete(ctx, f.ID)
	if err != nil {
		return internal("删除文件记录失败: %v", err)
	}
	if affected == 0 {
		return ErrNotFound
	}
	return nil
}

// isObsStorePath 判断 StorePath 是否为对象存储对象 Key（带配置的对象前缀）。
func (s *Service) isObsStorePath(storePath string) bool {
	return s.obsPrefix != "" && strings.HasPrefix(storePath, s.obsPrefix+"/")
}

// parseID 解析路径参数中的文件 ID。
func parseID(raw string) (uint, error) {
	id, err := strconv.Atoi(strings.TrimSpace(raw))
	if err != nil || id <= 0 {
		return 0, ErrInvalidID
	}
	return uint(id), nil
}

func scopedFileKey(ownerID int, fileKey string) string {
	return strconv.Itoa(ownerID) + "-" + fileKey
}
