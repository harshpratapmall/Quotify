package sheets

import (
	"errors"
	"io"
	"net/http"
	"strings"
	"testing"
)

func googleResponse(status int, body string) *http.Response {
	return &http.Response{StatusCode: status, Status: http.StatusText(status), Body: io.NopCloser(strings.NewReader(body))}
}

func TestSheetsErrorDetectsMissingTab(t *testing.T) {
	err := sheetsError(googleResponse(http.StatusBadRequest, `{"error":{"code":400,"message":"Unable to parse range: EmployeePayrollStates!A2:H","status":"INVALID_ARGUMENT"}}`), "EmployeePayrollStates!A2:H")
	if !errors.Is(err, ErrMissingTab) {
		t.Fatalf("expected ErrMissingTab, got %v", err)
	}
	if !strings.Contains(err.Error(), "EmployeePayrollStates!A2:H") {
		t.Fatalf("expected the range in the error, got %v", err)
	}
}

func TestSheetsErrorKeepsGoogleMessage(t *testing.T) {
	err := sheetsError(googleResponse(http.StatusForbidden, `{"error":{"code":403,"message":"The caller does not have permission"}}`), "Bills!A2:Y")
	if errors.Is(err, ErrMissingTab) {
		t.Fatalf("permission errors must not look like a missing tab")
	}
	if !strings.Contains(err.Error(), "The caller does not have permission") || !strings.Contains(err.Error(), "Bills!A2:Y") {
		t.Fatalf("expected Google's message and the range, got %v", err)
	}
	if err := sheetsError(googleResponse(http.StatusBadGateway, "not json"), "Users!A2:J"); err == nil || errors.Is(err, ErrMissingTab) {
		t.Fatalf("expected a plain error for a non-JSON body, got %v", err)
	}
}
