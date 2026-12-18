package website

import (
	"context"
	"errors"
	"strings"
	"testing"
)

type memoryMessageStore struct {
	created   []Message
	nextID    uint
	userCount int64
}

func (m *memoryMessageStore) Create(_ context.Context, msg *Message) error {
	m.nextID++
	id := m.nextID
	msg.ID = &id
	m.created = append(m.created, *msg)
	return nil
}

func (m *memoryMessageStore) List(context.Context, ListFilter) ([]Message, int64, error) {
	return nil, 0, nil
}

func (m *memoryMessageStore) GetByID(context.Context, uint) (*Message, error) {
	return nil, ErrNotFound
}

func (m *memoryMessageStore) UpdateStatus(context.Context, uint, int, *string, string) (int64, error) {
	return 0, nil
}

func (m *memoryMessageStore) Delete(context.Context, uint) (int64, error) {
	return 0, nil
}

func (m *memoryMessageStore) CountByStatus(context.Context, int) (int64, error) {
	return 0, nil
}

func (m *memoryMessageStore) CountByIPSince(context.Context, string, string) (int64, error) {
	return 0, nil
}

func (m *memoryMessageStore) CountByUserSince(context.Context, int64, string) (int64, error) {
	return m.userCount, nil
}

func TestSubmitFeedbackStoresUserAndContact(t *testing.T) {
	store := &memoryMessageStore{}
	svc := newServiceWithStore(store, 10)
	result, err := svc.SubmitFeedback(context.Background(), FeedbackInput{
		UserID:   42,
		Username: "linglei",
		Type:     "功能建议",
		Message:  "希望摄影策划可以增加更多基础动作选择。",
		Contact:  "qq: 123456",
		PageURL:  "https://tools.fishdream.xyz/photo-plan",
		Source:   feedbackSource,
		IP:       "127.0.0.1",
	})
	if err != nil {
		t.Fatalf("SubmitFeedback failed: %v", err)
	}
	if result.ID != 1 || result.Status != StatusPending {
		t.Fatalf("unexpected result: %+v", result)
	}
	if len(store.created) != 1 {
		t.Fatalf("created rows = %d, want 1", len(store.created))
	}
	row := store.created[0]
	if row.UserID != 42 || row.Username != "linglei" || row.Name != "linglei" {
		t.Fatalf("user metadata not stored: %+v", row)
	}
	if row.Contact != "qq: 123456" || row.DemandTypes != "功能建议" {
		t.Fatalf("feedback fields not stored: %+v", row)
	}
	if row.Phone != "" || row.Source != feedbackSource {
		t.Fatalf("unexpected legacy/source fields: %+v", row)
	}
}

func TestSubmitFeedbackValidatesContentAndRateLimit(t *testing.T) {
	store := &memoryMessageStore{}
	svc := newServiceWithStore(store, 2)

	if _, err := svc.SubmitFeedback(context.Background(), FeedbackInput{
		UserID: 1, Username: "user", Message: "a",
	}); err == nil || !errors.Is(err, ErrInvalidInput) {
		t.Fatalf("short feedback should fail with ErrInvalidInput, got %v", err)
	}

	longMessage := strings.Repeat("反", maxFeedbackLen+1)
	if _, err := svc.SubmitFeedback(context.Background(), FeedbackInput{
		UserID: 1, Username: "user", Message: longMessage,
	}); err == nil || !errors.Is(err, ErrInvalidInput) {
		t.Fatalf("long feedback should fail with ErrInvalidInput, got %v", err)
	}

	store.userCount = 2
	if _, err := svc.SubmitFeedback(context.Background(), FeedbackInput{
		UserID: 1, Username: "user", Message: "这是一条正常反馈",
	}); err == nil || !errors.Is(err, ErrTooMany) {
		t.Fatalf("rate limit should return ErrTooMany, got %v", err)
	}

	store.userCount = 0
	result, err := svc.SubmitFeedback(context.Background(), FeedbackInput{
		UserID: 1, Username: "user", Message: "机器人提交", Honeypot: "filled",
	})
	if err != nil || result.ID != 0 || len(store.created) != 0 {
		t.Fatalf("honeypot must be discarded silently: result=%+v err=%v created=%d",
			result, err, len(store.created))
	}
}
