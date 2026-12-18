package system

import (
	"errors"
	"testing"
	"time"
)

func TestAdminMembershipActive(t *testing.T) {
	now := time.Date(2026, 12, 16, 12, 0, 0, 0, time.Local)
	cases := []struct {
		name      string
		status    string
		expiresAt string
		want      bool
	}{
		{"permanent", "active", "", true},
		{"future", "active", "2027-01-01 00:00:00", true},
		{"expired", "active", "2026-12-01 00:00:00", false},
		{"revoked", "revoked", "", false},
		{"none", "", "", false},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			if got := adminMembershipActive(tc.status, tc.expiresAt, now); got != tc.want {
				t.Fatalf("adminMembershipActive = %v, want %v", got, tc.want)
			}
		})
	}
}

func TestNormalizePage(t *testing.T) {
	page, size := normalizePage(0, 500)
	if page != 1 || size != 100 {
		t.Fatalf("normalizePage = %d/%d", page, size)
	}
	page, size = normalizePage(2, 0)
	if page != 2 || size != 12 {
		t.Fatalf("normalizePage = %d/%d", page, size)
	}
}

func TestValidateAdminUserStatusChange(t *testing.T) {
	if err := validateAdminUserStatusChange(1, 2, 0, false); err != nil {
		t.Fatalf("normal user disable should be allowed: %v", err)
	}
	if err := validateAdminUserStatusChange(1, 1, 0, false); !errors.Is(err, ErrSelfOperation) {
		t.Fatalf("self disable should return ErrSelfOperation, got %v", err)
	}
	if err := validateAdminUserStatusChange(1, 2, 0, true); !errors.Is(err, ErrConflict) {
		t.Fatalf("super admin disable should return ErrConflict, got %v", err)
	}
	if err := validateAdminUserStatusChange(1, 2, 2, false); !errors.Is(err, ErrInvalidInput) {
		t.Fatalf("invalid status should return ErrInvalidInput, got %v", err)
	}
}
