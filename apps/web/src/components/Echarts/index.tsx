import * as echarts from 'echarts/core';
import {
  BarChart,
  LineChart,
  GaugeChart,
  PieChart
} from 'echarts/charts';
import {
  TitleComponent,
  TooltipComponent,
  GridComponent,
  // 数据集组件
  DatasetComponent,
  // 内置数据转换器组件 (filter, sort)
  TransformComponent
} from 'echarts/components';

import { LabelLayout, UniversalTransition } from 'echarts/features';
import { CanvasRenderer } from 'echarts/renderers';
import type {
  // 系列类型的定义后缀都为 SeriesOption
  BarSeriesOption,
  LineSeriesOption,
  GaugeSeriesOption,
  PieSeriesOption
} from 'echarts/charts';

import type {
  // 组件类型的定义后缀都为 ComponentOption
  TitleComponentOption,
  TooltipComponentOption,
  GridComponentOption,
  DatasetComponentOption
} from 'echarts/components';
import type {
  ComposeOption,
} from 'echarts/core';
import { useEffect, useRef } from 'react'
import React from 'react';
import { useSelector } from 'react-redux';
import { RootState } from '@/store/store';

// 通过 ComposeOption 来组合出一个只有必须组件和图表的 Option 类型
type ECOption = ComposeOption<
  | BarSeriesOption
  | LineSeriesOption
  | GaugeSeriesOption
  | PieSeriesOption
  | TitleComponentOption
  | TooltipComponentOption
  | GridComponentOption
  | DatasetComponentOption
>;

// 注册必须的组件
echarts.use([
  TitleComponent,
  TooltipComponent,
  GridComponent,
  DatasetComponent,
  TransformComponent,
  BarChart,
  LineChart,
  GaugeChart,
  PieChart,
  LabelLayout,
  UniversalTransition,
  CanvasRenderer
]);

interface EChartWrapperProps {
  option: ECOption;
  style?: React.CSSProperties;
}

const EChart: React.FC<EChartWrapperProps> = ({ option, style }) => {
  const chartRef = useRef<HTMLDivElement>(null);
  const chartInstance = useRef<echarts.ECharts | null>(null);
  const theme = useSelector((state: RootState) => state.theme.theme);

  useEffect(() => {
    if (!chartRef.current) return;

    chartInstance.current = echarts.init(chartRef.current, theme);

    // 响应式调整
    const resizeHandler = () => chartInstance.current?.resize();
    window.addEventListener('resize', resizeHandler);

    return () => {
      window.removeEventListener('resize', resizeHandler);
      chartInstance.current?.dispose();
    }
  }, [theme]);

  useEffect(() => {
    if (!chartInstance.current) return;
    chartInstance.current.setOption(option);
  }, [option]);

  return <div ref={chartRef} style={style} />;
};

export default EChart;
