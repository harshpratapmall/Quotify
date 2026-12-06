package handlers

import (
	"context"
	"fmt"
	"strconv"
	"strings"
	"time"

	"backend-go/internal/sheets"
)

// Invoice numbers are sequential per owner and Indian financial year
// (1 April to 31 March), e.g. INV/2026-27/001. GST tax invoices need a
// consecutive serial number unique within the financial year. Numbers are
// assigned once, when a bill is created, and never reused or renumbered:
// cancelled bills keep theirs, and legacy bills without one stay blank.
const invoicePrefix = "INV"

var kolkata = func() *time.Location {
	location, err := time.LoadLocation("Asia/Kolkata")
	if err != nil {
		return time.FixedZone("IST", 5*60*60+30*60)
	}
	return location
}()

// financialYear returns the label for the financial year containing the
// YYYY-MM-DD date, falling back to today in Asia/Kolkata for blank or invalid input.
func financialYear(date string, now time.Time) string {
	parsed, err := time.ParseInLocation("2006-01-02", strings.TrimSpace(date), kolkata)
	if err != nil {
		parsed = now.In(kolkata)
	}
	start := parsed.Year()
	if parsed.Month() < time.April {
		start--
	}
	return fmt.Sprintf("%d-%02d", start, (start+1)%100)
}

// nextInvoiceNumber returns the next number in the bill date's financial year,
// one higher than the largest sequence already used by the owner's bills.
func nextInvoiceNumber(existing []sheets.Bill, billDate string, now time.Time) string {
	prefix := fmt.Sprintf("%s/%s/", invoicePrefix, financialYear(billDate, now))
	highest := 0
	for _, bill := range existing {
		if !strings.HasPrefix(bill.InvoiceNumber, prefix) {
			continue
		}
		sequence, err := strconv.Atoi(strings.TrimPrefix(bill.InvoiceNumber, prefix))
		if err == nil && sequence > highest {
			highest = sequence
		}
	}
	return fmt.Sprintf("%s%03d", prefix, highest+1)
}

// assignInvoiceNumber reads the owner's bills and numbers a new bill.
// Two bills created at the same moment could receive the same number; the
// Sheets backend has no transactions, so this is accepted for single-owner use.
func assignInvoiceNumber(ctx context.Context, owner string, bill *sheets.Bill) error {
	existing, err := sheets.ListBills(ctx, owner)
	if err != nil {
		return err
	}
	bill.InvoiceNumber = nextInvoiceNumber(existing, bill.QuoteDate, time.Now())
	return nil
}
