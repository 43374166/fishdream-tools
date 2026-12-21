// Package videoplan implements AI-assisted video planning: story skeleton,
// shots, camera positions, blocking, dialogue, expressions and on-set actions.
package videoplan

const (
	timeLayout = "2006-01-02 15:04:05"

	PermissionRead        = "read"
	PermissionCollaborate = "collaborate"

	ModeAI       = "ai"
	ModeTemplate = "template"

	StrategyReject    = "reject"
	StrategyMerge     = "merge"
	StrategyOverwrite = "overwrite"

	MaxShotsPerProject = 60
)

type ProjectRow struct {
	ID                uint   `gorm:"primaryKey;autoIncrement;column:id" json:"-"`
	ProjectID         string `gorm:"size:64;not null;uniqueIndex:uk_video_plan_project_id;column:project_id" json:"projectId"`
	UserID            int    `gorm:"not null;index:idx_video_plan_user_updated,priority:1;column:user_id" json:"-"`
	Title             string `gorm:"size:160;not null;column:title" json:"title"`
	Topic             string `gorm:"size:160;not null;column:topic" json:"topic"`
	VideoType         string `gorm:"size:40;not null;default:'剧情短片';column:video_type" json:"videoType"`
	Mode              string `gorm:"size:16;not null;default:template;column:mode" json:"mode"`
	DocJSON           string `gorm:"type:longtext;not null;column:doc_json" json:"-"`
	Revision          int    `gorm:"not null;default:1;column:revision" json:"revision"`
	LastEditedBy      string `gorm:"size:80;not null;default:'';column:last_edited_by" json:"lastEditedBy"`
	ReadTokenHash     string `gorm:"size:64;not null;default:'';index:idx_video_plan_read_token;column:read_token_hash" json:"-"`
	CollabTokenHash   string `gorm:"size:64;not null;default:'';index:idx_video_plan_collab_token;column:collab_token_hash" json:"-"`
	ShareExpiresAt    int64  `gorm:"not null;default:0;column:share_expires_at" json:"shareExpiresAt"`
	AllowReadOriginal bool   `gorm:"not null;default:false;column:allow_read_original" json:"allowReadOriginal"`
	CreatedAt         string `gorm:"size:32;not null;index:idx_video_plan_user_updated,priority:2;column:created_at" json:"createdAt"`
	UpdatedAt         string `gorm:"size:32;not null;column:updated_at" json:"updatedAt"`
}

func (ProjectRow) TableName() string { return "video_plan_projects" }

type GenerationRow struct {
	ID           uint   `gorm:"primaryKey;autoIncrement;column:id" json:"-"`
	GenerationID string `gorm:"size:64;not null;uniqueIndex:uk_video_plan_generation_id;column:generation_id" json:"generationId"`
	UserID       int    `gorm:"not null;index:idx_video_plan_generation_user_created,priority:1;column:user_id" json:"-"`
	ProjectID    string `gorm:"size:64;not null;column:project_id" json:"projectId"`
	Topic        string `gorm:"size:160;not null;column:topic" json:"topic"`
	Mode         string `gorm:"size:16;not null;column:mode" json:"mode"`
	Model        string `gorm:"size:100;not null;default:'';column:model" json:"model"`
	Fallback     bool   `gorm:"not null;default:false;column:fallback" json:"fallback"`
	CreatedAt    string `gorm:"size:32;not null;index:idx_video_plan_generation_user_created,priority:2;column:created_at" json:"createdAt"`
}

func (GenerationRow) TableName() string { return "video_plan_generations" }

type ShotSize string
type CameraAngle string
type CameraMovement string
type FocalLength int
type Expression string
type Direction string
type AspectRatio string

const (
	ShotSizeExtremeWide ShotSize = "大远景"
	ShotSizeWide        ShotSize = "远景"
	ShotSizeFull        ShotSize = "全景"
	ShotSizeMedium      ShotSize = "中景"
	ShotSizeClose       ShotSize = "近景"
	ShotSizeDetail      ShotSize = "特写"
	ShotSizeExtreme     ShotSize = "大特写"
)

type Role struct {
	ID           string   `json:"id"`
	Name         string   `json:"name"`
	Gender       string   `json:"gender"`
	Identity     string   `json:"identity"`
	Appearance   string   `json:"appearance"`
	Wardrobe     []string `json:"wardrobe"`
	Props        []string `json:"props"`
	VoiceTone    string   `json:"voiceTone"`
	Arc          string   `json:"arc"`
	EmotionBeats []string `json:"emotionBeats"`
}

type Scene struct {
	ID            string   `json:"id"`
	Name          string   `json:"name"`
	Location      string   `json:"location"`
	Time          string   `json:"time"`
	Weather       string   `json:"weather"`
	IntExt        string   `json:"intExt"`
	Atmosphere    string   `json:"atmosphere"`
	StoryBeat     string   `json:"storyBeat"`
	ActionSummary string   `json:"actionSummary"`
	DurationSec   int      `json:"durationSec"`
	ShotIDs       []string `json:"shotIds"`
}

type DialogueLine struct {
	ID       string     `json:"id"`
	RoleID   string     `json:"roleId"`
	Text     string     `json:"text"`
	Emotion  Expression `json:"emotion"`
	Delivery string     `json:"delivery"`
}

type BlockingSubject struct {
	RoleID   string    `json:"roleId"`
	X        int       `json:"x"`
	Y        int       `json:"y"`
	Facing   Direction `json:"facing"`
	Movement string    `json:"movement"`
}

type Blocking struct {
	CameraX      int               `json:"cameraX"`
	CameraY      int               `json:"cameraY"`
	CameraFacing Direction         `json:"cameraFacing"`
	FOV          int               `json:"fov"`
	Subjects     []BlockingSubject `json:"subjects"`
}

type Shot struct {
	ID             string         `json:"id"`
	SceneID        string         `json:"sceneId"`
	Title          string         `json:"title"`
	RoleIDs        []string       `json:"roleIds"`
	PrimaryRoleID  string         `json:"primaryRoleId"`
	DurationSec    int            `json:"durationSec"`
	ShotSize       ShotSize       `json:"shotSize"`
	CameraAngle    CameraAngle    `json:"cameraAngle"`
	CameraMovement CameraMovement `json:"cameraMovement"`
	FocalLength    FocalLength    `json:"focalLength"`
	CameraPosition string         `json:"cameraPosition"`
	Blocking       Blocking       `json:"blocking"`
	Action         string         `json:"action"`
	Expression     Expression     `json:"expression"`
	ExpressionCue  string         `json:"expressionCue"`
	Dialogue       []DialogueLine `json:"dialogue"`
	Sound          string         `json:"sound"`
	Lighting       string         `json:"lighting"`
	Note           string         `json:"note"`
	PlannedTakes   int            `json:"plannedTakes"`
	CompletedTakes int            `json:"completedTakes"`
	Checked        bool           `json:"checked"`
}

type Asset struct {
	ID  string `json:"id"`
	URL string `json:"url"`
}

type Share struct {
	ReadToken   string `json:"readToken"`
	CollabToken string `json:"collabToken"`
	ExpiresAt   int64  `json:"expiresAt,omitempty"`
}

type ProjectDoc struct {
	ID               string           `json:"id"`
	Title            string           `json:"title"`
	VideoType        string           `json:"videoType"`
	Theme            string           `json:"theme"`
	Season           string           `json:"season"`
	Weather          string           `json:"weather"`
	TimePeriod       string           `json:"timePeriod"`
	StoryPremise     string           `json:"storyPremise"`
	Mood             []string         `json:"mood"`
	ColorPalette     []string         `json:"colorPalette"`
	TotalDurationSec int              `json:"totalDurationSec"`
	AspectRatio      AspectRatio      `json:"aspectRatio"`
	LightingPlan     string           `json:"lightingPlan"`
	SoundPlan        string           `json:"soundPlan"`
	EditingPlan      string           `json:"editingPlan"`
	Roles            []Role           `json:"roles"`
	Scenes           []Scene          `json:"scenes"`
	Shots            []Shot           `json:"shots"`
	Assets           map[string]Asset `json:"assets"`
	Share            Share            `json:"share"`
}

type CharacterInput struct {
	Name   string `json:"name"`
	Gender string `json:"gender"`
}

type GenerateRequest struct {
	Topic           string           `json:"topic"`
	Season          string           `json:"season"`
	Weather         string           `json:"weather"`
	TimePeriod      string           `json:"timePeriod"`
	Characters      []CharacterInput `json:"characters"`
	VideoType       string           `json:"videoType"`
	DurationSec     int              `json:"durationSec"`
	AspectRatio     string           `json:"aspectRatio"`
	PeopleCount     int              `json:"peopleCount"`
	ScenePreference string           `json:"scenePreference"`
	Mood            string           `json:"mood"`
	Theme           string           `json:"theme"`
	Wardrobe        string           `json:"wardrobe"`
	Props           string           `json:"props"`
	DialogueStyle   string           `json:"dialogueStyle"`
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
	ID               string      `json:"id"`
	Title            string      `json:"title"`
	VideoType        string      `json:"videoType"`
	Theme            string      `json:"theme"`
	Topic            string      `json:"topic"`
	StoryPremise     string      `json:"storyPremise"`
	TotalDurationSec int         `json:"totalDurationSec"`
	AspectRatio      string      `json:"aspectRatio"`
	RoleCount        int         `json:"roleCount"`
	SceneCount       int         `json:"sceneCount"`
	ShotCount        int         `json:"shotCount"`
	DoneCount        int         `json:"doneCount"`
	PlannedCount     int         `json:"plannedCount"`
	Revision         int         `json:"revision"`
	Mode             string      `json:"mode"`
	Share            ShareStatus `json:"share"`
	CreatedAt        string      `json:"createdAt"`
	UpdatedAt        string      `json:"updatedAt"`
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
