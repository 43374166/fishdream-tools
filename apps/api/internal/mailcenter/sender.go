package mailcenter

import (
	"context"
	"crypto/tls"
	"encoding/base64"
	"errors"
	"fmt"
	"mime"
	"net"
	"net/mail"
	"net/smtp"
	"strings"
	"time"
)

const smtpIOTimeout = 35 * time.Second

func sendSMTP(ctx context.Context, cfg RuntimeSettings, to, subject, body string) error {
	if !cfg.Configured() {
		return ErrNotConfigured
	}
	recipient, err := mail.ParseAddress(strings.TrimSpace(to))
	if err != nil {
		return fmt.Errorf("收件人邮箱格式不正确")
	}
	from, err := mail.ParseAddress(strings.TrimSpace(cfg.From))
	if err != nil {
		return fmt.Errorf("发件邮箱格式不正确")
	}
	subject = strings.ReplaceAll(strings.ReplaceAll(subject, "\r", " "), "\n", " ")
	fromName := strings.ReplaceAll(strings.ReplaceAll(strings.TrimSpace(cfg.FromName), "\r", " "), "\n", " ")
	message, err := buildMessage(from, fromName, recipient.Address, subject, body, cfg.Host)
	if err != nil {
		return err
	}

	address := net.JoinHostPort(cfg.Host, fmt.Sprintf("%d", cfg.Port))
	dialer := &net.Dialer{Timeout: 15 * time.Second}
	rawConn, err := dialer.DialContext(ctx, "tcp", address)
	if err != nil {
		return fmt.Errorf("连接 SMTP 服务器失败：%w", err)
	}
	_ = rawConn.SetDeadline(time.Now().Add(smtpIOTimeout))
	defer rawConn.Close()

	tlsConfig := &tls.Config{
		ServerName: cfg.Host,
		MinVersion: tls.VersionTLS12,
	}
	var conn net.Conn = rawConn
	if cfg.Security == SecuritySSL {
		tlsConn := tls.Client(rawConn, tlsConfig)
		if err := tlsConn.HandshakeContext(ctx); err != nil {
			return fmt.Errorf("SMTP SSL 握手失败：%w", err)
		}
		conn = tlsConn
	}

	client, err := smtp.NewClient(conn, cfg.Host)
	if err != nil {
		return fmt.Errorf("创建 SMTP 会话失败：%w", err)
	}
	defer client.Close()

	if cfg.Security == SecuritySTARTTLS {
		if ok, _ := client.Extension("STARTTLS"); !ok {
			return errors.New("SMTP 服务器不支持 STARTTLS，请检查端口或加密方式")
		}
		if err := client.StartTLS(tlsConfig); err != nil {
			return fmt.Errorf("STARTTLS 握手失败：%w", err)
		}
	}

	if cfg.Username != "" {
		if ok, _ := client.Extension("AUTH"); !ok {
			return errors.New("SMTP 服务器未声明 AUTH 能力")
		}
		auth := smtp.PlainAuth("", cfg.Username, cfg.Password, cfg.Host)
		if err := client.Auth(auth); err != nil {
			return fmt.Errorf("SMTP 身份验证失败：%w", err)
		}
	}
	if err := client.Mail(from.Address); err != nil {
		return fmt.Errorf("SMTP MAIL FROM 被拒绝：%w", err)
	}
	if err := client.Rcpt(recipient.Address); err != nil {
		return fmt.Errorf("SMTP RCPT TO 被拒绝：%w", err)
	}
	writer, err := client.Data()
	if err != nil {
		return fmt.Errorf("SMTP DATA 失败：%w", err)
	}
	if _, err := writer.Write(message); err != nil {
		_ = writer.Close()
		return fmt.Errorf("写入邮件内容失败：%w", err)
	}
	if err := writer.Close(); err != nil {
		return fmt.Errorf("提交邮件内容失败：%w", err)
	}
	return client.Quit()
}

func buildMessage(from *mail.Address, fromName, to, subject, body, host string) ([]byte, error) {
	fromHeader := from.Address
	if fromName != "" {
		fromHeader = (&mail.Address{Name: fromName, Address: from.Address}).String()
	}
	bodyEncoded := base64.StdEncoding.EncodeToString([]byte(body))
	var bodyLines []string
	for len(bodyEncoded) > 76 {
		bodyLines = append(bodyLines, bodyEncoded[:76])
		bodyEncoded = bodyEncoded[76:]
	}
	bodyLines = append(bodyLines, bodyEncoded)
	messageID := fmt.Sprintf("<%d.%s@%s>", time.Now().UnixNano(), randomToken(8), sanitizeMessageHost(host))
	headers := []string{
		"From: " + fromHeader,
		"To: " + to,
		"Subject: " + mime.QEncoding.Encode("UTF-8", subject),
		"Date: " + time.Now().Format(time.RFC1123Z),
		"Message-ID: " + messageID,
		"MIME-Version: 1.0",
		"Content-Type: text/plain; charset=UTF-8",
		"Content-Transfer-Encoding: base64",
		"",
	}
	return []byte(strings.Join(headers, "\r\n") + "\r\n" + strings.Join(bodyLines, "\r\n") + "\r\n"), nil
}

func sanitizeMessageHost(host string) string {
	host = strings.TrimSpace(strings.ToLower(host))
	host = strings.NewReplacer(" ", "-", "<", "", ">", "", "\r", "", "\n", "").Replace(host)
	if host == "" {
		return "fishdream.local"
	}
	return host
}
