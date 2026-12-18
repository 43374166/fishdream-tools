package menu

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"time"

	"gorm.io/gorm"

	"FishDreamGo/internal/models"
)

// maxMenuTreeDepth 菜单树最大深度：防御异常数据（父菜单指向自己/后代）导致的无限递归。
const maxMenuTreeDepth = 32

// timeLayout 与全项目统一的时间字符串格式（同 controllers.TimeLayout）。
//
// sys_menu.createTime/updateTime 是 datetime 列而模型字段是 string，
// 必须由服务端显式写入 "2006-01-02 15:04:05"；交给 GORM 的 autoCreateTime
// 会把 time.Time 塞进 string 字段。
const timeLayout = "2006-01-02 15:04:05"

// 领域错误：由 handler 映射为业务码，service 不感知 HTTP。
var (
	// ErrNotFound 菜单不存在
	ErrNotFound = errors.New("菜单不存在")
	// ErrMissingID 缺少菜单 ID
	ErrMissingID = errors.New("缺少菜单ID")
	// ErrInvalidInput 输入不满足业务规则（名称为空、父菜单非法等）
	ErrInvalidInput = errors.New("参数不合法")
)

// Service 菜单业务编排：树构建、环校验、级联删除范围。
type Service struct {
	repo *Repository
}

// NewService 创建菜单服务。
func NewService(repo *Repository) *Service { return &Service{repo: repo} }

// List 返回全部菜单树（GET /system/get-menu-list、GET /system/get-routes）。
func (s *Service) List(ctx context.Context) ([]*MenuTreeNode, error) {
	menus, err := s.repo.ListAll(ctx)
	if err != nil {
		return nil, err
	}
	return buildMenuTree(menus), nil
}

// UserTree 返回当前用户有权访问的菜单树（含完整父菜单链路）。
//
// 与历史实现一致：先由用户角色取到菜单 ID，再补齐它们的全部父菜单后建树，
// 否则前端动态路由会出现「有子菜单却找不到父菜单」的断链。
func (s *Service) UserTree(ctx context.Context, userID int) ([]*MenuTreeNode, error) {
	// 未登录（userID<=0）由 handler 拦成 401，这里兜底返回空菜单而不是全量菜单
	if userID <= 0 {
		return []*MenuTreeNode{}, nil
	}
	roleIDs, err := s.repo.RoleIDsByUser(ctx, userID)
	if err != nil {
		return nil, err
	}
	if len(roleIDs) == 0 {
		return []*MenuTreeNode{}, nil // 没有角色 = 没有菜单
	}
	granted, err := s.repo.MenuIDsByRoles(ctx, roleIDs)
	if err != nil {
		return nil, err
	}
	if len(granted) == 0 {
		return []*MenuTreeNode{}, nil
	}
	menus, err := s.repo.ListAll(ctx)
	if err != nil {
		return nil, err
	}
	return buildMenuTree(filterWithAncestors(menus, granted)), nil
}

// Create 新增菜单。
//
// 「新增」不读 MenuForm.Id：主键只能由数据库自增生成，客户端传的 id 既不生效也不落库。
func (s *Service) Create(ctx context.Context, in MenuForm) (*models.Menu, error) {
	name := strings.TrimSpace(in.Name)
	if name == "" {
		return nil, fmt.Errorf("%w: 菜单名称不能为空", ErrInvalidInput)
	}
	parentID := in.ParentID
	if parentID < 0 {
		parentID = 0
	}
	if parentID > 0 {
		exists, err := s.repo.Exists(ctx, parentID)
		if err != nil {
			return nil, err
		}
		if !exists {
			return nil, fmt.Errorf("%w: 父菜单不存在", ErrInvalidInput)
		}
	}

	now := time.Now().Format(timeLayout)
	id, err := s.repo.Create(ctx, menuInsertFields(in, parentID, name, now))
	if err != nil {
		return nil, err
	}
	return s.findByID(ctx, id)
}

// Update 编辑菜单：先做层级合法性校验，再按主键更新显式字段。
//
// 历史实现允许把 parentId 改成自己或自己的后代：一旦成环，菜单树遍历会无限递归，
// Go 的栈溢出是 fatal error（recover 拦不住，进程直接退出），因此这两类请求必须挡住。
func (s *Service) Update(ctx context.Context, in MenuForm) (*models.Menu, error) {
	if in.Id <= 0 {
		return nil, ErrMissingID
	}
	name := strings.TrimSpace(in.Name)
	if name == "" {
		return nil, fmt.Errorf("%w: 菜单名称不能为空", ErrInvalidInput)
	}
	// 先做纯参数校验，再访问数据库：非法请求不应该产生任何查询
	parentID := in.ParentID
	if parentID < 0 {
		parentID = 0
	}
	if parentID == in.Id {
		return nil, fmt.Errorf("%w: 父菜单不能是自己", ErrInvalidInput)
	}

	exists, err := s.repo.Exists(ctx, in.Id)
	if err != nil {
		return nil, err
	}
	if !exists {
		return nil, ErrNotFound
	}

	if parentID > 0 {
		parentExists, err := s.repo.Exists(ctx, parentID)
		if err != nil {
			return nil, err
		}
		if !parentExists {
			return nil, fmt.Errorf("%w: 父菜单不存在", ErrInvalidInput)
		}
		descendants, err := s.repo.DescendantIDs(ctx, in.Id)
		if err != nil {
			return nil, fmt.Errorf("校验菜单层级失败: %w", err)
		}
		for _, id := range descendants {
			if id == parentID {
				return nil, fmt.Errorf("%w: 不能把菜单移动到自己的子菜单下", ErrInvalidInput)
			}
		}
	}

	fields := map[string]any{
		"parentId":   parentID,
		"component":  in.Component,
		"name":       name,
		"url":        in.URL,
		"perms":      in.Perms,
		"icon":       in.Icon,
		"orderNum":   in.OrderNum,
		"remark":     in.Remark,
		"updateTime": time.Now().Format(timeLayout),
	}
	if t := strings.TrimSpace(in.Type); t != "" {
		fields["type"] = t
	}
	putInt8(fields, "status", in.Status)
	putInt8(fields, "isShow", in.IsShow)

	if _, err := s.repo.Update(ctx, in.Id, fields); err != nil {
		return nil, err
	}
	// 回读当前值作为返回值：MySQL 在「新旧值完全相同」时返回 0 行受影响，
	// 与「记录不存在」无法区分，回读结果才是权威值。
	return s.findByID(ctx, in.Id)
}

// Delete 删除菜单及其全部后代，并清理 sys_role_menu 映射。
//
// 返回被删除的菜单 ID（含自身），供 handler 回给前端。
func (s *Service) Delete(ctx context.Context, id int64) ([]int64, error) {
	if id <= 0 {
		return nil, ErrMissingID
	}
	descendants, err := s.repo.DescendantIDs(ctx, id)
	if err != nil {
		return nil, fmt.Errorf("查询子菜单失败: %w", err)
	}
	ids := make([]int64, 0, len(descendants)+1)
	ids = append(ids, id)
	ids = append(ids, descendants...)

	affected, err := s.repo.DeleteCascade(ctx, ids)
	if err != nil {
		return nil, err
	}
	if affected == 0 {
		return nil, ErrNotFound
	}
	return ids, nil
}

// findByID 按主键读取菜单，并把 GORM 的「记录不存在」翻译成领域错误。
func (s *Service) findByID(ctx context.Context, id int64) (*models.Menu, error) {
	m, err := s.repo.FindByID(ctx, id)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrNotFound
		}
		return nil, err
	}
	return m, nil
}

// menuInsertFields 构造新增菜单的列映射（纯函数，便于单测）。
//
// 关键点：返回的 map 里**永远没有 id** —— 主键只能由数据库生成。
// type/status/isShow 未显式传值时不下发，交给数据库默认值（'C' / 1 / 1），
// 避免「表单没填」被当成「停用、不显示」。
func menuInsertFields(in MenuForm, parentID int64, name, now string) map[string]any {
	fields := map[string]any{
		"parentId":   parentID,
		"component":  in.Component,
		"name":       name,
		"url":        in.URL,
		"perms":      in.Perms,
		"icon":       in.Icon,
		"orderNum":   in.OrderNum,
		"remark":     in.Remark,
		"createTime": now,
		"updateTime": now,
	}
	if t := strings.TrimSpace(in.Type); t != "" {
		fields["type"] = t
	}
	putInt8(fields, "status", in.Status)
	putInt8(fields, "isShow", in.IsShow)
	return fields
}

// putInt8 仅在客户端显式传值时写入列；nil 表示保持数据库默认值 / 原有值。
func putInt8(fields map[string]any, column string, v *int8) {
	if v != nil {
		fields[column] = *v
	}
}

// buildMenuTree 由扁平菜单构建树（纯函数，便于单测）。
//
// 用 map 预先按 parentId 分组再自根向下挂载，不使用「子找父」的原地组装：
// 后者遇到环会把节点挂成互相引用的子树，序列化时无限递归。
func buildMenuTree(menus []models.Menu) []*MenuTreeNode {
	ids := make(map[int64]struct{}, len(menus))
	for _, m := range menus {
		ids[m.Id] = struct{}{}
	}
	childrenOf := make(map[int64][]models.Menu, len(menus))
	roots := make([]models.Menu, 0, 8)
	for _, m := range menus {
		// 父菜单不在结果集里（已被删除或数据异常）时提升为根节点，避免整棵子树丢失
		if _, ok := ids[m.ParentID]; m.ParentID == 0 || !ok {
			roots = append(roots, m)
			continue
		}
		childrenOf[m.ParentID] = append(childrenOf[m.ParentID], m)
	}

	visited := make(map[int64]struct{}, len(menus))
	tree := make([]*MenuTreeNode, 0, len(roots))
	for _, root := range roots {
		if node := buildSubtree(root, childrenOf, visited, 0); node != nil {
			tree = append(tree, node)
		}
	}
	return tree
}

// buildSubtree 深度优先挂载子节点：visited 去重 + 深度上限，双重防御历史脏数据成环。
func buildSubtree(m models.Menu, childrenOf map[int64][]models.Menu, visited map[int64]struct{}, depth int) *MenuTreeNode {
	if depth >= maxMenuTreeDepth {
		return nil // 超过深度上限：截断子树，绝不递归到栈溢出
	}
	visited[m.Id] = struct{}{}
	node := &MenuTreeNode{Menu: m, Children: make([]*MenuTreeNode, 0)}
	for _, child := range childrenOf[m.Id] {
		if _, seen := visited[child.Id]; seen {
			continue // 已访问过：数据成环，跳过
		}
		if sub := buildSubtree(child, childrenOf, visited, depth+1); sub != nil {
			node.Children = append(node.Children, sub)
		}
	}
	return node
}

// filterWithAncestors 保留 granted 中的菜单及其全部父菜单（用于用户路由）。
//
// 上溯同样带 visited 与深度上限：父菜单链一旦成环，无保护的递归会栈溢出。
// 返回值保持入参顺序（仓储已按 orderNum ASC, id ASC 排好）。
func filterWithAncestors(menus []models.Menu, granted []int64) []models.Menu {
	byID := make(map[int64]models.Menu, len(menus))
	for _, m := range menus {
		byID[m.Id] = m
	}
	keep := make(map[int64]struct{}, len(granted))
	for _, id := range granted {
		current := id
		for depth := 0; depth < maxMenuTreeDepth; depth++ {
			m, ok := byID[current]
			if !ok {
				break // 菜单已被删除或权限表有脏数据
			}
			if _, seen := keep[current]; seen {
				break // 已处理过（含环）：停止上溯
			}
			keep[current] = struct{}{}
			if m.ParentID == 0 {
				break
			}
			current = m.ParentID
		}
	}

	out := make([]models.Menu, 0, len(keep))
	for _, m := range menus {
		if _, ok := keep[m.Id]; ok {
			out = append(out, m)
		}
	}
	return out
}
