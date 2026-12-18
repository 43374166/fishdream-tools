// Package reusecache stores user-scoped reusable processing results so repeated
// uploads or identical AI requests return prior data without another model call.
package reusecache

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"time"

	"gorm.io/gorm"
)

const timeLayout = "2006-01-02 15:04:05"

type Entry struct {
	ID               uint   `gorm:"primaryKey;autoIncrement;column:id" json:"id"`
	UserID           int    `gorm:"not null;uniqueIndex:uk_reuse_scope,priority:1;column:user_id" json:"userId"`
	Module           string `gorm:"size:64;not null;uniqueIndex:uk_reuse_scope,priority:2;column:module" json:"module"`
	CacheKey         string `gorm:"size:64;not null;uniqueIndex:uk_reuse_scope,priority:3;column:cache_key" json:"cacheKey"`
	PayloadJSON      string `gorm:"type:longtext;column:payload_json" json:"-"`
	Model            string `gorm:"size:100;column:model" json:"model"`
	PromptTokens     int    `gorm:"column:prompt_tokens" json:"promptTokens"`
	CompletionTokens int    `gorm:"column:completion_tokens" json:"completionTokens"`
	CreatedAt        string `gorm:"size:32;column:created_at" json:"createdAt"`
	UpdatedAt        string `gorm:"size:32;column:updated_at" json:"updatedAt"`
}

func (Entry) TableName() string {
	return "reuse_cache"
}

type Metadata struct {
	Model            string
	PromptTokens     int
	CompletionTokens int
}

type Store struct {
	db *gorm.DB
}

func New(db *gorm.DB) *Store {
	return &Store{db: db}
}

// HashKey creates a stable cache key from arbitrary JSON-serializable fields.
func HashKey(parts ...any) string {
	raw, _ := json.Marshal(parts)
	sum := sha256.Sum256(raw)
	return hex.EncodeToString(sum[:])
}

func (s *Store) Get(ctx context.Context, userID int, module, key string, dest any) (bool, error) {
	if s == nil || s.db == nil {
		return false, nil
	}
	var entry Entry
	err := s.db.WithContext(ctx).
		Where("user_id = ? AND module = ? AND cache_key = ?", userID, module, key).
		First(&entry).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return false, nil
	}
	if err != nil {
		return false, err
	}
	if err := json.Unmarshal([]byte(entry.PayloadJSON), dest); err != nil {
		// Corrupted cache entries are ignored and replaced by a fresh result.
		return false, nil
	}
	return true, nil
}

func (s *Store) Put(
	ctx context.Context,
	userID int,
	module string,
	key string,
	payload any,
	meta Metadata,
) error {
	if s == nil || s.db == nil {
		return nil
	}
	raw, err := json.Marshal(payload)
	if err != nil {
		return err
	}
	now := time.Now().Format(timeLayout)
	var entry Entry
	err = s.db.WithContext(ctx).
		Where("user_id = ? AND module = ? AND cache_key = ?", userID, module, key).
		First(&entry).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		entry = Entry{
			UserID:           userID,
			Module:           module,
			CacheKey:         key,
			PayloadJSON:      string(raw),
			Model:            meta.Model,
			PromptTokens:     meta.PromptTokens,
			CompletionTokens: meta.CompletionTokens,
			CreatedAt:        now,
			UpdatedAt:        now,
		}
		return s.db.WithContext(ctx).Create(&entry).Error
	}
	if err != nil {
		return err
	}
	entry.PayloadJSON = string(raw)
	entry.Model = meta.Model
	entry.PromptTokens = meta.PromptTokens
	entry.CompletionTokens = meta.CompletionTokens
	entry.UpdatedAt = now
	return s.db.WithContext(ctx).Save(&entry).Error
}
