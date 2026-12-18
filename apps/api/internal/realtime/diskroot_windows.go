//go:build windows

package realtime

// defaultDiskRoot Windows 平台的系统盘路径。
// 旧实现固定使用 "/" 采集，在 Windows 上恒为 0，等于该指标一直是假的。
func defaultDiskRoot() string { return `C:\` }
