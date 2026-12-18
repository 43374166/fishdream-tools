package dict

import (
	"context"
	"errors"
	"fmt"
	"strings"

	"gorm.io/gorm"

	"FishDreamGo/internal/models"
)

// 领域错误：由 handler 映射为业务码，service 不感知 HTTP。
var (
	// ErrNotFound 记录不存在（更新/删除影响 0 行）
	ErrNotFound = errors.New("记录不存在")
	// ErrMissingID 缺少主键 ID
	ErrMissingID = errors.New("缺少主键ID")
	// ErrInvalidInput 输入不满足业务规则
	ErrInvalidInput = errors.New("参数不合法")
)

// Service 字典业务编排：必填校验 + 仓储调用 + 影响行数判定。
type Service struct {
	repo *Repository
}

// NewService 创建字典服务。
func NewService(repo *Repository) *Service { return &Service{repo: repo} }

// ── 字典类型 ──────────────────────────────────────────────────────────────

// ListTypes 分页查询字典类型。
func (s *Service) ListTypes(ctx context.Context, q DictTypeListQuery) (*DictTypeListResult, error) {
	rows, total, err := s.repo.ListTypes(ctx, TypeFilter{
		Keyword:   strings.TrimSpace(q.Keyword),
		DictName:  strings.TrimSpace(q.DictName),
		DictType:  strings.TrimSpace(q.DictType),
		OrderBy:   q.OrderBy,
		SortOrder: q.SortOrder,
		Offset:    pageOffset(q.PageNum, q.PageSize),
		Limit:     q.PageSize,
	})
	if err != nil {
		return nil, err
	}
	return &DictTypeListResult{Rows: rows, Total: total}, nil
}

// AddType 新增字典类型：主键由数据库生成，请求体里的 id/dictId 一律忽略。
func (s *Service) AddType(ctx context.Context, req DictTypeRequest) (*models.DictType, error) {
	name := strings.TrimSpace(req.DictName)
	code := strings.TrimSpace(req.DictType)
	if name == "" || code == "" {
		return nil, fmt.Errorf("%w: 字典名称与字典类型不能为空", ErrInvalidInput)
	}
	id, err := s.repo.CreateType(ctx, map[string]any{
		"dictName": name,
		"dictType": code,
		"remark":   req.Remark,
	})
	if err != nil {
		return nil, err
	}
	return s.findTypeByID(ctx, id)
}

// EditType 编辑字典类型：按主键更新显式字段，影响 0 行视为记录不存在。
//
// 注意：MySQL 在「新旧值完全相同」时同样返回 0 行受影响，因此重复提交同一份
// 内容会得到 404 —— 与 controllers/system.go 的既有判定保持一致。
func (s *Service) EditType(ctx context.Context, req DictTypeRequest) (*models.DictType, error) {
	id := req.PK()
	if id <= 0 {
		return nil, ErrMissingID
	}
	name := strings.TrimSpace(req.DictName)
	code := strings.TrimSpace(req.DictType)
	if name == "" || code == "" {
		return nil, fmt.Errorf("%w: 字典名称与字典类型不能为空", ErrInvalidInput)
	}
	affected, err := s.repo.UpdateType(ctx, id, map[string]any{
		"dictName": name,
		"dictType": code,
		"remark":   req.Remark,
	})
	if err != nil {
		return nil, err
	}
	if affected == 0 {
		return nil, ErrNotFound
	}
	return s.findTypeByID(ctx, id)
}

// DeleteType 删除字典类型，返回被删除的主键。
func (s *Service) DeleteType(ctx context.Context, req DictTypeRequest) (int, error) {
	id := req.PK()
	if id <= 0 {
		return 0, ErrMissingID
	}
	affected, err := s.repo.DeleteType(ctx, id)
	if err != nil {
		return 0, err
	}
	if affected == 0 {
		return 0, ErrNotFound
	}
	return id, nil
}

// ── 字典数据 ──────────────────────────────────────────────────────────────

// ListData 分页查询某个字典类型下的字典项。
//
// dictTypeId 由 handler 强制解析（缺失/非法直接 400），仓储再显式过滤一次：
// 绝不能用 Where(&models.DictData{DictTypeId: x})，GORM 会忽略零值字段，
// dictTypeId=0 时条件被整个丢弃，等于返回全表。
func (s *Service) ListData(ctx context.Context, q DictDataListQuery) (*DictDataListResult, error) {
	rows, total, err := s.repo.ListData(ctx, DataFilter{
		DictTypeID: q.DictTypeID,
		DictLabel:  strings.TrimSpace(q.DictLabel),
		OrderBy:    q.OrderBy,
		SortOrder:  q.SortOrder,
		Offset:     pageOffset(q.PageNum, q.PageSize),
		Limit:      q.PageSize,
	})
	if err != nil {
		return nil, err
	}
	return &DictDataListResult{Rows: rows, Total: total}, nil
}

// AddData 新增字典项：主键由数据库生成，请求体里的 id/dictDataId 一律忽略。
func (s *Service) AddData(ctx context.Context, req DictDataRequest) (*models.DictData, error) {
	if req.DictTypeId <= 0 {
		return nil, fmt.Errorf("%w: 缺少字典类型ID", ErrInvalidInput)
	}
	label := strings.TrimSpace(req.DictLabel)
	value := strings.TrimSpace(req.DictValue)
	if label == "" || value == "" {
		return nil, fmt.Errorf("%w: 字典标签与字典键值不能为空", ErrInvalidInput)
	}
	exists, err := s.repo.TypeExists(ctx, req.DictTypeId)
	if err != nil {
		return nil, err
	}
	if !exists {
		return nil, fmt.Errorf("%w: 字典类型不存在", ErrInvalidInput)
	}

	// isDefault 是 char(1) 默认 'N'：显式写入，避免落库为空串
	isDefault := strings.TrimSpace(req.IsDefault)
	if isDefault == "" {
		isDefault = "N"
	}
	id, err := s.repo.CreateData(ctx, map[string]any{
		"dictTypeId": req.DictTypeId,
		"dictLabel":  label,
		"dictValue":  value,
		"dictSort":   req.DictSort,
		"isDefault":  isDefault,
		"cssClass":   req.CssClass,
		"listClass":  req.ListClass,
		"remark":     req.Remark,
	})
	if err != nil {
		return nil, err
	}
	return s.findDataByID(ctx, id)
}

// EditData 编辑字典项：按主键更新显式字段，影响 0 行视为记录不存在。
func (s *Service) EditData(ctx context.Context, req DictDataRequest) (*models.DictData, error) {
	id := req.PK()
	if id <= 0 {
		return nil, ErrMissingID
	}
	label := strings.TrimSpace(req.DictLabel)
	value := strings.TrimSpace(req.DictValue)
	if label == "" || value == "" {
		return nil, fmt.Errorf("%w: 字典标签与字典键值不能为空", ErrInvalidInput)
	}

	fields := map[string]any{
		"dictLabel": label,
		"dictValue": value,
		"dictSort":  req.DictSort,
		"cssClass":  req.CssClass,
		"listClass": req.ListClass,
		"remark":    req.Remark,
	}
	// 归属与默认标记只在显式传值时修改：dictTypeId=0 说明前端没传，
	// 把它写进库会让字典项变成「不属于任何字典」的孤儿数据。
	if req.DictTypeId > 0 {
		exists, err := s.repo.TypeExists(ctx, req.DictTypeId)
		if err != nil {
			return nil, err
		}
		if !exists {
			return nil, fmt.Errorf("%w: 字典类型不存在", ErrInvalidInput)
		}
		fields["dictTypeId"] = req.DictTypeId
	}
	if v := strings.TrimSpace(req.IsDefault); v != "" {
		fields["isDefault"] = v
	}

	affected, err := s.repo.UpdateData(ctx, id, fields)
	if err != nil {
		return nil, err
	}
	if affected == 0 {
		return nil, ErrNotFound
	}
	return s.findDataByID(ctx, id)
}

// DeleteData 删除字典项，返回被删除的主键。
func (s *Service) DeleteData(ctx context.Context, req DictDataRequest) (int, error) {
	id := req.PK()
	if id <= 0 {
		return 0, ErrMissingID
	}
	affected, err := s.repo.DeleteData(ctx, id)
	if err != nil {
		return 0, err
	}
	if affected == 0 {
		return 0, ErrNotFound
	}
	return id, nil
}

// DataByType 按字典编码查询字典项（GET /system/getDictData-byType/:dictType）。
//
// 编码不存在时返回空列表而不是报错、也不是全表：历史实现会退化成 dictTypeId=0
// 的查询，语义上就是「查一个不存在的类型」。
func (s *Service) DataByType(ctx context.Context, dictType string) ([]models.DictData, error) {
	code := strings.TrimSpace(dictType)
	if code == "" {
		return nil, fmt.Errorf("%w: 字典类型不能为空", ErrInvalidInput)
	}
	t, err := s.repo.FindTypeByCode(ctx, code)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return []models.DictData{}, nil
		}
		return nil, err
	}
	return s.repo.ListDataByTypeID(ctx, t.Id)
}

// pageOffset 计算 SQL offset（页码从 1 开始，异常值回落 0）。
func pageOffset(pageNum, pageSize int) int {
	if pageNum > 1 && pageSize > 0 {
		if off := (pageNum - 1) * pageSize; off > 0 {
			return off
		}
	}
	return 0
}

// findTypeByID / findDataByID 按主键回读，并把「记录不存在」翻译成领域错误。
func (s *Service) findTypeByID(ctx context.Context, id int) (*models.DictType, error) {
	t, err := s.repo.FindTypeByID(ctx, id)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrNotFound
		}
		return nil, err
	}
	return t, nil
}

func (s *Service) findDataByID(ctx context.Context, id int) (*models.DictData, error) {
	d, err := s.repo.FindDataByID(ctx, id)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrNotFound
		}
		return nil, err
	}
	return d, nil
}
