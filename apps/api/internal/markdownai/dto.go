package markdownai

type AssistRequest struct {
	Mode    string `json:"mode"`
	Prompt  string `json:"prompt"`
	Content string `json:"content"`
	Target  string `json:"target"`
}

type Usage struct {
	PromptTokens     int    `json:"promptTokens"`
	CompletionTokens int    `json:"completionTokens"`
	Model            string `json:"model"`
}

type AssistResponse struct {
	Title       string   `json:"title"`
	Markdown    string   `json:"markdown"`
	Summary     string   `json:"summary"`
	Suggestions []string `json:"suggestions"`
	Usage       Usage    `json:"usage"`
	Cached      bool     `json:"cached,omitempty"`
}
