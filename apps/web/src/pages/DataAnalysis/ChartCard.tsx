import React, { useEffect, useMemo, useRef } from 'react';
import * as echarts from 'echarts/core';
import { BarChart, LineChart, PieChart, ScatterChart } from 'echarts/charts';
import {
  DataZoomComponent,
  GridComponent,
  LegendComponent,
  TitleComponent,
  TooltipComponent,
} from 'echarts/components';
import { LabelLayout } from 'echarts/features';
import { CanvasRenderer } from 'echarts/renderers';
import type { ChartData, ChartSpec } from './types';

echarts.use([
  BarChart,
  LineChart,
  PieChart,
  ScatterChart,
  GridComponent,
  TooltipComponent,
  LegendComponent,
  DataZoomComponent,
  TitleComponent,
  LabelLayout,
  CanvasRenderer,
]);

interface Props {
  spec: ChartSpec;
  data: ChartData;
  dark: boolean;
  accent: string;
  onRemove?: () => void;
}

function buildOption(spec: ChartSpec, data: ChartData, dark: boolean, accent: string): any {
  const ink = dark ? '#eef0f4' : '#1a1d24';
  const muted = dark ? '#8f97a5' : '#6a7382';
  const line = dark ? 'rgba(255,255,255,.09)' : 'rgba(18,24,38,.1)';
  const palette = [accent, '#5b9cff', '#ff8a5c', '#4ed2a1', '#b68cff', '#f06f93', '#ffd166', '#5bd9e6'];
  const base: any = {
    backgroundColor: 'transparent',
    color: palette,
    animationDuration: 520,
    animationEasing: 'cubicOut',
    textStyle: { fontFamily: '-apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC",sans-serif', color: ink },
    tooltip: {
      trigger: spec.type === 'pie' || spec.type === 'scatter' ? 'item' : 'axis',
      backgroundColor: dark ? 'rgba(20,23,29,.96)' : 'rgba(255,255,255,.97)',
      borderColor: line,
      borderWidth: 1,
      textStyle: { color: ink, fontSize: 12 },
      axisPointer: { type: spec.type === 'line' ? 'line' : 'shadow', lineStyle: { color: accent }, shadowStyle: { color: dark ? 'rgba(255,255,255,.04)' : 'rgba(20,30,50,.04)' } },
      extraCssText: 'box-shadow:0 12px 34px rgba(0,0,0,.2);border-radius:10px;padding:10px 12px;',
    },
    grid: { left: 58, right: 26, top: 34, bottom: 54, containLabel: true },
  };

  if (spec.type === 'pie') {
    return {
      ...base,
      legend: { type: 'scroll', orient: 'horizontal', bottom: 2, textStyle: { color: muted, fontSize: 10 }, itemWidth: 10, itemHeight: 10, pageIconColor: accent, pageTextStyle: { color: muted } },
      series: [{
        name: spec.title,
        type: 'pie',
        radius: ['42%', '68%'],
        center: ['50%', '45%'],
        minAngle: 3,
        padAngle: 2,
        itemStyle: { borderRadius: 6, borderColor: dark ? '#171a20' : '#fff', borderWidth: 2 },
        label: { color: ink, fontSize: 10, formatter: '{b}\n{d}%' },
        labelLine: { lineStyle: { color: muted }, length: 8, length2: 8 },
        data: data.categories.map((name, index) => ({ name, value: data.series[0]?.values[index] ?? 0 })),
        emphasis: { scaleSize: 6 },
      }],
    };
  }

  if (spec.type === 'scatter') {
    const points = data.scatter || [];
    return {
      ...base,
      grid: { left: 62, right: 28, top: 34, bottom: 58, containLabel: true },
      xAxis: { type: 'value', name: spec.x, nameLocation: 'middle', nameGap: 32, nameTextStyle: { color: muted, fontSize: 11 }, axisLine: { lineStyle: { color: line } }, axisTick: { show: false }, axisLabel: { color: muted, fontSize: 10 }, splitLine: { lineStyle: { color: line } } },
      yAxis: { type: 'value', name: spec.y, nameTextStyle: { color: muted, fontSize: 11 }, axisLine: { show: false }, axisTick: { show: false }, axisLabel: { color: muted, fontSize: 10 }, splitLine: { lineStyle: { color: line } } },
      series: [{
        name: `${spec.x} vs ${spec.y}`,
        type: 'scatter',
        data: points.map((p) => p.value),
        symbolSize: 10,
        large: points.length > 500,
        largeThreshold: 500,
        itemStyle: { color: accent, opacity: 0.68, borderColor: dark ? '#171a20' : '#fff', borderWidth: 1 },
        emphasis: { itemStyle: { opacity: 1, borderColor: accent, borderWidth: 2 } },
      }],
    };
  }

  const many = data.categories.length > 14;
  const values = data.series[0]?.values || [];
  return {
    ...base,
    legend: { show: data.series.length > 1, top: 0, textStyle: { color: muted, fontSize: 10 } },
    dataZoom: many ? [
      { type: 'inside', start: 45, end: 100 },
      { type: 'slider', height: 16, bottom: 10, borderColor: 'transparent', backgroundColor: dark ? 'rgba(255,255,255,.04)' : 'rgba(0,0,0,.035)', fillerColor: `${accent}30`, handleStyle: { color: accent }, textStyle: { color: muted }, dataBackground: { lineStyle: { color: accent, opacity: 0.5 }, areaStyle: { color: accent, opacity: 0.12 } }, selectedDataBackground: { lineStyle: { color: accent }, areaStyle: { color: accent, opacity: 0.22 } } },
    ] : [],
    grid: { left: 58, right: 26, top: data.series.length > 1 ? 46 : 28, bottom: many ? 64 : 48, containLabel: true },
    xAxis: { type: 'category', data: data.categories, axisLine: { lineStyle: { color: line } }, axisTick: { show: false }, axisLabel: { color: muted, fontSize: 10, rotate: data.categories.length > 8 && spec.type === 'bar' ? 28 : 0, hideOverlap: true }, splitLine: { show: false } },
    yAxis: { type: 'value', axisLine: { show: false }, axisTick: { show: false }, axisLabel: { color: muted, fontSize: 10, formatter: (v: number) => Math.abs(v) >= 10000 ? `${(v / 10000).toFixed(1)}万` : String(v) }, splitLine: { lineStyle: { color: line } } },
    series: data.series.map((series, index) => ({
      name: series.name,
      type: spec.type,
      data: series.values,
      smooth: spec.type === 'line' ? 0.32 : false,
      symbol: spec.type === 'line' ? 'circle' : 'none',
      symbolSize: 6,
      showSymbol: data.categories.length <= 20,
      connectNulls: false,
      lineStyle: { width: 3, color: palette[index % palette.length] },
      itemStyle: {
        color: palette[index % palette.length],
        borderRadius: spec.type === 'bar' ? [6, 6, 0, 0] : 0,
      },
      areaStyle: spec.type === 'line' ? {
        color: {
          type: 'linear', x: 0, y: 0, x2: 0, y2: 1,
          colorStops: [
            { offset: 0, color: `${accent}42` },
            { offset: 1, color: `${accent}00` },
          ],
        },
      } : undefined,
      barMaxWidth: 38,
      emphasis: { focus: 'series' },
      markPoint: data.categories.length > 0 && spec.type === 'bar' ? {
        symbol: 'pin', symbolSize: 36, label: { color: dark ? '#111' : '#fff', fontSize: 8 },
        data: [{ type: 'max', name: '最高' }],
      } : undefined,
    })),
    graphic: spec.type === 'line' && values.length ? [] : undefined,
  };
}

const ChartCard: React.FC<Props> = ({ spec, data, dark, accent, onRemove }) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const instanceRef = useRef<echarts.ECharts | null>(null);
  const option = useMemo(() => buildOption(spec, data, dark, accent), [spec, data, dark, accent]);

  useEffect(() => {
    if (!containerRef.current) return;
    const instance = echarts.init(containerRef.current);
    instanceRef.current = instance;
    const observer = new ResizeObserver(() => instance.resize());
    observer.observe(containerRef.current);
    return () => {
      observer.disconnect();
      instance.dispose();
      instanceRef.current = null;
    };
  }, []);

  useEffect(() => {
    instanceRef.current?.setOption(option, true);
  }, [option]);

  const download = () => {
    const url = instanceRef.current?.getDataURL({ type: 'png', pixelRatio: 2, backgroundColor: dark ? '#16191f' : '#ffffff' });
    if (!url) return;
    const a = document.createElement('a');
    a.href = url;
    a.download = `${spec.title.replace(/[\\/:*?"<>|]+/g, '-')}.png`;
    a.click();
  };

  return (
    <article className="da-chart-card">
      <header className="da-chart-card__head">
        <div>
          <span className="pp-eyebrow">{spec.type.toUpperCase()} · {spec.histogram ? 'HISTOGRAM' : spec.aggregation.toUpperCase()}</span>
          <h3>{spec.title}</h3>
          <p>{spec.reason || `${spec.x}${spec.y && spec.y !== spec.x ? ` × ${spec.y}` : ''}`}</p>
        </div>
        <div className="da-chart-card__actions">
          <button type="button" onClick={download} title="下载 PNG">↓ PNG</button>
          {onRemove && <button type="button" onClick={onRemove} title="从看板移除">×</button>}
        </div>
      </header>
      <div className="da-chart-canvas" ref={containerRef} />
    </article>
  );
};

export default ChartCard;
