package membership

import (
	"context"
	"strings"
	"time"

	"gorm.io/gorm"
)

type Repository struct {
	db *gorm.DB
}

func NewRepository(db *gorm.DB) *Repository {
	return &Repository{db: db}
}

func (r *Repository) Settings(ctx context.Context) (*Settings, error) {
	item := Settings{ID: 1}
	if err := r.db.WithContext(ctx).Where("id = ?", 1).FirstOrCreate(&item).Error; err != nil {
		return nil, err
	}
	return &item, nil
}

func (r *Repository) SaveSettings(ctx context.Context, item *Settings) error {
	return r.db.WithContext(ctx).Save(item).Error
}

func (r *Repository) Find(ctx context.Context, userID int64) (*Membership, error) {
	var item Membership
	if err := r.db.WithContext(ctx).
		Where("user_id = ?", userID).
		First(&item).Error; err != nil {
		return nil, err
	}
	return &item, nil
}

func (r *Repository) Save(ctx context.Context, item *Membership) error {
	return r.db.WithContext(ctx).Save(item).Error
}

func (r *Repository) IsSuperAdmin(ctx context.Context, userID int64) (bool, error) {
	var count int64
	err := r.db.WithContext(ctx).
		Table("sys_user_role AS ur").
		Joins("JOIN sys_role AS role ON role.role_id = ur.role_id").
		Where(
			"ur.user_id = ? AND role.role_key = ? AND role.del_flag = '0' AND role.status = '0'",
			userID,
			"superadmin",
		).
		Count(&count).Error
	return count > 0, err
}

type adminUserRow struct {
	ID               int64  `gorm:"column:id"`
	Username         string `gorm:"column:username"`
	Nickname         string `gorm:"column:nickname"`
	Email            string `gorm:"column:email"`
	AccountStatus    int8   `gorm:"column:account_status"`
	IsSuperAdmin     bool   `gorm:"column:is_super_admin"`
	MembershipStatus string `gorm:"column:membership_status"`
	PlanName         string `gorm:"column:plan_name"`
	ExpiresAt        string `gorm:"column:expires_at"`
	UpdatedAt        string `gorm:"column:updated_at"`
}

func (r *Repository) ListUsers(
	ctx context.Context,
	keyword string,
	memberOnly bool,
	offset int,
	limit int,
) ([]AdminUserItem, int64, error) {
	base := r.db.WithContext(ctx).
		Table("sys_users AS u").
		Joins("LEFT JOIN sys_users_info AS info ON info.user_id = u.id").
		Joins("LEFT JOIN membership_users AS member ON member.user_id = u.id")

	if kw := strings.TrimSpace(keyword); kw != "" {
		like := "%" + kw + "%"
		base = base.Where(
			"u.username LIKE ? OR info.nickname LIKE ? OR u.email LIKE ?",
			like,
			like,
			like,
		)
	}
	if memberOnly {
		base = base.Where(
			"member.status = ? AND (member.expires_at = '' OR member.expires_at >= ?)",
			StatusActive,
			time.Now().Format(timeLayout),
		)
	}

	var total int64
	if err := base.Count(&total).Error; err != nil {
		return nil, 0, err
	}

	rows := make([]adminUserRow, 0, limit)
	err := base.Select(`
		u.id,
		u.username,
		COALESCE(info.nickname, '') AS nickname,
		COALESCE(u.email, '') AS email,
		u.status AS account_status,
		EXISTS(
			SELECT 1
			FROM sys_user_role AS ur
			JOIN sys_role AS role ON role.role_id = ur.role_id
			WHERE ur.user_id = u.id
			  AND role.role_key = 'superadmin'
			  AND role.del_flag = '0'
			  AND role.status = '0'
		) AS is_super_admin,
		COALESCE(member.status, '') AS membership_status,
		COALESCE(member.plan_name, '') AS plan_name,
		COALESCE(member.expires_at, '') AS expires_at,
		COALESCE(member.updated_at, '') AS updated_at
	`).Order("u.id DESC").Offset(offset).Limit(limit).Scan(&rows).Error
	if err != nil {
		return nil, 0, err
	}

	items := make([]AdminUserItem, 0, len(rows))
	for _, row := range rows {
		active := membershipIsActive(row.MembershipStatus, row.ExpiresAt)
		status := "none"
		if row.MembershipStatus == StatusActive {
			status = "active"
			if !active {
				status = "expired"
			}
		} else if row.MembershipStatus == StatusRevoked {
			status = "revoked"
		}
		items = append(items, AdminUserItem{
			ID:               row.ID,
			Username:         row.Username,
			Nickname:         row.Nickname,
			Email:            row.Email,
			AccountStatus:    row.AccountStatus,
			IsSuperAdmin:     row.IsSuperAdmin,
			IsMember:         active,
			MembershipStatus: status,
			PlanName:         row.PlanName,
			ExpiresAt:        row.ExpiresAt,
			Permanent:        active && row.ExpiresAt == "",
			UpdatedAt:        row.UpdatedAt,
		})
	}
	return items, total, nil
}
