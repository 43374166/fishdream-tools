// Package file 实现文件库领域：分片上传、断点续传、秒传、合并落盘、回收站与后台清理。
//
// 分层约定（与 internal/order 保持一致）：
//
//	handler    —— 只做参数解析与响应封装，不出现 SQL / os
//	service    —— 业务规则与流程编排，不依赖 gin
//	repository —— 全部 SQL，返回领域对象
//	fs         —— 文件系统细节（临时分片、原子落盘、哈希计算）
//	cleanup    —— 后台 GC：接受 context、可停止、带 recover
package file

// FileInfo 文件元数据（原 models.FileInfo，随领域迁移至此）。
//
// gorm 与 json 标签保持与历史完全一致：表结构（file_info）与接口返回字段
// 都是前端契约（FilePicker / 文件库依赖 fileName、url、fileSize 等字段名）。
type FileInfo struct {
	ID         uint   `gorm:"primaryKey;type:int;column:id" json:"id"`
	FileName   string `gorm:"type:varchar(255);not null;column:file_name" json:"fileName"`                                          // 原始文件名
	FileHash   string `gorm:"type:varchar(64);not null;uniqueIndex:uk_file_owner_hash,priority:2;column:file_hash" json:"fileHash"` // 文件 MD5
	FileSize   int64  `gorm:"type:bigint;not null;column:file_size" json:"fileSize"`
	MimeType   string `gorm:"type:varchar(128);default:'';column:mime_type" json:"mimeType"`
	Ext        string `gorm:"type:varchar(20);default:'';column:ext" json:"ext"`
	StorePath  string `gorm:"type:varchar(255);not null;column:store_path" json:"storePath"` // 相对存储路径 / OBS 对象 Key
	URL        string `gorm:"type:varchar(500);not null;column:url" json:"url"`
	OwnerID    int64  `gorm:"type:bigint;default:0;index;uniqueIndex:uk_file_owner_hash,priority:1;column:owner_id" json:"ownerId"` // 上传者；文件按用户隔离
	IsDeleted  int    `gorm:"type:tinyint;default:0;column:is_deleted" json:"isDeleted"`                                            // 0 正常 1 回收站
	DeletedAt  string `gorm:"type:varchar(32);default:'';column:deleted_at" json:"deletedAt"`                                       // 进入回收站时间
	CreateTime string `gorm:"type:varchar(255);column:create_time" json:"createTime"`
}

// TableName 指定表名。
func (FileInfo) TableName() string {
	return "file_info"
}
