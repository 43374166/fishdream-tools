// Package system 实现系统管理领域：部门、角色与系统用户。
//
// 分层约定（与 internal/order、internal/file、internal/user 保持一致）：
//
//	handler    —— 只做参数解析、鉴权上下文读取与响应封装，不出现 SQL
//	service    —— 业务规则（字段校验、事务编排、令牌吊销），不依赖 gin
//	repository —— 全部 SQL，返回领域行对象
//	dto        —— 请求 DTO，字段名即前端契约
//	model      —— 响应视图对象与树组装
//
// 本包只**新增**文件：controllers/system_admin.go、routes/routes.go 等既有实现
// 一律不改动，接入方式见 routes.go 的 RegisterRoutes（「路径」在领域内，
// 「谁能访问」由 routes 层通过 mws 决定）。
//
// 响应契约（前端 md2card 硬依赖）：
//   - 业务失败：HTTP 200 + body.code != 200 + msg（httpx.Fail）
//   - 列表：顶层 rows + total（httpx.Page）
//   - 单对象 / 树 / 数组：一律放在 data，单对象接口绝不出现顶层 rows
package system

import (
	"sort"

	"FishDreamGo/internal/models"
)

// deptRootParent 一级部门的 parentId 取值。
const deptRootParent = 0

// DeptListItem 部门列表行。
type DeptListItem struct {
	models.Dept
	// ID 是 DeptID 的别名：前端 Dept 类型同时声明了 deptId 与 id，
	// 表格 rowKey、编辑、删除以及「上级部门」下拉都读 id。
	// 旧接口（controllers/system_admin.go）只返回 deptId，上述位置取到 undefined，
	// 这里在保留 deptId 的前提下补上 id，字段只增不减。
	ID int64 `json:"id"`
}

// DeptNode 部门树节点。
//
// children 恒存在：叶子节点输出 []，而不是缺键或 null——
// 前端 buildDeptOptions 会直接对 children 递归。
type DeptNode struct {
	models.Dept
	// ID 同 DeptListItem.ID（前端树节点的 value 读 id）。
	ID       int64       `json:"id"`
	Children []*DeptNode `json:"children"`
}

// MenuNode 菜单树节点（GET /system/role/menus/:roleId 的 data.menus）。
type MenuNode struct {
	models.Menu
	Children []*MenuNode `json:"children"`
}

// RoleInfo 用户所属角色。
//
// ⚠️ 前端按「单个对象」读取 roles.roleName / roles.roleKey
// （见 md2card/src/pages/System/User/index.tsx），因此这里不是数组；
// 用户没有任何角色时返回零值对象，而不是空数组或 roles[0]（后者会 panic）。
type RoleInfo struct {
	RoleID   int64  `json:"roleId"`
	RoleName string `json:"roleName"`
	RoleKey  string `json:"roleKey"`
}

// UserListItem 系统用户列表行。
//
// 形状 = sys_users 字段（models.User，其中 Password 带 json:"-" 绝不外泄）
// + sys_users_info 的 name/avatar/gender/birthday/signature
// + roles（单个角色对象）+ roleId（历史兼容字段，旧接口同样返回）。
type UserListItem struct {
	models.User
	Nickname  string   `json:"nickname"`
	Avatar    string   `json:"avatar"`
	Gender    int8     `json:"gender"`
	Birthday  string   `json:"birthday"`
	Signature string   `json:"signature"`
	Roles     RoleInfo `json:"roles"`
	RoleID    int64    `json:"roleId"`
}

// RoleMenuTree GET /system/role/menus/:roleId 的 data。
//
// 前端读取 data.menus（菜单树）与 data.checkedKeys（已选中菜单 ID），
// 字段名不可更改；checkedKeys 恒为数组（无权限时为 []）。
type RoleMenuTree struct {
	Menus       []*MenuNode `json:"menus"`
	CheckedKeys []int64     `json:"checkedKeys"`
}

// newUserListItems 把「用户 + 扩展信息 + 角色」组装为列表行（纯函数，便于单测）。
//
// 组装所需的三份数据全部由 service 批量查询后传入（每页 3 条 SQL），
// 这里只做内存分组，避免旧实现 1+3N 次查询的问题。
func newUserListItems(users []models.User, infos []models.UserExtInfo, rolesByUser map[int64][]RoleInfo) []UserListItem {
	infoByUser := make(map[int64]models.UserExtInfo, len(infos))
	for _, info := range infos {
		infoByUser[info.UserID] = info
	}

	items := make([]UserListItem, 0, len(users))
	for _, user := range users {
		info := infoByUser[user.ID]
		item := UserListItem{
			User:      user,
			Nickname:  info.Nickname,
			Avatar:    info.Avatar,
			Gender:    info.Gender,
			Birthday:  info.Birthday,
			Signature: info.Signature,
		}
		// 一个用户可能关联多个角色（sys_user_role 无唯一约束限制），
		// 但前端只认第一个（查询按 role_id 升序，结果稳定）。
		if roles := rolesByUser[user.ID]; len(roles) > 0 {
			item.Roles = roles[0]
			item.RoleID = roles[0].RoleID
		}
		items = append(items, item)
	}
	return items
}

// groupRolesByUser 把批量查询到的角色行按用户分组（查询已按 user_id, role_id 升序）。
func groupRolesByUser(rows []UserRoleRow) map[int64][]RoleInfo {
	grouped := make(map[int64][]RoleInfo, len(rows))
	for _, row := range rows {
		grouped[row.UserID] = append(grouped[row.UserID], RoleInfo{
			RoleID:   row.RoleID,
			RoleName: row.RoleName,
			RoleKey:  row.RoleKey,
		})
	}
	return grouped
}

// buildDeptTree 组装部门树：每个节点恰好出现一次，各层按 (orderNum, deptId) 稳定排序。
//
// 与旧实现的两处差异（都是为了不产生坏数据 / 不挂死）：
//  1. parentId 指向不存在（或已删除）的部门时，该节点提升为根节点，
//     而不是像旧实现那样被静默丢弃；
//  2. 父子链成环时剪断一条回边（环入口提升为根节点），否则 JSON 序列化
//     会沿循环引用无限递归（栈溢出 / 请求挂死）。
func buildDeptTree(depts []models.Dept) []*DeptNode {
	nodes := make(map[int64]*DeptNode, len(depts))
	parentOf := make(map[int64]int64, len(depts))
	ids := make([]int64, 0, len(depts))

	for i := range depts {
		id := depts[i].DeptID
		nodes[id] = &DeptNode{Dept: depts[i], ID: id, Children: make([]*DeptNode, 0)}
		ids = append(ids, id)
	}
	for i := range depts {
		id, parent := depts[i].DeptID, depts[i].ParentID
		// 只登记「父节点真实存在且不是自己」的父子关系，
		// 其余（0 / 已删除 / 不存在 / 自引用）都按根节点处理。
		if parent == id {
			continue
		}
		if _, ok := nodes[parent]; ok {
			parentOf[id] = parent
		}
	}

	roots := resolveTreeRoots(ids, parentOf)
	tree := make([]*DeptNode, 0, len(parentOf)/2+1)
	for _, id := range ids {
		node := nodes[id]
		parent, hasParent := parentOf[id]
		if roots[id] || !hasParent {
			tree = append(tree, node)
			continue
		}
		if p := nodes[parent]; p != nil {
			p.Children = append(p.Children, node)
			continue
		}
		tree = append(tree, node) // 兜底：父节点缺失时仍不丢数据
	}

	sortDeptNodes(tree)
	for _, id := range ids {
		sortDeptNodes(nodes[id].Children)
	}
	return tree
}

// buildMenuTree 组装菜单树（角色菜单权限接口），排序规则与部门树一致。
func buildMenuTree(menus []models.Menu) []*MenuNode {
	nodes := make(map[int64]*MenuNode, len(menus))
	parentOf := make(map[int64]int64, len(menus))
	ids := make([]int64, 0, len(menus))

	for i := range menus {
		id := menus[i].Id
		nodes[id] = &MenuNode{Menu: menus[i], Children: make([]*MenuNode, 0)}
		ids = append(ids, id)
	}
	for i := range menus {
		id, parent := menus[i].Id, menus[i].ParentID
		if parent == id || parent == deptRootParent {
			continue
		}
		if _, ok := nodes[parent]; ok {
			parentOf[id] = parent
		}
	}

	roots := resolveTreeRoots(ids, parentOf)
	tree := make([]*MenuNode, 0, len(parentOf)/2+1)
	for _, id := range ids {
		node := nodes[id]
		parent, hasParent := parentOf[id]
		if roots[id] || !hasParent {
			tree = append(tree, node)
			continue
		}
		if p := nodes[parent]; p != nil {
			p.Children = append(p.Children, node)
			continue
		}
		tree = append(tree, node)
	}

	sortMenuNodes(tree)
	for _, id := range ids {
		sortMenuNodes(nodes[id].Children)
	}
	return tree
}

// resolveTreeRoots 判断每个节点应当挂在根层级还是父节点下。
//
// parentOf 只登记「父节点存在且不是自己」的关系，因此不在表中的 ID 天然是根节点。
// 返回 true 表示该节点作为根节点（含环入口，用于剪断回边）。
func resolveTreeRoots(ids []int64, parentOf map[int64]int64) map[int64]bool {
	const (
		stateUnvisited int8 = iota
		stateVisiting
		stateDone
	)
	isRoot := make(map[int64]bool, len(ids))
	state := make(map[int64]int8, len(ids))

	for _, id := range ids {
		if state[id] == stateDone {
			continue
		}
		path := make([]int64, 0, 8)
		for cur := id; state[cur] == stateUnvisited; {
			state[cur] = stateVisiting
			path = append(path, cur)

			parent, ok := parentOf[cur]
			if !ok {
				isRoot[cur] = true
				state[cur] = stateDone
				break
			}
			if state[parent] == stateVisiting {
				// 成环：把环入口提升为根节点（剪断回边），保证输出无环。
				// 注意 state[parent] == stateVisiting 只可能出现在本轮 path 内。
				isRoot[parent] = true
				state[parent] = stateDone
				break
			}
			if state[parent] == stateDone {
				break
			}
			cur = parent
		}
		for _, n := range path {
			if state[n] != stateDone {
				state[n] = stateDone
			}
		}
	}
	return isRoot
}

// sortDeptNodes 按 (orderNum, deptId) 稳定排序。
func sortDeptNodes(nodes []*DeptNode) {
	sort.SliceStable(nodes, func(i, j int) bool {
		if nodes[i].OrderNum != nodes[j].OrderNum {
			return nodes[i].OrderNum < nodes[j].OrderNum
		}
		return nodes[i].DeptID < nodes[j].DeptID
	})
}

// sortMenuNodes 按 (orderNum, id) 稳定排序。
func sortMenuNodes(nodes []*MenuNode) {
	sort.SliceStable(nodes, func(i, j int) bool {
		if nodes[i].OrderNum != nodes[j].OrderNum {
			return nodes[i].OrderNum < nodes[j].OrderNum
		}
		return nodes[i].Id < nodes[j].Id
	})
}
