package auth

import (
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"net/url"
	"strings"
	"testing"
)

func TestQQCallbackURIValidation(t *testing.T) {
	valid, err := normalizeQQCallbackURI(
		"https://tools.fishdream.xyz:10443/prod-api/auth/qq/callback",
	)
	if err != nil || valid == "" {
		t.Fatalf("valid callback rejected: %q, %v", valid, err)
	}
	for _, raw := range []string{
		"",
		"/prod-api/auth/qq/callback",
		"https://tools.fishdream.xyz/prod-api/auth/qq/callback?x=1",
		"https://tools.fishdream.xyz/prod-api/auth/qq/other",
	} {
		if raw == "" {
			continue
		}
		if _, err := normalizeQQCallbackURI(raw); err == nil {
			t.Fatalf("invalid callback accepted: %q", raw)
		}
	}
}

func TestQQSettingsEncryptionRoundTrip(t *testing.T) {
	service := &QQSettingsService{secret: []byte("test-qq-secret")}
	encrypted, err := service.encrypt("qq-app-key-123")
	if err != nil {
		t.Fatal(err)
	}
	if strings.Contains(encrypted, "qq-app-key-123") {
		t.Fatal("encrypted value must not contain plaintext")
	}
	decrypted, err := service.decrypt(encrypted)
	if err != nil {
		t.Fatal(err)
	}
	if decrypted != "qq-app-key-123" {
		t.Fatalf("decrypted = %q", decrypted)
	}
}

func TestQQClientAuthorizeURL(t *testing.T) {
	client := NewQQClient(QQRuntimeSettings{
		AppID:       "123456",
		AppKey:      "secret",
		RedirectURI: "https://tools.fishdream.xyz:10443/prod-api/auth/qq/callback",
		Scope:       "get_user_info",
	})
	raw, err := client.AuthorizeURL("state-1234567890")
	if err != nil {
		t.Fatal(err)
	}
	parsed, err := url.Parse(raw)
	if err != nil {
		t.Fatal(err)
	}
	if parsed.Host != "graph.qq.com" || parsed.Path != "/oauth2.0/authorize" {
		t.Fatalf("unexpected authorize endpoint: %s", raw)
	}
	q := parsed.Query()
	if q.Get("client_id") != "123456" ||
		q.Get("redirect_uri") != "https://tools.fishdream.xyz:10443/prod-api/auth/qq/callback" ||
		q.Get("state") != "state-1234567890" ||
		q.Get("response_type") != "code" ||
		q.Get("scope") != "get_user_info" {
		t.Fatalf("unexpected authorize query: %v", q)
	}
}

func TestParseQQResponses(t *testing.T) {
	token, err := parseQQTokenResponse([]byte(`{"access_token":"token-1","expires_in":3600}`))
	if err != nil || token != "token-1" {
		t.Fatalf("json token parse: %q, %v", token, err)
	}
	token, err = parseQQTokenResponse([]byte(`access_token=token-2&expires_in=3600`))
	if err != nil || token != "token-2" {
		t.Fatalf("form token parse: %q, %v", token, err)
	}

	openID, err := parseQQOpenIDResponse([]byte(`callback( {"client_id":"123456","openid":"OPENID123"} );`))
	if err != nil || openID != "OPENID123" {
		t.Fatalf("jsonp openid parse: %q, %v", openID, err)
	}

	profile, err := parseQQUserInfo([]byte(`{
		"ret": 0,
		"msg": "",
		"nickname": "鱼梦用户",
		"figureurl_qq_2": "http://thirdqq.qlogo.cn/avatar.jpg",
		"gender": "男"
	}`))
	if err != nil {
		t.Fatal(err)
	}
	if profile.Nickname != "鱼梦用户" ||
		profile.GenderCode() != 1 ||
		profile.AvatarURL != "https://thirdqq.qlogo.cn/avatar.jpg" {
		t.Fatalf("unexpected profile: %+v", profile)
	}
	if _, err := parseQQUserInfo([]byte(`{"ret":100030,"msg":"token expired"}`)); err == nil {
		t.Fatal("non-zero ret must fail")
	}
}

func TestSanitizeQQRedirectPath(t *testing.T) {
	if got := sanitizeQQRedirectPath("/contracts?tab=1"); got != "/contracts?tab=1" {
		t.Fatalf("safe redirect changed: %q", got)
	}
	for _, raw := range []string{"", "https://evil.example", "//evil.example/x", "/auth/login", "/a\\b"} {
		if got := sanitizeQQRedirectPath(raw); got != "/" {
			t.Fatalf("unsafe redirect %q became %q", raw, got)
		}
	}
}

func TestQQAutoCreatedUsername(t *testing.T) {
	if !isQQAutoCreatedUsername("qq_123456") || !isQQAutoCreatedUsername(" QQ_ABC ") {
		t.Fatal("QQ auto-created usernames should be detected")
	}
	if isQQAutoCreatedUsername("chenmeng") {
		t.Fatal("normal username must remain unbindable")
	}
}

func TestQQExchangeResponseJSONShape(t *testing.T) {
	payload, err := json.Marshal(QQExchangeResponse{
		TokenData: TokenData{
			AccessToken:  "Bearer access",
			RefreshToken: "Bearer refresh",
			Token:        "Bearer access",
			UserID:       7,
			Username:     "qq_user",
		},
		RedirectPath: "/contracts",
	})
	if err != nil {
		t.Fatal(err)
	}
	var decoded map[string]any
	if err := json.Unmarshal(payload, &decoded); err != nil {
		t.Fatal(err)
	}
	if decoded["token"] != "Bearer access" ||
		decoded["redirectPath"] != "/contracts" ||
		decoded["userId"] != float64(7) {
		t.Fatalf("unexpected exchange JSON: %s", string(payload))
	}
}

func TestQQCallbackErrorMapping(t *testing.T) {
	cases := []struct {
		err  error
		want string
	}{
		{ErrQQStateInvalid, "state"},
		{ErrQQAccountDisabled, "disabled"},
		{ErrQQAlreadyBound, "bound_other"},
		{ErrQQHasOtherBinding, "has_other"},
		{ErrQQNotConfigured, "config"},
		{errors.New("QQ 授权失败"), "qq"},
		{errors.New("database unavailable"), "server"},
	}
	for _, tc := range cases {
		if got := qqCallbackErrorCode(tc.err); got != tc.want {
			t.Fatalf("qqCallbackErrorCode(%v) = %q, want %q", tc.err, got, tc.want)
		}
	}
}

func TestQQQRStatusMessages(t *testing.T) {
	cases := map[string]string{
		"cancelled": "已取消 QQ 授权，请刷新二维码重试",
		"expired":   "二维码已过期，请刷新后重试",
		"disabled":  "该 QQ 绑定的账号已停用，请联系管理员",
		"unknown":   "QQ 登录失败，请刷新二维码重试",
	}
	for code, want := range cases {
		if got := qqQRStatusMessage(code); got != want {
			t.Fatalf("qqQRStatusMessage(%q) = %q, want %q", code, got, want)
		}
	}
}

func TestQQClientRequestFlow(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/oauth2.0/token":
			if r.URL.Query().Get("client_id") != "123456" ||
				r.URL.Query().Get("client_secret") != "secret" ||
				r.URL.Query().Get("code") != "auth-code" {
				t.Errorf("unexpected token query: %v", r.URL.Query())
			}
			_, _ = w.Write([]byte(`{"access_token":"access-1","expires_in":3600}`))
		case "/oauth2.0/me":
			if r.URL.Query().Get("access_token") != "access-1" {
				t.Errorf("unexpected me query: %v", r.URL.Query())
			}
			_, _ = w.Write([]byte(`callback( {"client_id":"123456","openid":"OPENID-1"} );`))
		case "/user/get_user_info":
			if r.URL.Query().Get("openid") != "OPENID-1" ||
				r.URL.Query().Get("oauth_consumer_key") != "123456" {
				t.Errorf("unexpected user info query: %v", r.URL.Query())
			}
			_, _ = w.Write([]byte(`{"ret":0,"nickname":"QQ昵称","figureurl_qq_2":"https://q.qlogo.cn/a.jpg","gender":"女"}`))
		default:
			http.NotFound(w, r)
		}
	}))
	defer server.Close()

	client := NewQQClient(QQRuntimeSettings{
		AppID:       "123456",
		AppKey:      "secret",
		RedirectURI: "https://tools.fishdream.xyz:10443/prod-api/auth/qq/callback",
		Scope:       "get_user_info",
	})
	client.oauthBase = server.URL
	client.graphBase = server.URL
	token, err := client.ExchangeCode(t.Context(), "auth-code")
	if err != nil || token != "access-1" {
		t.Fatalf("ExchangeCode = %q, %v", token, err)
	}
	openID, err := client.GetOpenID(t.Context(), token)
	if err != nil || openID != "OPENID-1" {
		t.Fatalf("GetOpenID = %q, %v", openID, err)
	}
	profile, err := client.GetUserInfo(t.Context(), token, openID)
	if err != nil || profile.Nickname != "QQ昵称" || profile.GenderCode() != 2 {
		t.Fatalf("GetUserInfo = %+v, %v", profile, err)
	}
}
