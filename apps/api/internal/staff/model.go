// Package staff 实现纺织车间员工（人员档案）领域。
//
// 分层与 order 保持一致：handler 只解析参数，service 管业务规则，
// repository 管 SQL，model 只放实体。员工按登录用户隔离。
package staff

import (
	"time"

	"gorm.io/gorm"
)

// TimeLayout 与订单、系统模块保持一致的时间格式。
const TimeLayout = "2006-01-02 15:04:05"

// Employee 员工档案。
type Employee struct {
	ID         *uint  `gorm:"primaryKey;type:int;column:id" json:"id"`
	UserID     int    `gorm:"type:int;column:user_id;index;not null" json:"userId"`
	Name       string `gorm:"type:varchar(64);column:name;not null" json:"name"`
	EmployeeNo string `gorm:"type:varchar(64);column:employee_no" json:"employeeNo"`
	Phone      string `gorm:"type:varchar(32);column:phone" json:"phone"`
	Position   string `gorm:"type:varchar(64);column:position" json:"position"`
	Shift      string `gorm:"type:varchar(32);column:shift" json:"shift"`
	// 上下班时间使用 HH:mm，换班周期单位为天；两者都允许为空/0（未设置）。
	WorkStartTime string `gorm:"type:varchar(16);column:work_start_time" json:"workStartTime"`
	WorkEndTime   string `gorm:"type:varchar(16);column:work_end_time" json:"workEndTime"`
	ShiftDays     int    `gorm:"type:int;default:0;column:shift_days" json:"shiftDays"`
	Status        int    `gorm:"type:int;default:1;column:status" json:"status"`
	Remark        string `gorm:"type:varchar(255);column:remark" json:"remark"`
	CreateTime    string `gorm:"type:varchar(32);column:create_time" json:"createTime"`
	UpdateTime    string `gorm:"type:varchar(32);column:update_time" json:"updateTime"`
}

// TableName 指定表名。
func (Employee) TableName() string { return "textile_employees" }

// BeforeUpdate 刷新更新时间。
func (e *Employee) BeforeUpdate(_ *gorm.DB) error {
	e.UpdateTime = time.Now().Format(TimeLayout)
	return nil
}
