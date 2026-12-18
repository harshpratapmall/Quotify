package sheets

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"sync"
)

// PartnerLink says that one person in a partner product is one Business Desk user.
type PartnerLink struct {
	ID            string `json:"id"`
	Partner       string `json:"partner"`
	PartnerUserID string `json:"-"`
	// Label is the partner account as the user knows it, such as an email address.
	Label     string `json:"label"`
	UserID    string `json:"-"`
	CreatedAt string `json:"createdAt"`
	Row       int    `json:"-"`
}

var partnerLinkMu sync.Mutex

func listPartnerLinks(ctx context.Context) ([]PartnerLink, error) {
	values, err := readTable(ctx, partnerLinkTable)
	if errors.Is(err, ErrMissingTab) {
		return nil, nil // nobody has connected yet
	}
	if err != nil {
		return nil, err
	}
	links := make([]PartnerLink, 0, len(values))
	for index, row := range values {
		if link := partnerLinkFromRow(row, index+tableDataStartRow); link.ID != "" {
			links = append(links, link)
		}
	}
	return links, nil
}

// GetPartnerLink returns a zero value when this person has not connected.
func GetPartnerLink(ctx context.Context, partner, partnerUserID string) (PartnerLink, error) {
	links, err := listPartnerLinks(ctx)
	if err != nil {
		return PartnerLink{}, err
	}
	for _, link := range links {
		if link.Partner == partner && link.PartnerUserID == partnerUserID {
			return link, nil
		}
	}
	return PartnerLink{}, nil
}

func ListPartnerLinks(ctx context.Context, userID string) ([]PartnerLink, error) {
	links, err := listPartnerLinks(ctx)
	if err != nil {
		return nil, err
	}
	mine := []PartnerLink{}
	for _, link := range links {
		if link.UserID == userID {
			mine = append(mine, link)
		}
	}
	return mine, nil
}

// SavePartnerLink connects a partner account. Connecting the same partner account
// again moves it to the new Business Desk user, so there is never more than one.
func SavePartnerLink(ctx context.Context, link PartnerLink) error {
	partnerLinkMu.Lock()
	defer partnerLinkMu.Unlock()
	existing, err := GetPartnerLink(ctx, link.Partner, link.PartnerUserID)
	if err != nil {
		return err
	}
	if existing.ID != "" {
		return updateTableRow(ctx, partnerLinkTable, existing.Row, partnerLinkToRow(link))
	}
	if err := ensureTab(ctx, partnerLinkTable); err != nil {
		return err
	}
	return appendTable(ctx, partnerLinkTable, [][]string{partnerLinkToRow(link)})
}

// DeletePartnerLink removes the user's own link. It reports false when there is none.
func DeletePartnerLink(ctx context.Context, userID, id string) (bool, error) {
	partnerLinkMu.Lock()
	defer partnerLinkMu.Unlock()
	links, err := ListPartnerLinks(ctx, userID)
	if err != nil {
		return false, err
	}
	for _, link := range links {
		if link.ID == id {
			return true, deleteTableRow(ctx, partnerLinkTable, link.Row)
		}
	}
	return false, nil
}

// ensureTab adds the tab with its header row when the spreadsheet does not have it.
func ensureTab(ctx context.Context, t Table) error {
	_, err := readTable(ctx, t)
	if !errors.Is(err, ErrMissingTab) {
		return err
	}
	body, _ := json.Marshal(map[string]any{"requests": []any{map[string]any{"addSheet": map[string]any{"properties": map[string]any{"title": t.Name}}}}})
	response, err := doRequest(ctx, http.MethodPost, spreadsheetBaseURL()+":batchUpdate", body, "application/json")
	if err != nil {
		return err
	}
	defer response.Body.Close()
	if response.StatusCode < 200 || response.StatusCode >= 300 {
		return sheetsError(response, t.Name)
	}
	header := fmt.Sprintf("%s!A1:%s1?valueInputOption=RAW", t.Name, t.lastColumn())
	return writeValues(ctx, http.MethodPut, header, [][]string{t.Columns})
}

func partnerLinkFromRow(row []string, rowNumber int) PartnerLink {
	cells := partnerLinkTable.cells(row, true)
	return PartnerLink{ID: cells.get("link_id"), Partner: cells.get("partner"), PartnerUserID: cells.get("partner_user_id"), Label: cells.get("partner_label"), UserID: cells.get("user_id"), CreatedAt: cells.get("created_at"), Row: rowNumber}
}

func partnerLinkToRow(link PartnerLink) []string {
	return buildRow(partnerLinkTable, func(column string) string {
		switch column {
		case "link_id":
			return link.ID
		case "partner":
			return link.Partner
		case "partner_user_id":
			return link.PartnerUserID
		case "partner_label":
			return link.Label
		case "user_id":
			return link.UserID
		case "created_at":
			return link.CreatedAt
		}
		return ""
	})
}
