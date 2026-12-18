package file

import "mime/multipart"

// 请求与响应 DTO。
//
// 字段名（json / 表单）是前端契约：md2card/src/api/System/upload.ts 直接依赖，
// 重命名即破坏分片上传、秒传与文件库列表。

// ChunkUpload 分片上传入参（字段与 multipart 表单同名，校验在 service 内完成）。
type ChunkUpload struct {
	FileKey string                // 客户端生成的确定性 key（同时作为临时目录名）
	Index   string                // 分片序号（原样接收，由 service 校验范围）
	Hash    string                // 分片 MD5（可为空表示不校验）
	Chunk   *multipart.FileHeader // 分片本体
}

// MergeRequest 合并分片请求（POST /file/merge）。
type MergeRequest struct {
	FileKey  string `json:"fileKey" binding:"required"`
	FileHash string `json:"fileHash" binding:"required"`
	FileName string `json:"fileName" binding:"required"`
	FileSize int64  `json:"fileSize" binding:"required"`
	MimeType string `json:"mimeType"`
	// OwnerID 上传者（审计留痕）：只能由 handler 从令牌注入，不接受客户端传值。
	OwnerID int64 `json:"-"`
}

// CheckRequest 秒传检测请求（POST /file/check）。
type CheckRequest struct {
	FileHash string `json:"fileHash" binding:"required"`
}

// ChunkResult 分片上传结果。
type ChunkResult struct {
	Index   int   // 分片序号
	Size    int64 // 落盘大小
	Existed bool  // 是否命中幂等（分片已存在且 MD5 一致）
}

// MergeResult 合并结果。
type MergeResult struct {
	File *FileInfo
	// Instant 为 true 表示命中秒传：hash 已入库，只清理临时分片，未真正合并
	Instant bool
}

// CheckResult 秒传检测结果。
type CheckResult struct {
	Exists bool
	File   *FileInfo
}

// ListQuery 文件列表查询入参（分页与排序白名单由 handler 解析）。
type ListQuery struct {
	OwnerID   int
	PageNum   int
	PageSize  int
	Keyword   string
	FileType  string // image / video / audio / file / 其它（不过滤）
	Deleted   string // "0" 文件库 / "1" 回收站（前端显式传值）
	OrderBy   string // 已过白名单的列名
	SortOrder string // ASC / DESC
	// OrderByExplicit 客户端是否显式指定了排序列（回收站默认按删除时间倒序）
	OrderByExplicit bool
}

// ListResult 列表结果。
type ListResult struct {
	Rows  []FileInfo
	Total int64
}
