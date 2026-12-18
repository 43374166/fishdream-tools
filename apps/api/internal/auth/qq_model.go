package auth

const QQProvider = "qq"

const (
	qqSettingsRowID = 1
	qqTimeLayout    = "2006-01-02 15:04:05"

	qqStateModeLogin = "login"
	qqStateModeBind  = "bind"
)

const (
	qqQRStatusPending    = "pending"
	qqQRStatusAuthorized = "authorized"
	qqQRStatusConfirmed  = "confirmed"
	qqQRStatusConsumed   = "consumed"
	qqQRStatusExpired    = "expired"
	qqQRStatusCancelled  = "cancelled"
	qqQRStatusFailed     = "failed"
)

// QQSettings stores database-managed QQ Connect OAuth configuration.
// AppKey is encrypted at rest and never returned by admin APIs.
type QQSettings struct {
	ID              uint   `gorm:"primaryKey;column:id" json:"-"`
	Enabled         bool   `gorm:"not null;default:0;column:enabled" json:"enabled"`
	AppID           string `gorm:"size:128;not null;default:'';column:app_id" json:"appId"`
	AppKeyCipher    string `gorm:"type:text;column:app_key_cipher" json:"-"`
	RedirectURI     string `gorm:"size:512;not null;default:'';column:redirect_uri" json:"redirectUri"`
	FrontendBaseURL string `gorm:"size:512;not null;default:'';column:frontend_base_url" json:"frontendBaseUrl"`
	Scope           string `gorm:"size:128;not null;default:'get_user_info';column:scope" json:"scope"`
	UpdatedAt       string `gorm:"size:32;column:updated_at" json:"updatedAt"`
	UpdatedBy       string `gorm:"size:100;column:updated_by" json:"updatedBy"`
}

func (QQSettings) TableName() string {
	return "auth_qq_settings"
}

type OAuthState struct {
	ID           uint64 `gorm:"primaryKey;autoIncrement;column:id"`
	StateHash    string `gorm:"size:64;not null;uniqueIndex:uk_oauth_state_hash;column:state_hash"`
	Provider     string `gorm:"size:16;not null;column:provider"`
	Mode         string `gorm:"size:16;not null;default:'login';column:mode"`
	UserID       int64  `gorm:"not null;default:0;column:user_id"`
	RedirectPath string `gorm:"size:512;not null;default:'/';column:redirect_path"`
	ExpiresAt    int64  `gorm:"not null;index;column:expires_at"`
	ConsumedAt   int64  `gorm:"not null;default:0;column:consumed_at"`
	CreatedAt    int64  `gorm:"not null;column:created_at"`
}

func (OAuthState) TableName() string {
	return "auth_oauth_states"
}

// QQQRSession binds a PC-side polling secret to one QQ OAuth state.
// The OAuth callback marks the session authorized; the PC then exchanges that
// state once for tokens without the mobile browser being logged in.
type QQQRSession struct {
	ID             string `gorm:"size:64;primaryKey;column:id"`
	PollSecretHash string `gorm:"size:64;not null;column:poll_secret_hash"`
	StateHash      string `gorm:"size:64;not null;uniqueIndex:uk_qq_qr_state_hash;column:state_hash"`
	RedirectPath   string `gorm:"size:512;not null;default:'/';column:redirect_path"`
	Status         string `gorm:"size:24;not null;index;column:status"`
	UserID         int64  `gorm:"not null;default:0;column:user_id"`
	ErrorCode      string `gorm:"size:32;not null;default:'';column:error_code"`
	ExpiresAt      int64  `gorm:"not null;index;column:expires_at"`
	AuthorizedAt   int64  `gorm:"not null;default:0;column:authorized_at"`
	ConsumedAt     int64  `gorm:"not null;default:0;column:consumed_at"`
	CreatedAt      int64  `gorm:"not null;column:created_at"`
}

func (QQQRSession) TableName() string {
	return "auth_qq_qr_sessions"
}

type OAuthTicket struct {
	ID           uint64 `gorm:"primaryKey;autoIncrement;column:id"`
	TicketHash   string `gorm:"size:64;not null;uniqueIndex:uk_oauth_ticket_hash;column:ticket_hash"`
	Provider     string `gorm:"size:16;not null;column:provider"`
	UserID       int64  `gorm:"not null;index;column:user_id"`
	RedirectPath string `gorm:"size:512;not null;default:'/';column:redirect_path"`
	ExpiresAt    int64  `gorm:"not null;index;column:expires_at"`
	ConsumedAt   int64  `gorm:"not null;default:0;column:consumed_at"`
	CreatedAt    int64  `gorm:"not null;column:created_at"`
}

func (OAuthTicket) TableName() string {
	return "auth_oauth_tickets"
}

type OAuthBinding struct {
	ID        uint64 `gorm:"primaryKey;autoIncrement;column:id"`
	Provider  string `gorm:"size:16;not null;uniqueIndex:uk_oauth_provider_openid,priority:1;column:provider"`
	OpenID    string `gorm:"size:128;not null;uniqueIndex:uk_oauth_provider_openid,priority:2;column:openid"`
	UnionID   string `gorm:"size:128;not null;default:'';column:union_id"`
	UserID    int64  `gorm:"not null;index;column:user_id"`
	Nickname  string `gorm:"size:128;not null;default:'';column:nickname"`
	AvatarURL string `gorm:"size:512;not null;default:'';column:avatar_url"`
	CreatedAt string `gorm:"size:32;not null;column:created_at"`
	UpdatedAt string `gorm:"size:32;not null;column:updated_at"`
}

func (OAuthBinding) TableName() string {
	return "auth_oauth_bindings"
}
