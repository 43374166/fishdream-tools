package ai

type ContractAnalyzeRequest struct {
	FileID       uint     `json:"fileId" binding:"required"`
	ContractType string   `json:"contractType"`
	FocusAreas   []string `json:"focusAreas"`
	Language     string   `json:"language"`
}

type ContractTextAnalyzeRequest struct {
	FileID       uint     `json:"fileId"`
	Title        string   `json:"title"`
	Text         string   `json:"text" binding:"required"`
	ContractType string   `json:"contractType"`
	FocusAreas   []string `json:"focusAreas"`
	Language     string   `json:"language"`
}

type OCRProcessRequest struct {
	Title  string     `json:"title"`
	Text   string     `json:"text" binding:"required"`
	Action string     `json:"action"`
	Images []OCRImage `json:"images"`
}

type OCRImage struct {
	FileID   uint   `json:"fileId"`
	FileName string `json:"fileName"`
	URL      string `json:"url"`
}

type AnalysisIssue struct {
	ID              string `json:"id"`
	Severity        string `json:"severity"`
	Category        string `json:"category"`
	ClauseTitle     string `json:"clauseTitle"`
	Page            int    `json:"page"`
	Location        string `json:"location"`
	Original        string `json:"original"`
	Problem         string `json:"problem"`
	Risk            string `json:"risk"`
	Suggestion      string `json:"suggestion"`
	SuggestedClause string `json:"suggestedClause"`
	LegalBasis      string `json:"legalBasis"`
}

type ChecklistItem struct {
	Label  string `json:"label"`
	Status string `json:"status"`
	Note   string `json:"note"`
}

type ContractAnalysis struct {
	Summary     string          `json:"summary"`
	OverallRisk string          `json:"overallRisk"`
	Score       int             `json:"score"`
	Parties     []string        `json:"parties"`
	Issues      []AnalysisIssue `json:"issues"`
	Checklist   []ChecklistItem `json:"checklist"`
	Disclaimer  string          `json:"disclaimer"`
}

type ContractAnalyzeResponse struct {
	Task           TaskListItem     `json:"task"`
	Analysis       ContractAnalysis `json:"analysis"`
	ExtractedText  string           `json:"extractedText"`
	InputTruncated bool             `json:"inputTruncated"`
	Cached         bool             `json:"cached"`
	ReportLocked   bool             `json:"reportLocked"`
}

type OCRResult struct {
	Summary        string          `json:"summary"`
	ResultMarkdown string          `json:"resultMarkdown"`
	KeyPoints      []string        `json:"keyPoints"`
	Corrections    []OCRCorrection `json:"corrections"`
	StructuredData map[string]any  `json:"structuredData"`
	Disclaimer     string          `json:"disclaimer"`
}

type OCRCorrection struct {
	Original   string `json:"original"`
	Suggested  string `json:"suggested"`
	Reason     string `json:"reason"`
	Confidence string `json:"confidence"`
}

type OCRProcessResponse struct {
	Task       TaskListItem `json:"task"`
	Result     OCRResult    `json:"result"`
	SourceText string       `json:"sourceText"`
}

type TaskDetailResponse struct {
	Task           Task              `json:"task"`
	ContractResult *ContractAnalysis `json:"contractResult,omitempty"`
	OCRResult      *OCRResult        `json:"ocrResult,omitempty"`
	SourceText     string            `json:"sourceText"`
	ReportLocked   bool              `json:"reportLocked"`
}

type OverviewResponse struct {
	Provider      string         `json:"provider"`
	Model         string         `json:"model"`
	ProviderReady bool           `json:"providerReady"`
	TotalTasks    int64          `json:"totalTasks"`
	ContractTasks int64          `json:"contractTasks"`
	OCRTasks      int64          `json:"ocrTasks"`
	HighRiskTasks int64          `json:"highRiskTasks"`
	PromptTokens  int64          `json:"promptTokens"`
	OutputTokens  int64          `json:"outputTokens"`
	RecentTasks   []TaskListItem `json:"recentTasks"`
}
