package utils

import (
	"crypto/ecdsa"
	"crypto/elliptic"
	"crypto/rand"
	"crypto/sha256"
	"crypto/x509"
	"encoding/base64"
	"encoding/json"
	"encoding/pem"
	"errors"
	"fmt"
	"log"
	"math/big"
	"os"
	"strings"

	"FishDreamGo/internal/models"
)

// VerifierPublicKeyBase64 客户端（单文件 HTML 工具）内置的授权公钥。
// 标准 base64 的 SPKI DER（一行，不是 PEM）。用于核对服务端私钥是否与验证方配对。
const VerifierPublicKeyBase64 = "MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEYCOd17vIgnHCXq9noOe/DlOZoZF1B0mfP0FYMvzOdEzjgXomZ907A4JNtNHLiHha+tb+E4IyuGMXKoaA+YCP5Q=="

const (
	// LicensePrivateKeyEnv 直接以 PEM 文本注入私钥（换行可写成字面量 \n，会自动还原）
	LicensePrivateKeyEnv = "LICENSE_PRIVATE_KEY"
	// LicensePrivateKeyFileEnv 指定私钥 PEM 文件路径
	LicensePrivateKeyFileEnv = "LICENSE_PRIVATE_KEY_FILE"
	// DefaultLicensePrivateKeyFile 默认私钥文件位置（已加入 .gitignore）
	DefaultLicensePrivateKeyFile = "conf/license_private_key.pem"
)

// LicensePrivateKeyPath 返回当前生效的私钥文件路径
func LicensePrivateKeyPath() string {
	if p := strings.TrimSpace(os.Getenv(LicensePrivateKeyFileEnv)); p != "" {
		return p
	}
	return DefaultLicensePrivateKeyFile
}

// NormalizeMachine 宽容机器码输入：去掉横线/空格/冒号/下划线并转小写
// 例如 "EEDF-1025-70CE-A6E1" -> "eedf102570cea6e1"
func NormalizeMachine(raw string) string {
	replacer := strings.NewReplacer(
		"-", "", " ", "", "\t", "", "\r", "", "\n", "",
		":", "", "_", "", ".", "",
	)
	return strings.ToLower(replacer.Replace(strings.TrimSpace(raw)))
}

// IsValidMachineCode 机器码必须是 16 位小写十六进制
func IsValidMachineCode(code string) bool {
	if len(code) != 16 {
		return false
	}
	for _, ch := range code {
		if (ch < '0' || ch > '9') && (ch < 'a' || ch > 'f') {
			return false
		}
	}
	return true
}

// parseECPrivateKeyPEM 解析多行 PEM 私钥：兼容 PKCS#8 与 SEC1 (EC PRIVATE KEY)。
// 对「从聊天/笔记里复制 PEM」的常见问题做了容错：base64 末尾缺 '=' 会自动补齐。
func parseECPrivateKeyPEM(pemBytes []byte) (*ecdsa.PrivateKey, error) {
	block, _ := pem.Decode(pemBytes)
	if block == nil {
		// Go 的 pem.Decode 要求 base64 填充完整，复制时很容易丢掉末尾的 '='
		if fixed, ok := padPEMBase64(string(pemBytes)); ok {
			block, _ = pem.Decode([]byte(fixed))
		}
	}
	if block == nil {
		return nil, errors.New("私钥不是合法的 PEM 格式（应包含 -----BEGIN PRIVATE KEY----- 或 -----BEGIN EC PRIVATE KEY-----）")
	}

	pkcs8Key, pkcs8Err := x509.ParsePKCS8PrivateKey(block.Bytes)
	if pkcs8Err == nil {
		ecKey, ok := pkcs8Key.(*ecdsa.PrivateKey)
		if !ok {
			return nil, errors.New("私钥不是 ECDSA 密钥")
		}
		if ecKey.Curve != elliptic.P256() {
			return nil, fmt.Errorf("私钥曲线不是 P-256（实际 %s），签出的激活码无法被验证方接受", ecKey.Curve.Params().Name)
		}
		return ecKey, nil
	}

	sec1Key, sec1Err := x509.ParseECPrivateKey(block.Bytes)
	if sec1Err == nil {
		if sec1Key.Curve != elliptic.P256() {
			return nil, fmt.Errorf("私钥曲线不是 P-256（实际 %s）", sec1Key.Curve.Params().Name)
		}
		return sec1Key, nil
	}

	// 最常见的故障：PEM 粘贴时被截断，ASN.1 会报 data truncated，给个能看懂的提示
	if strings.Contains(pkcs8Err.Error(), "truncated") || strings.Contains(sec1Err.Error(), "truncated") {
		return nil, fmt.Errorf("私钥内容不完整（ASN.1 数据被截断，通常是复制粘贴时末尾少了几位 base64）：PKCS#8: %v；SEC1: %v", pkcs8Err, sec1Err)
	}
	return nil, fmt.Errorf("私钥解析失败：既不是 PKCS#8 也不是 SEC1 EC 私钥（PKCS#8: %v；SEC1: %v）", pkcs8Err, sec1Err)
}

// padPEMBase64 把 PEM 里的 base64 行按 4 字符对齐补 '='（正常 PEM 只有最后一行需要补），
// 用于容错「复制私钥时丢了末尾填充符」。没有变化时返回 ok=false。
func padPEMBase64(pemText string) (string, bool) {
	if !strings.Contains(pemText, "-----BEGIN ") {
		return "", false
	}
	lines := strings.Split(strings.ReplaceAll(pemText, "\r\n", "\n"), "\n")
	changed := false
	for i, line := range lines {
		trimmed := strings.TrimSpace(line)
		if trimmed == "" || strings.HasPrefix(trimmed, "-----") {
			continue
		}
		if rem := len(trimmed) % 4; rem != 0 {
			lines[i] = trimmed + strings.Repeat("=", 4-rem)
			changed = true
		}
	}
	if !changed {
		return "", false
	}
	return strings.Join(lines, "\n"), true
}

// LoadLicensePrivateKey 加载签发私钥。
// 顺序：环境变量 LICENSE_PRIVATE_KEY -> 文件（LICENSE_PRIVATE_KEY_FILE 或默认路径）。
// 每次调用都会重新读取，方便替换私钥后无需重启。
func LoadLicensePrivateKey() (*ecdsa.PrivateKey, error) {
	if inline := strings.TrimSpace(os.Getenv(LicensePrivateKeyEnv)); inline != "" {
		// 允许在环境变量里用字面量 \r\n / \n 表示换行
		inline = strings.ReplaceAll(inline, "\r\n", "\n")
		inline = strings.ReplaceAll(inline, "\n", "\n")
		return parseECPrivateKeyPEM([]byte(inline))
	}

	path := LicensePrivateKeyPath()
	pemBytes, err := os.ReadFile(path)
	if err != nil {
		if os.IsNotExist(err) {
			return nil, fmt.Errorf("未配置签发私钥：请把真实私钥 PEM 放到 %s，或设置环境变量 %s / %s", path, LicensePrivateKeyEnv, LicensePrivateKeyFileEnv)
		}
		return nil, fmt.Errorf("读取私钥文件失败: %w", err)
	}
	return parseECPrivateKeyPEM(pemBytes)
}

// EncodeECPublicKeySPKI 把公钥编码为一行标准 base64 的 SPKI DER（与验证方内置格式一致）
func EncodeECPublicKeySPKI(pub *ecdsa.PublicKey) (string, error) {
	der, err := x509.MarshalPKIXPublicKey(pub)
	if err != nil {
		return "", err
	}
	return base64.StdEncoding.EncodeToString(der), nil
}

// ParseECPublicKeyBase64 解析一行 base64 的 SPKI DER 公钥
func ParseECPublicKeyBase64(b64 string) (*ecdsa.PublicKey, error) {
	der, err := base64.StdEncoding.DecodeString(strings.TrimSpace(b64))
	if err != nil {
		return nil, fmt.Errorf("公钥不是合法的 base64: %w", err)
	}
	pubAny, err := x509.ParsePKIXPublicKey(der)
	if err != nil {
		return nil, fmt.Errorf("公钥不是合法的 SPKI DER: %w", err)
	}
	pub, ok := pubAny.(*ecdsa.PublicKey)
	if !ok {
		return nil, errors.New("公钥不是 ECDSA 公钥")
	}
	if pub.Curve != elliptic.P256() {
		return nil, fmt.Errorf("公钥曲线不是 P-256（实际 %s）", pub.Curve.Params().Name)
	}
	return pub, nil
}

// SignLicenseWithKey 用指定私钥签发激活码。
// 返回：激活码、被签名的原始 JSON 字节（string）。
func SignLicenseWithKey(priv *ecdsa.PrivateKey, payload *models.LicensePayload) (string, string, error) {
	if priv == nil {
		return "", "", errors.New("签发私钥为空")
	}
	raw, err := json.Marshal(payload)
	if err != nil {
		return "", "", fmt.Errorf("序列化 payload 失败: %w", err)
	}

	digest := sha256.Sum256(raw)
	r, s, err := ecdsa.Sign(rand.Reader, priv, digest[:])
	if err != nil {
		return "", "", fmt.Errorf("ECDSA 签名失败: %w", err)
	}

	// 裸 r||s（IEEE P1363）：各左补零到 32 字节，共 64 字节。绝不能输出 DER！
	sig := make([]byte, 64)
	r.FillBytes(sig[:32])
	s.FillBytes(sig[32:])

	code := base64.RawURLEncoding.EncodeToString(raw) + "." + base64.RawURLEncoding.EncodeToString(sig)
	return code, string(raw), nil
}

// SignLicense 用配置的私钥签发激活码
func SignLicense(payload *models.LicensePayload) (string, string, error) {
	priv, err := LoadLicensePrivateKey()
	if err != nil {
		return "", "", err
	}
	return SignLicenseWithKey(priv, payload)
}

// VerifyLicense 校验激活码：先验签（对原始字节），再解析 JSON。
// 与验证方行为一致：不做二次序列化。
func VerifyLicense(code string, pub *ecdsa.PublicKey) (*models.LicensePayload, error) {
	parts := strings.Split(code, ".")
	if len(parts) != 2 {
		return nil, errors.New("激活码格式不对，应该是一串「xxxx.yyyy」")
	}

	raw, err := base64.RawURLEncoding.DecodeString(parts[0])
	if err != nil {
		return nil, fmt.Errorf("payload 不是合法的 base64url（不能带 = 填充）: %w", err)
	}
	sig, err := base64.RawURLEncoding.DecodeString(parts[1])
	if err != nil {
		return nil, fmt.Errorf("签名不是合法的 base64url（不能带 = 填充）: %w", err)
	}
	if len(sig) != 64 {
		return nil, fmt.Errorf("签名长度应为 64 字节的裸 r||s（P1363），实际 %d 字节（DER 编码是常见错误）", len(sig))
	}

	digest := sha256.Sum256(raw)
	r := new(big.Int).SetBytes(sig[:32])
	s := new(big.Int).SetBytes(sig[32:])
	if !ecdsa.Verify(pub, digest[:], r, s) {
		return nil, errors.New("激活码验签失败：这不是本程序签发出来的码")
	}

	var payload models.LicensePayload
	if err := json.Unmarshal(raw, &payload); err != nil {
		return nil, fmt.Errorf("payload JSON 解析失败: %w", err)
	}
	return &payload, nil
}

// LicensePublicKeyBase64 返回当前私钥对应的公钥（一行 SPKI base64），可安全公开
func LicensePublicKeyBase64(priv *ecdsa.PrivateKey) (string, error) {
	if priv == nil {
		return "", errors.New("私钥为空")
	}
	return EncodeECPublicKeySPKI(&priv.PublicKey)
}

// IsVerifierKeyPair 判断当前私钥是否与验证方内置公钥配对
func IsVerifierKeyPair(priv *ecdsa.PrivateKey) bool {
	pub, err := LicensePublicKeyBase64(priv)
	if err != nil {
		return false
	}
	return pub == VerifierPublicKeyBase64
}

// LogLicenseKeyInfo 启动自检：打印当前签发公钥，并提示是否与验证方内置公钥一致
func LogLicenseKeyInfo() {
	priv, err := LoadLicensePrivateKey()
	if err != nil {
		log.Printf("[license] 签发私钥未就绪：%v", err)
		return
	}
	pub, err := LicensePublicKeyBase64(priv)
	if err != nil {
		log.Printf("[license] 公钥导出失败：%v", err)
		return
	}
	if pub == VerifierPublicKeyBase64 {
		log.Printf("[license] 签发私钥与验证方内置公钥匹配，可正常签发激活码")
		return
	}
	log.Printf("[license] 警告：当前签发公钥与验证方内置公钥不一致，签出的激活码无法在客户端激活！\n"+
		"  当前公钥: %s\n  期望公钥: %s\n  请将真实私钥（多行 PEM）写入 %s 后重启服务",
		pub, VerifierPublicKeyBase64, LicensePrivateKeyPath())
}

// GenerateLicenseKeyPair 生成一对新的 P-256 密钥（返回 PEM 私钥与一行 base64 公钥）
func GenerateLicenseKeyPair() (privatePEM string, publicBase64 string, err error) {
	priv, err := ecdsa.GenerateKey(elliptic.P256(), rand.Reader)
	if err != nil {
		return "", "", err
	}
	der, err := x509.MarshalPKCS8PrivateKey(priv)
	if err != nil {
		return "", "", err
	}
	block := &pem.Block{Type: "PRIVATE KEY", Bytes: der}
	publicBase64, err = EncodeECPublicKeySPKI(&priv.PublicKey)
	if err != nil {
		return "", "", err
	}
	return string(pem.EncodeToMemory(block)), publicBase64, nil
}
