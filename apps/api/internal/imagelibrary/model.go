// Package imagelibrary provides a per-user image library for browser tools such
// as Markdown to Image. Uploaded images are stored through the shared storage
// abstraction (OBS with automatic local fallback) and listed only for their owner.
package imagelibrary

const (
	MaxImageBytes     = 8 << 20
	MaxImageDimension = 12000
	MaxImagePixels    = 40_000_000
	MaxLibraryItems   = 200
	timeLayout        = "2006-01-02 15:04:05"
)

type Asset struct {
	ID        uint   `gorm:"primaryKey;autoIncrement;column:id" json:"-"`
	ImageID   string `gorm:"size:64;not null;uniqueIndex:uk_image_library_image_id;column:image_id" json:"imageId"`
	UserID    int    `gorm:"not null;index:idx_image_library_user_created,priority:1;column:user_id" json:"-"`
	FileName  string `gorm:"size:200;not null;column:file_name" json:"fileName"`
	URL       string `gorm:"size:512;not null;column:url" json:"url"`
	ObjectKey string `gorm:"size:255;not null;column:object_key" json:"-"`
	MimeType  string `gorm:"size:80;not null;column:mime_type" json:"mimeType"`
	FileSize  int64  `gorm:"not null;column:file_size" json:"fileSize"`
	Width     int    `gorm:"not null;default:0;column:width" json:"width"`
	Height    int    `gorm:"not null;default:0;column:height" json:"height"`
	CreatedAt string `gorm:"size:32;not null;index:idx_image_library_user_created,priority:2;column:created_at" json:"createdAt"`
}

func (Asset) TableName() string {
	return "image_library_assets"
}
