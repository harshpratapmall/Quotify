package sheets

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strings"

	"backend-go/internal/config"
)

// doRequest builds an authenticated Google Sheets request against the configured
// spreadsheet, reusing the service account token exchange for every call.
func doRequest(ctx context.Context, method, endpoint string, body []byte, contentType string) (*http.Response, error) {
	account, err := loadServiceAccount()
	if err != nil {
		return nil, err
	}
	token, err := accessToken(ctx, account)
	if err != nil {
		return nil, err
	}
	var reader io.Reader
	if body != nil {
		reader = bytes.NewReader(body)
	}
	req, err := http.NewRequestWithContext(ctx, method, endpoint, reader)
	if err != nil {
		return nil, err
	}
	req.Header.Set("Authorization", "Bearer "+token)
	if contentType != "" {
		req.Header.Set("Content-Type", contentType)
	}
	return newHTTPClient().Do(req)
}

// ErrMissingTab means the spreadsheet has no tab with the requested name
// (Google answers "Unable to parse range"). Callers can test with errors.Is.
var ErrMissingTab = errors.New("spreadsheet tab is missing")

// sheetsError keeps Google's own message (for example "Unable to parse range:
// EmployeePayrollStates!A2:H") so a 503 in the logs says what actually failed.
func sheetsError(response *http.Response, rangeName string) error {
	var payload struct {
		Error struct {
			Message string `json:"message"`
		} `json:"error"`
	}
	raw, _ := io.ReadAll(io.LimitReader(response.Body, 4096))
	_ = json.Unmarshal(raw, &payload)
	message := strings.TrimSpace(payload.Error.Message)
	if response.StatusCode == http.StatusBadRequest && strings.Contains(message, "Unable to parse range") {
		return fmt.Errorf("%w: %s", ErrMissingTab, rangeName)
	}
	if message == "" {
		return fmt.Errorf("Google Sheets returned %s for %s", response.Status, rangeName)
	}
	return fmt.Errorf("Google Sheets returned %s for %s: %s", response.Status, rangeName, message)
}

func spreadsheetBaseURL() string {
	return "https://sheets.googleapis.com/v4/spreadsheets/" + url.PathEscape(config.SheetID())
}

func readValues(ctx context.Context, rangeName string) ([][]string, error) {
	response, err := doRequest(ctx, http.MethodGet, spreadsheetBaseURL()+"/values/"+url.PathEscape(rangeName), nil, "")
	if err != nil {
		return nil, err
	}
	defer response.Body.Close()
	if response.StatusCode != http.StatusOK {
		return nil, sheetsError(response, rangeName)
	}
	var body valuesResponse
	err = json.NewDecoder(response.Body).Decode(&body)
	return body.Values, err
}

func writeValues(ctx context.Context, method, target string, values [][]string) error {
	body, err := json.Marshal(map[string]any{"values": values})
	if err != nil {
		return err
	}
	rangeName, query, _ := strings.Cut(target, "?")
	endpoint := spreadsheetBaseURL() + "/values/" + url.PathEscape(rangeName)
	if query != "" {
		endpoint += "?" + query
	}
	response, err := doRequest(ctx, method, endpoint, body, "application/json")
	if err != nil {
		return err
	}
	defer response.Body.Close()
	if response.StatusCode < 200 || response.StatusCode >= 300 {
		responseBody, _ := io.ReadAll(response.Body)
		return fmt.Errorf("Google Sheets returned %s: %s", response.Status, strings.TrimSpace(string(responseBody)))
	}
	return nil
}

func worksheetID(ctx context.Context, worksheet string) (int, error) {
	response, err := doRequest(ctx, http.MethodGet, spreadsheetBaseURL()+"?fields=sheets.properties", nil, "")
	if err != nil {
		return 0, err
	}
	defer response.Body.Close()
	if response.StatusCode != http.StatusOK {
		return 0, fmt.Errorf("Google Sheets returned %s", response.Status)
	}
	var metadata struct {
		Sheets []struct {
			Properties struct {
				SheetID int    `json:"sheetId"`
				Title   string `json:"title"`
			} `json:"properties"`
		} `json:"sheets"`
	}
	if err := json.NewDecoder(response.Body).Decode(&metadata); err != nil {
		return 0, err
	}
	for _, sheet := range metadata.Sheets {
		if sheet.Properties.Title == worksheet {
			return sheet.Properties.SheetID, nil
		}
	}
	return 0, fmt.Errorf("%s worksheet not found", worksheet)
}

func deleteDocumentRow(ctx context.Context, row int, worksheet string) error {
	sheetID, err := worksheetID(ctx, worksheet)
	if err != nil {
		return err
	}
	body, _ := json.Marshal(map[string]any{"requests": []any{map[string]any{"deleteDimension": map[string]any{"range": map[string]any{"sheetId": sheetID, "dimension": "ROWS", "startIndex": row - 1, "endIndex": row}}}}})
	response, err := doRequest(ctx, http.MethodPost, spreadsheetBaseURL()+":batchUpdate", body, "application/json")
	if err != nil {
		return err
	}
	defer response.Body.Close()
	if response.StatusCode < 200 || response.StatusCode >= 300 {
		return fmt.Errorf("Google Sheets returned %s", response.Status)
	}
	return nil
}
