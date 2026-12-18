// Package wechatarticle implements the Official Account AI layout module:
// structured article generation, WeChat material upload proxy, user asset
// storage and server-side HTML sanitizing. WeChat credentials and AI keys
// never leave the backend.
package wechatarticle

const (
	AssetStatusUploaded = "uploaded"
	AssetStatusMock     = "mock"

	ReuseModuleAI = "wechat_article_ai"

	MaxAssetUploadBytes = 8 << 20
	MaxAssetDimension   = 12000
	MaxAssetPixels      = 40_000_000
	MaxHTMLBytes        = 4 << 20

	timeLayout = "2006-01-02 15:04:05"
)

// Asset stores reusable WeChat image metadata per user. Binary image data is
// sent to the WeChat material API (or discarded in mock mode) and is not kept
// in the application database.
type Asset struct {
	ID        uint   `gorm:"primaryKey;autoIncrement;column:id" json:"id"`
	AssetID   string `gorm:"size:64;not null;uniqueIndex:uk_wechat_asset_id;column:asset_id" json:"assetId"`
	UserID    int    `gorm:"not null;index:idx_wechat_asset_user_created,priority:1;column:user_id" json:"userId"`
	Filename  string `gorm:"size:180;not null;column:filename" json:"filename"`
	WxURL     string `gorm:"size:512;not null;column:wx_url" json:"wxUrl"`
	Width     int    `gorm:"not null;default:0;column:width" json:"width"`
	Height    int    `gorm:"not null;default:0;column:height" json:"height"`
	Status    string `gorm:"size:16;not null;column:status" json:"status"`
	CreatedAt string `gorm:"size:32;not null;index:idx_wechat_asset_user_created,priority:2;column:created_at" json:"createdAt"`
}

func (Asset) TableName() string {
	return "wechat_article_assets"
}

// Draft stores the user's editable rich-text article and AI input fields.
// Image binaries remain in WeChat material storage; draft HTML references
// assets by data-asset-id and is hydrated on the client after reload.
type Draft struct {
	ID          uint   `gorm:"primaryKey;autoIncrement;column:id" json:"id"`
	DraftID     string `gorm:"size:64;not null;uniqueIndex:uk_wechat_draft_id;column:draft_id" json:"draftId"`
	UserID      int    `gorm:"not null;index:idx_wechat_draft_user_updated,priority:1;column:user_id" json:"userId"`
	Title       string `gorm:"size:160;not null;column:title" json:"title"`
	HTML        string `gorm:"type:longtext;not null;column:html" json:"html"`
	Theme       string `gorm:"size:32;not null;column:theme" json:"theme"`
	ThemeConfig string `gorm:"size:512;not null;default:'';column:theme_config" json:"themeConfig"`
	Topic       string `gorm:"size:255;not null;column:topic" json:"topic"`
	Outline     string `gorm:"type:text;not null;column:outline" json:"outline"`
	Tone        string `gorm:"size:32;not null;column:tone" json:"tone"`
	WordCount   int    `gorm:"not null;default:0;column:word_count" json:"wordCount"`
	CreatedAt   string `gorm:"size:32;not null;column:created_at" json:"createdAt"`
	UpdatedAt   string `gorm:"size:32;not null;index:idx_wechat_draft_user_updated,priority:2;column:updated_at" json:"updatedAt"`
}

func (Draft) TableName() string {
	return "wechat_article_drafts"
}

// Generation stores every successful AI article generation, including
// structured blocks so it can be rendered again with the current assets.
type Generation struct {
	ID           uint   `gorm:"primaryKey;autoIncrement;column:id" json:"id"`
	GenerationID string `gorm:"size:64;not null;uniqueIndex:uk_wechat_generation_id;column:generation_id" json:"generationId"`
	UserID       int    `gorm:"not null;index:idx_wechat_generation_user_created,priority:1;column:user_id" json:"userId"`
	Title        string `gorm:"size:160;not null;column:title" json:"title"`
	Topic        string `gorm:"size:255;not null;column:topic" json:"topic"`
	Outline      string `gorm:"type:text;not null;column:outline" json:"outline"`
	Tone         string `gorm:"size:32;not null;column:tone" json:"tone"`
	Theme        string `gorm:"size:32;not null;column:theme" json:"theme"`
	BlocksJSON   string `gorm:"type:longtext;not null;column:blocks_json" json:"blocksJson"`
	Model        string `gorm:"size:100;not null;column:model" json:"model"`
	Mock         bool   `gorm:"not null;default:false;column:mock" json:"mock"`
	Cached       bool   `gorm:"not null;default:false;column:cached" json:"cached"`
	WordCount    int    `gorm:"not null;default:0;column:word_count" json:"wordCount"`
	CreatedAt    string `gorm:"size:32;not null;index:idx_wechat_generation_user_created,priority:2;column:created_at" json:"createdAt"`
}

func (Generation) TableName() string {
	return "wechat_article_generations"
}
