package auth

type VerificationCode struct {
	ID         uint64 `gorm:"primaryKey;autoIncrement;column:id" json:"id"`
	Purpose    string `gorm:"size:32;not null;index;column:purpose" json:"purpose"`
	Target     string `gorm:"size:200;not null;index;column:target" json:"target"`
	CodeHash   string `gorm:"size:64;not null;column:code_hash" json:"-"`
	ExpiresAt  int64  `gorm:"not null;index;column:expires_at" json:"expiresAt"`
	ConsumedAt int64  `gorm:"column:consumed_at" json:"consumedAt"`
	CreatedAt  int64  `gorm:"column:created_at;index" json:"createdAt"`
}

func (VerificationCode) TableName() string {
	return "auth_verification_codes"
}

type QRSession struct {
	ID             string `gorm:"size:64;primaryKey;column:id" json:"id"`
	PollSecretHash string `gorm:"size:64;not null;column:poll_secret_hash" json:"-"`
	Status         string `gorm:"size:24;not null;index;column:status" json:"status"`
	UserID         int    `gorm:"column:user_id;index" json:"userId"`
	ScannedByID    int    `gorm:"column:scanned_by_id" json:"scannedById"`
	ExpiresAt      int64  `gorm:"not null;index;column:expires_at" json:"expiresAt"`
	ScannedAt      int64  `gorm:"column:scanned_at" json:"scannedAt"`
	ConfirmedAt    int64  `gorm:"column:confirmed_at" json:"confirmedAt"`
	ConsumedAt     int64  `gorm:"column:consumed_at" json:"consumedAt"`
	CreatedAt      int64  `gorm:"column:created_at;index" json:"createdAt"`
}

func (QRSession) TableName() string {
	return "auth_qr_sessions"
}
