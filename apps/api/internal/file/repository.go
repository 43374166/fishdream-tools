package file

import (
	"context"
	"errors"
	"strings"

	"gorm.io/gorm"
)

// ListFilter 文件列表查询条件。
type ListFilter struct {
	OwnerID   int64
	Deleted   int    // 0 文件库 / 1 回收站
	Keyword   string // 文件名模糊搜索（已由调用方去空白）
	FileType  string // image / video / audio / file / 其它（不过滤）
	OrderBy   string // 已过白名单的列名
	SortOrder string // ASC / DESC
	Offset    int
	Limit     int
}

// Repository 文件元数据访问层：全部 SQL 集中于此，便于替换与测试。
type Repository struct {
	db *gorm.DB
}

// NewRepository 创建文件仓储。
func NewRepository(db *gorm.DB) *Repository { return &Repository{db: db} }

// FindByOwnerHash scopes instant-upload detection to a single user.
func (r *Repository) FindByOwnerHash(ctx context.Context, fileHash string, ownerID int64) (*FileInfo, error) {
	var f FileInfo
	if err := r.db.WithContext(ctx).
		Where("file_hash = ? AND owner_id = ?", fileHash, ownerID).
		First(&f).Error; err != nil {
		return nil, err
	}
	return &f, nil
}

// FindByID 按主键查询文件（含回收站中的记录）。
func (r *Repository) FindByID(ctx context.Context, id uint) (*FileInfo, error) {
	var f FileInfo
	if err := r.db.WithContext(ctx).First(&f, id).Error; err != nil {
		return nil, err
	}
	return &f, nil
}

// FindByHash 按文件 MD5 查询文件（秒传判定的唯一依据；file_hash 上有唯一索引）。
func (r *Repository) FindByHash(ctx context.Context, fileHash string) (*FileInfo, error) {
	var f FileInfo
	if err := r.db.WithContext(ctx).Where("file_hash = ?", fileHash).First(&f).Error; err != nil {
		return nil, err
	}
	return &f, nil
}

// Create 新增文件记录（file_hash 唯一，重复插入会被数据库拒绝）。
func (r *Repository) Create(ctx context.Context, f *FileInfo) error {
	return r.db.WithContext(ctx).Create(f).Error
}

// UpdateMeta 按主键刷新文件元数据（合并落盘后刷新路径与大小）。
func (r *Repository) UpdateMeta(ctx context.Context, id uint, meta map[string]any) error {
	return r.db.WithContext(ctx).Model(&FileInfo{}).Where("id = ?", id).Updates(meta).Error
}

// UpsertByHash 按 file_hash 更新或创建：hash 唯一，重复上传只刷新元数据。
//
// 这里刻意重新查询而不是复用调用方刚查到的结果：两次查询之间可能有并发上传
// 插入了同一 hash 的记录，直接 Create 会撞唯一索引。
func (r *Repository) UpsertByHash(ctx context.Context, f *FileInfo) error {
	exist, err := r.FindByOwnerHash(ctx, f.FileHash, f.OwnerID)
	switch {
	case err == nil:
		f.ID = exist.ID
		return r.UpdateMeta(ctx, exist.ID, map[string]any{
			"file_name":  f.FileName,
			"file_size":  f.FileSize,
			"mime_type":  f.MimeType,
			"ext":        f.Ext,
			"store_path": f.StorePath,
			"url":        f.URL,
		})
	case errors.Is(err, gorm.ErrRecordNotFound):
		return r.Create(ctx, f)
	default:
		return err
	}
}

// SoftDelete 移入回收站：is_deleted=1 并记录进入时间，返回受影响行数。
func (r *Repository) SoftDelete(ctx context.Context, id uint, deletedAt string) (int64, error) {
	res := r.db.WithContext(ctx).Model(&FileInfo{}).Where("id = ?", id).
		Updates(map[string]any{"is_deleted": 1, "deleted_at": deletedAt})
	return res.RowsAffected, res.Error
}

// Restore 从回收站恢复：is_deleted=0 并清空删除时间，返回受影响行数。
func (r *Repository) Restore(ctx context.Context, id uint) (int64, error) {
	res := r.db.WithContext(ctx).Model(&FileInfo{}).Where("id = ?", id).
		Updates(map[string]any{"is_deleted": 0, "deleted_at": ""})
	return res.RowsAffected, res.Error
}

// Delete 物理删除数据库记录（磁盘/OBS 对象的删除由 service 负责）。
func (r *Repository) Delete(ctx context.Context, id uint) (int64, error) {
	res := r.db.WithContext(ctx).Where("id = ?", id).Delete(&FileInfo{})
	return res.RowsAffected, res.Error
}

// List 按条件分页查询文件，返回列表与总数。
func (r *Repository) List(ctx context.Context, f ListFilter) ([]FileInfo, int64, error) {
	db := r.db.WithContext(ctx).Model(&FileInfo{}).Where("is_deleted = ?", f.Deleted)
	if f.OwnerID > 0 {
		db = db.Where("owner_id = ?", f.OwnerID)
	}
	if f.Keyword != "" {
		// 转义 LIKE 通配符，避免用户输入 % 时退化为全表扫描
		db = db.Where("file_name LIKE ?", "%"+escapeLike(f.Keyword)+"%")
	}
	switch f.FileType {
	case "image":
		db = db.Where("mime_type LIKE ?", "image/%")
	case "video":
		db = db.Where("mime_type LIKE ?", "video/%")
	case "audio":
		db = db.Where("mime_type LIKE ?", "audio/%")
	case "file":
		db = db.Where("mime_type NOT LIKE ? AND mime_type NOT LIKE ? AND mime_type NOT LIKE ?", "image/%", "video/%", "audio/%")
	}

	var total int64
	if err := db.Count(&total).Error; err != nil {
		return nil, 0, err
	}

	rows := make([]FileInfo, 0, f.Limit)
	orderBy := f.OrderBy
	if orderBy == "" {
		orderBy = "id"
	}
	sortOrder := f.SortOrder
	if sortOrder == "" {
		sortOrder = "DESC"
	}
	if err := db.Order(orderBy + " " + sortOrder).
		Offset(f.Offset).Limit(f.Limit).Find(&rows).Error; err != nil {
		return nil, 0, err
	}
	return rows, total, nil
}

// ListRecycleExpired 查询超过保留期的回收站文件（分批，避免一次性载入全部记录）。
func (r *Repository) ListRecycleExpired(ctx context.Context, cutoff string, limit int) ([]FileInfo, error) {
	files := make([]FileInfo, 0, limit)
	if err := r.db.WithContext(ctx).
		Where("is_deleted = ? AND deleted_at <> '' AND deleted_at <= ?", 1, cutoff).
		Limit(limit).Find(&files).Error; err != nil {
		return nil, err
	}
	return files, nil
}

// escapeLike 转义 LIKE 通配符。
func escapeLike(s string) string {
	s = strings.ReplaceAll(s, "\\", "\\\\")
	s = strings.ReplaceAll(s, "%", "\\%")
	s = strings.ReplaceAll(s, "_", "\\_")
	return s
}
