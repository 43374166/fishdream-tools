//go:build !windows

package realtime

// defaultDiskRoot 非 Windows 平台的根路径。
func defaultDiskRoot() string { return "/" }
