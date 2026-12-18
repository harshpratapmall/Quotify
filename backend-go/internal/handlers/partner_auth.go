package handlers

import (
	"context"
	"encoding/json"
	"errors"
	"log"
	"net/http"
	"strings"
	"sync"
	"time"

	"backend-go/internal/config"
	"backend-go/internal/sheets"

	"github.com/coreos/go-oidc/v3/oidc"
	"github.com/gin-gonic/gin"
)

const (
	// partnerAudience must be on every pass, so one made for another product fails.
	partnerAudience = "business-desk"
	// partnerSessionDuration is short because the partner page renews it by itself.
	// It is also how long access can outlive a block or a disconnect.
	partnerSessionDuration  = 15 * time.Minute
	partnerRequestDuration  = 10 * time.Minute
	maxPartnerPassLife      = 5 * time.Minute
	partnerRequestTokenKind = "partner-connect"
)

// partnerIdentity is the person a partner vouches for.
type partnerIdentity struct {
	Partner config.Partner
	UserID  string
	Label   string
}

// partnerRequest remembers an identity while its owner signs in here to connect it.
type partnerRequest struct {
	Kind      string `json:"kind"`
	Partner   string `json:"partner"`
	Name      string `json:"name"`
	UserID    string `json:"partnerUserId"`
	Label     string `json:"label"`
	ExpiresAt int64  `json:"expiresAt"`
}

var partnerKeys sync.Map // keys URL -> oidc.KeySet, which caches and refreshes the keys

var usedPasses = struct {
	sync.Mutex
	until map[string]time.Time
}{until: map[string]time.Time{}}

// PartnerSession exchanges a partner's pass for a Business Desk session. A page
// inside the partner's website gets a token, because browsers do not send our
// cookie there. A page in its own tab gets the normal cookie.
func PartnerSession(c *gin.Context) {
	var request struct {
		Pass   string `json:"pass"`
		Cookie bool   `json:"cookie"`
	}
	if !bindPartnerJSON(c, &request) {
		return
	}
	identity, err := verifyPartnerPass(c.Request.Context(), request.Pass)
	if err != nil {
		log.Printf("partner pass refused: %v", err)
		c.JSON(http.StatusUnauthorized, gin.H{"error": "This sign-in link has expired or is not valid. Please try again.", "code": "invalid_pass"})
		return
	}
	link, err := sheets.GetPartnerLink(c.Request.Context(), identity.Partner.ID, identity.UserID)
	if err != nil {
		unavailableErr(c, "Unable to sign you in right now. Please try again.", err)
		return
	}
	if link.ID == "" {
		partnerNotConnected(c, identity, "")
		return
	}
	user, err := findUser(c.Request.Context(), link.UserID)
	if err != nil {
		unavailableErr(c, "Unable to sign you in right now. Please try again.", err)
		return
	}
	if reason := partnerUserProblem(user); reason != "" {
		partnerNotConnected(c, identity, reason)
		return
	}
	duration := partnerSessionDuration
	if request.Cookie {
		duration = sessionDuration
	}
	token, expiresAt, err := createSession(user, identity.Partner.ID, duration)
	if err != nil {
		internalError(c, "Unable to start a session.")
		return
	}
	log.Printf("partner sign-in: partner=%s user=%s", identity.Partner.ID, user.ID)
	c.Set("user_id", user.ID)
	c.Set("analytics_username", user.Username)
	c.Header("Cache-Control", "no-store")
	if request.Cookie {
		setSessionCookie(c, token, int(duration.Seconds()))
		token = ""
	}
	c.JSON(http.StatusOK, gin.H{"user": user, "expiresAt": expiresAt, "expiresIn": int(duration.Seconds()), "token": token})
}

// ConnectPartner links the partner account to the signed-in user. It needs a
// direct Business Desk login, so a partner can never connect itself.
func ConnectPartner(c *gin.Context) {
	var body struct {
		Request string `json:"request"`
	}
	if !bindPartnerJSON(c, &body) {
		return
	}
	user, valid := directUser(c)
	if !valid {
		unauthorized(c)
		return
	}
	request, valid := readPartnerRequest(body.Request)
	if !valid {
		badRequest(c, "This request has expired. Go back and open Business Desk again.")
		return
	}
	// The session cookie may be older than a change made by an administrator.
	current, err := findUser(c.Request.Context(), user.ID)
	if err != nil {
		unavailableErr(c, "Unable to connect the account. Please try again.", err)
		return
	}
	if reason := partnerUserProblem(current); reason != "" {
		c.JSON(http.StatusForbidden, gin.H{"error": reason})
		return
	}
	link := sheets.PartnerLink{ID: newID("plk_"), Partner: request.Partner, PartnerUserID: request.UserID, Label: request.Label, UserID: user.ID, CreatedAt: time.Now().UTC().Format(time.RFC3339)}
	if err := sheets.SavePartnerLink(c.Request.Context(), link); err != nil {
		unavailableErr(c, "Unable to connect the account. Please try again.", err)
		return
	}
	log.Printf("partner connected: partner=%s user=%s", link.Partner, user.ID)
	c.JSON(http.StatusOK, gin.H{"partnerName": request.Name})
}

func ListPartnerLinks(c *gin.Context) {
	user, _, valid := authenticatedUser(c)
	if !valid {
		unauthorized(c)
		return
	}
	links, err := sheets.ListPartnerLinks(c.Request.Context(), user.ID)
	if err != nil {
		unavailableErr(c, "Unable to load connected websites.", err)
		return
	}
	names := map[string]string{}
	for _, partner := range config.Partners() {
		names[partner.ID] = partner.Name
	}
	out := []gin.H{}
	for _, link := range links {
		name := names[link.Partner]
		if name == "" {
			name = link.Partner
		}
		out = append(out, gin.H{"id": link.ID, "partnerName": name, "label": link.Label, "createdAt": link.CreatedAt})
	}
	c.JSON(http.StatusOK, out)
}

func DisconnectPartner(c *gin.Context) {
	user, _, valid := authenticatedUser(c)
	if !valid {
		unauthorized(c)
		return
	}
	found, err := sheets.DeletePartnerLink(c.Request.Context(), user.ID, c.Param("id"))
	if err != nil {
		unavailableErr(c, "Unable to disconnect. Please try again.", err)
		return
	}
	if !found {
		notFound(c, "This website is not connected.")
		return
	}
	log.Printf("partner disconnected: user=%s", user.ID)
	c.Status(http.StatusNoContent)
}

// bindPartnerJSON accepts only application/json. Other websites cannot send that
// here, so they cannot sign a visitor in to an account of their choosing.
func bindPartnerJSON(c *gin.Context, into any) bool {
	if c.ContentType() != "application/json" {
		c.JSON(http.StatusUnsupportedMediaType, gin.H{"error": "Send this request as JSON."})
		return false
	}
	c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, 16<<10)
	if err := c.ShouldBindJSON(into); err != nil {
		badRequest(c, "The request could not be read.")
		return false
	}
	return true
}

func partnerNotConnected(c *gin.Context, identity partnerIdentity, reason string) {
	payload, err := json.Marshal(partnerRequest{Kind: partnerRequestTokenKind, Partner: identity.Partner.ID, Name: identity.Partner.Name, UserID: identity.UserID, Label: identity.Label, ExpiresAt: time.Now().Add(partnerRequestDuration).Unix()})
	if err != nil {
		internalError(c, "Unable to start connecting your account.")
		return
	}
	message := "Sign in to the Business Desk account that holds your quotations and bills."
	if reason != "" {
		message = reason
	}
	c.Header("Cache-Control", "no-store")
	c.JSON(http.StatusConflict, gin.H{"error": message, "code": "not_connected", "partnerName": identity.Partner.Name, "request": signPayload(payload)})
}

func readPartnerRequest(token string) (partnerRequest, bool) {
	var request partnerRequest
	payload := verifyPayload(token)
	if payload == nil || json.Unmarshal(payload, &request) != nil {
		return partnerRequest{}, false
	}
	if request.Kind != partnerRequestTokenKind || request.UserID == "" || time.Now().Unix() > request.ExpiresAt {
		return partnerRequest{}, false
	}
	for _, partner := range config.Partners() { // it may have been removed since
		if partner.ID == request.Partner {
			return request, true
		}
	}
	return partnerRequest{}, false
}

// partnerUserProblem explains why an account cannot be opened from a partner.
func partnerUserProblem(user sheets.User) string {
	switch {
	case user.ID == "" || !strings.EqualFold(user.Status, "active"):
		return "The connected Business Desk account is not active. Connect another account."
	case strings.EqualFold(user.Role, "admin"):
		return "Administrator accounts only manage users. Connect a normal Business Desk account, the one that holds your quotations and bills."
	}
	return ""
}

func findUser(ctx context.Context, id string) (sheets.User, error) {
	users, err := sheets.ListUsers(ctx)
	if err != nil {
		return sheets.User{}, err
	}
	for _, record := range users {
		if record.ID == id {
			return record.User, nil
		}
	}
	return sheets.User{}, nil
}

// verifyPartnerPass checks who signed the pass, that it is meant for us, that it
// is fresh, and that it has not been used before.
func verifyPartnerPass(ctx context.Context, pass string) (partnerIdentity, error) {
	partner, found := partnerForPass(pass)
	if !found {
		return partnerIdentity{}, errors.New("unknown issuer")
	}
	keys, _ := partnerKeys.LoadOrStore(partner.KeysURL, oidc.KeySet(oidc.NewRemoteKeySet(oidc.ClientContext(context.Background(), &http.Client{Timeout: 10 * time.Second}), partner.KeysURL)))
	token, err := oidc.NewVerifier(partner.Issuer, keys.(oidc.KeySet), &oidc.Config{ClientID: partnerAudience, SupportedSigningAlgs: []string{oidc.EdDSA}}).Verify(ctx, pass)
	if err != nil {
		return partnerIdentity{}, err
	}
	var claims struct {
		ID    string `json:"jti"`
		Name  string `json:"name"`
		Email string `json:"email"`
	}
	if err := token.Claims(&claims); err != nil {
		return partnerIdentity{}, err
	}
	if token.Subject == "" || claims.ID == "" || time.Until(token.Expiry) > maxPartnerPassLife {
		return partnerIdentity{}, errors.New("incomplete pass")
	}
	if !usePass(partner.ID+"/"+claims.ID, token.Expiry) {
		return partnerIdentity{}, errors.New("pass was already used")
	}
	label := claims.Email
	if label == "" {
		label = claims.Name
	}
	return partnerIdentity{Partner: partner, UserID: token.Subject, Label: label}, nil
}

// partnerForPass reads the issuer before the signature is checked, only to know
// whose keys to check it with.
func partnerForPass(pass string) (config.Partner, bool) {
	parts := strings.Split(pass, ".")
	if len(parts) != 3 {
		return config.Partner{}, false
	}
	var claims struct {
		Issuer string `json:"iss"`
	}
	if payload := decodeSegment(parts[1]); payload == nil || json.Unmarshal(payload, &claims) != nil || claims.Issuer == "" {
		return config.Partner{}, false
	}
	for _, partner := range config.Partners() {
		if partner.Issuer == claims.Issuer {
			return partner, true
		}
	}
	return config.Partner{}, false
}

// usePass reports whether this is the first use. The list lives in memory, which
// is enough for one server; passes last about a minute.
func usePass(id string, expiry time.Time) bool {
	usedPasses.Lock()
	defer usedPasses.Unlock()
	now := time.Now()
	for key, until := range usedPasses.until {
		if now.After(until) {
			delete(usedPasses.until, key)
		}
	}
	if _, used := usedPasses.until[id]; used {
		return false
	}
	usedPasses.until[id] = expiry.Add(time.Second)
	return true
}
