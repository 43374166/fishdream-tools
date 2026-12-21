// Package plan implements the story-driven photography planning module.
//
// The module owns only photography plans, their share credentials and usage
// records. Authentication and membership decisions are reused from the
// existing platform packages; LLM credentials remain in the backend config.
package plan

const (
	timeLayout = "2006-01-02 15:04:05"

	PermissionRead        = "read"
	PermissionCollaborate = "collaborate"

	ModeAI       = "ai"
	ModeTemplate = "template"

	StrategyReject    = "reject"
	StrategyMerge     = "merge"
	StrategyOverwrite = "overwrite"

	MaxShotsPerProject  = 120
	MaxAssetUploadBytes = 8 << 20
	MaxThumbUploadBytes = 2 << 20
	maxAngleRunes       = 40
	maxMovementRunes    = 40
)

// ProjectRow is the persisted photography plan. Share tokens are stored only
// as SHA-256 hashes; plaintext tokens are returned once when a share is
// created or refreshed and can never be recovered from the database.
type ProjectRow struct {
	ID                uint   `gorm:"primaryKey;autoIncrement;column:id" json:"-"`
	ProjectID         string `gorm:"size:64;not null;uniqueIndex:uk_photo_plan_project_id;column:project_id" json:"projectId"`
	UserID            int    `gorm:"not null;index:idx_photo_plan_user_updated,priority:1;column:user_id" json:"-"`
	Title             string `gorm:"size:160;not null;column:title" json:"title"`
	Topic             string `gorm:"size:160;not null;column:topic" json:"topic"`
	Mode              string `gorm:"size:16;not null;default:template;column:mode" json:"mode"`
	DocJSON           string `gorm:"type:longtext;not null;column:doc_json" json:"-"`
	AssetStorageJSON  string `gorm:"type:longtext;not null;column:asset_storage_json" json:"-"`
	Revision          int    `gorm:"not null;default:1;column:revision" json:"revision"`
	LastEditedBy      string `gorm:"size:80;not null;default:'';column:last_edited_by" json:"lastEditedBy"`
	ReadTokenHash     string `gorm:"size:64;not null;default:'';index:idx_photo_plan_read_token;column:read_token_hash" json:"-"`
	CollabTokenHash   string `gorm:"size:64;not null;default:'';index:idx_photo_plan_collab_token;column:collab_token_hash" json:"-"`
	ShareExpiresAt    int64  `gorm:"not null;default:0;column:share_expires_at" json:"shareExpiresAt"`
	AllowReadOriginal bool   `gorm:"not null;default:false;column:allow_read_original" json:"allowReadOriginal"`
	CreatedAt         string `gorm:"size:32;not null;index:idx_photo_plan_user_updated,priority:2;column:created_at" json:"createdAt"`
	UpdatedAt         string `gorm:"size:32;not null;column:updated_at" json:"updatedAt"`
}

func (ProjectRow) TableName() string {
	return "photo_plan_projects"
}

// GenerationRow records AI generation attempts for the reusable membership
// quota calculation. Template-only generations do not consume AI quota.
type GenerationRow struct {
	ID           uint   `gorm:"primaryKey;autoIncrement;column:id" json:"-"`
	GenerationID string `gorm:"size:64;not null;uniqueIndex:uk_photo_plan_generation_id;column:generation_id" json:"generationId"`
	UserID       int    `gorm:"not null;index:idx_photo_plan_generation_user_created,priority:1;column:user_id" json:"-"`
	ProjectID    string `gorm:"size:64;not null;column:project_id" json:"projectId"`
	Topic        string `gorm:"size:160;not null;column:topic" json:"topic"`
	Mode         string `gorm:"size:16;not null;column:mode" json:"mode"` // ai | template | fallback
	Model        string `gorm:"size:100;not null;default:'';column:model" json:"model"`
	Fallback     bool   `gorm:"not null;default:false;column:fallback" json:"fallback"`
	CreatedAt    string `gorm:"size:32;not null;index:idx_photo_plan_generation_user_created,priority:2;column:created_at" json:"createdAt"`
}

func (GenerationRow) TableName() string {
	return "photo_plan_generations"
}

type ShotSize string
type Angle string
type FocalLength int

const (
	ShotSizeWide   ShotSize = "远景"
	ShotSizeFull   ShotSize = "全景"
	ShotSizeMedium ShotSize = "中景"
	ShotSizeClose  ShotSize = "近景"
	ShotSizeDetail ShotSize = "特写"
)

var allowedShotSizes = map[ShotSize]struct{}{
	ShotSizeWide: {}, ShotSizeFull: {}, ShotSizeMedium: {}, ShotSizeClose: {}, ShotSizeDetail: {},
}

const (
	minFocalLength FocalLength = 8
	maxFocalLength FocalLength = 1200
)

func validFocalLength(value FocalLength) bool {
	return value >= minFocalLength && value <= maxFocalLength
}

type Role struct {
	ID           string   `json:"id"`
	Name         string   `json:"name"`
	Gender       string   `json:"gender"`
	Identity     string   `json:"identity"`
	Arc          string   `json:"arc"`
	Wardrobe     []string `json:"wardrobe"`
	Props        []string `json:"props"`
	EmotionBeats []string `json:"emotionBeats"`
}

type Scene struct {
	ID        string   `json:"id"`
	Name      string   `json:"name"`
	Location  string   `json:"location"`
	Time      string   `json:"time"`
	Weather   string   `json:"weather"`
	Light     string   `json:"light"`
	StoryBeat string   `json:"storyBeat"`
	ShotIDs   []string `json:"shotIds"`
}

type Shot struct {
	ID               string      `json:"id"`
	SceneID          string      `json:"sceneId"`
	RoleID           string      `json:"roleId"`
	Emotion          string      `json:"emotion"`
	ShotSize         ShotSize    `json:"shotSize"`
	Angle            Angle       `json:"angle"`
	FocalLength      FocalLength `json:"focalLength"`
	Pose             string      `json:"pose"`
	Movement         string      `json:"movement,omitempty"`
	Action           string      `json:"action"`
	Count            int         `json:"count"`
	Note             string      `json:"note"`
	ReferenceAssetID string      `json:"referenceAssetId,omitempty"`
	DoneCount        int         `json:"doneCount"`
	Checked          bool        `json:"checked"`
}

type Asset struct {
	ID       string `json:"id"`
	URL      string `json:"url"`
	ThumbURL string `json:"thumbUrl,omitempty"`
}

type Share struct {
	ReadToken   string `json:"readToken"`
	CollabToken string `json:"collabToken"`
	ExpiresAt   int64  `json:"expiresAt,omitempty"`
}

type ProjectDoc struct {
	ID           string           `json:"id"`
	Title        string           `json:"title"`
	Theme        string           `json:"theme"`
	Season       string           `json:"season"`
	Weather      string           `json:"weather"`
	TimePeriod   string           `json:"timePeriod"`
	StoryPremise string           `json:"storyPremise"`
	Mood         []string         `json:"mood"`
	ColorPalette []string         `json:"colorPalette"`
	Duration     string           `json:"duration"`
	LightPlan    string           `json:"lightPlan"`
	Roles        []Role           `json:"roles"`
	Scenes       []Scene          `json:"scenes"`
	Shots        []Shot           `json:"shots"`
	Assets       map[string]Asset `json:"assets"`
	Share        Share            `json:"share"`
}

type CharacterInput struct {
	Name   string `json:"name"`
	Gender string `json:"gender"`
}

type GenerateRequest struct {
	Topic           string           `json:"topic"`
	Story           string           `json:"story"`
	Season          string           `json:"season"`
	Weather         string           `json:"weather"`
	TimePeriod      string           `json:"timePeriod"`
	Characters      []CharacterInput `json:"characters"`
	PeopleCount     int              `json:"peopleCount"`
	Duration        string           `json:"duration"`
	ScenePreference string           `json:"scenePreference"`
	Mood            string           `json:"mood"`
	Theme           string           `json:"theme"`
	Wardrobe        string           `json:"wardrobe"`
	Props           string           `json:"props"`
	Actions         []string         `json:"actions"`
	Angles          []string         `json:"angles"`
	FocalLengths    []int            `json:"focalLengths"`
}

type Usage struct {
	PromptTokens     int    `json:"promptTokens"`
	CompletionTokens int    `json:"completionTokens"`
	Model            string `json:"model"`
}

type Entitlements struct {
	Member               bool `json:"member"`
	SuperAdmin           bool `json:"superAdmin"`
	FreeMonthlyAILimit   int  `json:"freeMonthlyAiLimit"`
	MemberMonthlyAILimit int  `json:"memberMonthlyAiLimit"`
	MonthlyAILimit       int  `json:"monthlyAiLimit"` // -1 means unlimited
	MonthlyAIUsed        int  `json:"monthlyAiUsed"`
	RemainingAI          int  `json:"remainingAi"`  // -1 means unlimited
	ProjectLimit         int  `json:"projectLimit"` // -1 means unlimited
	FreeProjectLimit     int  `json:"freeProjectLimit"`
	MemberProjectLimit   int  `json:"memberProjectLimit"`
	ProjectsUsed         int  `json:"projectsUsed"`
}

type GenerateResponse struct {
	Project   ProjectDoc   `json:"project"`
	Mode      string       `json:"mode"`
	Fallback  bool         `json:"fallback"`
	Warning   string       `json:"warning,omitempty"`
	Usage     Usage        `json:"usage"`
	Quota     Entitlements `json:"quota"`
	Revision  int          `json:"revision"`
	UpdatedAt string       `json:"updatedAt"`
}

type ShareStatus struct {
	Enabled           bool  `json:"enabled"`
	ExpiresAt         int64 `json:"expiresAt,omitempty"`
	AllowReadOriginal bool  `json:"allowReadOriginal"`
}

type ProjectSummary struct {
	ID           string      `json:"id"`
	Title        string      `json:"title"`
	Theme        string      `json:"theme"`
	Topic        string      `json:"topic"`
	StoryPremise string      `json:"storyPremise"`
	RoleCount    int         `json:"roleCount"`
	SceneCount   int         `json:"sceneCount"`
	ShotCount    int         `json:"shotCount"`
	PlannedCount int         `json:"plannedCount"`
	DoneCount    int         `json:"doneCount"`
	Revision     int         `json:"revision"`
	Mode         string      `json:"mode"`
	Share        ShareStatus `json:"share"`
	CreatedAt    string      `json:"createdAt"`
	UpdatedAt    string      `json:"updatedAt"`
}

type ProjectDetail struct {
	Project      ProjectDoc  `json:"project"`
	Revision     int         `json:"revision"`
	Mode         string      `json:"mode"`
	LastEditedBy string      `json:"lastEditedBy"`
	Share        ShareStatus `json:"share"`
	CreatedAt    string      `json:"createdAt"`
	UpdatedAt    string      `json:"updatedAt"`
}

type ProjectListResponse struct {
	Projects []ProjectSummary `json:"projects"`
	Quota    Entitlements     `json:"quota"`
}

type SaveProjectRequest struct {
	Project      ProjectDoc `json:"project"`
	BaseRevision int        `json:"baseRevision"`
}

type ShareRequest struct {
	ExpiresInSeconds  int64 `json:"expiresInSeconds"`
	AllowReadOriginal bool  `json:"allowReadOriginal"`
}

type ShareResponse struct {
	ReadToken         string `json:"readToken"`
	CollabToken       string `json:"collabToken"`
	ExpiresAt         int64  `json:"expiresAt,omitempty"`
	AllowReadOriginal bool   `json:"allowReadOriginal"`
	ReadPath          string `json:"readPath"`
	CollabPath        string `json:"collabPath"`
	ReadURL           string `json:"readUrl"`
	CollabURL         string `json:"collabUrl"`
	ReadQRContent     string `json:"readQrContent"`
	CollabQRContent   string `json:"collabQrContent"`
}

type ShareAccessResponse struct {
	Project    ProjectDoc `json:"project"`
	Permission string     `json:"permission"`
	Revision   int        `json:"revision"`
	UpdatedAt  string     `json:"updatedAt"`
	ServerTime int64      `json:"serverTime"`
	ExpiresAt  int64      `json:"expiresAt,omitempty"`
}

type SaveShareRequest struct {
	Project      ProjectDoc  `json:"project"`
	BaseRevision int         `json:"baseRevision"`
	BaseProject  *ProjectDoc `json:"baseProject,omitempty"`
	Strategy     string      `json:"strategy"`
	Nickname     string      `json:"nickname"`
}

type AssetUploadResponse struct {
	Asset     Asset  `json:"asset"`
	Revision  int    `json:"revision"`
	UpdatedAt string `json:"updatedAt"`
}

type assetStorageKeys struct {
	URL          string `json:"url"`
	Thumb        string `json:"thumb,omitempty"`
	Backend      string `json:"backend,omitempty"`
	ThumbBackend string `json:"thumbBackend,omitempty"`
}
