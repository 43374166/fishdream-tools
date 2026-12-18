package dashboard

import (
	"fmt"
	"math"
	"math/rand"
	"net/http"
	"sort"
	"sync"
	"time"

	"github.com/gin-gonic/gin"
)

// 包纱厂设备数量
const machineCount = 37

var (
	dashboardBaseOnce sync.Once
	dashboardBase     []Machine
)

// dashboardMachines 初始化 37 台设备的静态基础数据（仅初始化一次）。
// 每次请求会在基础数据上叠加轻微的随机波动，以模拟"动态更新"。
func dashboardMachines() []Machine {
	dashboardBaseOnce.Do(func() {
		dashboardBase = make([]Machine, 0, machineCount)
		for i := 1; i <= machineCount; i++ {
			status := MachineRunning
			switch i {
			case 5, 12, 21:
				status = MachineError
			case 8, 15, 28, 33:
				status = MachineIdle
			case 31, 37:
				status = MachineOffline
			}
			dashboardBase = append(dashboardBase, Machine{
				ID:         fmt.Sprintf("M-%03d", i),
				Name:       fmt.Sprintf("包纱机台-%02d", i),
				Status:     status,
				UpdateTime: time.Now().Format(time.RFC3339),
			})
		}
	})
	return dashboardBase
}

// buildDashboardOverview 构造大屏总览数据（静态模拟 + 轻微随机波动）。
func buildDashboardOverview() DashboardOverview {
	base := dashboardMachines()
	machines := make([]Machine, len(base))
	for i, m := range base {
		machines[i] = m
		machines[i].UpdateTime = time.Now().Format(time.RFC3339)

		switch m.Status {
		case MachineRunning:
			machines[i].Speed = 600 + rand.Intn(401) // 600-1000 r/min
			machines[i].Temperature = round1(22 + rand.Float64()*6)
			machines[i].Efficiency = round1(70 + rand.Float64()*29)
			machines[i].OutputToday = 300 + rand.Intn(700)
			machines[i].BrokenEnds = rand.Intn(3)
		case MachineIdle:
			machines[i].Speed = 0
			machines[i].Temperature = round1(22 + rand.Float64()*4)
			machines[i].Efficiency = 0
			machines[i].OutputToday = 0
			machines[i].BrokenEnds = 0
		case MachineError:
			machines[i].Speed = 0
			machines[i].Temperature = round1(24 + rand.Float64()*4)
			machines[i].Efficiency = 0
			machines[i].OutputToday = 200 + rand.Intn(400)
			machines[i].BrokenEnds = 1 + rand.Intn(4)
		case MachineOffline:
			machines[i].Speed = 0
			machines[i].Temperature = round1(20 + rand.Float64()*3)
			machines[i].Efficiency = 0
			machines[i].OutputToday = 0
			machines[i].BrokenEnds = 0
		}
	}

	// 环境监测
	environment := Environment{
		Temperature: round1(22 + rand.Float64()*6),
		Humidity:    round1(45 + rand.Float64()*20),
	}

	// 断头率趋势：最近 4 小时，每 10 分钟一个采样点
	now := time.Now()
	trend := make([]TrendPoint, 24)
	var totalBroken int
	for _, m := range machines {
		totalBroken += m.BrokenEnds
	}
	for i := 0; i < 24; i++ {
		t := now.Add(-time.Duration(24-i) * 10 * time.Minute)
		count := rand.Intn(12)
		if i == 23 {
			count = totalBroken // 最新点回显当前断头总数
		}
		trend[i] = TrendPoint{
			Time:  t.Format("15:04"),
			Count: count,
		}
	}

	// 实时告警
	alarms := make([]Alarm, 0)
	for _, m := range machines {
		if m.Status == MachineError {
			alarms = append(alarms, Alarm{
				MachineID: m.ID,
				Message:   "设备故障，已停机保护",
				Level:     "error",
				Time:      time.Now().Format("15:04:05"),
			})
		} else if m.BrokenEnds > 0 {
			alarms = append(alarms, Alarm{
				MachineID: m.ID,
				Message:   fmt.Sprintf("断头超标（%d 根），请及时处理", m.BrokenEnds),
				Level:     "warning",
				Time:      time.Now().Format("15:04:05"),
			})
		}
	}
	// 新的排在前面
	for i, j := 0, len(alarms)-1; i < j; i, j = i+1, j-1 {
		alarms[i], alarms[j] = alarms[j], alarms[i]
	}

	// 效率红黑榜（仅统计有效率值的运行设备）
	var effItems []EfficiencyItem
	for _, m := range machines {
		if m.Efficiency > 0 {
			effItems = append(effItems, EfficiencyItem{
				MachineID:  m.ID,
				Name:       m.Name,
				Efficiency: m.Efficiency,
			})
		}
	}
	sort.Slice(effItems, func(i, j int) bool {
		return effItems[i].Efficiency > effItems[j].Efficiency
	})
	ranking := Ranking{}
	if len(effItems) >= 3 {
		ranking.Top = effItems[:3]
		ranking.Bottom = effItems[len(effItems)-3:]
	} else {
		ranking.Top = effItems
		ranking.Bottom = effItems
	}

	// 状态汇总
	summary := Summary{Total: len(machines)}
	totalOutput := 0
	for _, m := range machines {
		switch m.Status {
		case MachineRunning:
			summary.Running++
		case MachineIdle:
			summary.Idle++
		case MachineError:
			summary.Error++
		case MachineOffline:
			summary.Offline++
		}
		totalOutput += m.OutputToday
	}
	summary.OutputToday = totalOutput

	return DashboardOverview{
		Environment: environment,
		Trend:       trend,
		Machines:    machines,
		Alarms:      alarms,
		Ranking:     ranking,
		Summary:     summary,
	}
}

// round1 保留一位小数
func round1(v float64) float64 {
	return math.Round(v*10) / 10
}

// OverviewHandler 大屏总览接口（静态模拟数据，无数据库）。
// @Summary 获取包纱智造大屏总览数据
// @Tags 大屏
// @Produce json
// @Success 200 {object} DashboardOverview
// @Router /dashboard/overview [get]
func OverviewHandler(c *gin.Context) {
	data := buildDashboardOverview()
	c.JSON(http.StatusOK, gin.H{
		"code": http.StatusOK,
		"msg":  "ok",
		"data": data,
	})
}
