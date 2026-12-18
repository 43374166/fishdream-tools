package user

import (
	"context"
	"errors"

	"gorm.io/gorm"
)

// UserRow sys_users 中的账号信息。
//
// ⚠️ 本项目 GORM 使用 NamingStrategy.NoLowerCase=true，未显式声明 column 的字段
// 会按 Go 字段名映射列名；而 sys_users 的时间列名是 camelCase（lastLoginTime /
// createdAt / updatedAt），因此这里必须逐列显式声明。
type UserRow struct {
	ID            int64  `gorm:"column:id"`
	Username      string `gorm:"column:username"`
	Email         string `gorm:"column:email"`
	Phone         string `gorm:"column:phone"`
	Status        int8   `gorm:"column:status"`
	LastLoginTime string `gorm:"column:lastLoginTime"`
	CreatedAt     string `gorm:"column:createdAt"`
	UpdatedAt     string `gorm:"column:updatedAt"`
}

// ExtRow sys_users_info 中的扩展信息。
type ExtRow struct {
	ID        int64  `gorm:"column:id"`
	UserID    int64  `gorm:"column:user_id"`
	Nickname  string `gorm:"column:nickname"`
	Avatar    string `gorm:"column:avatar"`
	Gender    int8   `gorm:"column:gender"`
	Birthday  string `gorm:"column:birthday"`
	Signature string `gorm:"column:signature"`
	CreatedAt string `gorm:"column:created_at"`
	UpdatedAt string `gorm:"column:updated_at"`
}

// RoleRow 用户关联的角色（接口只需要标识，取 role_id 与 role_key 两列）。
type RoleRow struct {
	RoleID  int64  `gorm:"column:role_id"`
	RoleKey string `gorm:"column:role_key"`
}

// QQBindingRow 用户的 QQ 绑定信息（auth_oauth_bindings）。
type QQBindingRow struct {
	OpenID    string `gorm:"column:openid"`
	Nickname  string `gorm:"column:nickname"`
	AvatarURL string `gorm:"column:avatar_url"`
	CreatedAt string `gorm:"column:created_at"`
}

// Repository 用户自助领域数据访问层：全部 SQL 集中于此，便于替换与测试。
type Repository struct {
	db *gorm.DB
}

// NewRepository 创建用户领域仓储。
func NewRepository(db *gorm.DB) *Repository { return &Repository{db: db} }

// FindUser 按主键查询账号信息。
func (r *Repository) FindUser(ctx context.Context, userID int) (*UserRow, error) {
	var row UserRow
	if err := r.db.WithContext(ctx).Table("sys_users").
		Where("id = ?", userID).Take(&row).Error; err != nil {
		return nil, err
	}
	return &row, nil
}

// FindExt 查询用户扩展信息（sys_users_info.user_id 上有唯一索引）。
func (r *Repository) FindExt(ctx context.Context, userID int) (*ExtRow, error) {
	var row ExtRow
	if err := r.db.WithContext(ctx).Table("sys_users_info").
		Where("user_id = ?", userID).Take(&row).Error; err != nil {
		return nil, err
	}
	return &row, nil
}

// UpdateAccount 更新账号级字段（邮箱、手机号）。
func (r *Repository) UpdateAccount(ctx context.Context, userID int, email, phone string) error {
	return r.db.WithContext(ctx).Table("sys_users").Where("id = ?", userID).
		Updates(map[string]any{"email": email, "phone": phone}).Error
}

// UpdateExt 更新扩展信息（列白名单由 service 给出的 map 保证）。
func (r *Repository) UpdateExt(ctx context.Context, userID int, fields map[string]any) error {
	return r.db.WithContext(ctx).Table("sys_users_info").
		Where("user_id = ?", userID).Updates(fields).Error
}

// CreateExt 新增扩展信息（首次填写资料时创建）。
func (r *Repository) CreateExt(ctx context.Context, fields map[string]any) error {
	return r.db.WithContext(ctx).Table("sys_users_info").Create(fields).Error
}

// Roles 查询用户关联的角色：只取未删除（del_flag='0'）且启用（status='0'）的角色。
func (r *Repository) Roles(ctx context.Context, userID int) ([]RoleRow, error) {
	rows := make([]RoleRow, 0, 4)
	err := r.db.WithContext(ctx).Table("sys_user_role AS ur").
		Select("r.role_id, r.role_key").
		Joins("JOIN sys_role r ON r.role_id = ur.role_id").
		Where("ur.user_id = ? AND r.del_flag = '0' AND r.status = '0'", userID).
		Order("r.role_id ASC").
		Find(&rows).Error
	return rows, err
}

// PermissionGroups 查询角色关联的菜单权限标识（菜单里的 perms 允许逗号分隔多值，
// 因此返回的是「权限组」原始值，拆分由 service 负责）。
func (r *Repository) PermissionGroups(ctx context.Context, roleIDs []int64) ([]string, error) {
	groups := make([]string, 0, 16)
	err := r.db.WithContext(ctx).Table("sys_menu AS m").
		Select("DISTINCT m.perms").
		Joins("JOIN sys_role_menu rm ON rm.menu_id = m.id").
		Where("rm.role_id IN ? AND m.perms IS NOT NULL AND m.perms <> '' AND m.status = 1", roleIDs).
		Pluck("m.perms", &groups).Error
	return groups, err
}

// FindPasswordHash 查询密码哈希（改密前校验旧密码用；用户不存在返回 gorm.ErrRecordNotFound）。
func (r *Repository) FindPasswordHash(ctx context.Context, userID int) (string, error) {
	var row struct {
		Password string `gorm:"column:password"`
	}
	if err := r.db.WithContext(ctx).Table("sys_users").
		Select("password").Where("id = ?", userID).Take(&row).Error; err != nil {
		return "", err
	}
	return row.Password, nil
}

// UpdatePassword 更新密码哈希。
func (r *Repository) UpdatePassword(ctx context.Context, userID int, hash string) error {
	return r.db.WithContext(ctx).Table("sys_users").
		Where("id = ?", userID).Update("password", hash).Error
}

// SaveAvatar 写入头像地址：扩展信息不存在时创建，存在则更新。
func (r *Repository) SaveAvatar(ctx context.Context, userID int, avatarURL string) error {
	_, err := r.FindExt(ctx, userID)
	switch {
	case err == nil:
		return r.db.WithContext(ctx).Table("sys_users_info").
			Where("user_id = ?", userID).Update("avatar", avatarURL).Error
	case errors.Is(err, gorm.ErrRecordNotFound):
		return r.CreateExt(ctx, map[string]any{"user_id": userID, "avatar": avatarURL})
	default:
		return err
	}
}

// FindQQBinding 查询当前用户的 QQ 绑定（未绑定返回 gorm.ErrRecordNotFound）。
func (r *Repository) FindQQBinding(ctx context.Context, userID int) (*QQBindingRow, error) {
	var row QQBindingRow
	err := r.db.WithContext(ctx).Table("auth_oauth_bindings").
		Select("openid, nickname, avatar_url, created_at").
		Where("provider = ? AND user_id = ?", "qq", userID).
		Order("id DESC").
		Take(&row).Error
	if err != nil {
		return nil, err
	}
	return &row, nil
}
