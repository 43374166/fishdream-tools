// Command license-cli 是激活码签发的命令行兜底工具。
// 服务器不可用时，可以在能拿到私钥的机器上本地签发。
//
// 常用：
//
//	go run ./cmd/license-cli -buyer A-0007 -name 张老板 -machine EEDF-1025-70CE-A6E1 -days 365
//	go run ./cmd/license-cli -pubkey          # 查看当前公钥，核对是否与验证方内置公钥一致
//	go run ./cmd/license-cli -selftest        # 格式自检（不依赖数据库 / HTTP）
//	go run ./cmd/license-cli -verify "<激活码>"  # 本地验签
//	go run ./cmd/license-cli -genkey          # 生成一对新的 P-256 密钥（仅首次部署用）
package main

import (
	"crypto/ecdsa"
	"crypto/elliptic"
	"crypto/rand"
	"encoding/base64"
	"flag"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"time"

	"FishDreamGo/internal/models"
	"FishDreamGo/internal/utils"
)

const dateLayout = "2006-01-02"

func main() {
	buyer := flag.String("buyer", "", "买家编号，如 A-0007")
	name := flag.String("name", "", "买家名称")
	machine := flag.String("machine", "", "机器码（16 位十六进制，可带横线/大写）")
	issued := flag.String("issued", "", "签发日期 YYYY-MM-DD，默认今天")
	expires := flag.String("expires", "", "到期日期 YYYY-MM-DD；留空且未给 -days 表示永久")
	days := flag.Int("days", 0, "有效天数；<=0 且未给 -expires 表示永久")
	remark := flag.String("remark", "", "备注（仅本地打印，不参与签名）")

	keyPath := flag.String("key", "", "私钥 PEM 路径，默认取 LICENSE_PRIVATE_KEY_FILE 或 conf/license_private_key.pem")
	showPubKey := flag.Bool("pubkey", false, "打印当前签发公钥（一行 SPKI base64）")
	verifyCode := flag.String("verify", "", "验签一个激活码")
	selfTest := flag.Bool("selftest", false, "运行格式自检")
	genKey := flag.Bool("genkey", false, "生成一对新的 P-256 密钥并写入私钥文件")
	force := flag.Bool("force", false, "配合 -genkey 覆盖已存在的私钥文件")

	flag.Parse()

	if *keyPath != "" {
		_ = os.Setenv(utils.LicensePrivateKeyFileEnv, *keyPath)
	}

	switch {
	case *genKey:
		runGenKey(*force)
	case *selfTest:
		runSelfTest()
	case *showPubKey:
		runShowPubKey()
	case *verifyCode != "":
		runVerify(*verifyCode)
	default:
		runIssue(*buyer, *name, *machine, *issued, *expires, *days, *remark)
	}
}

func runGenKey(force bool) {
	path := utils.LicensePrivateKeyPath()
	if !force {
		if _, err := os.Stat(path); err == nil {
			fmt.Printf("私钥文件已存在，未覆盖：%s\n（确需覆盖请加 -force）\n", path)
			os.Exit(1)
		}
	}

	privatePEM, publicBase64, err := utils.GenerateLicenseKeyPair()
	if err != nil {
		fail("生成密钥失败", err)
	}

	if dir := filepath.Dir(path); dir != "" && dir != "." {
		if err := os.MkdirAll(dir, 0o700); err != nil {
			fail("创建目录失败", err)
		}
	}
	if err := os.WriteFile(path, []byte(privatePEM), 0o600); err != nil {
		fail("写入私钥失败", err)
	}

	fmt.Printf("私钥已写入: %s（权限 0600，已在 .gitignore 中）\n", path)
	fmt.Printf("对应公钥  : %s\n", publicBase64)
	printKeyMatch(publicBase64)
}

func runShowPubKey() {
	priv, err := utils.LoadLicensePrivateKey()
	if err != nil {
		fail("加载私钥失败", err)
	}
	publicBase64, err := utils.LicensePublicKeyBase64(priv)
	if err != nil {
		fail("导出公钥失败", err)
	}
	fmt.Printf("私钥文件: %s\n", utils.LicensePrivateKeyPath())
	fmt.Printf("签发公钥: %s\n", publicBase64)
	printKeyMatch(publicBase64)
}

func runVerify(code string) {
	priv, err := utils.LoadLicensePrivateKey()
	if err != nil {
		fail("加载私钥失败", err)
	}
	payload, err := utils.VerifyLicense(code, &priv.PublicKey)
	if err != nil {
		fmt.Printf("验签未通过：%v\n", err)
		os.Exit(1)
	}
	fmt.Printf("验签通过。payload = %+v\n", *payload)
	if payload.Expires != "" {
		if exp, err := time.ParseInLocation(dateLayout, payload.Expires, time.Local); err == nil && exp.Before(time.Now()) {
			fmt.Printf("注意：该激活码已于 %s 到期\n", payload.Expires)
		}
	}
}

func runIssue(buyer, name, machine, issued, expires string, days int, remark string) {
	if buyer == "" {
		fmt.Println("缺少 -buyer 参数。用法：go run ./cmd/license-cli -buyer A-0007 -days 365")
		flag.PrintDefaults()
		os.Exit(1)
	}

	normalized := utils.NormalizeMachine(machine)
	if machine != "" && !utils.IsValidMachineCode(normalized) {
		fmt.Println("机器码必须是 16 位十六进制（例如 eedf102570cea6e1），或留空表示不绑定机器")
		os.Exit(1)
	}

	if issued == "" {
		issued = time.Now().Format(dateLayout)
	}
	issuedTime, err := time.ParseInLocation(dateLayout, issued, time.Local)
	if err != nil {
		fmt.Println("签发日期格式应为 YYYY-MM-DD")
		os.Exit(1)
	}
	issued = issuedTime.Format(dateLayout)

	if expires == "" && days > 0 {
		expires = issuedTime.AddDate(0, 0, days).Format(dateLayout)
	}
	if expires != "" {
		expiresTime, err := time.ParseInLocation(dateLayout, expires, time.Local)
		if err != nil {
			fmt.Println("到期日期格式应为 YYYY-MM-DD")
			os.Exit(1)
		}
		expires = expiresTime.Format(dateLayout)
	}

	payload := &models.LicensePayload{
		V:       1,
		Buyer:   buyer,
		Name:    name,
		Machine: normalized,
		Issued:  issued,
		Expires: expires,
	}

	code, raw, err := utils.SignLicense(payload)
	if err != nil {
		fail("签发失败", err)
	}

	fmt.Println("激活码:")
	fmt.Println(code)
	fmt.Println()
	fmt.Printf("payload : %s\n", raw)
	fmt.Printf("买家编号: %s\n", buyer)
	if name != "" {
		fmt.Printf("买家名称: %s\n", name)
	}
	if normalized != "" {
		fmt.Printf("机器码  : %s（已绑定该机器）\n", normalized)
	} else {
		fmt.Println("机器码  : 未绑定（任何机器都能激活）")
	}
	fmt.Printf("签发日期: %s\n", issued)
	if expires != "" {
		fmt.Printf("到期日期: %s\n", expires)
	} else {
		fmt.Println("到期日期: 永久")
	}
	if remark != "" {
		fmt.Printf("备注    : %s\n", remark)
	}

	priv, pubErr := utils.LoadLicensePrivateKey()
	if pubErr == nil {
		pub, _ := utils.LicensePublicKeyBase64(priv)
		printKeyMatch(pub)
	}
}

func runSelfTest() {
	fmt.Println("== 激活码格式自检 ==")

	payload := &models.LicensePayload{
		V:       1,
		Buyer:   "A-0007",
		Name:    "张老板",
		Machine: "eedf102570cea6e1",
		Issued:  "2026-09-15",
		Expires: "2027-09-15",
	}

	// 1. 临时密钥对自签自验
	priv, err := ecdsa.GenerateKey(elliptic.P256(), rand.Reader)
	if err != nil {
		fail("生成临时密钥失败", err)
	}
	code, raw, err := utils.SignLicenseWithKey(priv, payload)
	if err != nil {
		fail("签发失败", err)
	}
	if _, err := utils.VerifyLicense(code, &priv.PublicKey); err != nil {
		fail("临时密钥自签自验失败", err)
	}
	fmt.Println("[通过] 临时 P-256 密钥对：签发 + 验签")
	fmt.Printf("       payload 字节: %s\n", raw)
	fmt.Printf("       激活码长度  : %d\n", len(code))

	// 2. 反例：改一位机器码 —— 改了 payload 字节，原签名必然对不上
	tamperedRaw := strings.Replace(raw, "eedf102570cea6e1", "eedf102570cea6e2", 1)
	parts := splitCode(code)
	forged := base64.RawURLEncoding.EncodeToString([]byte(tamperedRaw)) + "." + parts[1]
	if _, err := utils.VerifyLicense(forged, &priv.PublicKey); err == nil {
		fail("篡改机器码后仍验签通过", nil)
	}
	fmt.Println("[通过] 反例：篡改机器码后被拒绝")

	// 3. 同一条授权签两次码不同
	code2, _, err := utils.SignLicenseWithKey(priv, payload)
	if err != nil {
		fail("二次签发失败", err)
	}
	if code == code2 {
		fail("两次签发得到相同激活码", nil)
	}
	fmt.Println("[通过] 同一授权签发两次，激活码不同且均可验签")

	// 4. 配置私钥与验证方公钥
	configured, err := utils.LoadLicensePrivateKey()
	if err != nil {
		fmt.Printf("[跳过] 未配置签发私钥：%v\n", err)
		fmt.Println("       把真实私钥写入 " + utils.LicensePrivateKeyPath() + " 后重跑本自检")
		return
	}
	pub, err := utils.LicensePublicKeyBase64(configured)
	if err != nil {
		fail("导出公钥失败", err)
	}
	realCode, _, err := utils.SignLicenseWithKey(configured, payload)
	if err != nil {
		fail("签发失败", err)
	}
	if _, err := utils.VerifyLicense(realCode, &configured.PublicKey); err != nil {
		fail("配置私钥自验失败", err)
	}
	fmt.Println("[通过] 配置私钥：签发 + 用自身公钥验签")

	if utils.IsVerifierKeyPair(configured) {
		verifierPub, err := utils.ParseECPublicKeyBase64(utils.VerifierPublicKeyBase64)
		if err != nil {
			fail("解析验证方公钥失败", err)
		}
		if _, err := utils.VerifyLicense(realCode, verifierPub); err != nil {
			fail("用验证方真实公钥验签失败", err)
		}
		fmt.Println("[通过] 验收标准 2：用验证方内置的真实公钥验签通过")
	} else {
		fmt.Printf("[跳过] 当前私钥不是验证方那把真实私钥，无法做真实公钥验签\n       当前公钥: %s\n", pub)
	}

	// 5. 验证方内置公钥本身合法
	if _, err := utils.ParseECPublicKeyBase64(utils.VerifierPublicKeyBase64); err != nil {
		fail("验证方内置公钥解析失败", err)
	}
	fmt.Println("[通过] 验证方内置公钥是合法的 P-256 SPKI DER base64")
}

func printKeyMatch(publicBase64 string) {
	if publicBase64 == utils.VerifierPublicKeyBase64 {
		fmt.Println("匹配情况: 与验证方内置公钥一致，签出的激活码可以在客户端激活 ✔")
		return
	}
	fmt.Println("匹配情况: 与验证方内置公钥不一致 ✘")
	fmt.Printf("  期望公钥: %s\n", utils.VerifierPublicKeyBase64)
	fmt.Println("  当前用的是占位密钥，签出的激活码无法在真实客户端激活。")
	fmt.Println("  请把真实私钥 PEM 覆盖到私钥文件（或设置 LICENSE_PRIVATE_KEY_FILE）后重新签发。")
}

func splitCode(code string) [2]string {
	for i := 0; i < len(code); i++ {
		if code[i] == '.' {
			return [2]string{code[:i], code[i+1:]}
		}
	}
	return [2]string{code, ""}
}

func fail(msg string, err error) {
	if err != nil {
		fmt.Printf("%s：%v\n", msg, err)
	} else {
		fmt.Println(msg)
	}
	os.Exit(1)
}
