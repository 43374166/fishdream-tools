// Package dataanalysis provides optional server-side AI analysis for tabular
// datasets. Files are parsed in the browser; only a compact metadata summary
// and at most 30 sample rows are sent to the LLM.
package dataanalysis

type ValueCount struct {
	Value string `json:"value"`
	Count int    `json:"count"`
}

type ColumnMeta struct {
	Name      string       `json:"name"`
	Type      string       `json:"type"`
	Missing   int          `json:"missing"`
	Unique    int          `json:"unique"`
	Min       *float64     `json:"min,omitempty"`
	Max       *float64     `json:"max,omitempty"`
	Mean      *float64     `json:"mean,omitempty"`
	TopValues []ValueCount `json:"topValues,omitempty"`
}

type NumericSummary struct {
	Column string  `json:"column"`
	Sum    float64 `json:"sum"`
	Mean   float64 `json:"mean"`
	Median float64 `json:"median"`
	Min    float64 `json:"min"`
	Max    float64 `json:"max"`
	StdDev float64 `json:"stdDev"`
}

type DatasetMetrics struct {
	Rows            int              `json:"rows"`
	Columns         int              `json:"columns"`
	NumericColumns  int              `json:"numericColumns"`
	CategoryColumns int              `json:"categoryColumns"`
	DateColumns     int              `json:"dateColumns"`
	MissingCells    int              `json:"missingCells"`
	MissingRate     float64          `json:"missingRate"`
	DuplicateRows   int              `json:"duplicateRows"`
	Numeric         []NumericSummary `json:"numeric"`
}

type AnalyzeRequest struct {
	FileName      string           `json:"fileName"`
	FocusQuestion string           `json:"focusQuestion"`
	Columns       []ColumnMeta     `json:"columns"`
	Metrics       DatasetMetrics   `json:"metrics"`
	SampleRows    []map[string]any `json:"sampleRows"`
	LocalFindings []string         `json:"localFindings"`
}

type InsightItem struct {
	Title    string `json:"title"`
	Detail   string `json:"detail"`
	Evidence string `json:"evidence"`
}

type RiskItem struct {
	Title    string `json:"title"`
	Detail   string `json:"detail"`
	Severity string `json:"severity"`
}

type RecommendationItem struct {
	Title    string `json:"title"`
	Detail   string `json:"detail"`
	Priority string `json:"priority"`
}

type ChartIdea struct {
	Title       string `json:"title"`
	Type        string `json:"type"`
	X           string `json:"x"`
	Y           string `json:"y"`
	Aggregation string `json:"aggregation"`
	Reason      string `json:"reason"`
}

type Usage struct {
	PromptTokens     int    `json:"promptTokens"`
	CompletionTokens int    `json:"completionTokens"`
	Model            string `json:"model"`
}

type AnalyzeResponse struct {
	Headline        string               `json:"headline"`
	Overview        string               `json:"overview"`
	KeyFindings     []InsightItem        `json:"keyFindings"`
	Risks           []RiskItem           `json:"risks"`
	Recommendations []RecommendationItem `json:"recommendations"`
	ChartIdeas      []ChartIdea          `json:"chartIdeas"`
	Usage           Usage                `json:"usage"`
}

type aiRawResponse struct {
	Headline        string               `json:"headline"`
	Overview        string               `json:"overview"`
	KeyFindings     []InsightItem        `json:"keyFindings"`
	Risks           []RiskItem           `json:"risks"`
	Recommendations []RecommendationItem `json:"recommendations"`
	ChartIdeas      []ChartIdea          `json:"chartIdeas"`
}
