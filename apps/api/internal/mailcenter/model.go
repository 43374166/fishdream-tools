package mailcenter

const (
	SecuritySSL      = "ssl"
	SecuritySTARTTLS = "starttls"
	SecurityNone     = "none"
)

// Settings 后台 SMTP 配置，固定使用 id=1 单行记录。
type Settings struct {
	ID             uint   `gorm:"primaryKey;column:id" json:"id"`
	Enabled        bool   `gorm:"column:enabled;not null;default:false" json:"enabled"`
	Host           string `gorm:"size:255;column:host" json:"host"`
	Port           int    `gorm:"column:port;default:587" json:"port"`
	Security       string `gorm:"size:24;column:security;default:'starttls'" json:"security"`
	Username       string `gorm:"size:255;column:username" json:"username"`
	PasswordCipher string `gorm:"type:text;column:password_cipher" json:"-"`
	From           string `gorm:"size:255;column:from_address" json:"from"`
	FromName       string `gorm:"size:100;column:from_name" json:"fromName"`
	UpdatedAt      string `gorm:"size:32;column:updated_at" json:"updatedAt"`
	UpdatedBy      string `gorm:"size:100;column:updated_by" json:"updatedBy"`
}

func (Settings) TableName() string { return "mail_settings" }

type RuntimeSettings struct {
	Enabled      bool
	Host         string
	Port         int
	Security     string
	Username     string
	Password     string
	From         string
	FromName     string
	Source       string
	PasswordFrom string
	UpdatedAt    string
	UpdatedBy    string
}

func (r RuntimeSettings) Configured() bool {
	if !r.Enabled || r.Host == "" || r.Port < 1 || r.Port > 65535 || r.From == "" {
		return false
	}
	if r.Username != "" && r.Password == "" {
		return false
	}
	return true
}

type SettingsView struct {
	Enabled            bool   `json:"enabled"`
	Configured         bool   `json:"configured"`
	Host               string `json:"host"`
	Port               int    `json:"port"`
	Security           string `json:"security"`
	Username           string `json:"username"`
	PasswordConfigured bool   `json:"passwordConfigured"`
	PasswordSource     string `json:"passwordSource"`
	From               string `json:"from"`
	FromName           string `json:"fromName"`
	Source             string `json:"source"`
	UpdatedAt          string `json:"updatedAt"`
	UpdatedBy          string `json:"updatedBy"`
}

type UpdateSettingsRequest struct {
	Enabled       bool   `json:"enabled"`
	Host          string `json:"host"`
	Port          int    `json:"port"`
	Security      string `json:"security"`
	Username      string `json:"username"`
	Password      string `json:"password"`
	ClearPassword bool   `json:"clearPassword"`
	From          string `json:"from"`
	FromName      string `json:"fromName"`
}

type TestRequest struct {
	To string `json:"to" binding:"required"`
}

type TestResult struct {
	To        string `json:"to"`
	LatencyMs int64  `json:"latencyMs"`
	Host      string `json:"host"`
	From      string `json:"from"`
}

type AudienceCounts struct {
	All    int `json:"all"`
	Normal int `json:"normal"`
	VIP    int `json:"vip"`
}

type BroadcastRequest struct {
	Audience string `json:"audience" binding:"required"`
	Subject  string `json:"subject" binding:"required"`
	Content  string `json:"content" binding:"required"`
}

type BroadcastFailure struct {
	UserID   int64  `json:"userId"`
	Username string `json:"username"`
	Email    string `json:"email"`
	Error    string `json:"error"`
}

type BroadcastResult struct {
	Audience string             `json:"audience"`
	Total    int                `json:"total"`
	Sent     int                `json:"sent"`
	Failed   int                `json:"failed"`
	Failures []BroadcastFailure `json:"failures"`
}
