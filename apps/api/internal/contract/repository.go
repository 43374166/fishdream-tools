package contract

import (
	"context"

	"gorm.io/gorm"
)

type Repository struct {
	db *gorm.DB
}

func NewRepository(db *gorm.DB) *Repository {
	return &Repository{db: db}
}

func (r *Repository) Create(ctx context.Context, item *Contract) error {
	return r.db.WithContext(ctx).Create(item).Error
}

func (r *Repository) Save(ctx context.Context, item *Contract) error {
	return r.db.WithContext(ctx).Save(item).Error
}

func (r *Repository) Find(ctx context.Context, userID int, id uint) (*Contract, error) {
	var item Contract
	if err := r.db.WithContext(ctx).
		Where("id = ? AND user_id = ?", id, userID).
		First(&item).Error; err != nil {
		return nil, err
	}
	return &item, nil
}

func (r *Repository) List(
	ctx context.Context,
	userID int,
	status string,
	keyword string,
	offset int,
	limit int,
) ([]ContractListItem, int64, error) {
	db := r.db.WithContext(ctx).
		Model(&Contract{}).
		Where("user_id = ?", userID)
	if status != "" {
		db = db.Where("status = ?", status)
	}
	if keyword != "" {
		like := "%" + keyword + "%"
		db = db.Where("title LIKE ? OR contract_type LIKE ? OR preview LIKE ?", like, like, like)
	}

	var total int64
	if err := db.Count(&total).Error; err != nil {
		return nil, 0, err
	}

	rows := make([]ContractListItem, 0, limit)
	err := db.Select(
		"id, title, contract_type, status, source_type, preview, word_count, " +
			"file_id, file_name, file_url, revision, created_at, updated_at",
	).Order("updated_at DESC, id DESC").
		Offset(offset).
		Limit(limit).
		Scan(&rows).Error
	return rows, total, err
}

func (r *Repository) Delete(ctx context.Context, userID int, id uint) (int64, error) {
	result := r.db.WithContext(ctx).
		Where("id = ? AND user_id = ?", id, userID).
		Delete(&Contract{})
	return result.RowsAffected, result.Error
}

func (r *Repository) Stats(ctx context.Context, userID int) (Stats, error) {
	var stats Stats
	base := func() *gorm.DB {
		return r.db.WithContext(ctx).Model(&Contract{}).Where("user_id = ?", userID)
	}
	if err := base().Count(&stats.Total).Error; err != nil {
		return stats, err
	}
	if err := base().Where("status = ?", StatusDraft).Count(&stats.Draft).Error; err != nil {
		return stats, err
	}
	if err := base().Where("status = ?", StatusPending).Count(&stats.Pending).Error; err != nil {
		return stats, err
	}
	if err := base().Where("status = ?", StatusSigned).Count(&stats.Signed).Error; err != nil {
		return stats, err
	}
	if err := base().Where("status = ?", StatusArchived).Count(&stats.Archived).Error; err != nil {
		return stats, err
	}
	return stats, nil
}
