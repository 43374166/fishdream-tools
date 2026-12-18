// Package machine 实现纺织车间机台实时监管领域。
//
// 机台是「生产资源」，不随订单创建：每个登录用户固定拥有 37 台，
// 首次访问时按机型分组播种（1-13 为 234 锭、14-31 为 216 锭、32-37 为 320 锭）。
// 机台状态、当前订单与分配员工保存在 textile_machines，订单本身不反向依赖机台。
package machine

import (
	"time"

	"gorm.io/gorm"
)

// TimeLayout 与前端/其他模块一致。
const TimeLayout = "2006-01-02 15:04:05"

// 机台状态。
const (
	StatusRunning     = "running"
	StatusIdle        = "idle"
	StatusFault       = "fault"
	StatusMaintenance = "maintenance"
)

// Machine 机台实体。
type Machine struct {
	ID               *uint  `gorm:"primaryKey;type:int;column:id" json:"id"`
	UserID           int    `gorm:"type:int;column:user_id;not null;uniqueIndex:idx_textile_machine_user_no,priority:1" json:"userId"`
	MachineNo        int    `gorm:"type:int;column:machine_no;not null;uniqueIndex:idx_textile_machine_user_no,priority:2" json:"machineNo"`
	Model            int    `gorm:"type:int;column:model" json:"model"`
	SpindleCount     int    `gorm:"type:int;column:spindle_count" json:"spindleCount"`
	Zone             string `gorm:"type:varchar(16);column:zone" json:"zone"`
	Status           string `gorm:"type:varchar(24);column:status;index" json:"status"`
	CurrentOrderID   *uint  `gorm:"type:int;column:current_order_id" json:"currentOrderId"`
	CurrentOrderNo   string `gorm:"type:varchar(255);column:current_order_no" json:"currentOrderNo"`
	CurrentOrderSpec string `gorm:"type:varchar(255);column:current_order_spec" json:"currentOrderSpec"`
	EmployeeIDs      string `gorm:"type:varchar(255);column:employee_ids" json:"employeeIds"`
	Speed            int    `gorm:"type:int;column:speed" json:"speed"`
	StatusNote       string `gorm:"type:varchar(255);column:status_note" json:"statusNote"`
	RunStartedAt     string `gorm:"type:varchar(32);column:run_started_at" json:"runStartedAt"`
	CreateTime       string `gorm:"type:varchar(32);column:create_time" json:"createTime"`
	UpdateTime       string `gorm:"type:varchar(32);column:update_time" json:"updateTime"`
}

// TableName 指定表名。
func (Machine) TableName() string { return "textile_machines" }

// BeforeUpdate 刷新更新时间。
func (m *Machine) BeforeUpdate(_ *gorm.DB) error {
	m.UpdateTime = time.Now().Format(TimeLayout)
	return nil
}

// ModelForNo 返回机台号对应的机型、锭数与分区。
func ModelForNo(no int) (model, spindles int, zone string) {
	switch {
	case no >= 1 && no <= 13:
		return 234, 234, "A"
	case no >= 14 && no <= 31:
		return 216, 216, "B"
	default:
		return 320, 320, "C"
	}
}

// IsValidStatus 判断状态值是否合法。
func IsValidStatus(s string) bool {
	switch s {
	case StatusRunning, StatusIdle, StatusFault, StatusMaintenance:
		return true
	default:
		return false
	}
}
