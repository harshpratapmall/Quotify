package handlers

import "testing"

func TestNormalizeUPIID(t *testing.T) {
	cases := []struct {
		input string
		want  string
		ok    bool
	}{
		{"", "", true},
		{"   ", "", true},
		{" Door2Door@OKHDFCBANK ", "door2door@okhdfcbank", true},
		{"9876543210@ybl", "9876543210@ybl", true},
		{"shop.name-1_a@paytm", "shop.name-1_a@paytm", true},
		{"no-at-sign", "", false},
		{"a@ybl", "", false},
		{"name@1bank", "", false},
		{"two@@ybl", "", false},
		{"space in@ybl", "", false},
		{"upi://pay?pa=x@ybl", "", false},
	}
	for _, tc := range cases {
		got, ok := normalizeUPIID(tc.input)
		if ok != tc.ok || (ok && got != tc.want) {
			t.Errorf("normalizeUPIID(%q) = %q, %v; want %q, %v", tc.input, got, ok, tc.want, tc.ok)
		}
	}
}
