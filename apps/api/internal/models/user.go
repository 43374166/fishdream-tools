package models

// User 用户模型
//
// ⚠️ Password 使用 json:"-"：密码哈希绝不能出现在任何 API 响应中。
// 历史实现中该字段带 json:"password"，导致 /system/user/list 把全站 bcrypt 哈希
// 返回给前端（XSS/日志留存都会造成二次泄露，且哈希可离线爆破）。
//
// ⚠️ createdAt / updatedAt 是 timestamp 列（DEFAULT CURRENT_TIMESTAMP /
// ON UPDATE CURRENT_TIMESTAMP），这里**不能**加 gorm 的 autoCreateTime /
// autoUpdateTime：那两个标记只对 time.Time / int 字段生效，GORM 会把
// NowFunc() 返回的 time.Time 直接塞进 string 字段，于是在
// callbacks/create.go 的 field.Set 处报
//
//	failed to set value time.Time to field CreatedAt
//
// 整个 INSERT 失败（新增用户必现）。取值交给数据库默认值即可，
// 需要显式控制格式时用 internal/system 的 nowText() 写 map。
type User struct {
	ID            int64  `gorm:"column:id;primaryKey;autoIncrement" json:"id"`
	Username      string `gorm:"column:username;size:50;not null" json:"username"`
	Password      string `gorm:"column:password;size:100;not null" json:"-"`
	Email         string `gorm:"column:email;size:100" json:"email"`
	Phone         string `gorm:"column:phone;size:20" json:"phone"`
	Status        int8   `gorm:"column:status;default:1" json:"status"`
	LastLoginTime string `gorm:"column:lastLoginTime" json:"lastLoginTime"`
	CreatedAt     string `gorm:"column:createdAt" json:"createdAt"`
	UpdatedAt     string `gorm:"column:updatedAt" json:"updatedAt"`
}

// TableName 指定表名
func (User) TableName() string {
	return "sys_users"
}
