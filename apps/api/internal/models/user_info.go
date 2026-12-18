package models

// UserExtInfo 用户扩展信息模型
//
// ⚠️ created_at / updated_at 同样是 timestamp 列（DEFAULT CURRENT_TIMESTAMP /
// ON UPDATE CURRENT_TIMESTAMP），不能加 autoCreateTime / autoUpdateTime：
// 与 models.User 一样，GORM 会把 time.Time 塞进 string 字段并抛
// 「failed to set value time.Time to field ...」。
// 当前写入路径（system.Repository.UpsertExt）用 map，不受影响，
// 这里去掉标记是为了避免以后有人改成 Create(&UserExtInfo{}) 时踩同一个坑。
type UserExtInfo struct {
	ID        int64  `gorm:"column:id;primaryKey;autoIncrement" json:"id"`
	UserID    int64  `gorm:"column:user_id;not null;uniqueIndex" json:"userId"`
	Nickname  string `gorm:"column:nickname;size:50;default:''" json:"nickname"`
	Avatar    string `gorm:"column:avatar;size:255;default:''" json:"avatar"`
	Gender    int8   `gorm:"column:gender;default:0" json:"gender"` // 0-未知 1-男 2-女
	Birthday  string `gorm:"column:birthday" json:"birthday"`
	Signature string `gorm:"column:signature;size:255;default:''" json:"signature"`
	CreatedAt string `gorm:"column:created_at" json:"createdAt"`
	UpdatedAt string `gorm:"column:updated_at" json:"updatedAt"`
}

// TableName 指定表名
func (UserExtInfo) TableName() string {
	return "sys_users_info"
}
