package auth

import (
	"context"

	"gorm.io/gorm"

	"FishDreamGo/internal/mailcenter"
	"FishDreamGo/internal/platform/config"
)

type Mailer struct {
	service *mailcenter.Service
}

func NewMailer(db *gorm.DB, cfg config.SMTPConfig, secret string) *Mailer {
	return &Mailer{service: mailcenter.NewService(db, cfg, secret)}
}

func (m *Mailer) Enabled(ctx context.Context) bool {
	return m != nil && m.service.Enabled(ctx)
}

func (m *Mailer) SendVerificationCode(ctx context.Context, to, code, purpose string) error {
	if m == nil || m.service == nil {
		return mailcenter.ErrNotConfigured
	}
	return m.service.SendVerificationCode(ctx, to, code, purpose)
}
