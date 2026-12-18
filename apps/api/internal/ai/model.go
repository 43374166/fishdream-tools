// Package ai contains the platform's model-provider boundary, document analysis
// tasks, OCR post-processing, and per-user AI history.
package ai

const (
	TaskTypeContract = "contract_review"
	TaskTypeOCR      = "ocr_process"

	TaskStatusProcessing = "processing"
	TaskStatusSuccess    = "success"
	TaskStatusFailed     = "failed"
)

// Task is the durable record for one AI request. Large extracted content is
// stored server-side so the client can reopen a review without re-uploading.
type Task struct {
	ID               uint   `gorm:"primaryKey;autoIncrement;column:id" json:"id"`
	UserID           int    `gorm:"not null;index;column:user_id" json:"userId"`
	TaskType         string `gorm:"size:32;not null;index;column:task_type" json:"taskType"`
	Title            string `gorm:"size:255;not null;column:title" json:"title"`
	Status           string `gorm:"size:24;not null;index;column:status" json:"status"`
	FileID           uint   `gorm:"index;column:file_id" json:"fileId"`
	FileName         string `gorm:"size:255;column:file_name" json:"fileName"`
	CacheKey         string `gorm:"size:64;index;column:cache_key" json:"-"`
	SourceText       string `gorm:"type:longtext;column:source_text" json:"-"`
	ResultJSON       string `gorm:"type:longtext;column:result_json" json:"-"`
	ReportMarkdown   string `gorm:"type:longtext;column:report_markdown" json:"reportMarkdown"`
	OverallRisk      string `gorm:"size:24;column:overall_risk" json:"overallRisk"`
	RiskScore        int    `gorm:"column:risk_score" json:"riskScore"`
	Model            string `gorm:"size:100;column:model" json:"model"`
	PromptTokens     int    `gorm:"column:prompt_tokens" json:"promptTokens"`
	CompletionTokens int    `gorm:"column:completion_tokens" json:"completionTokens"`
	ErrorMessage     string `gorm:"type:text;column:error_message" json:"errorMessage"`
	CreatedAt        string `gorm:"size:32;column:created_at" json:"createdAt"`
	UpdatedAt        string `gorm:"size:32;column:updated_at" json:"updatedAt"`
}

func (Task) TableName() string {
	return "ai_tasks"
}

// TaskListItem is the compact representation used by history and dashboard.
type TaskListItem struct {
	ID               uint   `gorm:"column:id" json:"id"`
	TaskType         string `gorm:"column:task_type" json:"taskType"`
	Title            string `gorm:"column:title" json:"title"`
	Status           string `gorm:"column:status" json:"status"`
	FileName         string `gorm:"column:file_name" json:"fileName"`
	OverallRisk      string `gorm:"column:overall_risk" json:"overallRisk"`
	RiskScore        int    `gorm:"column:risk_score" json:"riskScore"`
	Model            string `gorm:"column:model" json:"model"`
	ReportMarkdown   string `gorm:"column:report_markdown" json:"reportMarkdown"`
	PromptTokens     int    `gorm:"column:prompt_tokens" json:"promptTokens"`
	CompletionTokens int    `gorm:"column:completion_tokens" json:"completionTokens"`
	ErrorMessage     string `gorm:"column:error_message" json:"errorMessage"`
	CreatedAt        string `gorm:"column:created_at" json:"createdAt"`
	UpdatedAt        string `gorm:"column:updated_at" json:"updatedAt"`
}
