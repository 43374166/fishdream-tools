package ai

import (
	"context"
	"time"

	"gorm.io/gorm"
)

type Repository struct {
	db *gorm.DB
}

func NewRepository(db *gorm.DB) *Repository {
	return &Repository{db: db}
}

func (r *Repository) Create(ctx context.Context, task *Task) error {
	now := time.Now().Format("2006-01-02 15:04:05")
	task.CreatedAt = now
	task.UpdatedAt = now
	return r.db.WithContext(ctx).Create(task).Error
}

func (r *Repository) Update(ctx context.Context, task *Task) error {
	task.UpdatedAt = time.Now().Format("2006-01-02 15:04:05")
	return r.db.WithContext(ctx).Save(task).Error
}

func (r *Repository) FindForUser(ctx context.Context, id uint, userID int) (*Task, error) {
	var task Task
	if err := r.db.WithContext(ctx).
		Where("id = ? AND user_id = ?", id, userID).
		First(&task).Error; err != nil {
		return nil, err
	}
	return &task, nil
}

// FindSuccessfulContractCache returns the latest successful contract audit for
// the same user and contract hash. The same uploaded file can also be reused by
// file_id: file records are immutable per owner+content hash, so an OCR audit
// remains valid on another browser without running OCR or the model again.
func (r *Repository) FindSuccessfulContractCache(
	ctx context.Context,
	userID int,
	cacheKey string,
	legacyCacheKey string,
	fileID uint,
	allowFileFallback bool,
) (*Task, error) {
	var task Task
	db := r.db.WithContext(ctx).
		Where(
			"user_id = ? AND task_type = ? AND status = ? AND result_json <> ''",
			userID,
			TaskTypeContract,
			TaskStatusSuccess,
		)
	if allowFileFallback {
		if cacheKey != "" {
			if legacyCacheKey != "" && legacyCacheKey != cacheKey {
				db = db.Where(
					"(cache_key IN ? OR file_id = ?)",
					[]string{cacheKey, legacyCacheKey},
					fileID,
				)
			} else {
				db = db.Where(
					"(cache_key = ? OR file_id = ?)",
					cacheKey,
					fileID,
				)
			}
		} else {
			db = db.Where("(cache_key = '' OR cache_key IS NULL OR file_id = ?)", fileID)
		}
	} else {
		db = db.Where("cache_key = ?", cacheKey)
	}
	if err := db.Order("id DESC").First(&task).Error; err != nil {
		return nil, err
	}
	return &task, nil
}

func (r *Repository) ListForUser(
	ctx context.Context,
	userID int,
	taskType string,
	status string,
	keyword string,
	createdAfter string,
	offset int,
	limit int,
) ([]TaskListItem, int64, error) {
	db := r.db.WithContext(ctx).Model(&Task{}).Where("user_id = ?", userID)
	if taskType != "" {
		db = db.Where("task_type = ?", taskType)
	}
	if status != "" {
		db = db.Where("status = ?", status)
	}
	if keyword != "" {
		db = db.Where("title LIKE ? OR file_name LIKE ?", "%"+keyword+"%", "%"+keyword+"%")
	}
	if createdAfter != "" {
		db = db.Where("created_at >= ?", createdAfter)
	}

	var total int64
	if err := db.Count(&total).Error; err != nil {
		return nil, 0, err
	}

	rows := make([]TaskListItem, 0, limit)
	err := db.Select(
		"id, task_type, title, status, file_name, overall_risk, risk_score, model, report_markdown, " +
			"prompt_tokens, completion_tokens, error_message, created_at, updated_at",
	).Order("id DESC").Offset(offset).Limit(limit).Scan(&rows).Error
	return rows, total, err
}

func (r *Repository) DeleteForUser(ctx context.Context, id uint, userID int) (int64, error) {
	result := r.db.WithContext(ctx).Where("id = ? AND user_id = ?", id, userID).Delete(&Task{})
	return result.RowsAffected, result.Error
}

func (r *Repository) Overview(ctx context.Context, userID int, recentLimit int) (OverviewResponse, error) {
	overview := OverviewResponse{Provider: "DeepSeek"}
	base := r.db.WithContext(ctx).Model(&Task{}).Where("user_id = ?", userID)

	if err := base.Count(&overview.TotalTasks).Error; err != nil {
		return overview, err
	}
	if err := base.Where("task_type = ?", TaskTypeContract).Count(&overview.ContractTasks).Error; err != nil {
		return overview, err
	}
	if err := base.Where("task_type = ?", TaskTypeOCR).Count(&overview.OCRTasks).Error; err != nil {
		return overview, err
	}
	if err := base.Where("overall_risk = ?", "high").Count(&overview.HighRiskTasks).Error; err != nil {
		return overview, err
	}

	type totals struct {
		PromptTokens int64
		OutputTokens int64
	}
	var sum totals
	if err := base.Select("COALESCE(SUM(prompt_tokens),0) AS prompt_tokens, COALESCE(SUM(completion_tokens),0) AS output_tokens").
		Scan(&sum).Error; err != nil {
		return overview, err
	}
	overview.PromptTokens = sum.PromptTokens
	overview.OutputTokens = sum.OutputTokens

	recent := make([]TaskListItem, 0, recentLimit)
	if err := base.Select(
		"id, task_type, title, status, file_name, overall_risk, risk_score, model, report_markdown, " +
			"prompt_tokens, completion_tokens, error_message, created_at, updated_at",
	).Order("id DESC").Limit(recentLimit).Scan(&recent).Error; err != nil {
		return overview, err
	}
	overview.RecentTasks = recent
	return overview, nil
}
