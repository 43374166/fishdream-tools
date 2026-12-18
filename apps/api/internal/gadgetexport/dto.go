package gadgetexport

type AuthorizeRequest struct {
	Mode                string `json:"mode" binding:"required"`
	TargetWidth         int    `json:"targetWidth" binding:"required"`
	TargetHeight        int    `json:"targetHeight" binding:"required"`
	GridCount           int    `json:"gridCount"`
	WantOriginalQuality bool   `json:"wantOriginalQuality"`
}

type WatermarkConfig struct {
	Enabled bool    `json:"enabled"`
	Text    string  `json:"text"`
	Opacity float64 `json:"opacity"`
}

type AuthorizeResponse struct {
	Allowed         bool            `json:"allowed"`
	Token           string          `json:"token,omitempty"`
	ExpiresAt       int64           `json:"expiresAt,omitempty"`
	MaxLongEdge     int             `json:"maxLongEdge"`
	Watermark       WatermarkConfig `json:"watermark"`
	AllowZip        bool            `json:"allowZip"`
	QuotaRemaining  int             `json:"quotaRemaining"`
	Code            string          `json:"code,omitempty"`
	Message         string          `json:"message,omitempty"`
	UpgradeRequired bool            `json:"upgradeRequired,omitempty"`
}

type ConfirmRequest struct {
	Token string `json:"token" binding:"required"`
}

type ConfirmResponse struct {
	Confirmed      bool   `json:"confirmed"`
	QuotaRemaining int    `json:"quotaRemaining"`
	ExportedAt     string `json:"exportedAt"`
}

type MemberInfo struct {
	IsPro          bool   `json:"isPro"`
	PlanName       string `json:"planName"`
	Status         string `json:"status"`
	DailyQuota     int    `json:"dailyQuota"`
	UsedToday      int    `json:"usedToday"`
	QuotaRemaining int    `json:"quotaRemaining"`
}

type ExportPolicyInfo struct {
	DailyQuota  int             `json:"dailyQuota"`
	MaxLongEdge int             `json:"maxLongEdge"`
	Watermark   WatermarkConfig `json:"watermark"`
	AllowZip    bool            `json:"allowZip"`
}

type MeResponse struct {
	Member       MemberInfo       `json:"member"`
	MaxLongEdge  int              `json:"maxLongEdge"`
	Watermark    WatermarkConfig  `json:"watermark"`
	AllowZip     bool             `json:"allowZip"`
	FreePolicy   ExportPolicyInfo `json:"freePolicy"`
	MemberPolicy ExportPolicyInfo `json:"memberPolicy"`
}
