import React, { useEffect, useMemo, useState } from "react";
import DashboardChart from "./components/Chart";
import { fetchDashboardOverview } from "@/api/Dashboard";
import "./index.scss";

// 状态 -> 展示文案与颜色
const STATUS_META: Record<
  Api.Dashboard.MachineStatus,
  { label: string; color: string }
> = {
  running: { label: "运行中", color: "#00FF88" },
  idle: { label: "待料", color: "#FBBF24" },
  error: { label: "故障", color: "#FF4D4F" },
  offline: { label: "离线", color: "#64748B" },
};

const INITIAL_DATA: Api.Dashboard.DashboardOverview = {
  environment: { temperature: 0, humidity: 0 },
  trend: [],
  machines: [],
  alarms: [],
  ranking: { top: [], bottom: [] },
  summary: { total: 0, running: 0, idle: 0, error: 0, offline: 0, output_today: 0 },
};

// 基础仪表盘配置（温度/湿度共用，通过覆盖差异字段区分）
const GAUGE_BASE = {
  type: "gauge",
  min: 0,
  startAngle: 210,
  endAngle: -30,
  radius: "46%",
  splitNumber: 5,
  progress: { show: true, width: 8 },
  axisLine: { lineStyle: { width: 12, color: [[1, "rgba(0, 212, 255, 0.15)"]] } },
  axisTick: { length: 3, lineStyle: { color: "rgba(0, 212, 255, 0.35)" } },
  splitLine: { length: 6, lineStyle: { color: "rgba(0, 212, 255, 0.35)" } },
  axisLabel: { color: "#94A3B8", fontSize: 9, distance: 12 },
  pointer: { icon: "circle", length: "58%", width: 5, itemStyle: { color: "#00D4FF" } },
  anchor: { show: true, size: 6, itemStyle: { color: "#00D4FF" } },
  detail: {
    valueAnimation: true,
    offsetCenter: [0, "42%"],
    color: "#E0F2FE",
    fontSize: 16,
    fontWeight: "bold",
  },
  title: { offsetCenter: [0, "72%"], color: "#94A3B8", fontSize: 11 },
  data: [],
};

function buildGaugeOption(env: Api.Dashboard.Environment): Record<string, unknown> {
  const tempDetail = {
    ...GAUGE_BASE.detail,
    formatter: (v: number) => `${v.toFixed(1)}℃`,
  };
  const humDetail = {
    ...GAUGE_BASE.detail,
    formatter: (v: number) => `${v.toFixed(1)}%`,
  };

  return {
    backgroundColor: "transparent",
    series: [
      {
        ...GAUGE_BASE,
        max: 45,
        center: ["25%", "58%"],
        progress: { show: true, width: 8, itemStyle: { color: "#00D4FF" } },
        detail: tempDetail,
        title: { ...GAUGE_BASE.title, offsetCenter: [0, "68%"] },
        data: [{ value: env.temperature, name: "车间温度" }],
      },
      {
        ...GAUGE_BASE,
        max: 100,
        center: ["75%", "58%"],
        progress: { show: true, width: 8, itemStyle: { color: "#7AFFC2" } },
        detail: humDetail,
        title: { ...GAUGE_BASE.title, offsetCenter: [0, "68%"] },
        data: [{ value: env.humidity, name: "车间湿度" }],
      },
    ],
  };
}

function buildTrendOption(trend: Api.Dashboard.TrendPoint[]): Record<string, unknown> {
  return {
    backgroundColor: "transparent",
    grid: { top: 26, left: 42, right: 16, bottom: 26 },
    tooltip: { trigger: "axis" },
    xAxis: {
      type: "category",
      boundaryGap: false,
      data: trend.map((p) => p.time),
      axisLabel: { color: "#94A3B8", fontSize: 10 },
      axisLine: { lineStyle: { color: "rgba(0, 212, 255, 0.2)" } },
    },
    yAxis: {
      type: "value",
      name: "断头/根",
      nameTextStyle: { color: "#94A3B8", fontSize: 10 },
      axisLabel: { color: "#94A3B8", fontSize: 10 },
      splitLine: { lineStyle: { color: "rgba(0, 212, 255, 0.08)" } },
    },
    series: [
      {
        name: "断头数",
        type: "line",
        smooth: true,
        symbol: "circle",
        symbolSize: 5,
        data: trend.map((p) => p.count),
        lineStyle: { color: "#FF6B6B", width: 2 },
        itemStyle: { color: "#FF6B6B" },
        areaStyle: {
          color: {
            type: "linear",
            x: 0,
            y: 0,
            x2: 0,
            y2: 1,
            colorStops: [
              { offset: 0, color: "rgba(255, 107, 107, 0.35)" },
              { offset: 1, color: "rgba(255, 107, 107, 0.02)" },
            ],
          },
        },
      },
    ],
  };
}

function buildRankingOption(
  ranking: Api.Dashboard.Ranking
): Record<string, unknown> {
  // 黑榜（红）与红榜（绿）纵向对比，红榜在顶部
  const items = [
    ...ranking.bottom.map((i) => ({
      name: i.name,
      value: i.efficiency,
      itemStyle: { color: "#FF4D4F" },
    })),
    ...ranking.top.map((i) => ({
      name: i.name,
      value: i.efficiency,
      itemStyle: { color: "#00FF88" },
    })),
  ];

  return {
    backgroundColor: "transparent",
    grid: { top: 12, left: 84, right: 40, bottom: 12 },
    tooltip: { trigger: "axis", axisPointer: { type: "shadow" } },
    xAxis: {
      type: "value",
      max: 100,
      splitLine: { lineStyle: { color: "rgba(0, 212, 255, 0.08)" } },
      axisLabel: { color: "#94A3B8", fontSize: 10 },
    },
    yAxis: {
      type: "category",
      data: items.map((i) => i.name),
      axisLabel: { color: "#E0F2FE", fontSize: 11 },
      axisLine: { lineStyle: { color: "rgba(0, 212, 255, 0.2)" } },
    },
    series: [
      {
        type: "bar",
        data: items,
        barWidth: 12,
        label: {
          show: true,
          position: "right",
          color: "#E0F2FE",
          fontSize: 11,
          formatter: "{c}%",
        },
      },
    ],
  };
}

function pad2(n: number): string {
  return n.toString().padStart(2, "0");
}

function formatTime(d: Date): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(
    d.getHours()
  )}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`;
}

// 设备卡片
const MachineCard: React.FC<{ machine: Api.Dashboard.Machine }> = ({ machine }) => {
  const meta = STATUS_META[machine.status];
  const dotCount = Math.min(machine.broken_ends, 3);
  const overflow = machine.broken_ends > 3 ? machine.broken_ends - 3 : 0;

  return (
    <div className="machine-card" style={{ borderLeftColor: meta.color }}>
      <div className="machine-card__head">
        <span className="machine-card__id">{machine.id}</span>
        <span
          className="machine-card__status"
          style={{ color: meta.color, borderColor: meta.color }}
        >
          {meta.label}
        </span>
      </div>

      <div className="machine-card__speed">
        <span className="machine-card__speed-val">{machine.speed}</span>
        <span className="machine-card__speed-unit">r/min</span>
      </div>

      <div className="machine-card__foot">
        <div className="broken-dots" title={`断头 ${machine.broken_ends} 根`}>
          {[0, 1, 2].map((i) => (
            <span
              key={i}
              className={`broken-dots__dot ${i < dotCount ? "is-on" : ""}`}
              style={{ backgroundColor: i < dotCount ? "#FF4D4F" : "rgba(255, 77, 79, 0.2)" }}
            />
          ))}
          {overflow > 0 && <span className="broken-dots__overflow">+{overflow}</span>}
        </div>
        <span className="machine-card__out">{machine.output_today}kg</span>
      </div>
    </div>
  );
};

// 状态汇总条
const SummaryStrip: React.FC<{ s: Api.Dashboard.Summary }> = ({ s }) => {
  const cells = [
    { label: "设备总数", value: s.total, color: "#00D4FF" },
    { label: "运行中", value: s.running, color: "#00FF88" },
    { label: "待料", value: s.idle, color: "#FBBF24" },
    { label: "故障", value: s.error, color: "#FF4D4F" },
    { label: "离线", value: s.offline, color: "#64748B" },
    { label: "今日产量", value: `${s.output_today}kg`, color: "#E0F2FE" },
  ];
  return (
    <div className="summary-strip">
      {cells.map((c) => (
        <div className="summary-strip__cell" key={c.label}>
          <span className="summary-strip__value" style={{ color: c.color }}>
            {c.value}
          </span>
          <span className="summary-strip__label">{c.label}</span>
        </div>
      ))}
    </div>
  );
};

const Dashboard: React.FC = () => {
  const [data, setData] = useState<Api.Dashboard.DashboardOverview>(INITIAL_DATA);
  const [now, setNow] = useState(() => new Date());

  // 轮询后端大屏接口（2.5s 刷新一次）
  useEffect(() => {
    let mounted = true;
    const load = async () => {
      try {
        // request 封装返回 { data, error, response }，这里取 payload
        const res = await fetchDashboardOverview();
        if (mounted && res.data) setData(res.data);
      } catch {
        // 请求失败时保留上一次数据，避免大屏闪空
      }
    };
    load();
    const timer = setInterval(load, 2500);
    return () => {
      mounted = false;
      clearInterval(timer);
    };
  }, []);

  // 每秒刷新时钟
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const gaugeOption = useMemo(() => buildGaugeOption(data.environment), [data.environment]);
  const trendOption = useMemo(() => buildTrendOption(data.trend), [data.trend]);
  const rankingOption = useMemo(() => buildRankingOption(data.ranking), [data.ranking]);

  return (
    <div className="dashboard">
      <header className="dashboard-header">
        <div className="dashboard-header__title">🧵 包纱智造 · 数字工厂驾驶舱</div>
        <div className="dashboard-header__time">{formatTime(now)}</div>
      </header>

      <div className="dashboard-body">
        {/* 左栏：环境监测 + 断头率趋势 */}
        <section className="dashboard-col dashboard-col--left">
          <div className="panel">
            <div className="panel__title">环境监测</div>
            <DashboardChart option={gaugeOption} className="chart chart--gauge" />
          </div>
          <div className="panel">
            <div className="panel__title">断头率趋势（近4小时）</div>
            <DashboardChart option={trendOption} className="chart chart--trend" />
          </div>
        </section>

        {/* 中栏：37 台设备网格 */}
        <section className="dashboard-col dashboard-col--center">
          <SummaryStrip s={data.summary} />
          <div className="machine-grid">
            {data.machines.map((m) => (
              <MachineCard key={m.id} machine={m} />
            ))}
          </div>
        </section>

        {/* 右栏：实时告警 + 效率红黑榜 */}
        <section className="dashboard-col dashboard-col--right">
          <div className="panel panel--alarms">
            <div className="panel__title">实时告警</div>
            <div className="alarm-list">
              {data.alarms.length === 0 && (
                <div className="alarm-list__empty">暂无告警</div>
              )}
              {data.alarms.map((a, idx) => (
                <div className="alarm-item" key={`${a.machine_id}-${a.time}-${idx}`}>
                  <span
                    className={`alarm-item__dot ${a.level === "error" ? "is-error" : ""}`}
                  />
                  <span className="alarm-item__msg">
                    {a.machine_id} {a.message}
                  </span>
                  <span className="alarm-item__time">{a.time}</span>
                </div>
              ))}
            </div>
          </div>
          <div className="panel panel--ranking">
            <div className="panel__title">效率红黑榜（TOP3 / BOTTOM3）</div>
            <DashboardChart option={rankingOption} className="chart chart--ranking" />
          </div>
        </section>
      </div>
    </div>
  );
};

export default Dashboard;
