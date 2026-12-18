import React, { useEffect, useRef } from "react";
import * as echarts from "echarts/core";
import {
  BarChart,
  LineChart,
  GaugeChart,
  PieChart,
} from "echarts/charts";
import {
  TitleComponent,
  TooltipComponent,
  GridComponent,
  DatasetComponent,
  TransformComponent,
  LegendComponent,
} from "echarts/components";
import { LabelLayout, UniversalTransition } from "echarts/features";
import { CanvasRenderer } from "echarts/renderers";

// 大屏用到的 ECharts 模块（按需注册，全局累积生效）
echarts.use([
  TitleComponent,
  TooltipComponent,
  GridComponent,
  DatasetComponent,
  TransformComponent,
  LegendComponent,
  BarChart,
  LineChart,
  GaugeChart,
  PieChart,
  LabelLayout,
  UniversalTransition,
  CanvasRenderer,
]);

interface DashboardChartProps {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- ECharts option 由各图表构建，使用 any 灵活承载
  option: any;
  style?: React.CSSProperties;
  className?: string;
}

/**
 * 大屏专用 ECharts 容器：自适应尺寸、窗口 resize + ResizeObserver 双保险，
 * 轮询更新时以 notMerge 方式整体替换配置。
 */
const DashboardChart: React.FC<DashboardChartProps> = ({ option, style, className }) => {
  const domRef = useRef<HTMLDivElement>(null);
  const instanceRef = useRef<echarts.ECharts | null>(null);

  useEffect(() => {
    const el = domRef.current;
    if (!el) return;

    const instance = echarts.init(el);
    instanceRef.current = instance;

    const handleResize = () => instance.resize();
    window.addEventListener("resize", handleResize);

    const observer = new ResizeObserver(() => {
      instance.resize();
    });
    observer.observe(el);

    return () => {
      window.removeEventListener("resize", handleResize);
      observer.disconnect();
      instance.dispose();
      instanceRef.current = null;
    };
  }, []);

  useEffect(() => {
    instanceRef.current?.setOption(option, true);
  }, [option]);

  return <div ref={domRef} className={className} style={style} />;
};

export default DashboardChart;
