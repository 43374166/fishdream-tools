// Package gadgetexport provides membership-aware export authorization for
// browser-local tools. Images are never uploaded to this package; only export
// metadata, signed authorization tokens, quota usage and audit logs are stored.
package gadgetexport

const (
	ModuleCutoutGrid = "cutout_grid"

	ModeSingle = "single"
	ModeNine   = "nine"
	ModeCutout = "cutout"

	AuthStatusIssued    = "issued"
	AuthStatusConfirmed = "confirmed"
	AuthStatusExpired   = "expired"
)

// Authorization is the durable record behind a short-lived signed export token.
// The token is bound to the user, export mode, requested size and quota policy.
type Authorization struct {
	ID                  uint    `gorm:"primaryKey;autoIncrement;column:id" json:"id"`
	TokenID             string  `gorm:"size:64;not null;uniqueIndex:uk_gadget_export_token;column:token_id" json:"tokenId"`
	UserID              int     `gorm:"not null;index:idx_gadget_auth_user_status,priority:1;column:user_id" json:"userId"`
	Module              string  `gorm:"size:32;not null;default:'cutout_grid';column:module" json:"module"`
	ExportMode          string  `gorm:"size:16;not null;column:export_mode" json:"mode"`
	TargetWidth         int     `gorm:"not null;column:target_width" json:"targetWidth"`
	TargetHeight        int     `gorm:"not null;column:target_height" json:"targetHeight"`
	GridCount           int     `gorm:"not null;default:9;column:grid_count" json:"gridCount"`
	WantOriginalQuality bool    `gorm:"not null;default:0;column:want_original_quality" json:"wantOriginalQuality"`
	IsPro               bool    `gorm:"not null;default:0;column:is_pro" json:"isPro"`
	MaxLongEdge         int     `gorm:"not null;default:0;column:max_long_edge" json:"maxLongEdge"`
	AllowZip            bool    `gorm:"not null;default:0;column:allow_zip" json:"allowZip"`
	WatermarkEnabled    bool    `gorm:"not null;default:0;column:watermark_enabled" json:"watermarkEnabled"`
	WatermarkText       string  `gorm:"size:128;not null;default:'';column:watermark_text" json:"watermarkText"`
	WatermarkOpacity    float64 `gorm:"not null;default:0;column:watermark_opacity" json:"watermarkOpacity"`
	Status              string  `gorm:"size:16;not null;default:'issued';index:idx_gadget_auth_user_status,priority:2;column:status" json:"status"`
	ExpiresAt           int64   `gorm:"not null;index;column:expires_at" json:"expiresAt"`
	CreatedAt           string  `gorm:"size:32;not null;column:created_at" json:"createdAt"`
	ConfirmedAt         string  `gorm:"size:32;not null;default:'';column:confirmed_at" json:"confirmedAt"`
}

func (Authorization) TableName() string {
	return "gadget_export_authorizations"
}

// DailyUsage is the quota ledger. Confirmed exports increment used_count once.
type DailyUsage struct {
	ID        uint   `gorm:"primaryKey;autoIncrement;column:id" json:"id"`
	UserID    int    `gorm:"not null;uniqueIndex:uk_gadget_export_usage_day,priority:1;column:user_id" json:"userId"`
	UsageDate string `gorm:"size:10;not null;uniqueIndex:uk_gadget_export_usage_day,priority:2;column:usage_date" json:"usageDate"`
	UsedCount int    `gorm:"not null;default:0;column:used_count" json:"usedCount"`
	UpdatedAt string `gorm:"size:32;not null;default:'';column:updated_at" json:"updatedAt"`
}

func (DailyUsage) TableName() string {
	return "gadget_export_daily_usage"
}

// ExportLog stores successful, confirmed export metadata. No image bytes or
// preview data are stored here.
type ExportLog struct {
	ID                  uint    `gorm:"primaryKey;autoIncrement;column:id" json:"id"`
	AuthorizationID     uint    `gorm:"not null;index;column:authorization_id" json:"authorizationId"`
	TokenID             string  `gorm:"size:64;not null;index;column:token_id" json:"tokenId"`
	UserID              int     `gorm:"not null;index;column:user_id" json:"userId"`
	Module              string  `gorm:"size:32;not null;column:module" json:"module"`
	ExportMode          string  `gorm:"size:16;not null;column:export_mode" json:"mode"`
	TargetWidth         int     `gorm:"not null;column:target_width" json:"targetWidth"`
	TargetHeight        int     `gorm:"not null;column:target_height" json:"targetHeight"`
	GridCount           int     `gorm:"not null;column:grid_count" json:"gridCount"`
	WantOriginalQuality bool    `gorm:"not null;column:want_original_quality" json:"wantOriginalQuality"`
	IsPro               bool    `gorm:"not null;column:is_pro" json:"isPro"`
	MaxLongEdge         int     `gorm:"not null;column:max_long_edge" json:"maxLongEdge"`
	AllowZip            bool    `gorm:"not null;column:allow_zip" json:"allowZip"`
	WatermarkEnabled    bool    `gorm:"not null;column:watermark_enabled" json:"watermarkEnabled"`
	WatermarkText       string  `gorm:"size:128;not null;default:'';column:watermark_text" json:"watermarkText"`
	WatermarkOpacity    float64 `gorm:"not null;default:0;column:watermark_opacity" json:"watermarkOpacity"`
	CreatedAt           string  `gorm:"size:32;not null;column:created_at" json:"createdAt"`
}

func (ExportLog) TableName() string {
	return "gadget_export_logs"
}
