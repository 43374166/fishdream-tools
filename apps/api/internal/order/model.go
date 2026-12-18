// Package order 实现工厂订单领域：实体、工艺计算、数据访问、业务编排与 HTTP 接口。
//
// 分层约定（其余领域逐步对齐）：
//
//	handler    —— 只做参数解析与响应封装，不出现 SQL
//	service    —— 业务规则与归属校验，不依赖 gin
//	repository —— 全部 SQL，返回领域对象
//	calc       —— 纯计算，可独立单测
package order

import (
	"time"

	"gorm.io/gorm"
)

// Order 工厂订单实体（原 models.Order，随领域迁移至此）。
type Order struct {
	ID                  *uint    `gorm:"primaryKey;type:int;column:id" json:"id"`
	UserID              int      `gorm:"type:int;column:user_id" json:"userId"`
	OrderNo             string   `gorm:"type:varchar(255);uniqueIndex;column:order_no" json:"orderNo"`
	TotalCount          string   `gorm:"type:varchar(255);column:total_count" json:"totalCount"`
	Model               int      `gorm:"type:int;column:model" json:"model"`
	WarpCount           *int     `gorm:"type:int;column:warp_count" json:"warpCount"`
	WarpWeight          *int     `gorm:"type:int;column:warp_weight" json:"warpWeight"`
	WarpSets            *int     `gorm:"type:int ;column:warp_sets" json:"warpSets"`
	SingleSetTime       string   `gorm:"type:varchar(255);column:single_set_time" json:"singleSetTime"`
	StartupDays         *int     `gorm:"type:int;column:startup_days" json:"startupDays"`
	MultiSetTime        string   `gorm:"type:varchar(255);column:multi_set_time" json:"multiSetTime"`
	WeftWeight          string   `gorm:"type:varchar(255);column:weft_weight" json:"weftWeight"`
	Specification       string   `gorm:"type:varchar(255);column:specification" json:"specification"`
	BatchNo             string   `gorm:"type:varchar(255);column:batch_no" json:"batchNo"`
	TwistDirection      string   `gorm:"type:varchar(255);column:twist_direction" json:"twistDirection"`
	SpindleSpeed        int      `gorm:"type:int;column:spindle_speed" json:"spindleSpeed"`
	Twist               float64  `gorm:"type:decimal(65,2);column:twist" json:"twist"`
	DrawRatio           *float64 `gorm:"type:float;column:draw_ratio" json:"drawRatio"`
	FeedRoller          string   `gorm:"type:varchar(255);column:feed_roller" json:"feedRoller"`
	TwistI              string   `gorm:"type:varchar(255);column:twist_i" json:"twistI"`
	WindingI            string   `gorm:"type:varchar(255);column:winding_i" json:"windingI"`
	A1                  *int     `gorm:"type:int;column:a1" json:"a1"`
	A2                  *int     `gorm:"type:int;column:a2" json:"a2"`
	A3                  *int     `gorm:"type:int;column:a3" json:"a3"`
	A4                  *int     `gorm:"type:int;column:a4" json:"a4"`
	B1                  *int     `gorm:"type:int;column:b1" json:"b1"`
	B2                  *int     `gorm:"type:int;column:b2" json:"b2"`
	B3                  *int     `gorm:"type:int;column:b3" json:"b3"`
	B4                  *int     `gorm:"type:int;column:b4" json:"b4"`
	C1                  *int     `gorm:"type:int;column:c1" json:"c1"`
	C2                  *int     `gorm:"type:int;column:c2" json:"c2"`
	C3                  *int     `gorm:"type:int;column:c3" json:"c3"`
	C4                  *int     `gorm:"type:int;column:c4" json:"c4"`
	SpandexDenier       *int     `gorm:"type:int;column:spandex_denier" json:"spandexDenier"`
	NylonDenier         *int     `gorm:"type:int;column:nylon_denier" json:"nylonDenier"`
	NylonBatchNo        string   `gorm:"type:varchar(255);column:nylon_batch_no" json:"nylonBatchNo"`
	NylonTubeColor      string   `gorm:"type:varchar(255);column:nylon_tube_color" json:"nylonTubeColor"`
	NylonTwistDirection string   `gorm:"type:varchar(255);column:nylon_twist_direction" json:"nylonTwistDirection"`
	SpandexBatchNo      string   `gorm:"type:varchar(255);column:spandex_batch_no" json:"spandexBatchNo"`
	SpandexTubeColor    string   `gorm:"type:varchar(255);column:spandex_tube_color" json:"spandexTubeColor"`
	AluminumTubeSize    string   `gorm:"type:varchar(255);column:aluminum_tube_size" json:"aluminumTubeSize"`
	DownTubeCounter     string   `gorm:"type:varchar(255);column:down_tube_counter" json:"downTubeCounter"`
	FinishedRollWeight  *int     `gorm:"type:int;column:finished_roll_weight" json:"finishedRollWeight"`
	SetTimer            string   `gorm:"type:varchar(255);column:set_timer" json:"setTimer"`
	GuidePosition       string   `gorm:"type:varchar(255);column:guide_position" json:"guidePosition"`
	FinishedTubeColor   string   `gorm:"type:varchar(255);column:finished_tube_color" json:"finishedTubeColor"`
	DailyOutput         string   `gorm:"type:varchar(255);column:daily_output" json:"dailyOutput"`
	MonthlyOutput       string   `gorm:"type:varchar(255);column:monthly_output" json:"monthlyOutput"`
	StandardLength      int      `gorm:"type:int;default:9000;column:standard_length" json:"standardLength"`
	WeightConversion    int      `gorm:"type:int;default:1000;column:weight_conversion" json:"weightConversion"`
	ComprehensiveDenier string   `gorm:"type:varchar(255);column:comprehensive_denier" json:"comprehensiveDenier"`
	OutputSpeed         string   `gorm:"type:varchar(255);column:output_speed" json:"outputSpeed"`
	TimeDays            int      `gorm:"type:int;default:1440;column:time_days" json:"timeDays"`
	TimeMonths          int      `gorm:"type:int;column:time_months" json:"timeMonths"`
	Remark              string   `gorm:"type:text;column:remark" json:"remark"`
	// EmployeeIDs 订单分配员工，逗号分隔的员工 ID（textile_employees.id）。
	// 员工姓名由前端按人员列表解析，避免档案改名后出现两份不一致的数据。
	EmployeeIDs     string `gorm:"type:varchar(255);column:employee_ids" json:"employeeIds"`
	Images          string `gorm:"type:text;column:images" json:"images"`
	StartTime       string `gorm:"type:varchar(255);column:start_time" json:"startTime"`
	EndTime         string `gorm:"type:varchar(255);column:end_time" json:"endTime"`
	ExpectedEndTime string `gorm:"type:varchar(255);column:expected_end_time" json:"expectedEndTime"`
	CreateTime      string `gorm:"autoCreateTime;column:create_time" json:"createTime"`
	UpdateTime      string `gorm:"autoUpdateTime;column:update_time" json:"updateTime"`
}

// TableName 指定表名。
func (Order) TableName() string { return "orders" }

// BeforeUpdate 在 GORM 执行 Update/Updates 前自动刷新更新时间。
func (o *Order) BeforeUpdate(tx *gorm.DB) error {
	o.UpdateTime = time.Now().Format("2006-01-02 15:04:05")
	return nil
}
