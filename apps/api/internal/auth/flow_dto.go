package auth

import "time"

type SendCodeRequest struct {
	Email   string `json:"email"`
	Account string `json:"account"`
}

type RegisterRequest struct {
	Username  string `json:"username" binding:"required"`
	Password  string `json:"password" binding:"required"`
	Email     string `json:"email" binding:"required"`
	Phone     string `json:"phone"`
	EmailCode string `json:"emailCode"`
}

type ResetPasswordRequest struct {
	Account     string `json:"account" binding:"required"`
	EmailCode   string `json:"emailCode" binding:"required"`
	NewPassword string `json:"newPassword" binding:"required"`
}

type QRScanRequest struct {
	SessionID string `json:"sessionId" binding:"required"`
}

type QRConfirmRequest struct {
	SessionID string `json:"sessionId" binding:"required"`
	Cancel    bool   `json:"cancel"`
}

type QRCreateResponse struct {
	SessionID  string    `json:"sessionId"`
	PollSecret string    `json:"pollSecret"`
	ExpiresAt  time.Time `json:"expiresAt"`
	DeepLink   string    `json:"deepLink"`
}

type QRStatusResponse struct {
	Status    string     `json:"status"`
	ExpiresAt time.Time  `json:"expiresAt"`
	Token     *TokenData `json:"token,omitempty"`
}
