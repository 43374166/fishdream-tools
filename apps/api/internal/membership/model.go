package membership

const (
	FeatureContractAudit   = "contractAudit"
	FeatureImageAudit      = "imageAudit"
	FeatureAuditHistory    = "auditHistory"
	FeatureFullReport      = "fullReport"
	FeatureContractDraft   = "contractDraft"
	FeatureDataAnalysisAI  = "dataAnalysisAi"
	FeatureWechatArticleAI = "wechatArticleAi"
	FeaturePPTAI           = "pptAi"
	FeatureMarkdownAI      = "markdownAi"

	StatusActive  = "active"
	StatusRevoked = "revoked"
)

type Membership struct {
	UserID    int64  `gorm:"primaryKey;column:user_id" json:"userId"`
	PlanName  string `gorm:"size:64;not null;default:'标准会员';column:plan_name" json:"planName"`
	Status    string `gorm:"size:16;not null;default:'active';column:status" json:"status"`
	ExpiresAt string `gorm:"size:32;column:expires_at" json:"expiresAt"`
	GrantedBy string `gorm:"size:64;column:granted_by" json:"grantedBy"`
	Notes     string `gorm:"size:255;column:notes" json:"notes"`
	CreatedAt string `gorm:"size:32;column:created_at" json:"createdAt"`
	UpdatedAt string `gorm:"size:32;column:updated_at" json:"updatedAt"`
}

func (Membership) TableName() string {
	return "membership_users"
}

type Settings struct {
	ID                         uint `gorm:"primaryKey;column:id" json:"-"`
	ContractAuditRequired      bool `gorm:"not null;default:0;column:contract_audit_required" json:"contractAuditRequired"`
	ImageAuditRequired         bool `gorm:"not null;default:1;column:image_audit_required" json:"imageAuditRequired"`
	AuditHistoryRequired       bool `gorm:"not null;default:0;column:audit_history_required" json:"auditHistoryRequired"`
	FullReportRequired         bool `gorm:"not null;default:1;column:full_report_required" json:"fullReportRequired"`
	FreeMonthlyAuditQuota      int  `gorm:"not null;default:3;column:free_monthly_audit_quota" json:"freeMonthlyAuditQuota"`
	MemberMonthlyAuditQuota    int  `gorm:"not null;default:50;column:member_monthly_audit_quota" json:"memberMonthlyAuditQuota"`
	HistoryFreeRetentionDays   int  `gorm:"not null;default:7;column:history_free_retention_days" json:"historyFreeRetentionDays"`
	HistoryMemberRetentionDays int  `gorm:"not null;default:-1;column:history_member_retention_days" json:"historyMemberRetentionDays"`

	PlanFreeMonthlyAIQuota    int `gorm:"not null;default:30;column:plan_free_monthly_ai_quota" json:"planFreeMonthlyAiQuota"`
	PlanMemberMonthlyAIQuota  int `gorm:"not null;default:-1;column:plan_member_monthly_ai_quota" json:"planMemberMonthlyAiQuota"`
	PlanFreeProjectLimit      int `gorm:"not null;default:50;column:plan_free_project_limit" json:"planFreeProjectLimit"`
	PlanMemberProjectLimit    int `gorm:"not null;default:-1;column:plan_member_project_limit" json:"planMemberProjectLimit"`
	VideoFreeMonthlyAIQuota   int `gorm:"not null;default:30;column:video_free_monthly_ai_quota" json:"videoPlanFreeMonthlyAiQuota"`
	VideoMemberMonthlyAIQuota int `gorm:"not null;default:-1;column:video_member_monthly_ai_quota" json:"videoPlanMemberMonthlyAiQuota"`
	VideoFreeProjectLimit     int `gorm:"not null;default:50;column:video_free_project_limit" json:"videoPlanFreeProjectLimit"`
	VideoMemberProjectLimit   int `gorm:"not null;default:-1;column:video_member_project_limit" json:"videoPlanMemberProjectLimit"`

	GadgetFreeDailyQuota         int     `gorm:"not null;default:5;column:gadget_free_daily_quota" json:"gadgetFreeDailyQuota"`
	GadgetMemberDailyQuota       int     `gorm:"not null;default:100;column:gadget_member_daily_quota" json:"gadgetMemberDailyQuota"`
	GadgetFreeMaxLongEdge        int     `gorm:"not null;default:1440;column:gadget_free_max_long_edge" json:"gadgetFreeMaxLongEdge"`
	GadgetMemberMaxLongEdge      int     `gorm:"not null;default:0;column:gadget_member_max_long_edge" json:"gadgetMemberMaxLongEdge"`
	GadgetFreeAllowZip           bool    `gorm:"not null;default:0;column:gadget_free_allow_zip" json:"gadgetFreeAllowZip"`
	GadgetMemberAllowZip         bool    `gorm:"not null;default:1;column:gadget_member_allow_zip" json:"gadgetMemberAllowZip"`
	GadgetFreeWatermarkEnabled   bool    `gorm:"not null;default:1;column:gadget_free_watermark_enabled" json:"gadgetFreeWatermarkEnabled"`
	GadgetMemberWatermarkEnabled bool    `gorm:"not null;default:0;column:gadget_member_watermark_enabled" json:"gadgetMemberWatermarkEnabled"`
	GadgetWatermarkText          string  `gorm:"size:128;not null;default:'鱼梦工具 · 免费版';column:gadget_watermark_text" json:"gadgetWatermarkText"`
	GadgetWatermarkOpacity       float64 `gorm:"not null;default:0.35;column:gadget_watermark_opacity" json:"gadgetWatermarkOpacity"`

	ContractDraftRequired   bool `gorm:"not null;default:0;column:contract_draft_required" json:"contractDraftRequired"`
	DataAnalysisAIRequired  bool `gorm:"not null;default:0;column:data_analysis_ai_required" json:"dataAnalysisAiRequired"`
	WechatArticleAIRequired bool `gorm:"not null;default:0;column:wechat_article_ai_required" json:"wechatArticleAiRequired"`
	PPTAIRequired           bool `gorm:"not null;default:0;column:ppt_ai_required" json:"pptAiRequired"`
	MarkdownAIRequired      bool `gorm:"not null;default:0;column:markdown_ai_required" json:"markdownAiRequired"`
	RegisterVipDays         int  `gorm:"not null;default:7;column:register_vip_days" json:"registerVipDays"`

	UpdatedBy string `gorm:"size:64;column:updated_by" json:"updatedBy"`
	UpdatedAt string `gorm:"size:32;column:updated_at" json:"updatedAt"`
}

func (Settings) TableName() string {
	return "membership_settings"
}
