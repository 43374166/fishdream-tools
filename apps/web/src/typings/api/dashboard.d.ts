/**
 * Namespace Api
 *
 * All backend api type
 */
declare namespace Api {
  /**
   * namespace Dashboard
   *
   * backend api module: "Dashboard" (包纱智造大屏)
   */
  namespace Dashboard {
    /** 设备状态 */
    type MachineStatus = "running" | "idle" | "error" | "offline";

    /** 设备（包纱机台） */
    interface Machine {
      id: string; // 机台号，如 M-001
      name: string; // 机台名称，如 包纱机台-01
      status: MachineStatus; // 状态
      speed: number; // 当前转速 (r/min)
      temperature: number; // 设备温度 (℃)
      efficiency: number; // 当前效率 (%)
      output_today: number; // 今日累计产量 (公斤)
      broken_ends: number; // 当前断头数量
      update_time: string; // 更新时间 (ISO 8601)
    }

    /** 环境监测数据 */
    interface Environment {
      temperature: number; // 车间温度 (℃)
      humidity: number; // 车间湿度 (%)
    }

    /** 断头率趋势点 */
    interface TrendPoint {
      time: string; // 时间 (HH:MM)
      count: number; // 断头数量
    }

    /** 实时告警 */
    interface Alarm {
      machine_id: string; // 机台号
      message: string; // 告警信息
      level: string; // 告警级别
      time: string; // 告警时间
    }

    /** 效率榜单项 */
    interface EfficiencyItem {
      machine_id: string; // 机台号
      name: string; // 机台名称
      efficiency: number; // 效率 (%)
    }

    /** 效率红黑榜 */
    interface Ranking {
      top: EfficiencyItem[]; // TOP3
      bottom: EfficiencyItem[]; // BOTTOM3
    }

    /** 设备状态汇总 */
    interface Summary {
      total: number; // 设备总数
      running: number; // 运行中
      idle: number; // 待料
      error: number; // 故障
      offline: number; // 离线
      output_today: number; // 今日总产量 (公斤)
    }

    /** 大屏总览数据 */
    interface DashboardOverview {
      environment: Environment; // 环境监测
      trend: TrendPoint[]; // 断头率趋势
      machines: Machine[]; // 37 台设备
      alarms: Alarm[]; // 实时告警
      ranking: Ranking; // 效率红黑榜
      summary: Summary; // 状态汇总
    }
  }
}
