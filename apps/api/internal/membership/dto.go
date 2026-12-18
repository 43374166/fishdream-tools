package membership

type FeatureSettings struct {
	FreeMonthlyAuditQuota      int  `json:"freeMonthlyAuditQuota"`
	MemberMonthlyAuditQuota    int  `json:"memberMonthlyAuditQuota"`
	HistoryFreeRetentionDays   int  `json:"historyFreeRetentionDays"`
	HistoryMemberRetentionDays int  `json:"historyMemberRetentionDays"`
	ImageAuditRequired         bool `json:"imageAuditRequired"`
	FullReportRequired         bool `json:"fullReportRequired"`

	PlanFreeMonthlyAIQuota        int `json:"planFreeMonthlyAiQuota"`
	PlanMemberMonthlyAIQuota      int `json:"planMemberMonthlyAiQuota"`
	PlanFreeProjectLimit          int `json:"planFreeProjectLimit"`
	PlanMemberProjectLimit        int `json:"planMemberProjectLimit"`
	VideoPlanFreeMonthlyAIQuota   int `json:"videoPlanFreeMonthlyAiQuota"`
	VideoPlanMemberMonthlyAIQuota int `json:"videoPlanMemberMonthlyAiQuota"`
	VideoPlanFreeProjectLimit     int `json:"videoPlanFreeProjectLimit"`
	VideoPlanMemberProjectLimit   int `json:"videoPlanMemberProjectLimit"`

	GadgetFreeDailyQuota         int     `json:"gadgetFreeDailyQuota"`
	GadgetMemberDailyQuota       int     `json:"gadgetMemberDailyQuota"`
	GadgetFreeMaxLongEdge        int     `json:"gadgetFreeMaxLongEdge"`
	GadgetMemberMaxLongEdge      int     `json:"gadgetMemberMaxLongEdge"`
	GadgetFreeAllowZip           bool    `json:"gadgetFreeAllowZip"`
	GadgetMemberAllowZip         bool    `json:"gadgetMemberAllowZip"`
	GadgetFreeWatermarkEnabled   bool    `json:"gadgetFreeWatermarkEnabled"`
	GadgetMemberWatermarkEnabled bool    `json:"gadgetMemberWatermarkEnabled"`
	GadgetWatermarkText          string  `json:"gadgetWatermarkText"`
	GadgetWatermarkOpacity       float64 `json:"gadgetWatermarkOpacity"`

	ContractDraftRequired   bool `json:"contractDraftRequired"`
	DataAnalysisAIRequired  bool `json:"dataAnalysisAiRequired"`
	WechatArticleAIRequired bool `json:"wechatArticleAiRequired"`
	PPTAIRequired           bool `json:"pptAiRequired"`
	MarkdownAIRequired      bool `json:"markdownAiRequired"`
	RegisterVipDays         int  `json:"registerVipDays"`

	UpdatedBy string `json:"updatedBy,omitempty"`
	UpdatedAt string `json:"updatedAt,omitempty"`
}

type PublicInfo struct {
	RegisterVipDays int `json:"registerVipDays"`
}

type StatusResponse struct {
	Active               bool            `json:"active"`
	SuperAdmin           bool            `json:"superadmin"`
	PlanName             string          `json:"planName"`
	ExpiresAt            string          `json:"expiresAt"`
	Permanent            bool            `json:"permanent"`
	Status               string          `json:"status"`
	Features             FeatureSettings `json:"features"`
	MonthlyQuota         int             `json:"monthlyQuota"`
	MonthlyUsed          int             `json:"monthlyUsed"`
	RemainingAudits      int             `json:"remainingAudits"`
	HistoryRetentionDays int             `json:"historyRetentionDays"`
}

type GrantRequest struct {
	PlanName  string `json:"planName"`
	Days      int    `json:"days"`
	Permanent bool   `json:"permanent"`
	Notes     string `json:"notes"`
}

type AdminUserItem struct {
	ID               int64  `json:"id"`
	Username         string `json:"username"`
	Nickname         string `json:"nickname"`
	Email            string `json:"email"`
	AccountStatus    int8   `json:"accountStatus"`
	IsSuperAdmin     bool   `json:"isSuperAdmin"`
	IsMember         bool   `json:"isMember"`
	MembershipStatus string `json:"membershipStatus"`
	PlanName         string `json:"planName"`
	ExpiresAt        string `json:"expiresAt"`
	Permanent        bool   `json:"permanent"`
	UpdatedAt        string `json:"updatedAt"`
}
