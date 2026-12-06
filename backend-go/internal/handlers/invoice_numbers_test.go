package handlers

import (
	"testing"
	"time"

	"backend-go/internal/sheets"
)

func TestFinancialYear(t *testing.T) {
	now := time.Date(2026, 12, 6, 10, 0, 0, 0, time.UTC)
	cases := map[string]string{
		"2026-04-01": "2026-27",
		"2027-03-31": "2026-27",
		"2026-03-31": "2025-26",
		"2099-12-31": "2099-00",
		"":           "2026-27",
		"06-12-2026": "2026-27",
	}
	for date, want := range cases {
		if got := financialYear(date, now); got != want {
			t.Errorf("financialYear(%q) = %q, want %q", date, got, want)
		}
	}
}

func TestFinancialYearUsesKolkataForToday(t *testing.T) {
	// 31 March 20:00 UTC is already 1 April in India.
	now := time.Date(2026, 3, 31, 20, 0, 0, 0, time.UTC)
	if got := financialYear("", now); got != "2026-27" {
		t.Fatalf("got %q, want 2026-27", got)
	}
}

func TestNextInvoiceNumber(t *testing.T) {
	now := time.Date(2026, 12, 6, 10, 0, 0, 0, time.UTC)
	bills := []sheets.Bill{
		{InvoiceNumber: "INV/2026-27/001"},
		{InvoiceNumber: "INV/2026-27/009"},
		{InvoiceNumber: "INV/2025-26/041"},
		{InvoiceNumber: ""},
		{InvoiceNumber: "INV/2026-27/abc"},
	}
	cases := []struct {
		name  string
		bills []sheets.Bill
		date  string
		want  string
	}{
		{"continues after the highest in the year", bills, "2026-12-01", "INV/2026-27/010"},
		{"starts each financial year at 001", bills, "2027-04-02", "INV/2027-28/001"},
		{"uses earlier year sequence for back-dated bills", bills, "2026-02-10", "INV/2025-26/042"},
		{"first bill ever", nil, "2026-12-01", "INV/2026-27/001"},
		{"grows past three digits", []sheets.Bill{{InvoiceNumber: "INV/2026-27/999"}}, "2026-12-01", "INV/2026-27/1000"},
	}
	for _, tc := range cases {
		if got := nextInvoiceNumber(tc.bills, tc.date, now); got != tc.want {
			t.Errorf("%s: got %q, want %q", tc.name, got, tc.want)
		}
	}
}
