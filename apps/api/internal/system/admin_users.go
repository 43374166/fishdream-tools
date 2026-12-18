package system

import (
	"context"
	"strings"
	"time"

	"gorm.io/gorm"
)

// AdminUsersQuery 软件用户列表查询参数（GET /system/admin/users）。
type AdminUsersQuery struct {
	PageNum    int
	PageSize   int
	Keyword    string
	Status     int    // -1 全部，0 停用，1 正常
	Membership string // all / member / nonmember
}

// AdminUserSummary 软件用户概览指标。
type AdminUserSummary struct {
	TotalUsers   int64 `json:"totalUsers"`
	ActiveUsers  int64 `json:"activeUsers"`
	MemberUsers  int64 `json:"memberUsers"`
	NewThisMonth int64 `json:"newThisMonth"`
}

// AdminUserRow 后台软件用户列表行。
type AdminUserRow struct {
	ID               int64  `json:"id"`
	Username         string `json:"username"`
	Nickname         string `json:"nickname"`
	Email            string `json:"email"`
	Phone            string `json:"phone"`
	AccountStatus    int8   `json:"accountStatus"`
	RoleNames        string `json:"roleNames"`
	IsSuperAdmin     bool   `json:"isSuperAdmin"`
	QQBound          bool   `json:"qqBound"`
	IsMember         bool   `json:"isMember"`
	MembershipStatus string `json:"membershipStatus"`
	PlanName         string `json:"planName"`
	ExpiresAt        string `json:"expiresAt"`
	Permanent        bool   `json:"permanent"`
	AITaskCount      int64  `json:"aiTaskCount"`
	CreatedAt        string `json:"createdAt"`
	LastLoginTime    string `json:"lastLoginTime"`
}

// AdminUsersResult 返回给后台用户管理页的完整数据。
type AdminUsersResult struct {
	Rows    []AdminUserRow   `json:"rows"`
	Total   int64            `json:"total"`
	Summary AdminUserSummary `json:"summary"`
}

// AdminUserDetail 后台用户详情（在列表字段基础上补充个人资料、QQ 绑定和会员备注）。
type AdminUserDetail struct {
	AdminUserRow
	Avatar              string `json:"avatar"`
	Gender              int8   `json:"gender"`
	Birthday            string `json:"birthday"`
	Signature           string `json:"signature"`
	QQNickname          string `json:"qqNickname"`
	QQAvatarURL         string `json:"qqAvatarUrl"`
	QQBoundAt           string `json:"qqBoundAt"`
	MembershipNotes     string `json:"membershipNotes"`
	MembershipGrantedBy string `json:"membershipGrantedBy"`
	MembershipUpdatedAt string `json:"membershipUpdatedAt"`
}

type adminUserSQLRow struct {
	ID               int64  `gorm:"column:id"`
	Username         string `gorm:"column:username"`
	Nickname         string `gorm:"column:nickname"`
	Email            string `gorm:"column:email"`
	Phone            string `gorm:"column:phone"`
	AccountStatus    int8   `gorm:"column:account_status"`
	RoleNames        string `gorm:"column:role_names"`
	IsSuperAdmin     int    `gorm:"column:is_super_admin"`
	QQBound          int    `gorm:"column:qq_bound"`
	MembershipStatus string `gorm:"column:membership_status"`
	PlanName         string `gorm:"column:plan_name"`
	ExpiresAt        string `gorm:"column:expires_at"`
	AITaskCount      int64  `gorm:"column:ai_task_count"`
	CreatedAt        string `gorm:"column:created_at"`
	LastLoginTime    string `gorm:"column:last_login_time"`
}

type adminUserDetailSQLRow struct {
	ID                  int64  `gorm:"column:id"`
	Username            string `gorm:"column:username"`
	Nickname            string `gorm:"column:nickname"`
	Email               string `gorm:"column:email"`
	Phone               string `gorm:"column:phone"`
	AccountStatus       int8   `gorm:"column:account_status"`
	RoleNames           string `gorm:"column:role_names"`
	IsSuperAdmin        int    `gorm:"column:is_super_admin"`
	QQBound             int    `gorm:"column:qq_bound"`
	MembershipStatus    string `gorm:"column:membership_status"`
	PlanName            string `gorm:"column:plan_name"`
	ExpiresAt           string `gorm:"column:expires_at"`
	AITaskCount         int64  `gorm:"column:ai_task_count"`
	CreatedAt           string `gorm:"column:created_at"`
	LastLoginTime       string `gorm:"column:last_login_time"`
	Avatar              string `gorm:"column:avatar"`
	Gender              int8   `gorm:"column:gender"`
	Birthday            string `gorm:"column:birthday"`
	Signature           string `gorm:"column:signature"`
	QQNickname          string `gorm:"column:qq_nickname"`
	QQAvatarURL         string `gorm:"column:qq_avatar_url"`
	QQBoundAt           string `gorm:"column:qq_bound_at"`
	MembershipNotes     string `gorm:"column:membership_notes"`
	MembershipGrantedBy string `gorm:"column:membership_granted_by"`
	MembershipUpdatedAt string `gorm:"column:membership_updated_at"`
}

// ListAdminUsers 查询本软件的全部注册用户及其角色、会员和 AI 使用概况。
func (s *Service) ListAdminUsers(ctx context.Context, q AdminUsersQuery) (*AdminUsersResult, error) {
	q.PageNum, q.PageSize = normalizePage(q.PageNum, q.PageSize)
	filter := adminUserFilter{
		Keyword:    strings.TrimSpace(q.Keyword),
		Status:     q.Status,
		Membership: strings.ToLower(strings.TrimSpace(q.Membership)),
		Offset:     (q.PageNum - 1) * q.PageSize,
		Limit:      q.PageSize,
	}
	rows, total, err := s.repo.ListAdminUsers(ctx, filter)
	if err != nil {
		return nil, internal("查询软件用户失败", err)
	}
	summary, err := s.repo.AdminUserSummary(ctx, time.Now())
	if err != nil {
		return nil, internal("统计软件用户失败", err)
	}
	return &AdminUsersResult{Rows: rows, Total: total, Summary: summary}, nil
}

type adminUserFilter struct {
	Keyword    string
	Status     int
	Membership string
	Offset     int
	Limit      int
}

func (r *Repository) adminUsersScope(ctx context.Context, f adminUserFilter) *gorm.DB {
	db := r.db.WithContext(ctx).
		Table("sys_users AS u").
		Joins("LEFT JOIN membership_users AS m ON m.user_id = u.id")
	if f.Keyword != "" {
		like := "%" + escapeLike(f.Keyword) + "%"
		db = db.Where(
			"u.username LIKE ? OR u.email LIKE ? OR u.phone LIKE ? OR EXISTS ("+
				"SELECT 1 FROM sys_users_info info WHERE info.user_id = u.id AND info.nickname LIKE ?)",
			like, like, like, like,
		)
	}
	if f.Status == 0 || f.Status == 1 {
		db = db.Where("u.status = ?", f.Status)
	}
	memberCondition := "m.status = 'active' AND (m.expires_at IS NULL OR m.expires_at = '' OR m.expires_at >= DATE_FORMAT(NOW(), '%Y-%m-%d %H:%i:%s'))"
	switch f.Membership {
	case "member":
		db = db.Where(memberCondition)
	case "nonmember":
		db = db.Where("NOT (" + memberCondition + ")")
	}
	return db
}

func (r *Repository) ListAdminUsers(ctx context.Context, f adminUserFilter) ([]AdminUserRow, int64, error) {
	var total int64
	if err := r.adminUsersScope(ctx, f).Count(&total).Error; err != nil {
		return nil, 0, err
	}
	var raw []adminUserSQLRow
	err := r.adminUsersScope(ctx, f).
		Select(`u.id,
			u.username,
			COALESCE(info.nickname, '') AS nickname,
			COALESCE(u.email, '') AS email,
			COALESCE(u.phone, '') AS phone,
			u.status AS account_status,
			COALESCE((
				SELECT GROUP_CONCAT(r.role_name ORDER BY r.role_id SEPARATOR '、')
				FROM sys_user_role ur
				JOIN sys_role r ON r.role_id = ur.role_id
				WHERE ur.user_id = u.id AND r.del_flag = '0'
			), '') AS role_names,
			EXISTS(
				SELECT 1 FROM sys_user_role ur
				JOIN sys_role r ON r.role_id = ur.role_id
				WHERE ur.user_id = u.id AND r.role_key = 'superadmin' AND r.del_flag = '0' AND r.status = '0'
			) AS is_super_admin,
			EXISTS(
				SELECT 1 FROM auth_oauth_bindings b
				WHERE b.user_id = u.id AND b.provider = 'qq'
			) AS qq_bound,
			COALESCE(m.status, '') AS membership_status,
			COALESCE(m.plan_name, '') AS plan_name,
			COALESCE(m.expires_at, '') AS expires_at,
			(SELECT COUNT(*) FROM ai_tasks t WHERE t.user_id = u.id) AS ai_task_count,
			COALESCE(DATE_FORMAT(u.createdAt, '%Y-%m-%d %H:%i:%s'), '') AS created_at,
			COALESCE(DATE_FORMAT(u.lastLoginTime, '%Y-%m-%d %H:%i:%s'), '') AS last_login_time`).
		Joins("LEFT JOIN sys_users_info AS info ON info.user_id = u.id").
		Order("u.id DESC").
		Offset(f.Offset).
		Limit(f.Limit).
		Scan(&raw).Error
	if err != nil {
		return nil, 0, err
	}
	now := time.Now()
	rows := make([]AdminUserRow, 0, len(raw))
	for _, item := range raw {
		roles := strings.TrimSpace(item.RoleNames)
		if roles == "" {
			roles = "未分配角色"
		}
		active := adminMembershipActive(item.MembershipStatus, item.ExpiresAt, now)
		rows = append(rows, AdminUserRow{
			ID:               item.ID,
			Username:         item.Username,
			Nickname:         item.Nickname,
			Email:            item.Email,
			Phone:            item.Phone,
			AccountStatus:    item.AccountStatus,
			RoleNames:        roles,
			IsSuperAdmin:     item.IsSuperAdmin != 0,
			QQBound:          item.QQBound != 0,
			IsMember:         active,
			MembershipStatus: item.MembershipStatus,
			PlanName:         item.PlanName,
			ExpiresAt:        item.ExpiresAt,
			Permanent:        active && strings.TrimSpace(item.ExpiresAt) == "",
			AITaskCount:      item.AITaskCount,
			CreatedAt:        item.CreatedAt,
			LastLoginTime:    item.LastLoginTime,
		})
	}
	return rows, total, nil
}

// GetAdminUserDetail 查询单个软件用户的完整后台详情。
func (s *Service) GetAdminUserDetail(ctx context.Context, userID int64) (*AdminUserDetail, error) {
	if userID <= 0 {
		return nil, badRequest("无效的用户ID")
	}
	detail, err := s.repo.GetAdminUserDetail(ctx, userID)
	if err != nil {
		if isNoRows(err) {
			return nil, ErrNotFound
		}
		return nil, internal("查询用户详情失败", err)
	}
	return detail, nil
}

// UpdateAdminUserStatus 启用或停用软件用户。
func (s *Service) UpdateAdminUserStatus(
	ctx context.Context,
	operatorID int64,
	userID int64,
	status int8,
) (*AdminUserDetail, error) {
	if userID <= 0 {
		return nil, badRequest("无效的用户ID")
	}
	detail, err := s.repo.GetAdminUserDetail(ctx, userID)
	if err != nil {
		if isNoRows(err) {
			return nil, ErrNotFound
		}
		return nil, internal("查询用户详情失败", err)
	}
	if err := validateAdminUserStatusChange(operatorID, userID, status, detail.IsSuperAdmin); err != nil {
		return nil, err
	}
	if detail.AccountStatus == status {
		return detail, nil
	}
	if err := s.repo.UpdateAdminUserStatus(ctx, userID, status); err != nil {
		return nil, internal("更新用户状态失败", err)
	}
	if s.permStore != nil {
		s.permStore.Invalidate(int(userID))
	}
	if status == 0 && s.tokenMgr != nil {
		s.tokenMgr.Revoke(int(userID))
	}
	updated, err := s.repo.GetAdminUserDetail(ctx, userID)
	if err != nil {
		return nil, internal("读取更新后的用户详情失败", err)
	}
	return updated, nil
}

func validateAdminUserStatusChange(
	operatorID int64,
	userID int64,
	status int8,
	isSuperAdmin bool,
) error {
	if status != 0 && status != userStatusEnabled {
		return badRequest("用户状态只能是启用或停用")
	}
	if status == 0 && operatorID > 0 && userID == operatorID {
		return selfOperation("不能停用当前登录账号")
	}
	if status == 0 && isSuperAdmin {
		return conflict("超级管理员账号不能停用")
	}
	return nil
}

// GetAdminUserDetail 从数据库查询用户完整详情（含 QQ 绑定与会员备注）。
func (r *Repository) GetAdminUserDetail(ctx context.Context, userID int64) (*AdminUserDetail, error) {
	var raw adminUserDetailSQLRow
	err := r.db.WithContext(ctx).
		Table("sys_users AS u").
		Joins("LEFT JOIN sys_users_info AS info ON info.user_id = u.id").
		Joins("LEFT JOIN membership_users AS m ON m.user_id = u.id").
		Select(`u.id,
			u.username,
			COALESCE(info.nickname, '') AS nickname,
			COALESCE(u.email, '') AS email,
			COALESCE(u.phone, '') AS phone,
			u.status AS account_status,
			COALESCE((
				SELECT GROUP_CONCAT(r.role_name ORDER BY r.role_id SEPARATOR '、')
				FROM sys_user_role ur
				JOIN sys_role r ON r.role_id = ur.role_id
				WHERE ur.user_id = u.id AND r.del_flag = '0'
			), '') AS role_names,
			EXISTS(
				SELECT 1 FROM sys_user_role ur
				JOIN sys_role r ON r.role_id = ur.role_id
				WHERE ur.user_id = u.id AND r.role_key = 'superadmin' AND r.del_flag = '0' AND r.status = '0'
			) AS is_super_admin,
			EXISTS(
				SELECT 1 FROM auth_oauth_bindings b
				WHERE b.user_id = u.id AND b.provider = 'qq'
			) AS qq_bound,
			COALESCE(m.status, '') AS membership_status,
			COALESCE(m.plan_name, '') AS plan_name,
			COALESCE(m.expires_at, '') AS expires_at,
			COALESCE(m.notes, '') AS membership_notes,
			COALESCE(m.granted_by, '') AS membership_granted_by,
			COALESCE(m.updated_at, '') AS membership_updated_at,
			(SELECT COUNT(*) FROM ai_tasks t WHERE t.user_id = u.id) AS ai_task_count,
			COALESCE(DATE_FORMAT(u.createdAt, '%Y-%m-%d %H:%i:%s'), '') AS created_at,
			COALESCE(DATE_FORMAT(u.lastLoginTime, '%Y-%m-%d %H:%i:%s'), '') AS last_login_time,
			COALESCE(info.avatar, '') AS avatar,
			COALESCE(info.gender, 0) AS gender,
			COALESCE(info.birthday, '') AS birthday,
			COALESCE(info.signature, '') AS signature,
			(SELECT COALESCE(b.nickname, '') FROM auth_oauth_bindings b
			 WHERE b.user_id = u.id AND b.provider = 'qq' ORDER BY b.id DESC LIMIT 1) AS qq_nickname,
			(SELECT COALESCE(b.avatar_url, '') FROM auth_oauth_bindings b
			 WHERE b.user_id = u.id AND b.provider = 'qq' ORDER BY b.id DESC LIMIT 1) AS qq_avatar_url,
			(SELECT COALESCE(b.created_at, '') FROM auth_oauth_bindings b
			 WHERE b.user_id = u.id AND b.provider = 'qq' ORDER BY b.id DESC LIMIT 1) AS qq_bound_at`).
		Where("u.id = ?", userID).
		Take(&raw).Error
	if err != nil {
		return nil, err
	}
	now := time.Now()
	roles := strings.TrimSpace(raw.RoleNames)
	if roles == "" {
		roles = "未分配角色"
	}
	active := adminMembershipActive(raw.MembershipStatus, raw.ExpiresAt, now)
	return &AdminUserDetail{
		AdminUserRow: AdminUserRow{
			ID:               raw.ID,
			Username:         raw.Username,
			Nickname:         raw.Nickname,
			Email:            raw.Email,
			Phone:            raw.Phone,
			AccountStatus:    raw.AccountStatus,
			RoleNames:        roles,
			IsSuperAdmin:     raw.IsSuperAdmin != 0,
			QQBound:          raw.QQBound != 0,
			IsMember:         active,
			MembershipStatus: raw.MembershipStatus,
			PlanName:         raw.PlanName,
			ExpiresAt:        raw.ExpiresAt,
			Permanent:        active && strings.TrimSpace(raw.ExpiresAt) == "",
			AITaskCount:      raw.AITaskCount,
			CreatedAt:        raw.CreatedAt,
			LastLoginTime:    raw.LastLoginTime,
		},
		Avatar:              raw.Avatar,
		Gender:              raw.Gender,
		Birthday:            raw.Birthday,
		Signature:           raw.Signature,
		QQNickname:          raw.QQNickname,
		QQAvatarURL:         raw.QQAvatarURL,
		QQBoundAt:           raw.QQBoundAt,
		MembershipNotes:     raw.MembershipNotes,
		MembershipGrantedBy: raw.MembershipGrantedBy,
		MembershipUpdatedAt: raw.MembershipUpdatedAt,
	}, nil
}

// UpdateAdminUserStatus 更新用户启用/停用状态。
func (r *Repository) UpdateAdminUserStatus(ctx context.Context, userID int64, status int8) error {
	return r.db.WithContext(ctx).Table(tableUsers).
		Where("id = ?", userID).
		Update("status", status).Error
}

func (r *Repository) AdminUserSummary(ctx context.Context, now time.Time) (AdminUserSummary, error) {
	var summary AdminUserSummary
	if err := r.db.WithContext(ctx).Table("sys_users").Count(&summary.TotalUsers).Error; err != nil {
		return summary, err
	}
	if err := r.db.WithContext(ctx).Table("sys_users").Where("status = 1").Count(&summary.ActiveUsers).Error; err != nil {
		return summary, err
	}
	memberCondition := "status = 'active' AND (expires_at IS NULL OR expires_at = '' OR expires_at >= ?)"
	if err := r.db.WithContext(ctx).Table("membership_users").
		Where(memberCondition, now.Format(TimeLayout)).
		Count(&summary.MemberUsers).Error; err != nil {
		return summary, err
	}
	monthStart := time.Date(now.Year(), now.Month(), 1, 0, 0, 0, 0, now.Location())
	if err := r.db.WithContext(ctx).Table("sys_users").
		Where("createdAt >= ?", monthStart.Format(TimeLayout)).
		Count(&summary.NewThisMonth).Error; err != nil {
		return summary, err
	}
	return summary, nil
}

func adminMembershipActive(status, expiresAt string, now time.Time) bool {
	if status != "active" {
		return false
	}
	expiresAt = strings.TrimSpace(expiresAt)
	if expiresAt == "" {
		return true
	}
	expires, err := time.ParseInLocation(TimeLayout, expiresAt, now.Location())
	if err != nil {
		return false
	}
	return !expires.Before(now)
}

func normalizePage(pageNum, pageSize int) (int, int) {
	if pageNum < 1 {
		pageNum = 1
	}
	if pageSize < 1 {
		pageSize = 12
	}
	if pageSize > 100 {
		pageSize = 100
	}
	return pageNum, pageSize
}
