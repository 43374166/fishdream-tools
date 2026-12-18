package order

// 订单工艺计算（纯计算逻辑，不依赖 HTTP 与数据库，便于单元测试）。
//
// 说明：原先这些魔法数字散落在计算过程里（9000/1000/1440/216/0.3/feedRollerConstant/twistConstant/0.875），
// 其中 0.875 处注释自称「简化计算」，说明公式尚未经过工艺确认。
// 现统一提取为具名常量并标注含义；后续如需按机型配置，可迁到配置或工艺参数表。

import (
	"fmt"
	"strconv"
	"time"
)

const (
	// defaultStandardLength 标准长度（米）
	defaultStandardLength = 9000
	// defaultWeightConversion 重量换算系数
	defaultWeightConversion = 1000
	// defaultTimeDays 每日分钟数（24h*60）
	defaultTimeDays = 1440

	// 机型与锭数
	modelSpindle216 = 216
	modelSpindle234 = 234
	modelSpindle320 = 320

	// drawRatioOffsetModel216 机型 216 的拉比修正量
	drawRatioOffsetModel216 = 0.3

	// feedRollerConstant 喂入罗拉传动比系数
	feedRollerConstant = 3741.069
	// twistConstant 捻度传动比系数
	twistConstant = 1345.996
	// windingConstant 卷取传动比修正系数（原注释：根据实际公式调整）
	windingConstant = 0.875
)

// TimeLayout 统一的时间字符串格式（与接口返回、数据库字段一致）。
const TimeLayout = "2006-01-02 15:04:05"

// Calculate 执行全部工艺计算公式，输入与结果都在 order 上原地更新。
func Calculate(order *Order) error {
	// 空值检查
	if order.SpandexDenier == nil {
		return fmt.Errorf("氨纶纤度不能为空")
	}
	if order.NylonDenier == nil {
		return fmt.Errorf("锦纶纤度不能为空")
	}
	if order.DrawRatio == nil {
		return fmt.Errorf("拉比不能为空")
	}
	if order.FinishedRollWeight == nil {
		return fmt.Errorf("成品卷重不能为空")
	}
	if order.StartupDays == nil {
		return fmt.Errorf("单经开机消耗天数不能为空")
	}
	if order.WarpSets == nil {
		return fmt.Errorf("经纱付数不能为空")
	}

	spandexDenier := order.SpandexDenier

	nylonDenier := order.NylonDenier

	drawRatio := order.DrawRatio

	finishedRollWeight := order.FinishedRollWeight

	startupDays := order.StartupDays

	warpSets := order.WarpSets

	// 1. 计算综合纤度
	if *drawRatio == 0 {
		return fmt.Errorf("拉比不能为零")
	}
	compDenier := float64(*spandexDenier)/(*drawRatio) + float64(*nylonDenier)
	if compDenier <= 0 {
		return fmt.Errorf("综合纤度必须大于零")
	}
	order.ComprehensiveDenier = fmt.Sprintf("%.2f", compDenier)

	// 2. 计算落筒计长器
	downTubeCounter := (float64(*finishedRollWeight) * float64(order.StandardLength)) / compDenier
	if downTubeCounter <= 0 {
		return fmt.Errorf("落筒计长器计算结果必须大于零")
	}
	order.DownTubeCounter = fmt.Sprintf("%.2f", downTubeCounter)

	// 3. 计算出线速度
	if order.Twist == 0 {
		return fmt.Errorf("捻度不能为零")
	}
	outputSpeed := float64(order.SpindleSpeed) / order.Twist
	if outputSpeed <= 0 {
		return fmt.Errorf("出线速度必须大于零")
	}
	order.OutputSpeed = fmt.Sprintf("%.2f", outputSpeed)

	// 4. 计算设定计时器
	setTimer := downTubeCounter / outputSpeed
	if setTimer <= 0 {
		return fmt.Errorf("设定计时器计算结果必须大于零")
	}
	order.SetTimer = fmt.Sprintf("%.2f", setTimer)

	// 5. 计算单付经纱完成时间
	singleSetTime := setTimer/(60*24) + float64(*startupDays)
	if singleSetTime <= 0 {
		return fmt.Errorf("单付经纱完成时间必须大于零")
	}
	order.SingleSetTime = fmt.Sprintf("%.2f", singleSetTime)

	// 6. 计算多付经纱完成时间
	multiSetTime := float64(*warpSets) * singleSetTime
	if multiSetTime <= 0 {
		return fmt.Errorf("多付经纱完成时间必须大于零")
	}
	order.MultiSetTime = fmt.Sprintf("%.2f", multiSetTime)

	// 7. 计算喂入罗拉传动比 if order.Model == 216 那么drawRatio要减去0.3
	adjustedDrawRatio := 0.0
	if order.Model == modelSpindle216 {
		adjustedDrawRatio = *drawRatio - drawRatioOffsetModel216
	} else {
		adjustedDrawRatio = *drawRatio
	}
	feedRoller := feedRollerConstant / (order.Twist * adjustedDrawRatio)
	if feedRoller <= 0 {
		return fmt.Errorf("喂入罗拉传动比必须大于零")
	}
	order.FeedRoller = fmt.Sprintf("%.4f", feedRoller)

	// 8. 计算捻度传动比
	twistI := twistConstant / order.Twist
	if twistI <= 0 {
		return fmt.Errorf("捻度传动比必须大于零")
	}
	order.TwistI = fmt.Sprintf("%.4f", twistI)

	// 9. 计算卷取传动比 (简化计算)
	if order.C1 == nil || order.C2 == nil || order.C3 == nil || order.C4 == nil || *order.C1 <= 0 || *order.C2 <= 0 || *order.C3 <= 0 || *order.C4 <= 0 {
		return fmt.Errorf("C1 - C4 必须大于零")
	}
	windingI := (float64(*order.C1) * float64(*order.C3)) / (float64(*order.C2) * float64(*order.C4)) / windingConstant // 根据实际公式调整
	if windingI <= 0 {
		return fmt.Errorf("卷取传动比必须大于零")
	}
	order.WindingI = fmt.Sprintf("%.4f", windingI)

	// 10. 计算台日产量
	// 根据机型确定锭数
	var machineSpindles int
	switch order.Model {
	case modelSpindle216:
		machineSpindles = 216
	case modelSpindle234:
		machineSpindles = 234
	case modelSpindle320:
		machineSpindles = 320
	default:
		machineSpindles = 216 // 默认值
	}

	dailyOutput := (float64(order.SpindleSpeed) * compDenier * float64(order.TimeDays) * float64(machineSpindles)) /
		(float64(order.StandardLength) * order.Twist * float64(order.WeightConversion))
	if dailyOutput <= 0 {
		return fmt.Errorf("台日产量必须大于零")
	}
	order.DailyOutput = fmt.Sprintf("%.2f", dailyOutput)

	// 11. 获取月台日产量
	monthlyOutput := dailyOutput * float64(order.TimeMonths)
	if monthlyOutput <= 0 {
		return fmt.Errorf("月台日产量必须大于零")
	}
	order.MonthlyOutput = fmt.Sprintf("%.2f", monthlyOutput)

	// 基准时间（StartTime 由前端传入，格式不符时回落到当前时间，
	// 原实现忽略了解析错误直接使用零值时间，会导致预计结束时间变成 0001-01-01）
	baseTime, err := time.ParseInLocation(TimeLayout, order.StartTime, time.Local)
	if err != nil {
		return fmt.Errorf("开始时间格式应为 YYYY-MM-DD HH:mm:ss: %w", err)
	}

	// 要增加的分钟数
	minutesToAdd, err := strconv.ParseFloat(order.SetTimer, 64)
	if err != nil {
		return fmt.Errorf("SetTimer字段无法转换为float64: %v", err)
	}

	// 计算时间增量（转换为纳秒）
	duration := time.Duration(minutesToAdd * float64(time.Minute))

	// 计算最终时间
	resultTime := baseTime.Add(duration)
	order.ExpectedEndTime = resultTime.Format(TimeLayout)

	return nil
}
