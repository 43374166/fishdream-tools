package dashboard

// MachineStatus 设备状态枚举
type MachineStatus string

const (
	MachineRunning MachineStatus = "running"
	MachineIdle    MachineStatus = "idle"
	MachineError   MachineStatus = "error"
	MachineOffline MachineStatus = "offline"
)

// Machine 包纱机台设备
type Machine struct {
	ID          string        `json:"id"`           // 机台号，如 M-001
	Name        string        `json:"name"`         // 机台名称，如 包纱机台-01
	Status      MachineStatus `json:"status"`       // 状态 running | idle | error | offline
	Speed       int           `json:"speed"`        // 当前转速 (r/min)
	Temperature float64       `json:"temperature"`  // 设备温度 (℃)
	Efficiency  float64       `json:"efficiency"`   // 当前效率 (%)
	OutputToday int           `json:"output_today"` // 今日累计产量 (公斤)
	BrokenEnds  int           `json:"broken_ends"`  // 当前断头数量
	UpdateTime  string        `json:"update_time"`  // 更新时间 (ISO 8601)
}

// Environment 环境监测数据
type Environment struct {
	Temperature float64 `json:"temperature"` // 车间温度 (℃)
	Humidity    float64 `json:"humidity"`    // 车间湿度 (%)
}

// TrendPoint 断头率趋势点
type TrendPoint struct {
	Time  string `json:"time"`  // 时间 (HH:MM)
	Count int    `json:"count"` // 断头数量
}

// Alarm 实时告警
type Alarm struct {
	MachineID string `json:"machine_id"` // 机台号
	Message   string `json:"message"`    // 告警信息
	Level     string `json:"level"`      // 告警级别
	Time      string `json:"time"`       // 告警时间
}

// EfficiencyItem 效率榜单项
type EfficiencyItem struct {
	MachineID  string  `json:"machine_id"` // 机台号
	Name       string  `json:"name"`       // 机台名称
	Efficiency float64 `json:"efficiency"` // 效率 (%)
}

// Ranking 效率红黑榜
type Ranking struct {
	Top    []EfficiencyItem `json:"top"`    // TOP3
	Bottom []EfficiencyItem `json:"bottom"` // BOTTOM3
}

// Summary 设备状态汇总
type Summary struct {
	Total       int `json:"total"`        // 设备总数
	Running     int `json:"running"`      // 运行中
	Idle        int `json:"idle"`         // 待料
	Error       int `json:"error"`        // 故障
	Offline     int `json:"offline"`      // 离线
	OutputToday int `json:"output_today"` // 今日总产量 (公斤)
}

// DashboardOverview 大屏总览数据
type DashboardOverview struct {
	Environment Environment  `json:"environment"` // 环境监测
	Trend       []TrendPoint `json:"trend"`       // 断头率趋势
	Machines    []Machine    `json:"machines"`    // 37 台设备
	Alarms      []Alarm      `json:"alarms"`      // 实时告警
	Ranking     Ranking      `json:"ranking"`     // 效率红黑榜
	Summary     Summary      `json:"summary"`     // 状态汇总
}
