package handlers

import (
	"context"
	"crypto/ed25519"
	"encoding/base64"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"backend-go/internal/sheets"

	"github.com/gin-gonic/gin"
)

type partnerTest struct {
	t      *testing.T
	router *gin.Engine
	sheets *fakeSheets
	key    ed25519.PrivateKey
}

func newPartnerTest(t *testing.T) *partnerTest {
	t.Helper()
	gin.SetMode(gin.TestMode)
	public, private, _ := ed25519.GenerateKey(nil)
	keys := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		_ = json.NewEncoder(w).Encode(gin.H{"keys": []gin.H{{"kty": "OKP", "crv": "Ed25519", "alg": "EdDSA", "use": "sig", "kid": "k1", "x": base64.RawURLEncoding.EncodeToString(public)}}})
	}))
	t.Cleanup(keys.Close)
	fake := &fakeSheets{next: http.DefaultTransport, tabs: map[string][][]string{"Users": {
		{"id", "username", "bcrypt_hash", "display_name", "role", "status"},
		{"usr_owner", "owner", "x", "Owner", "user", "active"},
		{"usr_admin", "admin", "x", "Admin", "admin", "active"},
		{"usr_gone", "gone", "x", "Gone", "user", "inactive"},
	}}}
	http.DefaultTransport = fake
	t.Cleanup(func() { http.DefaultTransport = fake.next })
	t.Setenv("GOOGLE_SHEET_ID", "fake")
	t.Setenv("GOOGLE_SERVICE_ACCOUNT_JSON", fakeServiceAccount())
	t.Setenv("PARTNERS_JSON", `[{"id":"shop","name":"The Shop","issuer":"shop-issuer","keysUrl":"`+keys.URL+`"}]`)

	router := gin.New()
	router.POST("/session", PartnerSession)
	router.POST("/connect", ConnectPartner)
	router.GET("/links", ListPartnerLinks)
	router.DELETE("/links/:id", DisconnectPartner)
	router.GET("/me", Me)
	return &partnerTest{t: t, router: router, sheets: fake, key: private}
}

// pass signs a pass; change edits its claims first.
func (p *partnerTest) pass(change func(claims gin.H)) string {
	claims := gin.H{"iss": "shop-issuer", "aud": "business-desk", "sub": "shop-user-1", "email": "owner@shop.test", "jti": newID("j"), "iat": time.Now().Unix(), "exp": time.Now().Add(time.Minute).Unix()}
	if change != nil {
		change(claims)
	}
	encode := func(value any) string {
		raw, _ := json.Marshal(value)
		return base64.RawURLEncoding.EncodeToString(raw)
	}
	content := encode(gin.H{"alg": "EdDSA", "kid": "k1"}) + "." + encode(claims)
	return content + "." + base64.RawURLEncoding.EncodeToString(ed25519.Sign(p.key, []byte(content)))
}

func (p *partnerTest) do(method, path string, body any, signIn func(*http.Request), want int) (map[string]any, *httptest.ResponseRecorder) {
	p.t.Helper()
	raw, _ := json.Marshal(body)
	request := httptest.NewRequest(method, path, strings.NewReader(string(raw)))
	request.Header.Set("Content-Type", "application/json")
	if signIn != nil {
		signIn(request)
	}
	recorder := httptest.NewRecorder()
	p.router.ServeHTTP(recorder, request)
	if recorder.Code != want {
		p.t.Fatalf("%s %s = %d; want %d: %s", method, path, recorder.Code, want, recorder.Body)
	}
	out := map[string]any{}
	_ = json.Unmarshal(recorder.Body.Bytes(), &out)
	return out, recorder
}

func withCookie(token string) func(*http.Request) {
	return func(r *http.Request) { r.AddCookie(&http.Cookie{Name: sessionCookieName, Value: token}) }
}

func withBearer(token string) func(*http.Request) {
	return func(r *http.Request) { r.Header.Set("Authorization", "Bearer "+token) }
}

func directLogin(id, role string) func(*http.Request) {
	token, _, _ := createToken(sheets.User{ID: id, Username: id, Role: role})
	return withCookie(token)
}

func TestPartnerConnectSignInAndDisconnect(t *testing.T) {
	p := newPartnerTest(t)
	first, _ := p.do("POST", "/session", gin.H{"pass": p.pass(nil)}, nil, 409)
	if first["code"] != "not_connected" || first["partnerName"] != "The Shop" || first["token"] != nil {
		t.Fatalf("first visit: %v", first)
	}
	request := gin.H{"request": first["request"]}
	p.do("POST", "/connect", request, nil, 401)
	p.do("POST", "/connect", request, directLogin("usr_admin", "admin"), 403)
	p.do("POST", "/connect", request, directLogin("usr_gone", "user"), 403)
	p.do("POST", "/connect", request, directLogin("usr_owner", "user"), 200)
	if rows := p.sheets.tabs["PartnerLinks"]; len(rows) != 2 || rows[0][0] != "link_id" || rows[1][2] != "shop-user-1" || rows[1][4] != "usr_owner" {
		t.Fatalf("saved link: %v", rows)
	}

	// Connecting again replaces the link instead of adding one.
	p.do("POST", "/connect", request, directLogin("usr_owner", "user"), 200)
	if rows := p.sheets.tabs["PartnerLinks"]; len(rows) != 2 {
		t.Fatalf("links after connecting twice: %v", rows)
	}

	session, recorder := p.do("POST", "/session", gin.H{"pass": p.pass(nil)}, nil, 200)
	token, _ := session["token"].(string)
	if token == "" || recorder.Header().Get("Set-Cookie") != "" {
		t.Fatalf("embedded session: %v, cookie %q", session, recorder.Header().Get("Set-Cookie"))
	}
	if left := time.Until(time.Unix(int64(session["expiresAt"].(float64)), 0)); left > partnerSessionDuration {
		t.Errorf("session lasts %v", left)
	}
	me, _ := p.do("GET", "/me", nil, withBearer(token), 200)
	if me["user"].(map[string]any)["id"] != "usr_owner" {
		t.Errorf("signed in as %v", me)
	}
	// A partner session cannot connect anything else.
	p.do("POST", "/connect", request, withBearer(token), 401)
	p.do("POST", "/connect", request, withCookie(token), 401)

	tab, recorder := p.do("POST", "/session", gin.H{"pass": p.pass(nil), "cookie": true}, nil, 200)
	if tab["token"] != "" || !strings.Contains(recorder.Header().Get("Set-Cookie"), "HttpOnly") {
		t.Errorf("tab session: %v, cookie %q", tab, recorder.Header().Get("Set-Cookie"))
	}

	id := p.sheets.tabs["PartnerLinks"][1][0]
	p.do("DELETE", "/links/"+id, nil, directLogin("usr_other", "user"), 404)
	p.do("DELETE", "/links/"+id, nil, withBearer(token), 204)
	p.do("POST", "/session", gin.H{"pass": p.pass(nil)}, nil, 409)
}

func TestPartnerSignInChecksTheAccountEveryTime(t *testing.T) {
	p := newPartnerTest(t)
	link := sheets.PartnerLink{ID: "plk_1", Partner: "shop", PartnerUserID: "shop-user-1", UserID: "usr_gone"}
	if err := sheets.SavePartnerLink(context.Background(), link); err != nil {
		t.Fatal(err)
	}
	if out, _ := p.do("POST", "/session", gin.H{"pass": p.pass(nil)}, nil, 409); !strings.Contains(out["error"].(string), "not active") {
		t.Errorf("inactive account: %v", out)
	}
	link.UserID = "usr_admin"
	if err := sheets.SavePartnerLink(context.Background(), link); err != nil {
		t.Fatal(err)
	}
	p.do("POST", "/session", gin.H{"pass": p.pass(nil)}, nil, 409)
}

func TestPartnerPassIsRefused(t *testing.T) {
	p := newPartnerTest(t)
	used := p.pass(nil)
	p.do("POST", "/session", gin.H{"pass": used}, nil, 409)
	parts := strings.Split(p.pass(nil), ".")
	forged, _ := json.Marshal(gin.H{"iss": "shop-issuer", "aud": "business-desk", "sub": "someone-else", "jti": "x", "exp": time.Now().Add(time.Minute).Unix()})
	unsigned := base64.RawURLEncoding.EncodeToString([]byte(`{"alg":"none"}`))
	_, stranger, _ := ed25519.GenerateKey(nil)
	for name, pass := range map[string]string{
		"used twice":       used,
		"empty":            "",
		"nonsense":         "a.b.c",
		"other product":    p.pass(func(c gin.H) { c["aud"] = "another-product" }),
		"expired":          p.pass(func(c gin.H) { c["exp"] = time.Now().Add(-time.Second).Unix() }),
		"lasts too long":   p.pass(func(c gin.H) { c["exp"] = time.Now().Add(time.Hour).Unix() }),
		"unknown partner":  p.pass(func(c gin.H) { c["iss"] = "stranger" }),
		"no user":          p.pass(func(c gin.H) { delete(c, "sub") }),
		"no unique number": p.pass(func(c gin.H) { delete(c, "jti") }),
		"changed content":  parts[0] + "." + base64.RawURLEncoding.EncodeToString(forged) + "." + parts[2],
		"not signed":       unsigned + "." + parts[1] + ".",
		"another key":      (&partnerTest{key: stranger}).pass(nil),
	} {
		if out, _ := p.do("POST", "/session", gin.H{"pass": pass}, nil, 401); out["code"] != "invalid_pass" {
			t.Errorf("%s: %v", name, out)
		}
	}

	// Only JSON is accepted, which other websites cannot send.
	request := httptest.NewRequest("POST", "/session", strings.NewReader(`{"pass":"x","cookie":true}`))
	request.Header.Set("Content-Type", "text/plain")
	recorder := httptest.NewRecorder()
	p.router.ServeHTTP(recorder, request)
	if recorder.Code != http.StatusUnsupportedMediaType {
		t.Errorf("text/plain = %d", recorder.Code)
	}
}

func TestPartnerRequestCannotBeSwapped(t *testing.T) {
	p := newPartnerTest(t)
	session, _, _ := createToken(sheets.User{ID: "usr_owner"})
	old, _ := json.Marshal(partnerRequest{Kind: partnerRequestTokenKind, Partner: "shop", UserID: "u", ExpiresAt: time.Now().Add(-time.Second).Unix()})
	removed, _ := json.Marshal(partnerRequest{Kind: partnerRequestTokenKind, Partner: "removed", UserID: "u", ExpiresAt: time.Now().Add(time.Minute).Unix()})
	for _, token := range []string{"", "a.b", session, signPayload(old), signPayload(removed)} {
		p.do("POST", "/connect", gin.H{"request": token}, directLogin("usr_owner", "user"), 400)
	}
	// Nor can a connect request or a normal session be used as a partner token.
	first, _ := p.do("POST", "/session", gin.H{"pass": p.pass(nil)}, nil, 409)
	p.do("GET", "/me", nil, withBearer(first["request"].(string)), 401)
	p.do("GET", "/me", nil, withCookie(first["request"].(string)), 401)
	p.do("GET", "/me", nil, withBearer(session), 401)
}
