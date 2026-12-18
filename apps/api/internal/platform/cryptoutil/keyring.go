// Package cryptoutil 提供登录口令的传输加密原语：一枚定期轮换的 RSA 密钥环。
//
// 为什么需要它
//
//	HTTPS 已经保护了链路，但明文口令仍然会出现在「TLS 终止点之后的每一层」：
//	Nginx 的 access log（一旦开了 postdata 或 debug）、WAF、网关的请求镜像、
//	APM/链路追踪里被记下来的 body。这些地方往往是长期留存、权限更宽松的。
//	所以登录口令在应用层再加密一次，把「口令」和「可见的请求体」分开。
//
// 与 RuoYi 那套固定密钥的区别（关键）
//
//	固定公钥 + 前端内置私钥 的方案里，私钥随 JS 一起下发，抓包的人自己就能解，
//	只能算混淆。这里改成：
//	  1. 私钥只在服务端内存里，永不落盘、永不出现在前端产物中；
//	  2. 密钥对定期轮换（默认 30 分钟），旧密钥只多保留一轮用于兼容；
//	  3. 前端每次登录先 GET /auth/login-key 取当前公钥，密文里带 keyId。
//
//	轮换同时也是防重放的主要手段：攻击者抓到的密文，最多在「本轮 + 上一轮」
//	的窗口内还能用，之后 privateKey 已从内存移除，密文彻底作废。
//	（要更严格可以再加 nonce 缓存，见 README 的说明。）
//
// 安全边界（不要高估）
//
//	它挡的是「被动读取请求体」；挡不住能实时改写响应的中间人 ——
//	那种情况下公钥接口本身就能被替换成攻击者的公钥。传输层仍然必须上 HTTPS。
package cryptoutil

import (
	"crypto/rand"
	"crypto/rsa"
	"crypto/sha256"
	"crypto/x509"
	"encoding/base64"
	"encoding/hex"
	"encoding/pem"
	"errors"
	"fmt"
	"log/slog"
	"sync"
	"time"
)

// DefaultRotateInterval 密钥轮换周期。
//
// 取值权衡：太短会让「打开登录页后停留一会儿再提交」频繁失败（需要前端重试），
// 太长则密文可用窗口变大。30 分钟与 RuoYi 默认一致，配合前端自动重试足够稳。
const DefaultRotateInterval = 30 * time.Minute

// KeyBits RSA 位数。2048 位 → 密文固定 256 字节（base64 后 344 字符），
// PKCS#1 v1.5 下最多容纳 245 字节明文，口令远够用。
const KeyBits = 2048

// ErrUnknownKey 密文携带的 keyId 不在密钥环里（已轮换掉），前端应重新取公钥后重试。
var ErrUnknownKey = errors.New("加密密钥已失效，请重试")

// ErrCiphertextMalformed 密文不是合法的 base64 / 长度与密钥不匹配。
var ErrCiphertextMalformed = errors.New("密文格式不正确")

// ErrDecrypt 解密失败（密文被篡改，或不是用这把公钥加密的）。
var ErrDecrypt = errors.New("解密失败")

// Keyring 持有当前可用的 RSA 密钥对，并按固定周期轮换。
//
// 并发安全：读多写少（每次登录解密一次），用 RWMutex 保护 map。
type Keyring struct {
	private *rsa.PrivateKey
	public  string // PKIX 公钥的 PEM（含 -----BEGIN PUBLIC KEY----- 头尾）
	keyID   string // 公钥指纹，前端回传，服务端据此选私钥

	mu       sync.RWMutex
	retired  map[string]*rsa.PrivateKey // 上一轮密钥，仅用于跨轮次的在途请求
	interval time.Duration
	stop     chan struct{}
	stopOnce sync.Once
}

// NewKeyring 生成首对密钥并启动轮换。
//
// interval <= 0 时使用 DefaultRotateInterval。返回的 Keyring 一直在后台运行，
// 进程退出即可，无需显式关闭（需要时用 Close 停掉 ticker，便于测试）。
func NewKeyring(interval time.Duration) (*Keyring, error) {
	if interval <= 0 {
		interval = DefaultRotateInterval
	}
	k := &Keyring{
		retired:  make(map[string]*rsa.PrivateKey, 2),
		interval: interval,
		stop:     make(chan struct{}),
	}
	if err := k.rotate(); err != nil {
		return nil, err
	}
	go k.loop()
	return k, nil
}

// Close 停止后台轮换（幂等）。
func (k *Keyring) Close() {
	k.stopOnce.Do(func() { close(k.stop) })
}

func (k *Keyring) loop() {
	ticker := time.NewTicker(k.interval)
	defer ticker.Stop()
	for {
		select {
		case <-k.stop:
			return
		case <-ticker.C:
			if err := k.rotate(); err != nil {
				// 轮换失败不能让旧密钥直接消失：保留当前这把继续服务，下个周期再试
				slog.Error("登录加密密钥轮换失败，继续使用当前密钥", "err", err)
			}
		}
	}
}

// rotate 生成新密钥对，把当前这把降级为「上一轮」。
func (k *Keyring) rotate() error {
	key, err := rsa.GenerateKey(rand.Reader, KeyBits)
	if err != nil {
		return fmt.Errorf("生成 RSA 密钥失败: %w", err)
	}
	der, err := x509.MarshalPKIXPublicKey(&key.PublicKey)
	if err != nil {
		return fmt.Errorf("编码公钥失败: %w", err)
	}
	pubPEM := string(pem.EncodeToMemory(&pem.Block{Type: "PUBLIC KEY", Bytes: der}))

	k.mu.Lock()
	defer k.mu.Unlock()
	if k.private != nil {
		// 只保留最近一轮：更早的密钥直接丢弃（在途请求最多跨一轮）
		k.retired = map[string]*rsa.PrivateKey{k.keyID: k.private}
	}
	k.private = key
	k.public = pubPEM
	k.keyID = fingerprint(der)
	slog.Info("登录加密密钥已轮换", "key_id", k.keyID, "next_rotate_in", k.interval.String())
	return nil
}

// PublicKey 返回当前公钥（PEM）与它的 keyID，供前端加密使用。
func (k *Keyring) PublicKey() (keyID, pubPEM string) {
	k.mu.RLock()
	defer k.mu.RUnlock()
	return k.keyID, k.public
}

// RotateInterval 返回轮换周期，供 /auth/login-key 告知前端缓存时长。
func (k *Keyring) RotateInterval() time.Duration { return k.interval }

// Decrypt 用 keyID 对应的私钥解密 base64 密文。
//
// keyID 为空时退化为「用当前密钥试一次」，兼容个别不传 keyId 的老客户端。
func (k *Keyring) Decrypt(keyID, ciphertextB64 string) (string, error) {
	raw, err := base64.StdEncoding.DecodeString(ciphertextB64)
	if err != nil {
		return "", ErrCiphertextMalformed
	}

	priv, err := k.privateFor(keyID)
	if err != nil {
		return "", err
	}
	if len(raw) != priv.Size() {
		return "", ErrCiphertextMalformed
	}

	plain, err := rsa.DecryptPKCS1v15(rand.Reader, priv, raw)
	if err != nil {
		// rsa 的报错文案里可能包含填充细节，不往外抛
		return "", ErrDecrypt
	}
	return string(plain), nil
}

func (k *Keyring) privateFor(keyID string) (*rsa.PrivateKey, error) {
	k.mu.RLock()
	defer k.mu.RUnlock()

	switch {
	case k.private == nil:
		return nil, ErrUnknownKey
	case keyID == "" || keyID == k.keyID:
		return k.private, nil
	}
	if priv, ok := k.retired[keyID]; ok {
		return priv, nil
	}
	return nil, ErrUnknownKey
}

// fingerprint 用公钥 DER 的 SHA-256 前 8 字节做 keyID：短、稳定、不泄露密钥本身。
func fingerprint(der []byte) string {
	sum := sha256.Sum256(der)
	return hex.EncodeToString(sum[:8])
}
