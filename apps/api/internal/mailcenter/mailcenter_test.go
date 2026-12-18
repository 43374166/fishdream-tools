package mailcenter

import (
	"bufio"
	"context"
	"encoding/base64"
	"fmt"
	"net"
	"strings"
	"testing"
	"time"

	"FishDreamGo/internal/platform/config"
)

func TestMailPasswordEncryptionRoundTrip(t *testing.T) {
	service := NewService(nil, config.SMTPConfig{}, "test-mail-secret")
	encrypted, err := service.encrypt("smtp-auth-code")
	if err != nil {
		t.Fatal(err)
	}
	if strings.Contains(encrypted, "smtp-auth-code") {
		t.Fatal("encrypted password contains plaintext")
	}
	decrypted, err := service.decrypt(encrypted)
	if err != nil {
		t.Fatal(err)
	}
	if decrypted != "smtp-auth-code" {
		t.Fatalf("decrypted = %q", decrypted)
	}
}

func TestSecurityDefaults(t *testing.T) {
	if got := normalizeSecurity("", 465); got != SecuritySSL {
		t.Fatalf("port 465 security = %q", got)
	}
	if got := normalizeSecurity("", 587); got != SecuritySTARTTLS {
		t.Fatalf("port 587 security = %q", got)
	}
	if got := normalizeSecurity("none", 587); got != SecurityNone {
		t.Fatalf("explicit security = %q", got)
	}
}

func TestSendSMTPWithMockServer(t *testing.T) {
	listener, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	defer listener.Close()
	captured := make(chan string, 1)
	go serveOneSMTP(listener, captured)

	port := listener.Addr().(*net.TCPAddr).Port
	cfg := RuntimeSettings{
		Enabled:  true,
		Host:     "127.0.0.1",
		Port:     port,
		Security: SecurityNone,
		From:     "sender@example.com",
		FromName: "鱼梦工具",
	}
	subject := "邮件服务测试"
	body := "第一行\n第二行"
	if err := sendSMTP(context.Background(), cfg, "receiver@example.com", subject, body); err != nil {
		t.Fatalf("sendSMTP: %v", err)
	}
	select {
	case message := <-captured:
		if !strings.Contains(message, "To: receiver@example.com") {
			t.Fatalf("recipient header missing: %s", message)
		}
		if !strings.Contains(message, "Subject: =?UTF-8?") {
			t.Fatalf("subject not encoded: %s", message)
		}
		parts := strings.SplitN(message, "\r\n\r\n", 2)
		if len(parts) != 2 {
			t.Fatalf("message separated incorrectly: %q", message)
		}
		decoded, err := base64.StdEncoding.DecodeString(strings.ReplaceAll(strings.TrimSpace(parts[1]), "\r\n", ""))
		if err != nil {
			t.Fatalf("decode body: %v", err)
		}
		if string(decoded) != body {
			t.Fatalf("decoded body = %q", string(decoded))
		}
	case <-time.After(3 * time.Second):
		t.Fatal("mock SMTP server did not capture message")
	}
}

func serveOneSMTP(listener net.Listener, captured chan<- string) {
	conn, err := listener.Accept()
	if err != nil {
		return
	}
	defer conn.Close()
	_, _ = fmt.Fprint(conn, "220 mock ESMTP\r\n")
	reader := bufio.NewReader(conn)
	inData := false
	var data strings.Builder
	for {
		line, err := reader.ReadString('\n')
		if err != nil {
			return
		}
		if inData {
			if line == ".\r\n" {
				inData = false
				captured <- data.String()
				_, _ = fmt.Fprint(conn, "250 OK\r\n")
				continue
			}
			data.WriteString(line)
			continue
		}
		command := strings.ToUpper(strings.TrimSpace(line))
		switch {
		case strings.HasPrefix(command, "EHLO"), strings.HasPrefix(command, "HELO"):
			_, _ = fmt.Fprint(conn, "250-mock\r\n250 SIZE 10485760\r\n")
		case strings.HasPrefix(command, "MAIL FROM"):
			_, _ = fmt.Fprint(conn, "250 OK\r\n")
		case strings.HasPrefix(command, "RCPT TO"):
			_, _ = fmt.Fprint(conn, "250 OK\r\n")
		case command == "DATA":
			inData = true
			_, _ = fmt.Fprint(conn, "354 End data with <CR><LF>.<CR><LF>\r\n")
		case command == "QUIT":
			_, _ = fmt.Fprint(conn, "221 Bye\r\n")
			return
		default:
			_, _ = fmt.Fprint(conn, "250 OK\r\n")
		}
	}
}
