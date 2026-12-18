import React, { useState } from 'react';
import { Card, Typography, Select, Button, Space, Progress } from '@douyinfe/semi-ui';
import { IconRefresh, IconServer } from '@douyinfe/semi-icons';
import EChart from '@/components/Echarts';
import useWebSocket from '@/hooks/useWebSocket';
import * as echarts from 'echarts';
import dayjs from 'dayjs';

const { Title, Text } = Typography;
const { Option } = Select;

/** 图表类型（同时作为 Semi Select 的泛型实参，避免其 props 联合类型被深度推导） */
type ChartType = 'line' | 'bar';

/**
 * 后端性能监控 WebSocket 地址。
 *
 * ⚠️ 不要写死 `ws://localhost:8899/...`：线上用户访问的是自己的机器，必然连不上。
 *
 * 两种环境的真实拓扑：
 *   · 生产：页面与接口同源，nginx 有 `location ^~ /v1/ws/` 反代到后端 8899
 *     （见 nginx.conf），所以直接用当前页面的 host。
 *   · 开发：Vite 代理只转发 `VITE_APP_BASE_API`，没有 `/ws` 条目，
 *     因此直连 `VITE_SERVICE_BASE_URL` 指向的后端（本地起后端就把它改成
 *     127.0.0.1:8899/v1，与接口一致地带上 /v1 版本前缀）。
 *
 * 注意：所有业务接口都带 /v1 前缀（后端 routes.APIPrefix），
 * 后端由 gin 注册为 /v1/ws/performance，旧地址 /ws/performance 在 nginx 上
 * 仅作为缓存老页面的兼容入口。
 */
function resolvePerformanceWsUrl(): string {
  const env = import.meta.env;
  const fallback = window.location.origin;

  let base = fallback;
  if (env.DEV && env.VITE_SERVICE_BASE_URL) {
    // 后端地址可能只配了主机名，补上协议后再解析
    const raw = /^https?:\/\//.test(env.VITE_SERVICE_BASE_URL)
      ? env.VITE_SERVICE_BASE_URL
      : `http://${env.VITE_SERVICE_BASE_URL}`;
    try {
      base = new URL(raw).origin;
    } catch {
      base = fallback;
    }
  }

  const url = new URL('/v1/ws/performance', base);
  url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
  return url.toString();
}

// 性能数据接口
interface PerformanceData {
  timestamp: number;
  cpu: number;
  memory: number;
  network: number;
  disk: number;
}

// 实时监控数据
interface RealTimeStats {
  cpu: number;
  memory: number;
  network: number;
  disk: number;
}

// WebSocket 消息格式
interface WebSocketMessage {
  type: 'performance';
  data: {
    timestamp: number;
    cpu: number;
    memory: number;
    network: number;
    disk: number;
  };
}

const PerformanceMonitor: React.FC = () => {
  const [performanceData, setPerformanceData] = useState<PerformanceData[]>([]);
  const [realTimeStats, setRealTimeStats] = useState<RealTimeStats>({
    cpu: 0,
    memory: 0,
    network: 0,
    disk: 0
  });
  const [chartType, setChartType] = useState<ChartType>('line');
  const [monitoring, setMonitoring] = useState(false);

  // WebSocket 连接
  const { sendMessage } = useWebSocket(
    resolvePerformanceWsUrl(),
    {
      onMessage: (event) => {
        try {
          const message: WebSocketMessage = JSON.parse(event.data);
          if (message.type === 'performance') {
            const newData = message.data;

            setPerformanceData(prev => {
              const updated = [...prev.slice(-50), newData]; // 保留最近50个数据点
              return updated;
            });

            setRealTimeStats({
              cpu: newData.cpu,
              memory: newData.memory,
              network: newData.network,
              disk: newData.disk
            });
          }
        } catch (error) {
          console.error('WebSocket消息解析失败:', error);
        }
      },
      onOpen: () => {
        console.log('WebSocket连接已建立');
      },
      onClose: () => {
        console.log('WebSocket连接已关闭');
      },
      onError: (error) => {
        console.error('WebSocket连接错误:', error);
      }
    }
  );

  // 开始监控
  const startMonitoring = () => {
    setMonitoring(true);
    // 发送开始监控的消息
    sendMessage({ type: 'start' });
  };

  // 停止监控
  const stopMonitoring = () => {
    setMonitoring(false);
    // 发送停止监控的消息
    sendMessage({ type: 'stop' });
  };

  // 重置数据
  const resetData = () => {
    setPerformanceData([]);
    setRealTimeStats({
      cpu: 0,
      memory: 0,
      network: 0,
      disk: 0
    });
  };

  // 生成ECharts配置
  const getChartOption = (): echarts.EChartsOption | any => {
    const timestamps = performanceData.map(d =>
      // new Date(d.timestamp).toLocaleTimeString()
      dayjs(d.timestamp).format('HH:mm:ss')
    );

    return {
      title: {
        text: '系统性能监控',
        left: 'center'
      },
      tooltip: {
        trigger: 'axis',
        axisPointer: {
          type: 'cross'
        }
      },
      legend: {
        data: ['CPU使用率', '内存使用率', '网络使用率', '磁盘使用率'],
        bottom: 10
      },
      grid: {
        left: '3%',
        right: '4%',
        bottom: '15%',
        containLabel: true
      },
      xAxis: {
        type: 'category',
        data: timestamps,
        axisLabel: {
          rotate: 45
        }
      },
      yAxis: {
        type: 'value',
        min: 0,
        max: 100,
        axisLabel: {
          formatter: '{value}%'
        }
      },
      series: [
        {
          name: 'CPU使用率',
          type: chartType,
          data: performanceData.map(d => d.cpu),
          smooth: true,
          itemStyle: {
            color: '#5470c6'
          }
        },
        {
          name: '内存使用率',
          type: chartType,
          data: performanceData.map(d => d.memory),
          smooth: true,
          itemStyle: {
            color: '#91cc75'
          }
        },
        {
          name: '网络使用率',
          type: chartType,
          data: performanceData.map(d => d.network),
          smooth: true,
          itemStyle: {
            color: '#fac858'
          }
        },
        {
          name: '磁盘使用率',
          type: chartType,
          data: performanceData.map(d => d.disk),
          smooth: true,
          itemStyle: {
            color: '#ee6666'
          }
        }
      ]
    };
  };

  return (
    <Card
      title={
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <IconServer size="large" />
          <Title heading={4} style={{ margin: 0 }}>系统性能监控</Title>
        </div>
      }
      style={{ marginBottom: '24px' }}
      bodyStyle={{ padding: '20px' }}
    >
      {/* 控制面板 */}
      <div style={{ marginBottom: '20px' }}>
        <Space wrap spacing={16}>
          <Button
            type={monitoring ? 'danger' : 'primary'}
            onClick={monitoring ? stopMonitoring : startMonitoring}
            icon={<IconRefresh />}
          >
            {monitoring ? '停止监控' : '开始监控'}
          </Button>

          <Button onClick={resetData} disabled={monitoring}>
            重置数据
          </Button>

          <Select<ChartType>
            value={chartType}
            onChange={(value) => {
              if (value === 'line' || value === 'bar') setChartType(value);
            }}
            style={{ width: '120px' }}
            disabled={monitoring}
          >
            <Option value="line">折线图</Option>
            <Option value="bar">柱状图</Option>
          </Select>
        </Space>
      </div>

      {/* 实时统计 */}
      <div style={{ marginBottom: '20px' }}>
        <Text strong style={{ marginBottom: '12px', display: 'block' }}>
          实时性能指标
        </Text>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '16px' }}>
          <div>
            <Text>CPU使用率</Text>
            <Progress
              percent={realTimeStats.cpu}
              stroke={realTimeStats.cpu > 80 ? '#ff4d4f' : '#1890ff'}
              style={{ marginTop: '8px' }}
            />
            <Text type="tertiary">{realTimeStats.cpu.toFixed(1)}%</Text>
          </div>
          <div>
            <Text>内存使用率</Text>
            <Progress
              percent={realTimeStats.memory}
              stroke={realTimeStats.memory > 80 ? '#ff4d4f' : '#52c41a'}
              style={{ marginTop: '8px' }}
            />
            <Text type="tertiary">{realTimeStats.memory.toFixed(1)}%</Text>
          </div>
          <div>
            <Text>网络使用率</Text>
            <Progress
              percent={realTimeStats.network}
              stroke={realTimeStats.network > 80 ? '#ff4d4f' : '#faad14'}
              style={{ marginTop: '8px' }}
            />
            <Text type="tertiary">{realTimeStats.network.toFixed(1)}%</Text>
          </div>
          <div>
            <Text>磁盘使用率</Text>
            <Progress
              percent={realTimeStats.disk}
              stroke={realTimeStats.disk > 80 ? '#ff4d4f' : '#fa541c'}
              style={{ marginTop: '8px' }}
            />
            <Text type="tertiary">{realTimeStats.disk.toFixed(1)}%</Text>
          </div>
        </div>
      </div>

      {/* ECharts图表 */}
      {performanceData.length > 0 && (
        <div>
          <Text strong style={{ marginBottom: '12px', display: 'block' }}>
            性能趋势图
          </Text>
          <EChart
            option={getChartOption()}
            style={{ width: '100%', height: '400px' }}
          />
        </div>
      )}

      {performanceData.length === 0 && (
        <div style={{
          textAlign: 'center',
          padding: '40px',
          color: '#999'
        }}>
          <Text>点击"开始监控"按钮开始收集性能数据</Text>
        </div>
      )}
    </Card>
  );
};

export default PerformanceMonitor;
