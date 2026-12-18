package user

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"mime/multipart"
	"path/filepath"
	"strings"
	"time"

	"golang.org/x/crypto/bcrypt"
	"gorm.io/gorm"

	// 领域包与平台包同名，显式取别名，避免阅读歧义。
	platformauth "FishDreamGo/internal/platform/auth"
	"FishDreamGo/internal/platform/storage"
)

// 领域错误：由 handler 映射为业务码，service 不感知 HTTP。
var (
	// ErrUserNotFound 用户不存在
	ErrUserNotFound = errors.New("用户不存在")
	// ErrInvalidInput 输入不满足业务规则（handler 剥离前缀后原样展示）
	ErrInvalidInput = errors.New("参数不合法")
	// ErrOldPasswordMismatch 旧密码错误
	ErrOldPasswordMismatch = errors.New("旧密码错误")
	// ErrInternal 服务端内部错误（数据库 / 存储），详情只进日志
	ErrInternal = errors.New("用户信息处理失败")
)

const (
	// TimeLayout 统一的时间字符串格式（与接口返回、数据库字段一致）。
	TimeLayout = "2006-01-02 15:04:05"
	// DateLayout 生日等纯日期字段的格式。
	DateLayout = "2006-01-02"
	// superAdminRoleKey 未启用 RBAC（上下文没有 principal）时的超管判定依据，
	// 与旧控制器保持一致。
	superAdminRoleKey = "superadmin"
	// maxPasswordBytes bcrypt 只使用口令的前 72 字节，更长的部分无效。
	maxPasswordBytes = 72
	// avatarMaxSize 头像文件大小上限（头像不需要很大，独立于通用上传上限）。
	avatarMaxSize = 5 << 20 // 5MB
	// avatarPrefix 头像在存储中的对象前缀 / 子目录。
	avatarPrefix = "avatars"
)

// avatarAllowedExt 头像扩展名白名单（与旧实现一致）。
var avatarAllowedExt = []string{".jpg", ".jpeg", ".png", ".gif", ".webp"}

// superAdminPerms 超级管理员的通配权限（前端据此显示全部菜单与按钮）。
var superAdminPerms = []string{"*:*:*"}

// badRequest 包装为「参数不合法」类错误；handler 会剥离前缀后原样返回给前端。
func badRequest(format string, args ...any) error {
	return fmt.Errorf("%w: %s", ErrInvalidInput, fmt.Sprintf(format, args...))
}

// internal 包装服务端内部错误：底层详情只进日志，对外给出安全且可读的文案。
func internal(msg string, err error) error {
	slog.Error("用户领域内部错误", "msg", msg, "err", err)
	return fmt.Errorf("%w: %s", ErrInternal, msg)
}

// Service 用户自助领域业务编排：资料读写、改密、头像存储。
//
// 口令哈希与校验直接用 golang.org/x/crypto/bcrypt（与平台层同一实现），
// 代价因子来自配置 config.JWT.BcryptCost。
type Service struct {
	repo       *Repository
	upload     storage.Uploader
	bcryptCost int
}

// NewService 创建用户自助领域服务。
func NewService(repo *Repository, upload storage.Uploader, bcryptCost int) *Service {
	// 配置越界时回落默认代价因子（与 platform/auth.Authenticator 的兜底一致）
	if bcryptCost < bcrypt.MinCost || bcryptCost > bcrypt.MaxCost {
		bcryptCost = bcrypt.DefaultCost
	}
	return &Service{repo: repo, upload: upload, bcryptCost: bcryptCost}
}

// NewServiceFromDeps 按依赖装配用户领域服务（路由注册入口）。
func NewServiceFromDeps(deps Deps) *Service {
	return NewService(NewRepository(deps.DB), deps.Storage, deps.BcryptCost)
}

// ProfileQuery 个人信息查询入参。
//
// Principal 由 handler 从鉴权中间件上下文取出（middleware.GetPrincipal）；
// 未启用 RBAC（或 store 未注入）时为 nil，此时退回按 role_key 判定超管。
type ProfileQuery struct {
	UserID    int
	Principal *platformauth.Principal
}

// Profile 组装当前登录用户的个人信息。
func (s *Service) Profile(ctx context.Context, q ProfileQuery) (*Profile, error) {
	row, err := s.repo.FindUser(ctx, q.UserID)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrUserNotFound
		}
		return nil, internal("查询用户信息失败", err)
	}

	roleKeys, roleIDs := s.loadRoles(ctx, q.UserID)
	ext := s.loadUserInfo(ctx, q.UserID)
	perms := s.loadPermissions(ctx, roleIDs)

	profile := newProfile(row, ext, roleKeys, perms, isSuperAdmin(q.Principal, roleKeys))
	profile.QQBinding = s.loadQQBinding(ctx, q.UserID, row.Username)
	return profile, nil
}

// UpdateProfile 更新当前登录用户的账号字段与扩展信息。
func (s *Service) UpdateProfile(ctx context.Context, userID int, req UpdateProfileRequest) error {
	email := strings.TrimSpace(req.Email)
	phone := strings.TrimSpace(req.Phone)
	nickname := strings.TrimSpace(req.Nickname)

	// 列长上限（sys_users.email 100 / phone 20；sys_users_info.nickname 50 /
	// signature 255）：超长会被 MySQL 严格模式拒绝（旧实现表现为 500），
	// 这里提前拦截并给出可读文案。
	for _, f := range []struct {
		label string
		value string
		max   int
	}{
		{"邮箱", email, 100},
		{"手机号", phone, 20},
		{"昵称", nickname, 50},
		{"个性签名", req.Signature, 255},
	} {
		if len([]rune(f.value)) > f.max {
			return badRequest("%s长度不能超过%d个字符", f.label, f.max)
		}
	}

	birthday, err := normalizeBirthday(req.Birthday)
	if err != nil {
		return err
	}

	if err := s.repo.UpdateAccount(ctx, userID, email, phone); err != nil {
		return internal("更新用户信息失败", err)
	}
	// 与旧实现一致：昵称/性别/生日/签名写入扩展信息，不存在则建档
	return s.saveExt(ctx, userID, map[string]any{
		"nickname":  nickname,
		"gender":    req.Gender,
		"birthday":  birthday,
		"signature": req.Signature,
	})
}

// ChangePassword 修改当前登录用户的密码。
//
// 旧密码用 bcrypt 校验，新密码以配置的代价因子（config.JWT.BcryptCost）加密；
// 参数校验先于任何数据库访问，因此该规则可脱离数据库单测。
func (s *Service) ChangePassword(ctx context.Context, userID int, req ChangePasswordRequest) error {
	if err := validatePasswordChange(req); err != nil {
		return err
	}

	hash, err := s.repo.FindPasswordHash(ctx, userID)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return ErrUserNotFound
		}
		return internal("查询用户信息失败", err)
	}
	if bcrypt.CompareHashAndPassword([]byte(hash), []byte(req.OldPassword)) != nil {
		return ErrOldPasswordMismatch
	}

	newHash, err := bcrypt.GenerateFromPassword([]byte(req.NewPassword), s.bcryptCost)
	if err != nil {
		return internal("密码加密失败", err)
	}
	if err := s.repo.UpdatePassword(ctx, userID, string(newHash)); err != nil {
		return internal("密码修改失败", err)
	}
	return nil
}

// UploadAvatar 保存头像文件并写入扩展信息，返回可直接展示的地址。
func (s *Service) UploadAvatar(ctx context.Context, userID int, file *multipart.FileHeader) (*AvatarData, error) {
	if err := validateAvatar(file); err != nil {
		return nil, err
	}
	if s.upload == nil {
		return nil, internal("上传头像失败：存储未就绪", errors.New("storage uploader is nil"))
	}

	// 统一走 internal/platform/storage：已配置 OBS 时优先 OBS，否则回落本地磁盘
	res, err := s.upload.Save(ctx, file, storage.SaveOptions{
		Prefix:     avatarPrefix,
		AllowedExt: avatarAllowedExt,
		MaxSize:    avatarMaxSize,
	})
	if err != nil {
		return nil, internal("上传头像失败", err)
	}
	if err := s.repo.SaveAvatar(ctx, userID, res.URL); err != nil {
		return nil, internal("更新用户头像失败", err)
	}

	slog.Info("头像上传成功", "user_id", userID, "url", res.URL)
	return &AvatarData{AvatarURL: res.URL}, nil
}

// validatePasswordChange 校验改密入参（纯函数，不触碰数据库）。
func validatePasswordChange(req ChangePasswordRequest) error {
	if strings.TrimSpace(req.OldPassword) == "" {
		return badRequest("请输入原密码")
	}
	if req.NewPassword == "" {
		return badRequest("请输入新密码")
	}
	// bcrypt 只用前 72 字节，超长口令会被新版 x/crypto 直接拒绝，提前给出可读文案
	if len(req.NewPassword) > maxPasswordBytes {
		return badRequest("新密码长度不能超过%d个字节", maxPasswordBytes)
	}
	// 确认密码为空表示客户端未做二次确认（旧前端只传 oldPassword/newPassword），
	// 此时跳过一致性校验，保持向后兼容
	if req.ConfirmPassword != "" && req.ConfirmPassword != req.NewPassword {
		return badRequest("两次输入的新密码不一致")
	}
	return nil
}

// validateAvatar 头像前置校验：大小上限 + 图片扩展名白名单。
func validateAvatar(file *multipart.FileHeader) error {
	if file == nil {
		return badRequest("请选择头像文件")
	}
	if file.Size > avatarMaxSize {
		return badRequest("头像文件不能超过 %dMB", avatarMaxSize>>20)
	}
	ext := strings.ToLower(filepath.Ext(filepath.Base(file.Filename)))
	for _, allowed := range avatarAllowedExt {
		if ext == allowed {
			return nil
		}
	}
	return badRequest("头像仅支持 %s 格式", strings.Join(avatarAllowedExt, "/"))
}

// normalizeBirthday 归一化生日输入：空串（或零值）表示清空，非法格式返回参数错误。
func normalizeBirthday(raw string) (string, error) {
	s := strings.TrimSpace(raw)
	if s == "" || isZeroTime(s) {
		return "", nil
	}
	// 兼容 "2001-05-06 00:00:00" / "2001-05-06T00:00:00Z" 这类带时间的入参
	if len(s) >= 10 {
		s = s[:10]
	}
	if _, err := time.ParseInLocation(DateLayout, s, time.Local); err != nil {
		return "", badRequest("生日格式不正确（应为 YYYY-MM-DD）")
	}
	return s, nil
}

// loadUserInfo 读取扩展信息；不存在或查询失败时返回 nil（与旧实现一致：
// 个人中心仍可访问，只是没有昵称 / 头像）。
func (s *Service) loadUserInfo(ctx context.Context, userID int) *UserInfo {
	row, err := s.repo.FindExt(ctx, userID)
	if err != nil {
		if !errors.Is(err, gorm.ErrRecordNotFound) {
			slog.Warn("查询用户扩展信息失败，按无扩展信息返回", "user_id", userID, "err", err)
		}
		return nil
	}
	return &UserInfo{
		ID:        row.ID,
		UserID:    row.UserID,
		Nickname:  row.Nickname,
		Avatar:    row.Avatar,
		Gender:    row.Gender,
		Birthday:  formatDate(row.Birthday),
		Signature: row.Signature,
		CreatedAt: formatTime(row.CreatedAt),
		UpdatedAt: formatTime(row.UpdatedAt),
	}
}

func (s *Service) loadQQBinding(ctx context.Context, userID int, username string) *QQBinding {
	row, err := s.repo.FindQQBinding(ctx, userID)
	if err != nil {
		if !errors.Is(err, gorm.ErrRecordNotFound) {
			slog.Warn("查询 QQ 绑定信息失败", "user_id", userID, "err", err)
		}
		return &QQBinding{}
	}
	return &QQBinding{
		Bound:     true,
		Nickname:  row.Nickname,
		AvatarURL: row.AvatarURL,
		BoundAt:   formatTime(row.CreatedAt),
		CanUnbind: !strings.HasPrefix(strings.ToLower(strings.TrimSpace(username)), "qq_"),
	}
}

// loadRoles 读取角色标识与角色 ID；查询失败按无角色处理（不阻断个人中心）。
func (s *Service) loadRoles(ctx context.Context, userID int) ([]string, []int64) {
	rows, err := s.repo.Roles(ctx, userID)
	if err != nil {
		slog.Warn("查询用户角色失败，按无角色返回", "user_id", userID, "err", err)
		return []string{}, nil
	}
	keys := make([]string, 0, len(rows))
	ids := make([]int64, 0, len(rows))
	for _, r := range rows {
		keys = append(keys, r.RoleKey)
		ids = append(ids, r.RoleID)
	}
	return keys, ids
}

// loadPermissions 查询并展开角色对应的权限标识；查询失败按无权限处理。
func (s *Service) loadPermissions(ctx context.Context, roleIDs []int64) []string {
	if len(roleIDs) == 0 {
		return []string{}
	}
	groups, err := s.repo.PermissionGroups(ctx, roleIDs)
	if err != nil {
		slog.Warn("查询用户权限失败，按无权限返回", "role_ids", roleIDs, "err", err)
		return []string{}
	}
	return splitPermissions(groups)
}

// splitPermissions 展开逗号分隔的权限组并去重（保持首次出现的顺序）。
func splitPermissions(groups []string) []string {
	perms := make([]string, 0, len(groups))
	seen := make(map[string]struct{}, len(groups))
	for _, group := range groups {
		for _, one := range strings.Split(group, ",") {
			one = strings.TrimSpace(one)
			if one == "" {
				continue
			}
			if _, ok := seen[one]; ok {
				continue
			}
			seen[one] = struct{}{}
			perms = append(perms, one)
		}
	}
	return perms
}

// isSuperAdmin 超管判定：优先使用中间件已算好的身份（按配置的超管角色标识与
// 历史角色 ID 判定），上下文没有 principal 时退回 role_key 匹配。
//
// 旧实现只看 userRoles[0] 且查询无排序，角色顺序不定会导致超管权限时有时无。
func isSuperAdmin(p *platformauth.Principal, roleKeys []string) bool {
	if p != nil {
		return p.SuperAdmin
	}
	for _, key := range roleKeys {
		if strings.EqualFold(strings.TrimSpace(key), superAdminRoleKey) {
			return true
		}
	}
	return false
}

// newProfile 组装个人信息响应（纯函数，便于单测）。
//
// roles / permissions 始终为非 nil 切片：JSON 输出 [] 而不是 null，前端无需再做
// 空值判断；超管的权限固定为 ["*:*:*"]。
func newProfile(row *UserRow, ext *UserInfo, roles, perms []string, superAdmin bool) *Profile {
	if roles == nil {
		roles = []string{}
	}
	if perms == nil {
		perms = []string{}
	}
	if superAdmin {
		perms = append([]string(nil), superAdminPerms...)
	}
	return &Profile{
		ID:            row.ID,
		Username:      row.Username,
		Email:         row.Email,
		Phone:         row.Phone,
		Status:        row.Status,
		LastLoginTime: formatTime(row.LastLoginTime),
		CreatedAt:     formatTime(row.CreatedAt),
		UpdatedAt:     formatTime(row.UpdatedAt),
		Roles:         roles,
		Permissions:   perms,
		SuperAdmin:    superAdmin,
		UserInfo:      ext,
	}
}

// saveExt 更新扩展信息；不存在则创建（与旧实现一致：首次保存资料即建档）。
func (s *Service) saveExt(ctx context.Context, userID int, fields map[string]any) error {
	if _, err := s.repo.FindExt(ctx, userID); err != nil {
		if !errors.Is(err, gorm.ErrRecordNotFound) {
			return internal("查询用户扩展信息失败", err)
		}
		fields["user_id"] = userID
		if err := s.repo.CreateExt(ctx, fields); err != nil {
			return internal("创建用户扩展信息失败", err)
		}
		return nil
	}
	if err := s.repo.UpdateExt(ctx, userID, fields); err != nil {
		return internal("更新用户扩展信息失败", err)
	}
	return nil
}

// timeLayouts 兼容的时间串格式：库中时间列多为 varchar/datetime，驱动以文本返回。
var timeLayouts = []string{
	TimeLayout,
	"2006-01-02T15:04:05Z07:00",
	"2006-01-02 15:04:05.999999999",
	DateLayout,
}

// formatTime 把库中的时间串统一为 "2006-01-02 15:04:05"。
//
// 空值、NULL 与零值（0000-00-00 / 0001-01-01）一律返回空字符串：旧实现直接对
// 零值调用 Format，前端会看到 "0001-01-01 00:00:00"。
func formatTime(raw string) string {
	s := strings.TrimSpace(raw)
	if s == "" || isZeroTime(s) {
		return ""
	}
	for _, layout := range timeLayouts {
		if t, err := time.ParseInLocation(layout, s, time.Local); err == nil {
			return t.Format(TimeLayout)
		}
	}
	// 无法识别的历史格式原样返回，避免把已有数据洗成空串
	return s
}

// formatDate 把库中的日期串统一为 "2006-01-02"；空值与零值返回空字符串。
func formatDate(raw string) string {
	s := strings.TrimSpace(raw)
	if s == "" || isZeroTime(s) {
		return ""
	}
	// 兼容 "2001-05-06 00:00:00" / "2001-05-06T00:00:00Z" 这类带时间的存量数据
	if len(s) >= 10 {
		s = s[:10]
	}
	t, err := time.ParseInLocation(DateLayout, s, time.Local)
	if err != nil {
		return ""
	}
	return t.Format(DateLayout)
}

// isZeroTime 判断 MySQL 零值日期与 Go 零值时间的文本形式。
func isZeroTime(s string) bool {
	return strings.HasPrefix(s, "0000-00-00") || strings.HasPrefix(s, "0001-01-01")
}
