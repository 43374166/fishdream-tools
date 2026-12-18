package ai

import (
	"archive/zip"
	"bytes"
	"context"
	"encoding/xml"
	"errors"
	"fmt"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/ledongthuc/pdf"

	"FishDreamGo/internal/file"
	"FishDreamGo/internal/platform/config"
)

var (
	ErrUnknownFile         = errors.New("文件不存在")
	ErrUnsupportedDocument = errors.New("暂不支持该文档类型")
	ErrScannedDocument     = errors.New("文档未包含可提取文字，请使用 OCR 工作台识别扫描件")
)

type ExtractedDocument struct {
	Text     string
	Format   string
	Pages    int
	Warnings []string
}

type DocumentExtractor struct {
	upload config.UploadConfig
	http   *http.Client
}

func NewDocumentExtractor(upload config.UploadConfig) *DocumentExtractor {
	return &DocumentExtractor{
		upload: upload,
		http:   &http.Client{Timeout: 90 * time.Second},
	}
}

func (e *DocumentExtractor) Extract(ctx context.Context, info *file.FileInfo) (*ExtractedDocument, error) {
	data, err := e.Read(ctx, info)
	if err != nil {
		return nil, err
	}
	return e.ExtractBytes(info, data)
}

func (e *DocumentExtractor) ExtractBytes(info *file.FileInfo, data []byte) (*ExtractedDocument, error) {
	ext := strings.ToLower(filepath.Ext(info.FileName))
	if ext == "" {
		ext = strings.ToLower(info.Ext)
	}

	switch ext {
	case ".txt", ".md", ".csv":
		text := normalizeText(string(data))
		if text == "" {
			return nil, ErrScannedDocument
		}
		return &ExtractedDocument{Text: text, Format: strings.TrimPrefix(ext, ".")}, nil
	case ".docx":
		text, err := extractDOCX(data)
		if err != nil {
			return nil, err
		}
		text = normalizeText(text)
		if text == "" {
			return nil, ErrScannedDocument
		}
		return &ExtractedDocument{Text: text, Format: "docx"}, nil
	case ".pdf":
		return extractPDF(data)
	case ".doc":
		return nil, fmt.Errorf("%w: 旧版 DOC 请另存为 DOCX 后重新上传", ErrUnsupportedDocument)
	default:
		return nil, fmt.Errorf("%w: %s", ErrUnsupportedDocument, ext)
	}
}

func (e *DocumentExtractor) Read(ctx context.Context, info *file.FileInfo) ([]byte, error) {
	if info == nil {
		return nil, ErrUnknownFile
	}

	// Prefer the local copy when it exists. Files mirrored to OBS may still have
	// the original local object during the same request lifecycle.
	candidates := []string{
		filepath.Join(e.upload.Dir, filepath.FromSlash(info.StorePath)),
		filepath.Join(e.upload.Dir, filepath.FromSlash(info.URL)),
	}
	for _, candidate := range candidates {
		if candidate == "" {
			continue
		}
		if data, err := os.ReadFile(candidate); err == nil {
			return data, nil
		}
	}

	if strings.HasPrefix(info.URL, "http://") || strings.HasPrefix(info.URL, "https://") {
		req, err := http.NewRequestWithContext(ctx, http.MethodGet, info.URL, nil)
		if err != nil {
			return nil, err
		}
		resp, err := e.http.Do(req)
		if err != nil {
			return nil, fmt.Errorf("下载 OBS 文件失败: %w", err)
		}
		defer func() { _ = resp.Body.Close() }()
		if resp.StatusCode < 200 || resp.StatusCode >= 300 {
			return nil, fmt.Errorf("下载 OBS 文件失败: HTTP %d", resp.StatusCode)
		}
		data, err := io.ReadAll(io.LimitReader(resp.Body, e.upload.MaxSize+1))
		if err != nil {
			return nil, err
		}
		if int64(len(data)) > e.upload.MaxSize {
			return nil, errors.New("文档超过 AI 解析大小上限")
		}
		return data, nil
	}
	return nil, ErrUnknownFile
}

func extractDOCX(data []byte) (string, error) {
	reader, err := zip.NewReader(bytes.NewReader(data), int64(len(data)))
	if err != nil {
		return "", fmt.Errorf("读取 DOCX 压缩结构失败: %w", err)
	}

	var document *zip.File
	for _, item := range reader.File {
		if item.Name == "word/document.xml" {
			document = item
			break
		}
	}
	if document == nil {
		return "", errors.New("DOCX 缺少 word/document.xml")
	}
	stream, err := document.Open()
	if err != nil {
		return "", err
	}
	defer func() { _ = stream.Close() }()

	decoder := xml.NewDecoder(stream)
	var builder strings.Builder
	inText := false
	for {
		token, err := decoder.Token()
		if errors.Is(err, io.EOF) {
			break
		}
		if err != nil {
			return "", fmt.Errorf("解析 DOCX 正文失败: %w", err)
		}
		switch value := token.(type) {
		case xml.StartElement:
			switch value.Name.Local {
			case "t":
				inText = true
			case "tab":
				builder.WriteByte('\t')
			case "br":
				builder.WriteByte('\n')
			}
		case xml.EndElement:
			switch value.Name.Local {
			case "t":
				inText = false
			case "p", "tr":
				builder.WriteByte('\n')
			case "tc":
				builder.WriteByte('\t')
			}
		case xml.CharData:
			if inText {
				builder.Write(value)
			}
		}
	}
	return builder.String(), nil
}

func extractPDF(data []byte) (*ExtractedDocument, error) {
	reader, err := pdf.NewReader(bytes.NewReader(data), int64(len(data)))
	if err != nil {
		return nil, fmt.Errorf("读取 PDF 结构失败: %w", err)
	}
	pages := reader.NumPage()
	var builder strings.Builder
	warnings := make([]string, 0)
	for page := 1; page <= pages; page++ {
		p := reader.Page(page)
		if p.V.IsNull() {
			continue
		}
		text, err := p.GetPlainText(nil)
		if err != nil {
			warnings = append(warnings, fmt.Sprintf("第 %d 页文字提取失败", page))
			continue
		}
		builder.WriteString(text)
		builder.WriteString("\n\n")
	}
	text := normalizeText(builder.String())
	if utf8.RuneCountInString(text) < 20 {
		return nil, ErrScannedDocument
	}
	return &ExtractedDocument{
		Text:     text,
		Format:   "pdf",
		Pages:    pages,
		Warnings: warnings,
	}, nil
}

func normalizeText(input string) string {
	input = strings.ReplaceAll(input, "\r\n", "\n")
	input = strings.ReplaceAll(input, "\r", "\n")
	lines := strings.Split(input, "\n")
	out := make([]string, 0, len(lines))
	blank := false
	for _, line := range lines {
		line = strings.TrimSpace(line)
		if line == "" {
			if !blank && len(out) > 0 {
				out = append(out, "")
			}
			blank = true
			continue
		}
		blank = false
		out = append(out, line)
	}
	return strings.TrimSpace(strings.Join(out, "\n"))
}
