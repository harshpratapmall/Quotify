package handlers

import (
	"crypto/rand"
	"crypto/rsa"
	"crypto/x509"
	"encoding/json"
	"encoding/pem"
	"errors"
	"io"
	"net/http"
	"net/url"
	"regexp"
	"strconv"
	"strings"
	"sync"
)

// fakeSheets answers Google Sheets calls from memory. Requests to any other
// address except this computer are refused, so a test can never reach real data.
type fakeSheets struct {
	mu   sync.Mutex
	tabs map[string][][]string
	next http.RoundTripper
}

var fakeRange = regexp.MustCompile(`^([^!]+)!A(\d*):[A-Z]+(\d*)`)

func (f *fakeSheets) RoundTrip(r *http.Request) (*http.Response, error) {
	if host := r.URL.Hostname(); host == "127.0.0.1" || host == "localhost" {
		return f.next.RoundTrip(r)
	} else if host == "token.test" {
		return fakeAnswer(r, 200, map[string]any{"access_token": "fake"}), nil
	} else if host != "sheets.googleapis.com" {
		return nil, errors.New("blocked in tests: " + host)
	}
	f.mu.Lock()
	defer f.mu.Unlock()
	var body struct {
		Values   [][]string
		Requests []struct {
			AddSheet        *struct{ Properties struct{ Title string } }
			DeleteDimension *struct {
				Range struct{ SheetID, StartIndex int }
			}
		}
	}
	if r.Body != nil {
		raw, _ := io.ReadAll(r.Body)
		_ = json.Unmarshal(raw, &body)
	}
	if strings.HasSuffix(r.URL.Path, ":batchUpdate") {
		for _, request := range body.Requests {
			if request.AddSheet != nil {
				f.tabs[request.AddSheet.Properties.Title] = nil
			}
			if request.DeleteDimension != nil {
				for name := range f.tabs {
					if fakeSheetID(name) == request.DeleteDimension.Range.SheetID {
						i := request.DeleteDimension.Range.StartIndex
						f.tabs[name] = append(f.tabs[name][:i:i], f.tabs[name][i+1:]...)
					}
				}
			}
		}
		return fakeAnswer(r, 200, map[string]any{}), nil
	}
	_, name, found := strings.Cut(r.URL.Path, "/values/")
	if !found {
		sheets := []any{}
		for name := range f.tabs {
			sheets = append(sheets, map[string]any{"properties": map[string]any{"sheetId": fakeSheetID(name), "title": name}})
		}
		return fakeAnswer(r, 200, map[string]any{"sheets": sheets}), nil
	}
	name, _ = url.PathUnescape(name)
	parts := fakeRange.FindStringSubmatch(name)
	rows, exists := [][]string(nil), false
	if parts != nil {
		rows, exists = f.tabs[parts[1]]
	}
	if !exists {
		return fakeAnswer(r, 400, map[string]any{"error": map[string]any{"message": "Unable to parse range: " + name}}), nil
	}
	start, _ := strconv.Atoi(parts[2])
	switch r.Method {
	case http.MethodGet:
		if start > len(rows) {
			rows = nil
		} else if start > 0 {
			rows = rows[start-1:]
		}
		return fakeAnswer(r, 200, map[string]any{"values": rows}), nil
	case http.MethodPost:
		f.tabs[parts[1]] = append(rows, body.Values...)
	case http.MethodPut:
		for len(rows) < start {
			rows = append(rows, nil)
		}
		rows[start-1] = body.Values[0]
		f.tabs[parts[1]] = rows
	}
	return fakeAnswer(r, 200, map[string]any{}), nil
}

func fakeSheetID(name string) int {
	id := 0
	for _, letter := range name {
		id = id*31%1000003 + int(letter)
	}
	return id
}

func fakeAnswer(r *http.Request, status int, body any) *http.Response {
	raw, _ := json.Marshal(body)
	return &http.Response{StatusCode: status, Status: strconv.Itoa(status), Header: http.Header{}, Body: io.NopCloser(strings.NewReader(string(raw))), Request: r}
}

func fakeServiceAccount() string {
	key, _ := rsa.GenerateKey(rand.Reader, 2048)
	der, _ := x509.MarshalPKCS8PrivateKey(key)
	raw, _ := json.Marshal(map[string]string{"client_email": "test@test", "token_uri": "https://token.test/token",
		"private_key": string(pem.EncodeToMemory(&pem.Block{Type: "PRIVATE KEY", Bytes: der}))})
	return string(raw)
}
