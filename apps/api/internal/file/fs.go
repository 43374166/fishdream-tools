package file

import (
	"context"
	"crypto/md5"
	"encoding/hex"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"regexp"
	"sort"
	"strconv"
	"strings"
	"time"

	"FishDreamGo/internal/platform/config"
)

// 文件系统层：分片临时目录与正式存储目录的全部路径拼接、读写、落盘。
//
// 安全约定（迁移自 controllers/file.go，逐条保留）：
//  1. 所有路径都由 filepath.Join 拼接在配置根目录之下，且 fileKey/index 先过白名单校验；
//  2. 分片临时目录来自配置（UPLOAD_TMP_DIR），必须位于静态托管目录之外，
//     否则未完成的分片会被 router.Static 直接暴露给公网；
//  3. 分片与合并产物一律「先写唯一临时文件、再 rename」，避免残留半截文件。

// 分片相关的固定约束。
const (
	// maxChunkIndex 单个文件允许的最大分片数（防御异常请求）。
	maxChunkIndex = 20000
	// chunkSizeSlack 分片大小容差：覆盖 multipart 边界等开销。
	chunkSizeSlack = 1024
	// chunkNameWidth 分片名固定宽度（6 位补零），保证字典序 == 数字序。
	chunkNameWidth = 6
	// localURLPrefix 本地静态托管地址前缀（前端契约，不可更改）。
	localURLPrefix = "/uploads/"
)

// 配置缺省值：与 config 的默认值一致，仅在配置缺项时兜底。
const (
	defaultChunkSize   = int64(5 << 20)   // 5MB
	defaultMaxSize     = int64(100 << 20) // 100MB
	defaultWriteBuf    = 256 << 10        // 分片写入缓冲
	defaultMergeBuf    = 1 << 20          // 合并缓冲
	defaultTmpChunkTTL = 24 * time.Hour
)

// fileKey：客户端生成的确定性 key（name-size-lastModified 的 md5）。
// 该值会被直接用作临时分片目录名，必须严格白名单，避免路径穿越。
var fileKeyPattern = regexp.MustCompile(`^[a-zA-Z0-9]{16,64}$`)

// fileHash：文件 MD5（32 位十六进制）。
var fileHashPattern = regexp.MustCompile(`^[a-fA-F0-9]{32}$`)

// ValidFileKey 校验 fileKey 是否合法。
func ValidFileKey(fileKey string) bool { return fileKeyPattern.MatchString(fileKey) }

// ValidFileHash 校验 fileHash 是否合法。
func ValidFileHash(fileHash string) bool { return fileHashPattern.MatchString(fileHash) }

// padChunkName 固定宽度分片名（6 位补零），保证字典序 == 数字序。
func padChunkName(index int) string {
	return fmt.Sprintf("%0*d.part", chunkNameWidth, index)
}

// md5Hex 计算字节的 MD5 十六进制。
func md5Hex(data []byte) string {
	sum := md5.Sum(data)
	return hex.EncodeToString(sum[:])
}

// MergedFile 合并落盘结果。
type MergedFile struct {
	LocalPath string // 磁盘路径（回传 OBS 时需要）
	StorePath string // 相对存储路径（多级目录以 / 分隔）
	URL       string // 本地可访问地址（/uploads/ 前缀）
	Name      string // 存储文件名 = 文件 MD5 + 扩展名
	Ext       string // 扩展名（含点，小写）
	Size      int64  // 实际落盘大小
}

// FS 文件系统层：正式存储目录与分片临时目录的读写入口。
type FS struct {
	rootDir   string // UPLOAD_DIR：静态托管的正式目录
	tmpDir    string // UPLOAD_TMP_DIR：分片临时目录（必须在静态目录之外）
	chunkSize int64  // 分片粒度（前端按同一粒度切片）
	maxSize   int64  // 单文件大小上限
	writeBuf  int    // 分片写入缓冲
	mergeBuf  int    // 合并缓冲
}

// NewFS 创建文件系统层。
func NewFS(cfg config.UploadConfig) *FS {
	f := &FS{
		rootDir:   cfg.Dir,
		tmpDir:    cfg.TmpDir,
		chunkSize: cfg.ChunkSize,
		maxSize:   cfg.MaxSize,
		writeBuf:  cfg.WriteBufferSize,
		mergeBuf:  cfg.MergeBufferSize,
	}
	if f.rootDir == "" {
		f.rootDir = "./uploads"
	}
	if f.tmpDir == "" {
		f.tmpDir = "./tmp/uploads"
	}
	if f.chunkSize <= 0 {
		f.chunkSize = defaultChunkSize
	}
	if f.maxSize <= 0 {
		f.maxSize = defaultMaxSize
	}
	if f.writeBuf <= 0 {
		f.writeBuf = defaultWriteBuf
	}
	if f.mergeBuf <= 0 {
		f.mergeBuf = defaultMergeBuf
	}
	return f
}

// ChunkSize 分片粒度（字节）。
func (f *FS) ChunkSize() int64 { return f.chunkSize }

// MaxSize 单文件大小上限（字节）。
func (f *FS) MaxSize() int64 { return f.maxSize }

// ChunkLimit 单个分片允许的最大字节数（含 multipart 开销容差）。
func (f *FS) ChunkLimit() int64 { return f.chunkSize + chunkSizeSlack }

// ExpectedChunks 按文件大小计算期望分片数。
func (f *FS) ExpectedChunks(fileSize int64) int {
	return int((fileSize + f.chunkSize - 1) / f.chunkSize)
}

// chunkDir 指定文件的临时分片目录（fileKey 已过白名单，Join 再兜一层）。
func (f *FS) chunkDir(fileKey string) string {
	return filepath.Join(f.tmpDir, fileKey)
}

// SaveChunk 原子写入单个分片。
//
// 流程：幂等命中（分片已存在且 MD5 一致）→ 写 .tmp → 校验分片 MD5 → rename。
// 任何失败路径都会清掉临时文件，不会留下半截分片。
// 返回写入字节数与是否命中幂等。
func (f *FS) SaveChunk(fileKey string, index int, src io.Reader, wantHash string) (int64, bool, error) {
	dir := f.chunkDir(fileKey)
	if err := os.MkdirAll(dir, 0o755); err != nil {
		return 0, false, internal("创建临时目录失败: %v", err)
	}

	dstPath := filepath.Join(dir, padChunkName(index))
	tmpPath := dstPath + ".tmp"

	// 幂等：分片已存在且 MD5 匹配，直接返回成功（断点续传的兜底）
	if existing, err := os.ReadFile(dstPath); err == nil {
		if wantHash != "" && md5Hex(existing) == wantHash {
			return int64(len(existing)), true, nil
		}
		_ = os.Remove(dstPath)
	}
	_ = os.Remove(tmpPath)

	// 流式写入 + 同步计算 MD5
	dst, err := os.Create(tmpPath)
	if err != nil {
		return 0, false, internal("创建分片文件失败: %v", err)
	}

	hasher := md5.New()
	written, copyErr := io.CopyBuffer(io.MultiWriter(dst, hasher), src, make([]byte, f.writeBuf))
	if closeErr := dst.Close(); copyErr != nil || closeErr != nil {
		_ = os.Remove(tmpPath)
		return 0, false, internal("写入分片失败")
	}

	// 校验分片 MD5，防止传输损坏 / 顺序错乱
	if wantHash != "" && hex.EncodeToString(hasher.Sum(nil)) != wantHash {
		_ = os.Remove(tmpPath)
		return 0, false, badRequest("分片 MD5 校验失败")
	}

	// 原子落盘：写成功后 rename，避免残留半截分片
	if err := os.Rename(tmpPath, dstPath); err != nil {
		_ = os.Remove(tmpPath)
		return 0, false, internal("保存分片失败: %v", err)
	}
	return written, false, nil
}

// UploadedChunks 扫描临时目录，返回已上传分片索引（升序）。
func (f *FS) UploadedChunks(fileKey string) []int {
	entries, err := os.ReadDir(f.chunkDir(fileKey))
	if err != nil {
		return []int{}
	}

	indexes := make([]int, 0, len(entries))
	for _, entry := range entries {
		name := entry.Name()
		if !strings.HasSuffix(name, ".part") || strings.HasSuffix(name, ".tmp") {
			continue
		}
		idx, err := strconv.Atoi(strings.TrimSuffix(name, ".part"))
		if err != nil {
			continue
		}
		indexes = append(indexes, idx)
	}
	sort.Ints(indexes)
	return indexes
}

// RemoveChunks 删除指定文件的全部临时分片（秒传命中 / 取消上传 / 合并完成后调用）。
func (f *FS) RemoveChunks(fileKey string) error {
	return os.RemoveAll(f.chunkDir(fileKey))
}

// Merge 合并分片为最终文件。
//
// 正式目录为 uploads/yyyyMMdd/，存储名 = 文件 MD5 + 扩展名（内容寻址，天然去重）；
// 合并过程同步复算「全文 hash = md5(按序拼接的各分片 md5 十六进制串)」并与声明值比对。
// 失败时不会留下半截成品。
func (f *FS) Merge(fileKey string, expected int, fileSize int64, fileHash, fileName string) (*MergedFile, error) {
	dir := f.chunkDir(fileKey)

	// 分片完整性：数量 + 索引连续
	chunks := f.UploadedChunks(fileKey)
	if len(chunks) != expected {
		return nil, badRequest("分片不完整：已传 %d / 期望 %d", len(chunks), expected)
	}
	for i, idx := range chunks {
		if idx != i {
			return nil, badRequest("分片索引不连续")
		}
	}

	// 校验每个分片大小与总大小
	var total int64
	for i := 0; i < expected; i++ {
		info, err := os.Stat(filepath.Join(dir, padChunkName(i)))
		if err != nil {
			return nil, badRequest("分片读取失败: %v", err)
		}
		want := f.chunkSize
		if i == expected-1 {
			want = fileSize - int64(i)*f.chunkSize
		}
		if info.Size() != want {
			return nil, badRequest("分片 %d 大小不符：%d / 期望 %d", i, info.Size(), want)
		}
		total += info.Size()
	}
	if total != fileSize {
		return nil, badRequest("分片总大小与文件大小不符")
	}

	ext := strings.ToLower(filepath.Ext(filepath.Base(fileName)))
	dateDir := time.Now().Format("20060102")
	finalDir := filepath.Join(f.rootDir, dateDir)
	if err := os.MkdirAll(finalDir, 0o755); err != nil {
		return nil, internal("创建存储目录失败: %v", err)
	}

	storeName := fileHash + ext
	storePath := filepath.Join(finalDir, storeName)

	// 临时文件名必须唯一：固定名（storePath+".merging"）会让并发合并互相覆盖，
	// 且 A 完成后 B 会把成品删掉再 rename（文件丢失但 DB 有记录）。
	// 与成品同目录创建，保证 rename 不跨文件系统、天然原子。
	merged, err := os.CreateTemp(finalDir, storeName+".*.merging")
	if err != nil {
		return nil, internal("创建合并文件失败: %v", err)
	}
	tmpMerged := merged.Name()
	// 统一清理：成功路径会先 rename，此处的 Remove 对已 rename 的文件是空操作
	defer func() { _ = os.Remove(tmpMerged) }()

	// 前端算法：全文 hash = md5(按序拼接的各分片 md5 十六进制串)
	combined := md5.New()
	chunkHasher := md5.New()
	buf := make([]byte, f.mergeBuf) // 分块缓冲，避免整片读入内存
	var written int64

	for i := 0; i < expected; i++ {
		part, err := os.Open(filepath.Join(dir, padChunkName(i)))
		if err != nil {
			_ = merged.Close()
			return nil, internal("打开分片失败: %v", err)
		}
		chunkHasher.Reset()
		n, copyErr := io.CopyBuffer(io.MultiWriter(merged, chunkHasher), part, buf)
		_ = part.Close()
		if copyErr != nil {
			_ = merged.Close()
			return nil, internal("合并分片失败: %v", copyErr)
		}
		written += n
		// 分片内容 MD5（hex）追加到复合哈希
		if _, err := combined.Write([]byte(hex.EncodeToString(chunkHasher.Sum(nil)))); err != nil {
			_ = merged.Close()
			return nil, internal("计算文件哈希失败: %v", err)
		}
	}

	// 落盘必须成功：Sync + Close 的错误都要检查，否则磁盘写满时会
	// 「校验通过但文件被截断」地入库。
	if err := merged.Sync(); err != nil {
		_ = merged.Close()
		return nil, internal("合并文件落盘失败")
	}
	if err := merged.Close(); err != nil {
		return nil, internal("合并文件关闭失败")
	}
	if written != fileSize {
		return nil, internal("合并结果大小与声明不符")
	}

	// 校验合并结果与前端计算的文件哈希一致（内容/顺序/完整性兜底）
	if hex.EncodeToString(combined.Sum(nil)) != fileHash {
		return nil, internal("合并文件 MD5 校验失败")
	}

	// 移动到正式路径。不先 os.Remove(storePath)：删除与重命名之间存在窗口，
	// 并发合并时 B 会删掉 A 刚发布的成品，随后自己的 rename 又因文件消失而失败
	// → 磁盘文件丢失但 DB 记录仍在。os.Rename 本身即是原子覆盖语义。
	if err := os.Rename(tmpMerged, storePath); err != nil {
		return nil, internal("移动文件失败: %v", err)
	}

	// 复核落地产物大小，确保磁盘上确实是完整文件
	if fi, err := os.Stat(storePath); err != nil || fi.Size() != fileSize {
		return nil, internal("落盘文件校验失败")
	}

	// 清理临时分片
	_ = f.RemoveChunks(fileKey)

	relPath := filepath.ToSlash(filepath.Join(dateDir, storeName))
	return &MergedFile{
		LocalPath: storePath,
		StorePath: relPath,
		URL:       localURLPrefix + relPath,
		Name:      storeName,
		Ext:       ext,
		Size:      written,
	}, nil
}

// RemoveLocalByURL 删除本地 /uploads/ 相对文件（尽力而为）。
func (f *FS) RemoveLocalByURL(url string) {
	if !strings.HasPrefix(url, localURLPrefix) {
		return
	}
	rel := strings.TrimPrefix(url, localURLPrefix)
	_ = os.Remove(filepath.Join(f.rootDir, filepath.FromSlash(rel)))
}

// CleanOrphanChunks 回收长时间未完成上传的临时分片目录，返回清理数量。
//
// 旧实现的临时目录只增不减，异常中断的上传会永久占用磁盘；
// 这里按目录修改时间判断，支持 context 取消（可随优雅停机停止）。
func (f *FS) CleanOrphanChunks(ctx context.Context, ttl time.Duration) int {
	if ttl <= 0 {
		ttl = defaultTmpChunkTTL
	}
	entries, err := os.ReadDir(f.tmpDir)
	if err != nil {
		return 0 // 目录不存在说明还没有人上传过
	}
	cutoff := time.Now().Add(-ttl)
	removed := 0
	for _, entry := range entries {
		if ctx.Err() != nil {
			return removed
		}
		if !entry.IsDir() {
			continue
		}
		info, err := entry.Info()
		if err != nil {
			continue
		}
		if info.ModTime().After(cutoff) {
			continue
		}
		if err := os.RemoveAll(filepath.Join(f.tmpDir, entry.Name())); err == nil {
			removed++
		}
	}
	return removed
}
