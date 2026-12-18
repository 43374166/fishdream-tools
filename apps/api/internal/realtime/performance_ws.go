package realtime

import (
	"context"
	"encoding/json"
	"log/slog"
	"net/http"
	"runtime"
	"strings"
	"sync"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/gorilla/websocket"
	"github.com/shirou/gopsutil/v3/cpu"
	"github.com/shirou/gopsutil/v3/disk"
	"github.com/shirou/gopsutil/v3/host"
	"github.com/shirou/gopsutil/v3/mem"
	psnet "github.com/shirou/gopsutil/v3/net"
)

// 性能监控 WebSocket（前端 src/pages/Home/modules/PerformanceMonitor.tsx 使用）。
//
// 与旧实现的差异（均为审计发现）：
//   - CheckOrigin 不再恒为 true，改为按配置的来源白名单校验，防跨站 WebSocket 劫持；
//   - 读侧设置 SetReadLimit 与 SetReadDeadline + pong 心跳，杜绝超大帧 OOM 与半开连接泄漏；
//   - 单个 writer goroutine 负责全部写操作（gorilla/websocket 不允许并发写）；
//   - 客户端集合用 mutex 保护的普通 map，注册/注销不再依赖无缓冲 channel 阻塞；
//   - 采样在独立 goroutine 完成并按需广播，避免在连接 goroutine 里做 1 秒阻塞采样；
//   - 所有 goroutine 带 recover 与 context 退出，不会因为一次 panic 杀掉整个进程。

const (
	wsWriteWait      = 10 * time.Second
	wsPongWait       = 60 * time.Second
	wsPingPeriod     = (wsPongWait * 9) / 10
	wsReadLimitBytes = 4 << 10 // 客户端只需要发送 {"type":"start"} 这类小消息
	wsSendBuffer     = 8
	wsSampleInterval = 2 * time.Second
)

// PerformanceService 管理性能监控连接与采样。
type PerformanceService struct {
	mu      sync.Mutex
	clients map[*PerformanceClient]struct{}
	started bool
	stop    context.CancelFunc
}

var performanceService = &PerformanceService{
	clients: make(map[*PerformanceClient]struct{}),
}

// PerformanceClient 单个监控连接。
type PerformanceClient struct {
	conn       *websocket.Conn
	send       chan []byte
	monitoring bool // 仅由 readPump 写、由 sender 读，用 mu 保护
	mu         sync.Mutex
	closeOnce  sync.Once
}

func (c *PerformanceClient) setMonitoring(v bool) {
	c.mu.Lock()
	c.monitoring = v
	c.mu.Unlock()
}

func (c *PerformanceClient) isMonitoring() bool {
	c.mu.Lock()
	defer c.mu.Unlock()
	return c.monitoring
}

// StartPerformanceService 启动连接管理与采样协程。
func StartPerformanceService() {
	performanceService.mu.Lock()
	defer performanceService.mu.Unlock()
	if performanceService.started {
		return
	}
	ctx, cancel := context.WithCancel(context.Background())
	performanceService.stop = cancel
	performanceService.started = true
	go performanceService.sampleLoop(ctx)
	slog.Info("性能监控服务已启动", "sample_interval", wsSampleInterval)
}

// StopPerformanceService 停止采样并关闭全部连接（优雅停机时调用）。
func StopPerformanceService() {
	performanceService.mu.Lock()
	cancel := performanceService.stop
	clients := make([]*PerformanceClient, 0, len(performanceService.clients))
	for c := range performanceService.clients {
		clients = append(clients, c)
	}
	performanceService.clients = make(map[*PerformanceClient]struct{})
	performanceService.started = false
	performanceService.stop = nil
	performanceService.mu.Unlock()

	if cancel != nil {
		cancel()
	}
	for _, c := range clients {
		c.close()
	}
}

func (s *PerformanceService) register(c *PerformanceClient) {
	s.mu.Lock()
	s.clients[c] = struct{}{}
	n := len(s.clients)
	s.mu.Unlock()
	slog.Debug("性能监控客户端已连接", "clients", n)
}

func (s *PerformanceService) unregister(c *PerformanceClient) {
	s.mu.Lock()
	delete(s.clients, c)
	n := len(s.clients)
	s.mu.Unlock()
	slog.Debug("性能监控客户端已断开", "clients", n)
}

// broadcast 只向正在监控的客户端投递；投递为非阻塞，慢客户端不会拖住其它连接。
func (s *PerformanceService) broadcast(payload []byte) {
	s.mu.Lock()
	targets := make([]*PerformanceClient, 0, len(s.clients))
	for c := range s.clients {
		targets = append(targets, c)
	}
	s.mu.Unlock()

	for _, c := range targets {
		if !c.isMonitoring() {
			continue
		}
		select {
		case c.send <- payload:
		default:
			// 发送缓冲已满说明客户端消费不过来，丢弃这一帧即可
		}
	}
}

// sampleLoop 周期性采样并广播；采样放在这里而不是每个连接里，
// 避免 N 个连接 = N 次 cpu.Percent(1s) 阻塞。
func (s *PerformanceService) sampleLoop(ctx context.Context) {
	defer func() {
		if r := recover(); r != nil {
			slog.Error("性能采样协程 panic", "recover", r)
		}
	}()

	ticker := time.NewTicker(wsSampleInterval)
	defer ticker.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
			s.mu.Lock()
			hasClients := len(s.clients) > 0
			s.mu.Unlock()
			if !hasClients {
				continue
			}
			data := getSystemPerformance()
			payload, err := json.Marshal(data)
			if err != nil {
				continue
			}
			s.broadcast(payload)
		}
	}
}

// PerformanceWebSocket 监控 WebSocket 入口。
//
// @Summary 系统性能监控WebSocket
// @Router /ws/performance [get]
func PerformanceWebSocket(c *gin.Context) {
	conn, err := upgrader.Upgrade(c.Writer, c.Request, nil)
	if err != nil {
		return
	}

	client := &PerformanceClient{
		conn: conn,
		send: make(chan []byte, wsSendBuffer),
	}
	performanceService.register(client)

	go client.writePump()
	go client.readPump()
}

func (c *PerformanceClient) close() {
	c.closeOnce.Do(func() {
		_ = c.conn.Close()
	})
}

// writePump 唯一写入方：负责心跳与发送，退出时关闭连接并注销。
func (c *PerformanceClient) writePump() {
	defer func() {
		if r := recover(); r != nil {
			slog.Error("性能监控写入协程 panic", "recover", r)
		}
		performanceService.unregister(c)
		c.close()
	}()

	ticker := time.NewTicker(wsPingPeriod)
	defer ticker.Stop()

	for {
		select {
		case message, ok := <-c.send:
			_ = c.conn.SetWriteDeadline(time.Now().Add(wsWriteWait))
			if !ok {
				_ = c.conn.WriteMessage(websocket.CloseMessage, []byte{})
				return
			}
			if err := c.conn.WriteMessage(websocket.TextMessage, message); err != nil {
				return
			}
		case <-ticker.C:
			_ = c.conn.SetWriteDeadline(time.Now().Add(wsWriteWait))
			if err := c.conn.WriteMessage(websocket.PingMessage, nil); err != nil {
				return
			}
		}
	}
}

// readPump 读取客户端指令，带读上限与心跳超时。
func (c *PerformanceClient) readPump() {
	defer func() {
		if r := recover(); r != nil {
			slog.Error("性能监控读取协程 panic", "recover", r)
		}
		c.close()
	}()

	c.conn.SetReadLimit(wsReadLimitBytes)
	_ = c.conn.SetReadDeadline(time.Now().Add(wsPongWait))
	c.conn.SetPongHandler(func(string) error {
		return c.conn.SetReadDeadline(time.Now().Add(wsPongWait))
	})

	for {
		_, message, err := c.conn.ReadMessage()
		if err != nil {
			return
		}
		var msg map[string]interface{}
		if err := json.Unmarshal(message, &msg); err != nil {
			continue
		}
		switch msg["type"] {
		case "start":
			c.setMonitoring(true)
			// 立即回一帧，避免前端等待一个采样周期
			if payload, err := json.Marshal(getSystemPerformance()); err == nil {
				select {
				case c.send <- payload:
				default:
				}
			}
		case "stop":
			c.setMonitoring(false)
		}
	}
}

// getSystemPerformance 采集主机性能指标。
func getSystemPerformance() map[string]interface{} {
	cpuUsage := 0.0
	// cpu.Percent 阻塞时长从 1s 降到 200ms：由采样协程统一采集，无需长时间阻塞
	if percent, err := cpu.Percent(200*time.Millisecond, false); err == nil && len(percent) > 0 {
		cpuUsage = percent[0]
	}

	memoryUsage := 0.0
	if memInfo, err := mem.VirtualMemory(); err == nil && memInfo != nil {
		memoryUsage = memInfo.UsedPercent
	}

	// 原实现固定采集 "/"，在 Windows 上恒为 0；这里按平台取根路径
	diskUsage := 0.0
	if diskInfo, err := disk.Usage(rootPath()); err == nil && diskInfo != nil {
		diskUsage = diskInfo.UsedPercent
	}

	networkUsage := 0.0
	netIO1, err1 := psnet.IOCounters(false)
	if err1 == nil {
		time.Sleep(100 * time.Millisecond)
		if netIO2, err2 := psnet.IOCounters(false); err2 == nil && len(netIO1) > 0 && len(netIO2) > 0 {
			bytesSent := float64(netIO2[0].BytesSent-netIO1[0].BytesSent) * 10
			bytesRecv := float64(netIO2[0].BytesRecv-netIO1[0].BytesRecv) * 10
			const maxNetworkSpeed = 100.0 * 1024 * 1024 // 100MB/s 作为参考上限
			networkUsage = ((bytesSent + bytesRecv) / maxNetworkSpeed) * 100
			if networkUsage > 100 {
				networkUsage = 100
			}
		}
	}

	uptime := uint64(0)
	if hostInfo, err := host.Info(); err == nil && hostInfo != nil {
		uptime = hostInfo.Uptime
	}

	return map[string]interface{}{
		"type": "performance",
		"data": map[string]interface{}{
			"timestamp":  time.Now().Unix(),
			"cpu":        cpuUsage,
			"memory":     memoryUsage,
			"disk":       diskUsage,
			"network":    networkUsage,
			"goroutines": runtime.NumGoroutine(),
			"uptime":     uptime,
		},
	}
}

// rootPath 返回磁盘使用率的采集路径。
func rootPath() string { return defaultDiskRoot() }

// corsOrigins 允许的 WebSocket 来源白名单，由 cmd/server 在启动时通过 Configure 注入。
// 只在启动阶段写入、之后只读，因此无需加锁。
var corsOrigins []string

// Configure 注入运行时配置（在注册路由前调用一次）。
func Configure(allowedOrigins []string) {
	corsOrigins = append([]string(nil), allowedOrigins...)
}

// checkWSOrigin 判断 WebSocket 来源是否允许。
//
// 未配置白名单（本地开发）时放行；生产环境按白名单校验，
// 同时允许同源（Origin 为空表示非浏览器客户端，如压测工具）。
func checkWSOrigin(r *http.Request) bool {
	origin := strings.TrimSpace(r.Header.Get("Origin"))
	if origin == "" || len(corsOrigins) == 0 {
		return true
	}
	host := r.Host
	for _, allowed := range corsOrigins {
		if strings.EqualFold(strings.TrimRight(allowed, "/"), strings.TrimRight(origin, "/")) {
			return true
		}
		// 允许同源（前端与后端同域部署时 Origin 即自身 Host）
		if host != "" && strings.Contains(origin, host) {
			return true
		}
	}
	return false
}
