package plan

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
	token = strings.TrimSpace(token)
	if len(token) < 32 || len(token) > 128 {
		return false
	}
	for _, ch := range token {
		if (ch >= 'a' && ch <= 'z') ||
			(ch >= 'A' && ch <= 'Z') ||
			(ch >= '0' && ch <= '9') ||
			ch == '_' || ch == '-' {
			continue
		}
		return false
	}
	return true
}

func buildShareResponse(
	readToken string,
	collabToken string,
	expiresAt int64,
	allowReadOriginal bool,
	origin string,
) *ShareResponse {
	readPath := "/s/" + readToken
	collabPath := "/s/" + collabToken
	readURL := readPath
	collabURL := collabPath
	if origin = strings.TrimRight(strings.TrimSpace(origin), "/"); origin != "" {
		readURL = origin + readPath
		collabURL = origin + collabPath
	}
	return &ShareResponse{
		ReadToken:         readToken,
		CollabToken:       collabToken,
		ExpiresAt:         expiresAt,
		AllowReadOriginal: allowReadOriginal,
		ReadPath:          readPath,
		CollabPath:        collabPath,
		ReadURL:           readURL,
		CollabURL:         collabURL,
		ReadQRContent:     readURL,
		CollabQRContent:   collabURL,
	}
}

func (s *Service) checkShareExpiry(row *ProjectRow) error {
	if row.ShareExpiresAt > 0 && s.now().Unix() > row.ShareExpiresAt {
		return ErrShareExpired
	}
	return nil
}

func (s *Service) shareAccessResponse(
	row *ProjectRow,
	doc ProjectDoc,
	permission string,
) *ShareAccessResponse {
	if permission == PermissionRead {
		doc = redactForRead(doc, row.AllowReadOriginal)
	} else {
		doc.Share = Share{}
		doc.Assets = cloneAssets(doc.Assets)
	}
	return &ShareAccessResponse{
		Project:    doc,
		Permission: permission,
		Revision:   row.Revision,
		UpdatedAt:  row.UpdatedAt,
		ServerTime: s.now().Unix(),
		ExpiresAt:  row.ShareExpiresAt,
	}
}

func (s *Service) LookupShare(
	ctx context.Context,
	token string,
) (*ShareAccessResponse, error) {
	token = strings.TrimSpace(token)
	if !validShareToken(token) {
		return nil, ErrShareNotFound
	}
	if s.db == nil {
		return nil, errors.New("数据库未初始化")
	}
	tokenHash := hashShareToken(token)
	var row ProjectRow
	err := s.db.WithContext(ctx).
		Where("read_token_hash = ? AND read_token_hash <> ''", tokenHash).
		First(&row).Error
	permission := PermissionRead
	if errors.Is(err, gorm.ErrRecordNotFound) {
		err = s.db.WithContext(ctx).
			Where("collab_token_hash = ? AND collab_token_hash <> ''", tokenHash).
			First(&row).Error
		permission = PermissionCollaborate
	}
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, ErrShareNotFound
	}
	if err != nil {
		return nil, err
	}
	if err := s.checkShareExpiry(&row); err != nil {
		return nil, err
	}
	doc, err := s.loadRowDoc(&row)
	if err != nil {
		return nil, err
	}
	return s.shareAccessResponse(&row, doc, permission), nil
}

func normalizeSaveShareRequest(req *SaveShareRequest) error {
	req.Nickname = clipRunes(req.Nickname, 40)
	if req.Nickname == "" {
		return invalidf("请填写共创昵称")
	}
	if req.BaseRevision <= 0 {
		return invalidf("缺少基础版本号")
	}
	req.Strategy = strings.ToLower(strings.TrimSpace(req.Strategy))
	if req.Strategy == "" {
		req.Strategy = StrategyReject
	}
	switch req.Strategy {
	case StrategyReject, StrategyMerge, StrategyOverwrite:
		return nil
	default:
		return invalidf("不支持的冲突处理方式")
	}
}

func (s *Service) UpdateShare(
	ctx context.Context,
	token string,
	req SaveShareRequest,
) (*ShareAccessResponse, error) {
	token = strings.TrimSpace(token)
	if !validShareToken(token) {
		return nil, ErrShareNotFound
	}
	if s.db == nil {
		return nil, errors.New("数据库未初始化")
	}
	if err := normalizeSaveShareRequest(&req); err != nil {
		return nil, err
	}
	tokenHash := hashShareToken(token)
	var row ProjectRow
	err := s.db.WithContext(ctx).
		Where("collab_token_hash = ? AND collab_token_hash <> ''", tokenHash).
		First(&row).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		var readRow ProjectRow
		readErr := s.db.WithContext(ctx).
			Where("read_token_hash = ? AND read_token_hash <> ''", tokenHash).
			First(&readRow).Error
		if readErr == nil {
			if expiryErr := s.checkShareExpiry(&readRow); expiryErr != nil {
				return nil, expiryErr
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
	if err := s.checkShareExpiry(&row); err != nil {
		return nil, err
	}
	currentDoc, err := s.loadRowDoc(&row)
	if err != nil {
		return nil, err
	}
	conflict := req.BaseRevision != row.Revision
	if conflict && req.Strategy == StrategyReject {
		return s.shareAccessResponse(&row, currentDoc, PermissionCollaborate), ErrConflict
	}

	var nextDoc ProjectDoc
	switch req.Strategy {
	case StrategyMerge:
		if conflict {
			nextDoc, err = mergeCollaborativeDoc(currentDoc, req.Project, req.BaseProject)
		} else {
			nextDoc, err = applyCollaborativeDoc(currentDoc, req.Project)
		}
	case StrategyOverwrite:
		nextDoc, err = applyCollaborativeDoc(currentDoc, req.Project)
	default:
		nextDoc, err = applyCollaborativeDoc(currentDoc, req.Project)
	}
	if err != nil {
		return nil, err
	}
	nextDoc.ID = row.ProjectID
	nextDoc.Share = Share{}
	nextDoc.Assets = cloneAssets(currentDoc.Assets)
	docJSON, err := s.marshalRowDoc(nextDoc)
	if err != nil {
		return nil, err
	}
	now := s.now().Format(timeLayout)
	nextRevision := row.Revision + 1
	result := s.db.WithContext(ctx).Model(&ProjectRow{}).
		Where("id = ? AND revision = ?", row.ID, row.Revision).
		Updates(map[string]any{
			"doc_json":       docJSON,
			"revision":       nextRevision,
			"last_edited_by": req.Nickname,
			"updated_at":     now,
		})
	if result.Error != nil {
		return nil, result.Error
	}
	if result.RowsAffected == 0 {
		var latest ProjectRow
		if loadErr := s.db.WithContext(ctx).Where("id = ?", row.ID).First(&latest).Error; loadErr != nil {
			return nil, loadErr
		}
		latestDoc, loadErr := s.loadRowDoc(&latest)
		if loadErr != nil {
			return nil, loadErr
		}
		return s.shareAccessResponse(&latest, latestDoc, PermissionCollaborate), ErrConflict
	}
	row.DocJSON = docJSON
	row.Revision = nextRevision
	row.LastEditedBy = req.Nickname
	row.UpdatedAt = now
	return s.shareAccessResponse(&row, nextDoc, PermissionCollaborate), nil
}
