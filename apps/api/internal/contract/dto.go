package contract

type SaveRequest struct {
	Title        string `json:"title"`
	ContractType string `json:"contractType"`
	Status       string `json:"status"`
	Content      string `json:"content"`
	Revision     int    `json:"revision"`
	SourceType   string `json:"sourceType"`
}

type ImportRequest struct {
	FileID        uint   `json:"fileId" binding:"required"`
	Title         string `json:"title"`
	ContractType  string `json:"contractType"`
	ExtractedText string `json:"extractedText"`
}

type AIDraftRequest struct {
	Title        string `json:"title"`
	ContractType string `json:"contractType"`
	PartyA       string `json:"partyA"`
	PartyB       string `json:"partyB"`
	Amount       string `json:"amount"`
	Term         string `json:"term"`
	PaymentTerms string `json:"paymentTerms"`
	Requirements string `json:"requirements"`
	Language     string `json:"language"`
}

type AIUsage struct {
	PromptTokens     int    `json:"promptTokens"`
	CompletionTokens int    `json:"completionTokens"`
	Model            string `json:"model"`
}

type AIDraftResponse struct {
	Title      string   `json:"title"`
	Content    string   `json:"content"`
	Highlights []string `json:"highlights"`
	Disclaimer string   `json:"disclaimer"`
	Usage      AIUsage  `json:"usage"`
	Cached     bool     `json:"cached,omitempty"`
}
