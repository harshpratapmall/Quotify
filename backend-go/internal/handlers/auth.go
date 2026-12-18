package handlers

import (
	"encoding/json"
	"net/http"
	"strings"
	"time"

	"backend-go/internal/config"
	"backend-go/internal/sheets"

	"github.com/gin-gonic/gin"
)

const sessionCookieName = "quotify_session"
const sessionDuration = time.Hour
const logoUploadAuthorizationDuration = 5 * time.Minute

type loginRequest struct {
	Username string `json:"username" binding:"required"`
	Password string `json:"password" binding:"required"`
}

func Login(c *gin.Context) {
	var request loginRequest
	if err := c.ShouldBindJSON(&request); err != nil {
		badRequest(c, "Username and password are required.")
		return
	}
	if err := sheets.ValidateConfiguration(); err != nil {
		c.JSON(http.StatusServiceUnavailable, gin.H{"error": "Local login configuration is incomplete.", "details": err.Error()})
		return
	}

	user, err := sheets.Authenticate(c.Request.Context(), request.Username, request.Password)
	if err != nil {
		c.JSON(http.StatusServiceUnavailable, gin.H{"error": "Login service is temporarily unavailable. Please try again.", "code": "login_dependency_unavailable"})
		return
	}
	if user.ID == "" {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Incorrect username or password."})
		return
	}

	token, expiresAt, err := createToken(user)
	if err != nil {
		internalError(c, "Unable to start a session.")
		return
	}
	setSessionCookie(c, token, int(sessionDuration.Seconds()))
	c.Set("user_id", user.ID)
	c.Set("analytics_username", user.Username)
	c.JSON(http.StatusOK, gin.H{"user": user, "expiresAt": expiresAt})
}

func Health(c *gin.Context) {
	if err := sheets.ValidateConfiguration(); err != nil {
		c.JSON(http.StatusServiceUnavailable, gin.H{"status": "degraded", "service": "authentication", "details": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"status": "ok", "service": "authentication"})
}

func Me(c *gin.Context) {
	user, expiresAt, valid := authenticatedUser(c)
	if !valid {
		unauthorized(c)
		return
	}
	c.JSON(http.StatusOK, gin.H{"user": user, "expiresAt": expiresAt})
}

// LogoUploadAuthorization issues a short-lived, opaque ticket for the Vercel
// Blob upload handler. The browser's session cookie is scoped to the Render
// API domain and cannot be forwarded to Vercel directly.
func LogoUploadAuthorization(c *gin.Context) {
	user, _, valid := authenticatedUser(c)
	if !valid {
		unauthorized(c)
		return
	}
	ticket, err := createLogoUploadAuthorization(user.ID)
	if err != nil {
		internalError(c, "Unable to authorize logo upload.")
		return
	}
	c.JSON(http.StatusOK, gin.H{"ticket": ticket})
}

// VerifyLogoUploadAuthorization lets the Vercel Blob handler verify a ticket
// without requiring the browser's Render-domain session cookie.
func VerifyLogoUploadAuthorization(c *gin.Context) {
	ticket := strings.TrimSpace(strings.TrimPrefix(c.GetHeader("Authorization"), "Bearer "))
	userID, valid := readLogoUploadAuthorization(ticket)
	if !valid {
		unauthorized(c)
		return
	}
	c.JSON(http.StatusOK, gin.H{"userId": userID})
}

func RequireAdmin(c *gin.Context) {
	user, _, valid := authenticatedUser(c)
	if !valid {
		unauthorized(c)
		c.Abort()
		return
	}
	if !strings.EqualFold(user.Role, "admin") {
		c.JSON(http.StatusForbidden, gin.H{"error": "Administrator access is required."})
		c.Abort()
		return
	}
	c.Set("authenticatedUser", user)
	c.Next()
}

func authenticatedUser(c *gin.Context) (sheets.User, int64, bool) {
	session, valid := currentSession(c)
	if !valid {
		return sheets.User{}, 0, false
	}
	c.Set("username", session.User.Username)
	c.Set("user_id", session.User.ID)
	return session.User, session.ExpiresAt, true
}

// currentSession reads the session cookie. Inside a partner's website browsers do
// not send the cookie, so a partner session may come in the Authorization header.
func currentSession(c *gin.Context) (sessionClaims, bool) {
	if token, found := strings.CutPrefix(c.GetHeader("Authorization"), "Bearer "); found {
		if session, valid := readSession(token); valid && session.Partner != "" {
			return session, true
		}
	}
	cookie, err := c.Cookie(sessionCookieName)
	if err != nil {
		return sessionClaims{}, false
	}
	return readSession(cookie)
}

// directUser accepts only people who signed in to Business Desk itself.
func directUser(c *gin.Context) (sheets.User, bool) {
	session, valid := currentSession(c)
	if !valid || session.Partner != "" {
		return sheets.User{}, false
	}
	return session.User, true
}

// AuthenticatedUser exported for use in middleware
func AuthenticatedUser(c *gin.Context) (sheets.User, int64, bool) {
	return authenticatedUser(c)
}

func Logout(c *gin.Context) {
	setSessionCookie(c, "", -1)
	c.Status(http.StatusNoContent)
}

func setSessionCookie(c *gin.Context, value string, maxAge int) {
	secure := config.CookieSecure()
	// Browser requests use Vercel's same-origin /api rewrite. Lax keeps the
	// session first-party and avoids iPadOS blocking it as third-party state.
	c.SetSameSite(http.SameSiteLaxMode)
	c.SetCookie(sessionCookieName, value, maxAge, "/", "", secure, true)
}

// sessionClaims is the signed content of a session. Partner is set when the
// person came from a partner product instead of signing in here.
type sessionClaims struct {
	User      sheets.User `json:"user"`
	ExpiresAt int64       `json:"expiresAt"`
	Partner   string      `json:"partner,omitempty"`
}

func createToken(user sheets.User) (string, int64, error) {
	return createSession(user, "", sessionDuration)
}

func createSession(user sheets.User, partner string, duration time.Duration) (string, int64, error) {
	expiresAt := time.Now().Add(duration).Unix()
	payloadBytes, err := json.Marshal(sessionClaims{User: user, ExpiresAt: expiresAt, Partner: partner})
	if err != nil {
		return "", 0, err
	}
	return signPayload(payloadBytes), expiresAt, nil
}

func readToken(token string) (sheets.User, int64, bool) {
	session, valid := readSession(token)
	return session.User, session.ExpiresAt, valid
}

func readSession(token string) (sessionClaims, bool) {
	payload := verifyPayload(token)
	if payload == nil {
		return sessionClaims{}, false
	}
	var claims sessionClaims
	if err := json.Unmarshal(payload, &claims); err != nil || claims.User.ID == "" {
		return sessionClaims{}, false
	}
	if time.Now().Unix() > claims.ExpiresAt {
		return sessionClaims{}, false
	}
	return claims, true
}

func createLogoUploadAuthorization(userID string) (string, error) {
	payloadBytes, err := json.Marshal(struct {
		UserID    string `json:"userId"`
		ExpiresAt int64  `json:"expiresAt"`
	}{UserID: userID, ExpiresAt: time.Now().Add(logoUploadAuthorizationDuration).Unix()})
	if err != nil {
		return "", err
	}
	return signPayload(payloadBytes), nil
}

func readLogoUploadAuthorization(ticket string) (string, bool) {
	payload := verifyPayload(ticket)
	if payload == nil {
		return "", false
	}
	var claims struct {
		UserID    string `json:"userId"`
		ExpiresAt int64  `json:"expiresAt"`
	}
	if err := json.Unmarshal(payload, &claims); err != nil || claims.UserID == "" || time.Now().Unix() > claims.ExpiresAt {
		return "", false
	}
	return claims.UserID, true
}

func sessionSecret() []byte {
	return []byte(config.SessionSecret())
}
