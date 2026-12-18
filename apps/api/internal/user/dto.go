// Package user 实现用户自助领域：个人信息查询与修改、修改密码、头像上传。
//
// 分层约定（与 internal/order、internal/file 保持一致）：
//
//	handler    —— 只做参数解析、鉴权上下文读取与响应封装，不出现 SQL
//	service    —— 业务规则（字段校验、口令校验、头像存储编排），不依赖 gin
//	repository —— 全部 SQL，返回领域行对象
//	dto        —— 请求与响应结构，字段名即前端契约
//
// 本包**不修改** controllers/user.go 的行为，只把同一套流程按层重组，
// 供 routes 层逐步替换。
package user

// 请求与响应 DTO。
//
// 字段名（json）是前端硬契约：md2card 个人中心直接读取
// data.superadmin / data.roles / data.permissions 决定菜单与按钮，
// 头像上传读取 data.avatarUrl。重命名或删除字段都会破坏前端。

// Profile 个人信息响应（GET /api/user/profile 的 data）。
//
// 与旧控制器的一处有意差异：去掉了 roles / permissions / userInfo 的
// omitempty，三者始终出现在响应中（空数组 / null），避免前端取到 undefined
// 后 .length / .map 抛错；其余字段名、类型、格式完全一致。
type Profile struct {
	ID            int64      `json:"id"`
	Username      string     `json:"username"`
	Email         string     `json:"email"`
	Phone         string     `json:"phone"`
	Status        int8       `json:"status"`
	LastLoginTime string     `json:"lastLoginTime"`
	CreatedAt     string     `json:"createdAt"`
	UpdatedAt     string     `json:"updatedAt"`
	Roles         []string   `json:"roles"`       // 角色标识数组
	Permissions   []string   `json:"permissions"` // 权限标识数组（超管为 ["*:*:*"]）
	SuperAdmin    bool       `json:"superadmin"`  // 是否超级管理员
	UserInfo      *UserInfo  `json:"userInfo"`    // 扩展信息；无记录时为 null
	QQBinding     *QQBinding `json:"qqBinding"`   // QQ 绑定状态
}

// QQBinding 当前账号的 QQ 绑定信息（不暴露 OpenID）。
type QQBinding struct {
	Bound     bool   `json:"bound"`
	Nickname  string `json:"nickname"`
	AvatarURL string `json:"avatarUrl"`
	BoundAt   string `json:"boundAt"`
	CanUnbind bool   `json:"canUnbind"`
}

// UserInfo 用户扩展信息（sys_users_info）。
type UserInfo struct {
	ID        int64  `json:"id"`
	UserID    int64  `json:"userId"`
	Nickname  string `json:"nickname"`
	Avatar    string `json:"avatar"`
	Gender    int8   `json:"gender"`
	Birthday  string `json:"birthday"`
	Signature string `json:"signature"`
	CreatedAt string `json:"createdAt"`
	UpdatedAt string `json:"updatedAt"`
}

// UpdateProfileRequest 更新个人信息入参（PUT /api/user/profile）。
type UpdateProfileRequest struct {
	Email     string `json:"email"`
	Phone     string `json:"phone"`
	Nickname  string `json:"nickname"`
	Gender    int8   `json:"gender"`
	Birthday  string `json:"birthday"`
	Signature string `json:"signature"`
}

// ChangePasswordRequest 修改密码入参（POST /api/user/change-password）。
//
// ConfirmPassword 为新增字段：非空时要求与新密码一致；为空表示客户端未做二次
// 确认（旧前端只传 oldPassword/newPassword），此时跳过一致性校验以保持兼容。
type ChangePasswordRequest struct {
	OldPassword     string `json:"oldPassword"`
	NewPassword     string `json:"newPassword"`
	ConfirmPassword string `json:"confirmPassword"`
}

// AvatarData 头像上传成功的 data。
//
// 旧实现把 URL 直接放在 data 上（字符串），前端按 data.avatarUrl 取值恒为
// undefined；这里按前端契约修正为对象。
type AvatarData struct {
	AvatarURL string `json:"avatarUrl"`
}
