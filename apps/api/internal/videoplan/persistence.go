package videoplan

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"errors"
	"strings"

	"gorm.io/gorm"
)

func (s *Service) ListProjects(ctx context.Context, userID int) (*ProjectListResponse, error) {
	var rows []ProjectRow
	if err := s.db.WithContext(ctx).Where("user_id = ?", userID).
		Order("updated_at DESC, id DESC").Limit(100).Find(&rows).Error; err != nil {
		return nil, err
	}
	items := make([]ProjectSummary, 0, len(rows))
	for i := range rows {
		items = append(items, s.summaryFromRow(&rows[i]))
	}
	quota, err := s.entitlements(ctx, userID)
	if err != nil {
		return nil, err
	}
	return &ProjectListResponse{Projects: items, Quota: *quota}, nil
}

func (s *Service) summaryFromRow(row *ProjectRow) ProjectSummary {
	doc, err := s.loadRowDoc(row)
	if err != nil {
		return ProjectSummary{
			ID: row.ProjectID, Title: row.Title, VideoType: row.VideoType,
			Revision: row.Revision, Mode: row.Mode, Share: s.shareStatus(row),
			CreatedAt: row.CreatedAt, UpdatedAt: row.UpdatedAt,
		}
	}
	planned, done := 0, 0
	for _, shot := range doc.Shots {
		planned += shot.PlannedTakes
		done += shot.CompletedTakes
	}
	return ProjectSummary{
		ID: row.ProjectID, Title: doc.Title, VideoType: doc.VideoType,
		Theme: doc.Theme, Topic: row.Topic, StoryPremise: doc.StoryPremise,
		TotalDurationSec: doc.TotalDurationSec, AspectRatio: string(doc.AspectRatio),
		RoleCount: len(doc.Roles), SceneCount: len(doc.Scenes), ShotCount: len(doc.Shots),
		DoneCount: done, PlannedCount: planned, Revision: row.Revision, Mode: row.Mode,
		Share: s.shareStatus(row), CreatedAt: row.CreatedAt, UpdatedAt: row.UpdatedAt,
	}
}

func (s *Service) shareStatus(row *ProjectRow) ShareStatus {
	enabled := row.ReadTokenHash != "" && row.CollabTokenHash != "" &&
		(row.ShareExpiresAt == 0 || row.ShareExpiresAt > s.now().Unix())
	return ShareStatus{Enabled: enabled, ExpiresAt: row.ShareExpiresAt, AllowReadOriginal: row.AllowReadOriginal}
}

func (s *Service) detailFromRow(row *ProjectRow) (*ProjectDetail, error) {
	doc, err := s.loadRowDoc(row)
	if err != nil {
		return nil, err
	}
	return &ProjectDetail{
		Project: doc, Revision: row.Revision, Mode: row.Mode,
		LastEditedBy: row.LastEditedBy, Share: s.shareStatus(row),
		CreatedAt: row.CreatedAt, UpdatedAt: row.UpdatedAt,
	}, nil
}

func (s *Service) findOwnerRow(ctx context.Context, userID int, projectID string) (*ProjectRow, error) {
	projectID = strings.TrimSpace(projectID)
	if !validRecordID(projectID) {
		return nil, ErrNotFound
	}
	var row ProjectRow
	err := s.db.WithContext(ctx).Where("project_id = ? AND user_id = ?", projectID, userID).First(&row).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, ErrNotFound
	}
	if err != nil {
		return nil, err
	}
	return &row, nil
}

func (s *Service) GetProject(ctx context.Context, userID int, projectID string) (*ProjectDetail, error) {
	row, err := s.findOwnerRow(ctx, userID, projectID)
	if err != nil {
		return nil, err
	}
	return s.detailFromRow(row)
}

func (s *Service) CreateProject(ctx context.Context, userID int, incoming ProjectDoc) (*ProjectDetail, error) {
	quota, err := s.entitlements(ctx, userID)
	if err != nil {
		return nil, err
	}
	if quota.ProjectLimit >= 0 && quota.ProjectsUsed >= quota.ProjectLimit {
		return nil, projectLimitError(quota)
	}
	projectID, err := newRecordID("vp_")
	if err != nil {
		return nil, err
	}
	seed := GenerateRequest{
		Topic:      clipRunes(fallbackText(incoming.Theme, fallbackText(incoming.Title, "视频策划")), 100),
		Season:     seasonForDate(s.now()),
		Weather:    defaultWeather,
		TimePeriod: defaultTimePeriod,
		VideoType:  fallbackText(incoming.VideoType, "剧情短片"),
		DurationSec: func() int {
			if incoming.TotalDurationSec >= 15 {
				return incoming.TotalDurationSec
			}
			return 60
		}(),
		AspectRatio: fallbackText(string(incoming.AspectRatio), "9:16"), PeopleCount: 1,
		Theme: fallbackText(incoming.Theme, "电影感纪实"),
	}
	baseDoc := buildTemplateProject(seed, projectID)
	doc, err := sanitizeEditableDoc(incoming, projectID, fallbackFromDoc(baseDoc))
	if err != nil {
		return nil, err
	}
	docJSON, err := s.marshalRowDoc(doc)
	if err != nil {
		return nil, err
	}
	now := s.now().Format(timeLayout)
	row := &ProjectRow{
		ProjectID: projectID, UserID: userID, Title: doc.Title, Topic: seed.Topic,
		VideoType: doc.VideoType, Mode: ModeTemplate, DocJSON: docJSON,
		Revision: 1, LastEditedBy: "owner", CreatedAt: now, UpdatedAt: now,
	}
	if err := s.db.WithContext(ctx).Create(row).Error; err != nil {
		return nil, err
	}
	return s.detailFromRow(row)
}

func (s *Service) UpdateProject(ctx context.Context, userID int, projectID string, req SaveProjectRequest) (*ProjectDetail, error) {
	row, err := s.findOwnerRow(ctx, userID, projectID)
	if err != nil {
		return nil, err
	}
	if req.BaseRevision > 0 && req.BaseRevision != row.Revision {
		return nil, ErrConflict
	}
	current, err := s.loadRowDoc(row)
	if err != nil {
		return nil, err
	}
	doc, err := sanitizeEditableDoc(req.Project, row.ProjectID, fallbackFromDoc(current))
	if err != nil {
		return nil, err
	}
	docJSON, err := s.marshalRowDoc(doc)
	if err != nil {
		return nil, err
	}
	now := s.now().Format(timeLayout)
	nextRevision := row.Revision + 1
	result := s.db.WithContext(ctx).Model(&ProjectRow{}).
		Where("id = ? AND revision = ?", row.ID, row.Revision).
		Updates(map[string]any{
			"title": doc.Title, "video_type": doc.VideoType,
			"doc_json": docJSON, "revision": nextRevision,
			"last_edited_by": "owner", "updated_at": now,
		})
	if result.Error != nil {
		return nil, result.Error
	}
	if result.RowsAffected == 0 {
		return nil, ErrConflict
	}
	row.Title, row.VideoType, row.DocJSON = doc.Title, doc.VideoType, docJSON
	row.Revision, row.LastEditedBy, row.UpdatedAt = nextRevision, "owner", now
	return s.detailFromRow(row)
}

func (s *Service) DeleteProject(ctx context.Context, userID int, projectID string) error {
	row, err := s.findOwnerRow(ctx, userID, projectID)
	if err != nil {
		return err
	}
	result := s.db.WithContext(ctx).Where("id = ? AND user_id = ?", row.ID, userID).Delete(&ProjectRow{})
	if result.Error != nil {
		return result.Error
	}
	if result.RowsAffected == 0 {
		return ErrNotFound
	}
	_ = s.db.WithContext(ctx).Where("user_id = ? AND project_id = ?", userID, row.ProjectID).Delete(&GenerationRow{}).Error
	return nil
}

func generateShareToken() (string, error) {
	buffer := make([]byte, 32)
	if _, err := rand.Read(buffer); err != nil {
		return "", errors.New("生成分享凭证失败")
	}
	return base64.RawURLEncoding.EncodeToString(buffer), nil
}

func hashShareToken(token string) string {
	digest := sha256.Sum256([]byte(token))
	return hex.EncodeToString(digest[:])
}

func validShareToken(token string) bool {
	if len(token) < 32 || len(token) > 128 {
		return false
	}
	for _, ch := range token {
		if (ch >= 'a' && ch <= 'z') || (ch >= 'A' && ch <= 'Z') ||
			(ch >= '0' && ch <= '9') || ch == '_' || ch == '-' {
			continue
		}
		return false
	}
	return true
}

func buildShareResponse(readToken, collabToken string, expiresAt int64, allowOriginal bool, origin string) *ShareResponse {
	readPath, collabPath := "/vs/"+readToken, "/vs/"+collabToken
	readURL, collabURL := readPath, collabPath
	if origin = strings.TrimRight(strings.TrimSpace(origin), "/"); origin != "" {
		readURL, collabURL = origin+readPath, origin+collabPath
	}
	return &ShareResponse{
		ReadToken: readToken, CollabToken: collabToken, ExpiresAt: expiresAt,
		AllowReadOriginal: allowOriginal, ReadPath: readPath, CollabPath: collabPath,
		ReadURL: readURL, CollabURL: collabURL, ReadQRContent: readURL, CollabQRContent: collabURL,
	}
}

func (s *Service) UpdateShareConfig(ctx context.Context, userID int, projectID string, req ShareRequest, origin string) (*ShareResponse, error) {
	row, err := s.findOwnerRow(ctx, userID, projectID)
	if err != nil {
		return nil, err
	}
	if req.ExpiresInSeconds < 0 || req.ExpiresInSeconds > 366*24*3600 {
		return nil, invalidf("分享有效期不能超过 366 天")
	}
	if req.ExpiresInSeconds > 0 && req.ExpiresInSeconds < 60 {
		return nil, invalidf("分享有效期至少为 60 秒")
	}
	readToken, err := generateShareToken()
	if err != nil {
		return nil, err
	}
	collabToken, err := generateShareToken()
	if err != nil {
		return nil, err
	}
	var expiresAt int64
	if req.ExpiresInSeconds > 0 {
		expiresAt = s.now().Unix() + req.ExpiresInSeconds
	}
	if err := s.db.WithContext(ctx).Model(&ProjectRow{}).Where("id = ? AND user_id = ?", row.ID, userID).
		Updates(map[string]any{
			"read_token_hash": hashShareToken(readToken), "collab_token_hash": hashShareToken(collabToken),
			"share_expires_at": expiresAt, "allow_read_original": req.AllowReadOriginal,
		}).Error; err != nil {
		return nil, err
	}
	return buildShareResponse(readToken, collabToken, expiresAt, req.AllowReadOriginal, origin), nil
}

func (s *Service) shareResponse(row *ProjectRow, doc ProjectDoc, permission string) *ShareAccessResponse {
	if permission == PermissionRead {
		doc = redactForRead(doc)
	} else {
		doc.Share = Share{}
		doc.Assets = cloneAssets(doc.Assets)
	}
	return &ShareAccessResponse{
		Project: doc, Permission: permission, Revision: row.Revision,
		UpdatedAt: row.UpdatedAt, ServerTime: s.now().Unix(), ExpiresAt: row.ShareExpiresAt,
	}
}

func (s *Service) LookupShare(ctx context.Context, token string) (*ShareAccessResponse, error) {
	token = strings.TrimSpace(token)
	if !validShareToken(token) {
		return nil, ErrShareNotFound
	}
	hash := hashShareToken(token)
	var row ProjectRow
	err := s.db.WithContext(ctx).Where("read_token_hash = ? AND read_token_hash <> ''", hash).First(&row).Error
	permission := PermissionRead
	if errors.Is(err, gorm.ErrRecordNotFound) {
		err = s.db.WithContext(ctx).Where("collab_token_hash = ? AND collab_token_hash <> ''", hash).First(&row).Error
		permission = PermissionCollaborate
	}
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, ErrShareNotFound
	}
	if err != nil {
		return nil, err
	}
	if row.ShareExpiresAt > 0 && s.now().Unix() > row.ShareExpiresAt {
		return nil, ErrShareExpired
	}
	doc, err := s.loadRowDoc(&row)
	if err != nil {
		return nil, err
	}
	return s.shareResponse(&row, doc, permission), nil
}

func (s *Service) UpdateShare(ctx context.Context, token string, req SaveShareRequest) (*ShareAccessResponse, error) {
	token = strings.TrimSpace(token)
	if !validShareToken(token) {
		return nil, ErrShareNotFound
	}
	req.Nickname = clipRunes(req.Nickname, 40)
	if req.Nickname == "" || req.BaseRevision <= 0 {
		return nil, invalidf("缺少共创昵称或基础版本号")
	}
	req.Strategy = strings.ToLower(strings.TrimSpace(req.Strategy))
	if req.Strategy == "" {
		req.Strategy = StrategyReject
	}
	if req.Strategy != StrategyReject && req.Strategy != StrategyMerge && req.Strategy != StrategyOverwrite {
		return nil, invalidf("不支持的冲突处理方式")
	}
	hash := hashShareToken(token)
	var row ProjectRow
	err := s.db.WithContext(ctx).Where("collab_token_hash = ? AND collab_token_hash <> ''", hash).First(&row).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		var readRow ProjectRow
		readErr := s.db.WithContext(ctx).Where("read_token_hash = ? AND read_token_hash <> ''", hash).First(&readRow).Error
		if readErr == nil {
			if readRow.ShareExpiresAt > 0 && s.now().Unix() > readRow.ShareExpiresAt {
				return nil, ErrShareExpired
			}
			return nil, ErrReadOnly
		}
		if errors.Is(readErr, gorm.ErrRecordNotFound) {
			return nil, ErrShareNotFound
		}
		return nil, readErr
	}
	if err != nil {
		return nil, err
	}
	if row.ShareExpiresAt > 0 && s.now().Unix() > row.ShareExpiresAt {
		return nil, ErrShareExpired
	}
	current, err := s.loadRowDoc(&row)
	if err != nil {
		return nil, err
	}
	conflict := req.BaseRevision != row.Revision
	if conflict && req.Strategy == StrategyReject {
		return s.shareResponse(&row, current, PermissionCollaborate), ErrConflict
	}
	var next ProjectDoc
	switch {
	case req.Strategy == StrategyMerge && conflict:
		next, err = mergeCollaborativeDoc(current, req.Project, req.BaseProject)
	default:
		next, err = applyCollaborativeDoc(current, req.Project)
	}
	if err != nil {
		return nil, err
	}
	next.ID = row.ProjectID
	docJSON, err := s.marshalRowDoc(next)
	if err != nil {
		return nil, err
	}
	now := s.now().Format(timeLayout)
	nextRevision := row.Revision + 1
	result := s.db.WithContext(ctx).Model(&ProjectRow{}).
		Where("id = ? AND revision = ?", row.ID, row.Revision).
		Updates(map[string]any{
			"title": next.Title, "video_type": next.VideoType, "doc_json": docJSON,
			"revision": nextRevision, "last_edited_by": req.Nickname, "updated_at": now,
		})
	if result.Error != nil {
		return nil, result.Error
	}
	if result.RowsAffected == 0 {
		var latest ProjectRow
		if err := s.db.WithContext(ctx).Where("id = ?", row.ID).First(&latest).Error; err != nil {
			return nil, err
		}
		latestDoc, err := s.loadRowDoc(&latest)
		if err != nil {
			return nil, err
		}
		return s.shareResponse(&latest, latestDoc, PermissionCollaborate), ErrConflict
	}
	row.Title, row.VideoType, row.DocJSON = next.Title, next.VideoType, docJSON
	row.Revision, row.LastEditedBy, row.UpdatedAt = nextRevision, req.Nickname, now
	return s.shareResponse(&row, next, PermissionCollaborate), nil
}
