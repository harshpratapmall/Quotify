package config

import (
	"encoding/json"
	"log"
	"os"
)

// Partner is another product whose users may continue into Business Desk without
// a second login, once they have connected their account.
type Partner struct {
	ID string `json:"id"`
	// Name is shown to the user when they connect or disconnect.
	Name string `json:"name"`
	// Issuer is the "iss" value on the partner's passes.
	Issuer string `json:"issuer"`
	// KeysURL publishes the partner's public signing keys (JWKS).
	KeysURL string `json:"keysUrl"`
}

// Adding a partner also needs its website address in my-app/src/config/partners.js
// and in the frame-ancestors rule of my-app/vercel.json.
var defaultPartners = []Partner{{
	ID:      "print-studio",
	Name:    "Print Studio",
	Issuer:  "print-studio",
	KeysURL: "https://printing-platform-api.onrender.com/api/v1/partners/keys",
}}

// Partners lists the approved products. PARTNERS_JSON replaces the whole list,
// which local development uses; "[]" turns partner sign-in off.
func Partners() []Partner {
	raw := os.Getenv("PARTNERS_JSON")
	if raw == "" {
		return defaultPartners
	}
	var partners []Partner
	if err := json.Unmarshal([]byte(raw), &partners); err != nil {
		log.Printf("PARTNERS_JSON is not valid, so partner sign-in is off: %v", err)
		return nil
	}
	return partners
}

func SheetTabPartnerLinks() string {
	return os.Getenv("SHEET_TAB_PARTNER_LINKS")
}
