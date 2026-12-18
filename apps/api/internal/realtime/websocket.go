package realtime

import (
	"time"

	"github.com/gorilla/websocket"
)

// upgrader WebSocket 升级器（性能监控专用）。
//
// 安全整改：CheckOrigin 原为恒 true，任意站点都能借助受害者的浏览器
// 建立 WebSocket 连接（跨站 WebSocket 劫持）。现在按 CORS 白名单校验来源，
// 并设置握手超时与缓冲区上限。
var upgrader = websocket.Upgrader{
	HandshakeTimeout: 10 * time.Second,
	ReadBufferSize:   4096,
	WriteBufferSize:  4096,
	CheckOrigin:      checkWSOrigin,
}
