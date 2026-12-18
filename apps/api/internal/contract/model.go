// Package contract owns the user's contract library: authored drafts, AI-assisted
// drafts, imported documents, search, status management and export-oriented data.
package contract

const (
	StatusDraft    = "draft"
	StatusPending  = "pending"
	StatusSigned   = "signed"
	StatusArchived = "archived"

	SourceManual = "manual"
	SourceAI     = "ai"
	SourceImport = "import"
)

// Contract is the durable contract document. The original uploaded file is
// referenced by FileID/FileURL so the normalized text can stay editable while
// the source document remains available in the user's file library.
type Contract struct {
	ID           uint   `gorm:"primaryKey;autoIncrement;column:id" json:"id"`
	UserID       int    `gorm:"not null;index:idx_contract_user_status,priority:1;column:user_id" json:"userId"`
	Title        string `gorm:"size:255;not null;column:title" json:"title"`
	ContractType string `gorm:"size:64;not null;default:'通用合同';column:contract_type" json:"contractType"`
	Status       string `gorm:"size:24;not null;index:idx_contract_user_status,priority:2;column:status" json:"status"`
	SourceType   string `gorm:"size:24;not null;default:'manual';column:source_type" json:"sourceType"`
	Content      string `gorm:"type:longtext;column:content" json:"content"`
	Preview      string `gorm:"size:500;column:preview" json:"preview"`
	WordCount    int    `gorm:"column:word_count" json:"wordCount"`
	FileID       uint   `gorm:"index;column:file_id" json:"fileId"`
	FileName     string `gorm:"size:255;column:file_name" json:"fileName"`
	FileURL      string `gorm:"size:1000;column:file_url" json:"fileUrl"`
	Revision     int    `gorm:"not null;default:1;column:revision" json:"revision"`
	CreatedAt    string `gorm:"size:32;not null;index;column:created_at" json:"createdAt"`
	UpdatedAt    string `gorm:"size:32;not null;index;column:updated_at" json:"updatedAt"`
	Reused       bool   `gorm:"-" json:"reused,omitempty"`
}

func (Contract) TableName() string {
	return "contracts"
}

// ContractListItem intentionally omits the long Content column. List responses
// are used in sidebars and must not ship entire contracts on every keystroke.
type ContractListItem struct {
	ID           uint   `gorm:"column:id" json:"id"`
	Title        string `gorm:"column:title" json:"title"`
	ContractType string `gorm:"column:contract_type" json:"contractType"`
	Status       string `gorm:"column:status" json:"status"`
	SourceType   string `gorm:"column:source_type" json:"sourceType"`
	Preview      string `gorm:"column:preview" json:"preview"`
	WordCount    int    `gorm:"column:word_count" json:"wordCount"`
	FileID       uint   `gorm:"column:file_id" json:"fileId"`
	FileName     string `gorm:"column:file_name" json:"fileName"`
	FileURL      string `gorm:"column:file_url" json:"fileUrl"`
	Revision     int    `gorm:"column:revision" json:"revision"`
	CreatedAt    string `gorm:"column:created_at" json:"createdAt"`
	UpdatedAt    string `gorm:"column:updated_at" json:"updatedAt"`
}

type Stats struct {
	Total    int64 `json:"total"`
	Draft    int64 `json:"draft"`
	Pending  int64 `json:"pending"`
	Signed   int64 `json:"signed"`
	Archived int64 `json:"archived"`
}
