package plan

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"mime/multipart"
	"net/http"
	"path/filepath"
	"strings"

	"gorm.io/gorm"
)

func (s *Service) ListProjects(
	ctx context.Context,
	userID int,
) (*ProjectListResponse, error) {
	if s.db == nil {
		return nil, errors.New("数据库未初始化")
	}
	var rows []ProjectRow
	if err := s.db.WithContext(ctx).
		Where("user_id = ?", userID).
		Order("updated_at DESC, id DESC").
		Limit(100).
		Find(&rows).Error; err != nil {
		return nil, err
	}
	items := make([]ProjectSummary, 0, len(rows))
	for index := range rows {
		items = append(items, s.projectSummaryFromRow(&rows[index]))
	}
	quota, err := s.entitlements(ctx, userID)
	if err != nil {
		return nil, err
	}
	return &ProjectListResponse{Projects: items, Quota: *quota}, nil
}

func (s *Service) projectSummaryFromRow(row *ProjectRow) ProjectSummary {
	doc, err := s.loadRowDoc(row)
	if err != nil {
		return ProjectSummary{
			ID:        row.ProjectID,
			Title:     row.Title,
			Topic:     row.Topic,
			Revision:  row.Revision,
			Mode:      row.Mode,
			Share:     s.shareStatus(row),
			CreatedAt: row.CreatedAt,
			UpdatedAt: row.UpdatedAt,
		}
	}
	planned := 0
	done := 0
	for _, shot := range doc.Shots {
		planned += shot.Count
		done += shot.DoneCount
	}
	return ProjectSummary{
		ID:           row.ProjectID,
		Title:        doc.Title,
		Theme:        doc.Theme,
		Topic:        row.Topic,
		StoryPremise: doc.StoryPremise,
		RoleCount:    len(doc.Roles),
		SceneCount:   len(doc.Scenes),
		ShotCount:    len(doc.Shots),
		PlannedCount: planned,
		DoneCount:    done,
		Revision:     row.Revision,
		Mode:         row.Mode,
		Share:        s.shareStatus(row),
		CreatedAt:    row.CreatedAt,
		UpdatedAt:    row.UpdatedAt,
	}
}

func (s *Service) shareStatus(row *ProjectRow) ShareStatus {
	enabled := row.ReadTokenHash != "" &&
		row.CollabTokenHash != "" &&
		(row.ShareExpiresAt == 0 || row.ShareExpiresAt > s.now().Unix())
	return ShareStatus{
		Enabled:           enabled,
		ExpiresAt:         row.ShareExpiresAt,
		AllowReadOriginal: row.AllowReadOriginal,
	}
}

func (s *Service) projectDetailFromRow(row *ProjectRow) (*ProjectDetail, error) {
	doc, err := s.loadRowDoc(row)
	if err != nil {
		return nil, err
	}
	return &ProjectDetail{
		Project:      doc,
		Revision:     row.Revision,
		Mode:         row.Mode,
		LastEditedBy: row.LastEditedBy,
		Share:        s.shareStatus(row),
		CreatedAt:    row.CreatedAt,
		UpdatedAt:    row.UpdatedAt,
	}, nil
}

func (s *Service) findOwnerRow(
	ctx context.Context,
	userID int,
	projectID string,
) (*ProjectRow, error) {
	projectID = strings.TrimSpace(projectID)
	if !validRecordID(projectID) {
		return nil, ErrNotFound
	}
	if s.db == nil {
		return nil, errors.New("数据库未初始化")
	}
	var row ProjectRow
	err := s.db.WithContext(ctx).
		Where("project_id = ? AND user_id = ?", projectID, userID).
		First(&row).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, ErrNotFound
	}
	if err != nil {
		return nil, err
	}
	return &row, nil
}

func (s *Service) GetProject(
	ctx context.Context,
	userID int,
	projectID string,
) (*ProjectDetail, error) {
	row, err := s.findOwnerRow(ctx, userID, projectID)
	if err != nil {
		return nil, err
	}
	return s.projectDetailFromRow(row)
}

func (s *Service) CreateProject(
	ctx context.Context,
	userID int,
	incoming ProjectDoc,
) (*ProjectDetail, error) {
	if s.db == nil {
		return nil, errors.New("数据库未初始化")
	}
	quota, err := s.entitlements(ctx, userID)
	if err != nil {
		return nil, err
	}
	if quota.ProjectLimit >= 0 && quota.ProjectsUsed >= quota.ProjectLimit {
		return nil, projectLimitError(quota)
	}
	projectID, err := newRecordID("pp_")
	if err != nil {
		return nil, err
	}
	seedRequest := GenerateRequest{
		Topic:       clipRunes(fallbackText(incoming.Theme, fallbackText(incoming.Title, "我的拍摄策划")), 80),
		Season:      seasonForDate(s.now()),
		Weather:     defaultWeather,
		TimePeriod:  defaultTimePeriod,
		PeopleCount: 1,
		Duration:    fallbackText(incoming.Duration, "2 小时"),
		Theme:       fallbackText(incoming.Theme, "电影感纪实"),
	}
	baseDoc := buildTemplateProject(seedRequest, projectID)
	rowStub := &ProjectRow{ProjectID: projectID}
	doc, err := sanitizeOwnerDoc(incoming, rowStub, &baseDoc)
	if err != nil {
		return nil, err
	}
	if doc.Title == "" {
		doc.Title = fmt.Sprintf("%s · 故事感拍摄策划", seedRequest.Topic)
	}
	docJSON, err := s.marshalRowDoc(doc)
	if err != nil {
		return nil, err
	}
	now := s.now().Format(timeLayout)
	row := &ProjectRow{
		ProjectID:        projectID,
		UserID:           userID,
		Title:            doc.Title,
		Topic:            seedRequest.Topic,
		Mode:             ModeTemplate,
		DocJSON:          docJSON,
		AssetStorageJSON: "{}",
		Revision:         1,
		LastEditedBy:     "owner",
		CreatedAt:        now,
		UpdatedAt:        now,
	}
	if err := s.db.WithContext(ctx).Create(row).Error; err != nil {
		return nil, fmt.Errorf("保存策划失败: %w", err)
	}
	return s.projectDetailFromRow(row)
}

func (s *Service) UpdateProject(
	ctx context.Context,
	userID int,
	projectID string,
	req SaveProjectRequest,
) (*ProjectDetail, error) {
	row, err := s.findOwnerRow(ctx, userID, projectID)
	if err != nil {
		return nil, err
	}
	if req.BaseRevision > 0 && req.BaseRevision != row.Revision {
		return nil, ErrConflict
	}
	currentDoc, err := s.loadRowDoc(row)
	if err != nil {
		return nil, err
	}
	doc, err := sanitizeOwnerDoc(req.Project, row, &currentDoc)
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
			"title":          doc.Title,
			"doc_json":       docJSON,
			"revision":       nextRevision,
			"last_edited_by": "owner",
			"updated_at":     now,
		})
	if result.Error != nil {
		return nil, result.Error
	}
	if result.RowsAffected == 0 {
		return nil, ErrConflict
	}
	row.Title = doc.Title
	row.DocJSON = docJSON
	row.Revision = nextRevision
	row.LastEditedBy = "owner"
	row.UpdatedAt = now
	return s.projectDetailFromRow(row)
}

func (s *Service) DeleteProject(
	ctx context.Context,
	userID int,
	projectID string,
) error {
	row, err := s.findOwnerRow(ctx, userID, projectID)
	if err != nil {
		return err
	}
	keys := s.assetStorageKeys(row)
	result := s.db.WithContext(ctx).Where("id = ? AND user_id = ?", row.ID, userID).Delete(&ProjectRow{})
	if result.Error != nil {
		return result.Error
	}
	if result.RowsAffected == 0 {
		return ErrNotFound
	}
	_ = s.db.WithContext(ctx).Where("user_id = ? AND project_id = ?", userID, row.ProjectID).
		Delete(&GenerationRow{}).Error
	for _, entry := range keys {
		s.deleteStoredReference(ctx, entry.URL, entry.Backend)
		if entry.Thumb != "" && entry.Thumb != entry.URL {
			s.deleteStoredReference(ctx, entry.Thumb, fallbackText(entry.ThumbBackend, entry.Backend))
		}
	}
	return nil
}

func (s *Service) assetStorageKeys(row *ProjectRow) map[string]assetStorageKeys {
	result := make(map[string]assetStorageKeys)
	if strings.TrimSpace(row.AssetStorageJSON) != "" {
		_ = json.Unmarshal([]byte(row.AssetStorageJSON), &result)
	}
	return result
}

func detectImageExtension(header *multipart.FileHeader) (string, error) {
	if header == nil {
		return "", invalidf("请选择参考图片")
	}
	file, err := header.Open()
	if err != nil {
		return "", invalidf("无法读取图片")
	}
	defer func() { _ = file.Close() }()
	buffer := make([]byte, 512)
	n, readErr := file.Read(buffer)
	if readErr != nil && !errors.Is(readErr, io.EOF) {
		return "", invalidf("无法读取图片")
	}
	contentType := http.DetectContentType(buffer[:n])
	nameExt := strings.ToLower(filepath.Ext(filepath.Base(header.Filename)))
	switch contentType {
	case "image/jpeg":
		if nameExt == ".jpeg" || nameExt == ".jpg" || nameExt == "" {
			return ".jpg", nil
		}
	case "image/png":
		if nameExt == ".png" || nameExt == "" {
			return ".png", nil
		}
	case "image/webp":
		if nameExt == ".webp" || nameExt == "" {
			return ".webp", nil
		}
	}
	return "", ErrUnsupportedImage
}

func (s *Service) UploadAsset(
	ctx context.Context,
	userID int,
	projectID string,
	fullFile *multipart.FileHeader,
	thumbFile *multipart.FileHeader,
) (*AssetUploadResponse, error) {
	row, err := s.findOwnerRow(ctx, userID, projectID)
	if err != nil {
		return nil, err
	}
	if fullFile.Size > MaxAssetUploadBytes {
		return nil, invalidf("参考图不能超过 8MB")
	}
	fullExt, err := detectImageExtension(fullFile)
	if err != nil {
		return nil, err
	}
	if thumbFile != nil {
		if thumbFile.Size > MaxThumbUploadBytes {
			return nil, invalidf("缩略图不能超过 2MB")
		}
		if _, err := detectImageExtension(thumbFile); err != nil {
			return nil, err
		}
	}
	doc, err := s.loadRowDoc(row)
	if err != nil {
		return nil, err
	}
	storageKeys := s.assetStorageKeys(row)
	assetID, err := newRecordID("asset_")
	if err != nil {
		return nil, err
	}
	prefix := fmt.Sprintf("photo-plan/%s/%s", row.ProjectID, assetID)
	fullResult, fullBackend, err := s.saveReferenceFile(
		ctx,
		fullFile,
		prefix+"/full",
		fullExt,
		MaxAssetUploadBytes,
	)
	if err != nil {
		return nil, fmt.Errorf("保存参考图失败: %w", err)
	}
	cleanupFull := true
	defer func() {
		if cleanupFull {
			s.deleteStoredReference(ctx, fullResult.ObjectKey, fullBackend)
		}
	}()
	asset := Asset{ID: assetID, URL: fullResult.URL}
	keys := assetStorageKeys{URL: fullResult.ObjectKey, Backend: fullBackend}
	cleanupThumb := false
	var thumbBackend string
	if thumbFile != nil {
		thumbExt, extErr := detectImageExtension(thumbFile)
		if extErr != nil {
			return nil, extErr
		}
		thumbResult, resolvedThumbBackend, saveErr := s.saveReferenceFile(
			ctx,
			thumbFile,
			prefix+"/thumb",
			thumbExt,
			MaxThumbUploadBytes,
		)
		if saveErr != nil {
			return nil, fmt.Errorf("保存参考图缩略图失败: %w", saveErr)
		}
		asset.ThumbURL = thumbResult.URL
		keys.Thumb = thumbResult.ObjectKey
		keys.ThumbBackend = resolvedThumbBackend
		thumbBackend = resolvedThumbBackend
		cleanupThumb = true
		defer func() {
			if cleanupThumb {
				s.deleteStoredReference(ctx, keys.Thumb, thumbBackend)
			}
		}()
	} else {
		asset.ThumbURL = fullResult.URL
		keys.ThumbBackend = fullBackend
	}
	doc.Assets[assetID] = asset
	storageKeys[assetID] = keys
	docJSON, err := s.marshalRowDoc(doc)
	if err != nil {
		return nil, err
	}
	storageJSON, err := json.Marshal(storageKeys)
	if err != nil {
		return nil, err
	}
	now := s.now().Format(timeLayout)
	nextRevision := row.Revision + 1
	result := s.db.WithContext(ctx).Model(&ProjectRow{}).
		Where("id = ? AND revision = ?", row.ID, row.Revision).
		Updates(map[string]any{
			"doc_json":           docJSON,
			"asset_storage_json": string(storageJSON),
			"revision":           nextRevision,
			"last_edited_by":     "owner",
			"updated_at":         now,
		})
	if result.Error != nil {
		return nil, result.Error
	}
	if result.RowsAffected == 0 {
		return nil, ErrConflict
	}
	cleanupFull = false
	cleanupThumb = false
	return &AssetUploadResponse{
		Asset:     asset,
		Revision:  nextRevision,
		UpdatedAt: now,
	}, nil
}

func (s *Service) DeleteAsset(
	ctx context.Context,
	userID int,
	projectID string,
	assetID string,
) (*AssetUploadResponse, error) {
	row, err := s.findOwnerRow(ctx, userID, projectID)
	if err != nil {
		return nil, err
	}
	doc, err := s.loadRowDoc(row)
	if err != nil {
		return nil, err
	}
	if _, exists := doc.Assets[assetID]; !exists {
		return nil, ErrNotFound
	}
	delete(doc.Assets, assetID)
	for index := range doc.Shots {
		if doc.Shots[index].ReferenceAssetID == assetID {
			doc.Shots[index].ReferenceAssetID = ""
		}
	}
	storageKeys := s.assetStorageKeys(row)
	removed := storageKeys[assetID]
	delete(storageKeys, assetID)
	docJSON, err := s.marshalRowDoc(doc)
	if err != nil {
		return nil, err
	}
	storageJSON, err := json.Marshal(storageKeys)
	if err != nil {
		return nil, err
	}
	now := s.now().Format(timeLayout)
	nextRevision := row.Revision + 1
	result := s.db.WithContext(ctx).Model(&ProjectRow{}).
		Where("id = ? AND revision = ?", row.ID, row.Revision).
		Updates(map[string]any{
			"doc_json":           docJSON,
			"asset_storage_json": string(storageJSON),
			"revision":           nextRevision,
			"last_edited_by":     "owner",
			"updated_at":         now,
		})
	if result.Error != nil {
		return nil, result.Error
	}
	if result.RowsAffected == 0 {
		return nil, ErrConflict
	}
	s.deleteStoredReference(ctx, removed.URL, removed.Backend)
	if removed.Thumb != "" && removed.Thumb != removed.URL {
		s.deleteStoredReference(ctx, removed.Thumb, fallbackText(removed.ThumbBackend, removed.Backend))
	}
	return &AssetUploadResponse{Revision: nextRevision, UpdatedAt: now}, nil
}

func (s *Service) UpdateShareConfig(
	ctx context.Context,
	userID int,
	projectID string,
	req ShareRequest,
	origin string,
) (*ShareResponse, error) {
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
	nowUnix := s.now().Unix()
	var expiresAt int64
	if req.ExpiresInSeconds > 0 {
		expiresAt = nowUnix + req.ExpiresInSeconds
	}
	if err := s.db.WithContext(ctx).Model(&ProjectRow{}).
		Where("id = ? AND user_id = ?", row.ID, userID).
		Updates(map[string]any{
			"read_token_hash":     hashShareToken(readToken),
			"collab_token_hash":   hashShareToken(collabToken),
			"share_expires_at":    expiresAt,
			"allow_read_original": req.AllowReadOriginal,
		}).Error; err != nil {
		return nil, err
	}
	return buildShareResponse(readToken, collabToken, expiresAt, req.AllowReadOriginal, origin), nil
}
