package wechatarticle

type Block struct {
	ID      string   `json:"id"`
	Type    string   `json:"type"`
	Level   int      `json:"level,omitempty"`
	Text    string   `json:"text,omitempty"`
	Ordered *bool    `json:"ordered,omitempty"`
	Items   []string `json:"items,omitempty"`
	AssetID string   `json:"assetId,omitempty"`
	Caption string   `json:"caption,omitempty"`
	Align   string   `json:"align,omitempty"`
}

type ArticleDoc struct {
	Title  string               `json:"title"`
	Blocks []Block              `json:"blocks"`
	Assets map[string]AssetItem `json:"assets"`
	Theme  string               `json:"theme"`
}

type GenerateRequest struct {
	Topic   string `json:"topic"`
	Outline string `json:"outline"`
	Tone    string `json:"tone"`
	Theme   string `json:"theme"`
}

type Usage struct {
	PromptTokens     int    `json:"promptTokens"`
	CompletionTokens int    `json:"completionTokens"`
	Model            string `json:"model"`
}

type GenerateResponse struct {
	Title        string               `json:"title"`
	Blocks       []Block              `json:"blocks"`
	Assets       map[string]AssetItem `json:"assets"`
	Theme        string               `json:"theme"`
	Usage        Usage                `json:"usage"`
	GenerationID string               `json:"generationId,omitempty"`
	Cached       bool                 `json:"cached,omitempty"`
	Mock         bool                 `json:"mock,omitempty"`
	Notice       string               `json:"notice,omitempty"`
}

type AssetItem struct {
	AssetID   string `json:"assetId"`
	Filename  string `json:"filename"`
	WxURL     string `json:"wxUrl"`
	Width     int    `json:"width"`
	Height    int    `json:"height"`
	Status    string `json:"status"`
	CreatedAt string `json:"createdAt,omitempty"`
}

type AssetListResponse struct {
	Assets []AssetItem `json:"assets"`
}

type SanitizeHTMLRequest struct {
	HTML string `json:"html"`
}

type SanitizeHTMLResponse struct {
	HTML string `json:"html"`
}

type SaveDraftRequest struct {
	Title       string `json:"title"`
	HTML        string `json:"html"`
	Theme       string `json:"theme"`
	ThemeConfig string `json:"themeConfig"`
	Topic       string `json:"topic"`
	Outline     string `json:"outline"`
	Tone        string `json:"tone"`
}

type DraftSummary struct {
	DraftID     string `json:"draftId"`
	Title       string `json:"title"`
	Theme       string `json:"theme"`
	ThemeConfig string `json:"themeConfig"`
	Topic       string `json:"topic"`
	Tone        string `json:"tone"`
	WordCount   int    `json:"wordCount"`
	CreatedAt   string `json:"createdAt"`
	UpdatedAt   string `json:"updatedAt"`
}

type DraftDetail struct {
	DraftSummary
	HTML    string `json:"html"`
	Outline string `json:"outline"`
}

type DraftListResponse struct {
	Drafts []DraftSummary `json:"drafts"`
}

type GenerationSummary struct {
	GenerationID string `json:"generationId"`
	Title        string `json:"title"`
	Topic        string `json:"topic"`
	Tone         string `json:"tone"`
	Theme        string `json:"theme"`
	Model        string `json:"model"`
	Mock         bool   `json:"mock"`
	Cached       bool   `json:"cached"`
	WordCount    int    `json:"wordCount"`
	CreatedAt    string `json:"createdAt"`
}

type GenerationDetail struct {
	GenerationSummary
	Outline string  `json:"outline"`
	Blocks  []Block `json:"blocks"`
}

type GenerationListResponse struct {
	Generations []GenerationSummary `json:"generations"`
}
