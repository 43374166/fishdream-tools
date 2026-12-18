package system

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"sort"
	"strings"
	"time"

	"golang.org/x/crypto/bcrypt"
	"gorm.io/gorm"

	// 领域包与平台包同名：显式取别名，避免阅读歧义。
	"FishDreamGo/internal/models"
	auth "FishDreamGo/internal/platform/auth"
)

// 领域错误：由 handler 映射为业务码，service 不感知 HTTP。
var (
	// ErrNotFound 目标记录不存在（或已被删除）
	ErrNotFound = errors.New("记录不存在")
	// ErrInvalidInput 参数不合法（handler 剥离前缀后原样展示给用户）
	ErrInvalidInput = errors.New("参数不合法")
	// ErrConflict 业务冲突：存在子部门 / 角色仍被占用 / 用户名重复等
	ErrConflict = errors.New("操作被拒绝")
	// ErrSelfOperation 不允许对自己执行的管理操作（防自我提权 / 自锁）
	ErrSelfOperation = errors.New("不能操作当前登录账号")
	// ErrInternal 服务端内部错误（数据库），详情只进日志
	ErrInternal = errors.New("系统管理操作失败")
)

const (
	// minPasswordLen 管理员设置/重置密码的最小长度。
	// 与 internal/user 的自助改密口径一致：过短的密码等于没有密码。
	minPasswordLen = 8
	// maxPasswordBytes bcrypt 只使用口令的前 72 字节，更长的部分无效。
	maxPasswordBytes = 72
	// userStatusEnabled sys_users.status 的启用值（auth 中间件按 status==1 放行）。
	userStatusEnabled int8 = 1
	// defaultDataScope 角色的默认数据范围（全部数据），与旧实现一致。
	defaultDataScope = "1"
	// statusNormal 通用状态列的「正常」取值（sys_dept / sys_role）。
	statusNormal = "0"
)

// badRequest 包装为「参数不合法」类错误；handler 会剥离前缀后原样返回给前端。
func badRequest(format string, args ...any) error {
	return fmt.Errorf("%w: %s", ErrInvalidInput, fmt.Sprintf(format, args...))
}

// conflict 包装为业务冲突类错误。
func conflict(format string, args ...any) error {
	return fmt.Errorf("%w: %s", ErrConflict, fmt.Sprintf(format, args...))
}

// selfOperation 包装为「不允许操作自己」类错误。
func selfOperation(format string, args ...any) error {
	return fmt.Errorf("%w: %s", ErrSelfOperation, fmt.Sprintf(format, args...))
}

// internal 包装服务端内部错误：底层详情只进日志，对外给出安全文案。
func internal(msg string, err error) error {
	slog.Error("系统管理领域内部错误", "msg", msg, "err", err)
	return fmt.Errorf("%w: %s", ErrInternal, msg)
}

// Service 系统管理业务编排：部门 / 角色 / 系统用户。
//
// 事务内的多表写入（角色+菜单、用户+扩展信息+角色）一律通过仓储的 Tx 完成；
// 影响他人权限的变更会吊销目标用户令牌并清理权限缓存，使新权限立即生效。
type Service struct {
	repo       *Repository
	permStore  *auth.Store
	tokenMgr   *auth.Manager
	bcryptCost int
}

// NewService 创建系统管理服务。
func NewService(repo *Repository, permStore *auth.Store, tokenMgr *auth.Manager, bcryptCost int) *Service {
	// 配置越界时回落默认代价因子（与 internal/user 的兜底一致）
	if bcryptCost < bcrypt.MinCost || bcryptCost > bcrypt.MaxCost {
		bcryptCost = bcrypt.DefaultCost
	}
	return &Service{repo: repo, permStore: permStore, tokenMgr: tokenMgr, bcryptCost: bcryptCost}
}

// NewServiceFromDeps 按依赖装配系统管理服务（路由注册入口）。
func NewServiceFromDeps(deps Deps) *Service {
	return NewService(NewRepository(deps.DB), deps.PermStore, deps.TokenMgr, deps.BcryptCost)
}

// ==================== 部门 ====================

// ListDepts 部门分页列表（顶层 rows + total）。
func (s *Service) ListDepts(ctx context.Context, q DeptListQuery) ([]DeptListItem, int64, error) {
	rows, total, err := s.repo.ListDepts(ctx, DeptListFilter{
		Keyword:   q.Keyword,
		DeptName:  q.DeptName,
		DeptCode:  q.DeptCode,
		OrderBy:   q.OrderBy,
		SortOrder: q.SortOrder,
		Offset:    offsetOf(q.PageNum, q.PageSize),
		Limit:     q.PageSize,
	})
	if err != nil {
		return nil, 0, internal("查询部门列表失败", err)
	}
	return rows, total, nil
}

// DeptTree 部门树（返回数组，放在 data）。
func (s *Service) DeptTree(ctx context.Context) ([]*DeptNode, error) {
	depts, err := s.repo.AllDepts(ctx)
	if err != nil {
		return nil, internal("查询部门失败", err)
	}
	return buildDeptTree(depts), nil
}

// AddDept 新增部门。
func (s *Service) AddDept(ctx context.Context, req DeptSaveRequest, op Operator) (*models.Dept, error) {
	name := strings.TrimSpace(stringValue(req.DeptName))
	if name == "" {
		return nil, badRequest("部门名称不能为空")
	}
	status := strings.TrimSpace(stringValue(req.Status))
	if status == "" {
		status = statusNormal
	}
	if err := validateStatus("部门状态", status); err != nil {
		return nil, err
	}
	parentID := int64(0)
	if req.ParentID != nil {
		parentID = *req.ParentID
	}
	if err := validateLengths(
		lengthField{"部门名称", name, 100},
		lengthField{"部门编码", strings.TrimSpace(stringValue(req.DeptCode)), 50},
		lengthField{"负责人", strings.TrimSpace(stringValue(req.Leader)), 50},
		lengthField{"联系电话", strings.TrimSpace(stringValue(req.Phone)), 20},
		lengthField{"邮箱", strings.TrimSpace(stringValue(req.Email)), 50},
		lengthField{"备注", stringValue(req.Remark), 500},
	); err != nil {
		return nil, err
	}
	if parentID != 0 {
		if _, err := s.repo.FindDept(ctx, parentID); err != nil {
			if isNoRows(err) {
				return nil, badRequest("上级部门不存在")
			}
			return nil, internal("查询上级部门失败", err)
		}
	}

	now := nowText()
	dept := &models.Dept{
		ParentID:   parentID,
		DeptName:   name,
		DeptCode:   strings.TrimSpace(stringValue(req.DeptCode)),
		OrderNum:   intValue(req.OrderNum),
		Leader:     strings.TrimSpace(stringValue(req.Leader)),
		Phone:      strings.TrimSpace(stringValue(req.Phone)),
		Email:      strings.TrimSpace(stringValue(req.Email)),
		Status:     status,
		DelFlag:    flagExists,
		CreateBy:   op.Username,
		CreateTime: now,
		UpdateBy:   op.Username,
		UpdateTime: now,
		Remark:     stringValue(req.Remark),
	}
	if err := s.repo.CreateDept(ctx, dept); err != nil {
		return nil, internal("创建部门失败", err)
	}
	return dept, nil
}

// EditDept 编辑部门：按主键更新，只写入请求中出现的字段。
func (s *Service) EditDept(ctx context.Context, req DeptSaveRequest, op Operator) error {
	deptID := req.TargetID()
	if deptID <= 0 {
		return badRequest("缺少部门ID")
	}
	name := strings.TrimSpace(stringValue(req.DeptName))
	if name == "" {
		return badRequest("部门名称不能为空")
	}
	if err := validateLengths(
		lengthField{"部门名称", name, 100},
		lengthField{"部门编码", strings.TrimSpace(stringValue(req.DeptCode)), 50},
		lengthField{"负责人", strings.TrimSpace(stringValue(req.Leader)), 50},
		lengthField{"联系电话", strings.TrimSpace(stringValue(req.Phone)), 20},
		lengthField{"邮箱", strings.TrimSpace(stringValue(req.Email)), 50},
		lengthField{"备注", stringValue(req.Remark), 500},
	); err != nil {
		return err
	}
	if req.Status != nil {
		if err := validateStatus("部门状态", strings.TrimSpace(*req.Status)); err != nil {
			return err
		}
	}
	if _, err := s.repo.FindDept(ctx, deptID); err != nil {
		if isNoRows(err) {
			return ErrNotFound
		}
		return internal("查询部门失败", err)
	}
	// 层级合法性：上级部门必须存在，且不能是自己或自己的下级（否则树里会出现环）
	if req.ParentID != nil {
		if err := s.assertDeptParent(ctx, deptID, *req.ParentID); err != nil {
			return err
		}
	}

	fields := req.Updates()
	fields["update_by"] = op.Username
	fields["update_time"] = nowText()
	if _, err := s.repo.UpdateDept(ctx, deptID, fields); err != nil {
		return internal("编辑部门失败", err)
	}
	return nil
}

// DeleteDept 删除部门：存在子部门时拒绝；逻辑删除（del_flag='1'）。
func (s *Service) DeleteDept(ctx context.Context, deptID int64, op Operator) error {
	if deptID <= 0 {
		return badRequest("无效的部门ID")
	}
	if _, err := s.repo.FindDept(ctx, deptID); err != nil {
		if isNoRows(err) {
			return ErrNotFound
		}
		return internal("查询部门失败", err)
	}
	children, err := s.repo.CountChildDepts(ctx, deptID)
	if err != nil {
		return internal("检查子部门失败", err)
	}
	if children > 0 {
		return conflict("该部门下存在子部门，无法删除")
	}

	rows, err := s.repo.UpdateDept(ctx, deptID, map[string]any{
		"del_flag":    flagDeleted,
		"update_by":   op.Username,
		"update_time": nowText(),
	})
	if err != nil {
		return internal("删除部门失败", err)
	}
	if rows == 0 {
		// WHERE 带 del_flag='0'：0 行说明已被并发删除
		return ErrNotFound
	}
	return nil
}

// assertDeptParent 校验上级部门：存在、不是自己、不是自己的下级。
func (s *Service) assertDeptParent(ctx context.Context, deptID, parentID int64) error {
	if parentID == 0 {
		return nil
	}
	if parentID == deptID {
		return badRequest("上级部门不能是自己")
	}
	depts, err := s.repo.AllDepts(ctx)
	if err != nil {
		return internal("查询部门失败", err)
	}
	byID := make(map[int64]models.Dept, len(depts))
	for _, dept := range depts {
		byID[dept.DeptID] = dept
	}
	if _, ok := byID[parentID]; !ok {
		return badRequest("上级部门不存在")
	}
	// 从上级部门往上溯源：命中当前部门说明会形成环
	seen := make(map[int64]struct{}, 8)
	for cur := parentID; cur != 0; {
		if cur == deptID {
			return badRequest("上级部门不能是自己的下级部门")
		}
		if _, ok := seen[cur]; ok {
			break // 存量脏数据本身已有环，停止上溯
		}
		seen[cur] = struct{}{}
		dept, ok := byID[cur]
		if !ok {
			break
		}
		cur = dept.ParentID
	}
	return nil
}

// ==================== 角色 ====================

// ListRoles 角色分页列表（顶层 rows + total）。
func (s *Service) ListRoles(ctx context.Context, q RoleListQuery) ([]models.Role, int64, error) {
	rows, total, err := s.repo.ListRoles(ctx, RoleListFilter{
		Keyword:   q.Keyword,
		RoleName:  q.RoleName,
		RoleKey:   q.RoleKey,
		OrderBy:   q.OrderBy,
		SortOrder: q.SortOrder,
		Offset:    offsetOf(q.PageNum, q.PageSize),
		Limit:     q.PageSize,
	})
	if err != nil {
		return nil, 0, internal("查询角色列表失败", err)
	}
	return rows, total, nil
}

// AllRoles 全部可用角色（返回数组，放在 data）。
func (s *Service) AllRoles(ctx context.Context) ([]models.Role, error) {
	roles, err := s.repo.AllRoles(ctx)
	if err != nil {
		return nil, internal("查询角色列表失败", err)
	}
	return roles, nil
}

// AddRole 新增角色：角色与菜单权限在同一事务内写入，菜单用批量插入。
func (s *Service) AddRole(ctx context.Context, req RoleSaveRequest, op Operator) (*models.Role, error) {
	name := strings.TrimSpace(stringValue(req.RoleName))
	if name == "" {
		return nil, badRequest("角色名称不能为空")
	}
	roleKey := strings.TrimSpace(stringValue(req.RoleKey))
	if roleKey == "" {
		return nil, badRequest("角色权限字符串不能为空")
	}
	status := strings.TrimSpace(stringValue(req.Status))
	if status == "" {
		status = statusNormal
	}
	if err := validateStatus("角色状态", status); err != nil {
		return nil, err
	}
	dataScope := strings.TrimSpace(stringValue(req.DataScope))
	if dataScope == "" {
		dataScope = defaultDataScope
	}
	if err := validateLengths(
		lengthField{"角色名称", name, 100},
		lengthField{"角色权限字符串", roleKey, 100},
		lengthField{"备注", stringValue(req.Remark), 500},
	); err != nil {
		return nil, err
	}
	if _, err := s.repo.FindRoleByKey(ctx, roleKey, 0); err == nil {
		return nil, conflict("角色权限字符串已存在")
	} else if !isNoRows(err) {
		return nil, internal("查询角色失败", err)
	}

	// 菜单闭包在内存中一次算好（取全量菜单一次），避免逐节点递归查询
	menus, err := s.repo.AllMenus(ctx)
	if err != nil {
		return nil, internal("查询菜单失败", err)
	}
	menuIDs := menuClosure(req.MenuIDs, menus)

	now := nowText()
	role := &models.Role{
		RoleName:   name,
		RoleKey:    roleKey,
		RoleSort:   intValue(req.RoleSort),
		DataScope:  dataScope,
		Status:     status,
		DelFlag:    flagExists,
		CreateBy:   op.Username,
		UpdateBy:   op.Username,
		CreateTime: now,
		UpdateTime: now,
		Remark:     stringValue(req.Remark),
	}
	err = s.repo.Tx(ctx, func(tx *Repository) error {
		if err := tx.CreateRole(ctx, role); err != nil {
			return err
		}
		return tx.InsertRoleMenus(ctx, role.RoleID, menuIDs)
	})
	if err != nil {
		return nil, internal("创建角色失败", err)
	}
	s.invalidateAllPerms()
	return role, nil
}

// EditRole 编辑角色：更新角色 + 整体替换菜单权限（同一事务）。
func (s *Service) EditRole(ctx context.Context, req RoleSaveRequest, op Operator) error {
	roleID := req.TargetID()
	if roleID <= 0 {
		return badRequest("缺少角色ID")
	}
	name := strings.TrimSpace(stringValue(req.RoleName))
	if name == "" {
		return badRequest("角色名称不能为空")
	}
	roleKey := strings.TrimSpace(stringValue(req.RoleKey))
	if roleKey == "" {
		return badRequest("角色权限字符串不能为空")
	}
	if req.Status != nil {
		if err := validateStatus("角色状态", strings.TrimSpace(*req.Status)); err != nil {
			return err
		}
	}
	if err := validateLengths(
		lengthField{"角色名称", name, 100},
		lengthField{"角色权限字符串", roleKey, 100},
		lengthField{"备注", stringValue(req.Remark), 500},
	); err != nil {
		return err
	}
	if _, err := s.repo.FindRole(ctx, roleID); err != nil {
		if isNoRows(err) {
			return ErrNotFound
		}
		return internal("查询角色失败", err)
	}
	if _, err := s.repo.FindRoleByKey(ctx, roleKey, roleID); err == nil {
		return conflict("角色权限字符串已存在")
	} else if !isNoRows(err) {
		return internal("查询角色失败", err)
	}

	menus, err := s.repo.AllMenus(ctx)
	if err != nil {
		return internal("查询菜单失败", err)
	}
	menuIDs := menuClosure(req.MenuIDs, menus)

	fields := req.Updates()
	fields["update_by"] = op.Username
	fields["update_time"] = nowText()
	err = s.repo.Tx(ctx, func(tx *Repository) error {
		if _, err := tx.UpdateRole(ctx, roleID, fields); err != nil {
			return err
		}
		if _, err := tx.DeleteRoleMenus(ctx, roleID); err != nil {
			return err
		}
		return tx.InsertRoleMenus(ctx, roleID, menuIDs)
	})
	if err != nil {
		return internal("编辑角色失败", err)
	}
	s.invalidateAllPerms()
	return nil
}

// DeleteRole 删除角色：仍被用户占用时拒绝；逻辑删除并清理菜单关联。
func (s *Service) DeleteRole(ctx context.Context, roleID int64, op Operator) error {
	if roleID <= 0 {
		return badRequest("无效的角色ID")
	}
	if _, err := s.repo.FindRole(ctx, roleID); err != nil {
		if isNoRows(err) {
			return ErrNotFound
		}
		return internal("查询角色失败", err)
	}
	users, err := s.repo.CountRoleUsers(ctx, roleID)
	if err != nil {
		return internal("检查角色使用情况失败", err)
	}
	if users > 0 {
		return conflict("该角色已被用户使用，无法删除")
	}

	err = s.repo.Tx(ctx, func(tx *Repository) error {
		rows, err := tx.UpdateRole(ctx, roleID, map[string]any{
			"del_flag":    flagDeleted,
			"update_by":   op.Username,
			"update_time": nowText(),
		})
		if err != nil {
			return err
		}
		if rows == 0 {
			// WHERE 带 del_flag='0'：0 行说明已被并发删除
			return ErrNotFound
		}
		_, err = tx.DeleteRoleMenus(ctx, roleID)
		return err
	})
	switch {
	case err == nil:
	case errors.Is(err, ErrNotFound):
		return ErrNotFound
	default:
		return internal("删除角色失败", err)
	}
	s.invalidateAllPerms()
	return nil
}

// RoleMenus 角色菜单权限：完整菜单树 + 已选中菜单 ID（data.menus / data.checkedKeys）。
func (s *Service) RoleMenus(ctx context.Context, roleID int64) (*RoleMenuTree, error) {
	if roleID <= 0 {
		return nil, badRequest("无效的角色ID")
	}
	if _, err := s.repo.FindRole(ctx, roleID); err != nil {
		if isNoRows(err) {
			return nil, ErrNotFound
		}
		return nil, internal("查询角色失败", err)
	}
	checkedKeys, err := s.repo.MenusOfRole(ctx, roleID)
	if err != nil {
		return nil, internal("查询角色菜单权限失败", err)
	}
	menus, err := s.repo.AllMenus(ctx)
	if err != nil {
		return nil, internal("查询菜单失败", err)
	}
	if checkedKeys == nil {
		checkedKeys = []int64{}
	}
	return &RoleMenuTree{Menus: buildMenuTree(menus), CheckedKeys: checkedKeys}, nil
}

// ==================== 系统用户 ====================

// ListUsers 系统用户分页列表：一页固定 3 条 SQL（用户 + 扩展信息 + 角色）。
func (s *Service) ListUsers(ctx context.Context, q UserListQuery) ([]UserListItem, int64, error) {
	users, total, err := s.repo.ListUsers(ctx, UserListFilter{
		Keyword:   q.Keyword,
		Username:  q.Username,
		Nickname:  q.Nickname,
		Email:     q.Email,
		Phone:     q.Phone,
		Status:    q.Status,
		OrderBy:   q.OrderBy,
		SortOrder: q.SortOrder,
		Offset:    offsetOf(q.PageNum, q.PageSize),
		Limit:     q.PageSize,
	})
	if err != nil {
		return nil, 0, internal("查询用户列表失败", err)
	}

	ids := make([]int64, 0, len(users))
	for _, user := range users {
		ids = append(ids, user.ID)
	}

	// 扩展信息 / 角色查询失败不阻断列表（与旧实现一致：只是缺昵称与角色）
	infos, err := s.repo.ExtByUsers(ctx, ids)
	if err != nil {
		slog.Warn("查询用户扩展信息失败，按无扩展信息返回", "err", err)
		infos = nil
	}
	roleRows, err := s.repo.RolesByUsers(ctx, ids)
	if err != nil {
		slog.Warn("查询用户角色失败，按无角色返回", "err", err)
		roleRows = nil
	}

	return newUserListItems(users, infos, groupRolesByUser(roleRows)), total, nil
}

// AddUser 新增系统用户：用户名唯一、口令哈希落库、扩展信息建档，全程一个事务。
func (s *Service) AddUser(ctx context.Context, req UserAddRequest, op Operator) error {
	username := strings.TrimSpace(req.Username)
	if username == "" {
		return badRequest("用户名不能为空")
	}
	if req.Password == "" {
		return badRequest("密码不能为空")
	}
	if err := validatePassword("密码", req.Password); err != nil {
		return err
	}
	birthday, err := normalizeBirthday(req.Birthday)
	if err != nil {
		return err
	}
	if err := validateLengths(
		lengthField{"用户名", username, 50},
		lengthField{"邮箱", strings.TrimSpace(req.Email), 100},
		lengthField{"手机号", strings.TrimSpace(req.Phone), 20},
		lengthField{"昵称", strings.TrimSpace(req.Nickname), 50},
		lengthField{"头像地址", strings.TrimSpace(req.Avatar), 255},
		lengthField{"个性签名", req.Signature, 255},
	); err != nil {
		return err
	}
	// 用户名唯一：先查一次给出可读文案，真正的唯一性由 uk_username 兜底
	if _, err := s.repo.FindUserByUsername(ctx, username); err == nil {
		return conflict("用户名已存在")
	} else if !isNoRows(err) {
		return internal("查询用户失败", err)
	}
	if req.RoleID > 0 {
		if err := s.assertRolesExist(ctx, []int64{req.RoleID}); err != nil {
			return err
		}
	}

	hash, err := s.hashPassword(req.Password)
	if err != nil {
		return err
	}
	user := &models.User{
		Username: username,
		Password: hash,
		Email:    strings.TrimSpace(req.Email),
		Phone:    strings.TrimSpace(req.Phone),
		Status:   userStatusEnabled, // 与旧实现一致：新建用户默认启用
	}
	gender := int8(0)
	if req.Gender != nil {
		gender = req.Gender.Int8()
	}
	extFields := map[string]any{
		"nickname":  strings.TrimSpace(req.Nickname),
		"avatar":    strings.TrimSpace(req.Avatar),
		"gender":    gender,
		"birthday":  birthday,
		"signature": req.Signature,
	}

	err = s.repo.Tx(ctx, func(tx *Repository) error {
		if err := tx.CreateUser(ctx, user); err != nil {
			if isDuplicateErr(err) {
				return conflict("用户名已存在")
			}
			return err
		}
		// 扩展信息行必须存在（个人中心 / 列表都依赖它）
		if err := tx.UpsertExt(ctx, user.ID, extFields); err != nil {
			return err
		}
		if req.RoleID > 0 {
			return tx.ReplaceUserRoles(ctx, user.ID, []int64{req.RoleID})
		}
		return nil
	})
	if err != nil {
		return wrapWriteErr(err, "创建用户失败")
	}
	slog.Info("管理员新增了系统用户", "operator_id", op.UserID, "target_user_id", user.ID, "username", username)
	return nil
}

// EditUser 编辑系统用户：只更新请求中出现的字段（DTO 全部为指针）。
func (s *Service) EditUser(ctx context.Context, req UserEditRequest, op Operator) error {
	userID := req.TargetID()
	if userID <= 0 {
		return badRequest("缺少用户ID")
	}
	account := req.AccountUpdates()
	extFields, err := req.ExtUpdates()
	if err != nil {
		return err
	}
	if username, ok := account["username"].(string); ok {
		if username == "" {
			return badRequest("用户名不能为空")
		}
		if err := validateLengths(lengthField{"用户名", username, 50}); err != nil {
			return err
		}
		// 用户名已被「其它账号」占用才算冲突（不能把自己的用户名判成重复）
		if existing, err := s.repo.FindUserByUsername(ctx, username); err == nil {
			if existing.ID != userID {
				return conflict("用户名已存在")
			}
		} else if !isNoRows(err) {
			return internal("查询用户失败", err)
		}
	}
	if err := validateLengths(
		lengthField{"邮箱", anyString(account["email"]), 100},
		lengthField{"手机号", anyString(account["phone"]), 20},
		lengthField{"昵称", anyString(extFields["nickname"]), 50},
		lengthField{"头像地址", anyString(extFields["avatar"]), 255},
		lengthField{"个性签名", anyString(extFields["signature"]), 255},
	); err != nil {
		return err
	}
	if req.Password != nil && *req.Password != "" {
		if err := validatePassword("新密码", *req.Password); err != nil {
			return err
		}
		hash, err := s.hashPassword(*req.Password)
		if err != nil {
			return err
		}
		account["password"] = hash
	}
	if req.Status != nil && req.Status.Int8() != 0 && req.Status.Int8() != userStatusEnabled {
		return badRequest("用户状态取值非法（1 启用 / 0 禁用）")
	}

	if _, err := s.repo.FindUser(ctx, userID); err != nil {
		if isNoRows(err) {
			return ErrNotFound
		}
		return internal("查询用户失败", err)
	}

	// 角色变更：与「分配角色」同样的自我提权防护
	roleID := req.RoleIDValue()
	if roleID > 0 && userID == op.UserID {
		return selfOperation("不能修改自己的角色，请由其他管理员操作")
	}
	if roleID > 0 {
		if err := s.assertRolesExist(ctx, []int64{roleID}); err != nil {
			return err
		}
	}

	err = s.repo.Tx(ctx, func(tx *Repository) error {
		if len(account) > 0 {
			if _, err := tx.UpdateUser(ctx, userID, account); err != nil {
				return err
			}
		}
		if len(extFields) > 0 {
			if err := tx.UpsertExt(ctx, userID, extFields); err != nil {
				return err
			}
		}
		if roleID > 0 {
			return tx.ReplaceUserRoles(ctx, userID, []int64{roleID})
		}
		return nil
	})
	if err != nil {
		return wrapWriteErr(err, "编辑用户失败")
	}

	// 改密 / 改角色 / 改状态都会影响既有令牌与权限快照，此时才失效；
	// 只改邮箱昵称之类的字段不必把用户踢下线。
	passwordChanged := req.Password != nil && *req.Password != ""
	if passwordChanged || roleID > 0 || req.Status != nil {
		s.revokeUser(userID)
	}
	slog.Info("管理员编辑了系统用户",
		"operator_id", op.UserID, "target_user_id", userID,
		"password_changed", passwordChanged,
		"role_changed", roleID > 0)
	return nil
}

// DeleteUser 删除系统用户：清理角色关联与扩展信息，并吊销其令牌。
func (s *Service) DeleteUser(ctx context.Context, userID int64, op Operator) error {
	if userID <= 0 {
		return badRequest("无效的用户ID")
	}
	if userID == op.UserID {
		return selfOperation("不能删除当前登录的账号")
	}
	if _, err := s.repo.FindUser(ctx, userID); err != nil {
		if isNoRows(err) {
			return ErrNotFound
		}
		return internal("查询用户失败", err)
	}

	err := s.repo.Tx(ctx, func(tx *Repository) error {
		if _, err := tx.DeleteUserRoles(ctx, userID); err != nil {
			return err
		}
		if _, err := tx.DeleteUserExt(ctx, userID); err != nil {
			return err
		}
		rows, err := tx.DeleteUser(ctx, userID)
		if err != nil {
			return err
		}
		if rows == 0 {
			return ErrNotFound
		}
		return nil
	})
	switch {
	case err == nil:
	case errors.Is(err, ErrNotFound):
		return ErrNotFound
	default:
		return internal("删除用户失败", err)
	}

	// 账号已不存在：旧令牌立即失效，权限缓存一并清理
	s.revokeUser(userID)
	slog.Info("管理员删除了系统用户", "operator_id", op.UserID, "target_user_id", userID)
	return nil
}

// ChangePassword 管理员重置他人密码。
//
// 安全约束（对应审计发现）：
//   - 不允许通过本接口修改自己的密码（应走 /api/user/change-password 校验旧密码）；
//   - 密码最短 8 位、最长 72 字节（bcrypt 上限）；
//   - 使用配置的 bcrypt 代价因子；
//   - 重置成功后吊销目标用户令牌并清理权限缓存。
func (s *Service) ChangePassword(ctx context.Context, req UserPasswordRequest, op Operator) error {
	userID := req.TargetID()
	if userID <= 0 {
		return badRequest("参数错误")
	}
	if strings.TrimSpace(req.NewPassword) == "" {
		return badRequest("新密码不能为空")
	}
	if err := validatePassword("新密码", req.NewPassword); err != nil {
		return err
	}
	if userID == op.UserID {
		return selfOperation("请通过「个人中心」修改自己的密码（需校验旧密码）")
	}
	if _, err := s.repo.FindUser(ctx, userID); err != nil {
		if isNoRows(err) {
			return ErrNotFound
		}
		return internal("查询用户失败", err)
	}

	hash, err := s.hashPassword(req.NewPassword)
	if err != nil {
		return err
	}
	rows, err := s.repo.UpdateUser(ctx, userID, map[string]any{"password": hash})
	if err != nil {
		return internal("密码修改失败", err)
	}
	if rows == 0 {
		return ErrNotFound
	}

	s.revokeUser(userID)
	slog.Info("管理员重置了用户密码", "operator_id", op.UserID, "target_user_id", userID)
	return nil
}

// UserRoles 指定用户的角色列表（返回数组，放在 data）。
func (s *Service) UserRoles(ctx context.Context, userID int64) ([]models.Role, error) {
	if userID <= 0 {
		return nil, badRequest("无效的用户ID")
	}
	if _, err := s.repo.FindUser(ctx, userID); err != nil {
		if isNoRows(err) {
			return nil, ErrNotFound
		}
		return nil, internal("查询用户失败", err)
	}
	roles, err := s.repo.RolesOfUser(ctx, userID)
	if err != nil {
		return nil, internal("查询用户角色失败", err)
	}
	return roles, nil
}

// AssignRoles 为用户分配角色：校验角色存在性，事务内整体替换，随后吊销令牌。
func (s *Service) AssignRoles(ctx context.Context, req UserRolesAssignRequest, op Operator) error {
	if req.UserID <= 0 {
		return badRequest("参数错误")
	}
	if req.UserID == op.UserID {
		return selfOperation("不能修改自己的角色，请由其他管理员操作")
	}
	roleIDs := req.NormalizedRoleIDs()
	if len(roleIDs) == 0 {
		return badRequest("请至少选择一个角色")
	}
	if _, err := s.repo.FindUser(ctx, req.UserID); err != nil {
		if isNoRows(err) {
			return ErrNotFound
		}
		return internal("查询用户失败", err)
	}
	if err := s.assertRolesExist(ctx, roleIDs); err != nil {
		return err
	}

	err := s.repo.Tx(ctx, func(tx *Repository) error {
		return tx.ReplaceUserRoles(ctx, req.UserID, roleIDs)
	})
	if err != nil {
		return internal("分配角色失败", err)
	}

	// 权限变更立即生效：吊销旧令牌 + 清理权限缓存
	s.revokeUser(req.UserID)
	slog.Info("管理员变更了用户角色",
		"operator_id", op.UserID, "target_user_id", req.UserID, "role_ids", roleIDs)
	return nil
}

// ==================== 公共辅助 ====================

// assertRolesExist 校验角色全部存在且未删除（避免写入脏关联 / 提权到不存在的角色）。
func (s *Service) assertRolesExist(ctx context.Context, roleIDs []int64) error {
	existing, err := s.repo.ExistingRoleIDs(ctx, roleIDs)
	if err != nil {
		return internal("查询角色失败", err)
	}
	if len(existing) != len(roleIDs) {
		return badRequest("包含不存在或已删除的角色")
	}
	return nil
}

// revokeUser 使目标用户已签发的令牌失效并清理权限缓存。
func (s *Service) revokeUser(userID int64) {
	if s.tokenMgr != nil {
		s.tokenMgr.Revoke(int(userID))
	}
	s.permStoreInvalidate(int(userID))
}

// permStoreInvalidate 清理单个用户的权限缓存（未注入 store 时为空操作）。
func (s *Service) permStoreInvalidate(userID int) {
	if s.permStore != nil {
		s.permStore.Invalidate(userID)
	}
}

// invalidateAllPerms 角色 / 菜单权限变化会影响所有持有该角色的用户，整体失效最稳。
func (s *Service) invalidateAllPerms() {
	if s.permStore != nil {
		s.permStore.InvalidateAll()
	}
}

// hashPassword 使用配置的 bcrypt 代价因子生成口令哈希。
func (s *Service) hashPassword(plain string) (string, error) {
	hash, err := bcrypt.GenerateFromPassword([]byte(plain), s.bcryptCost)
	if err != nil {
		return "", internal("密码加密失败", err)
	}
	return string(hash), nil
}

// menuClosure 计算「选中菜单 + 其全部下级菜单」并去重排序。
//
// 全量菜单由调用方一次查出，这里只做内存遍历（旧实现是每选一个菜单就递归查一次
// 子菜单，且对同一个菜单重复插入会撞 sys_role_menu 的主键）。
// 不存在的菜单 ID 直接丢弃，避免写入脏关联。
func menuClosure(selected []int64, menus []models.Menu) []int64 {
	childrenOf := make(map[int64][]int64, len(menus))
	valid := make(map[int64]struct{}, len(menus))
	for _, menu := range menus {
		valid[menu.Id] = struct{}{}
		if menu.ParentID == menu.Id {
			continue // 自引用脏数据：不能当作自己的子节点
		}
		childrenOf[menu.ParentID] = append(childrenOf[menu.ParentID], menu.Id)
	}

	seen := make(map[int64]struct{}, len(selected))
	out := make([]int64, 0, len(selected))
	var walk func(id int64)
	walk = func(id int64) {
		if id <= 0 {
			return
		}
		if _, ok := seen[id]; ok {
			return // 已访问（含环）直接返回，保证有限遍历
		}
		if _, ok := valid[id]; !ok {
			return
		}
		seen[id] = struct{}{}
		out = append(out, id)
		for _, child := range childrenOf[id] {
			walk(child)
		}
	}
	for _, id := range selected {
		walk(id)
	}
	sort.Slice(out, func(i, j int) bool { return out[i] < out[j] })
	return out
}

// validatePassword 校验管理员设置的口令强度：至少 8 位，且不超过 bcrypt 的 72 字节上限。
func validatePassword(label, plain string) error {
	if len(plain) < minPasswordLen {
		return badRequest("%s长度至少 %d 位", label, minPasswordLen)
	}
	if len(plain) > maxPasswordBytes {
		return badRequest("%s长度不能超过 %d 个字节", label, maxPasswordBytes)
	}
	return nil
}

// validateStatus 校验状态列取值（sys_dept / sys_role 使用 0 正常 / 1 停用）。
func validateStatus(label, value string) error {
	if value != "0" && value != "1" {
		return badRequest("%s取值非法（0 正常 / 1 停用）", label)
	}
	return nil
}

// lengthField 字段长度校验项。
type lengthField struct {
	label string
	value string
	max   int
}

// validateLengths 校验字符数上限。
//
// 超长会被 MySQL 严格模式拒绝，旧实现表现为 500；这里提前拦截并给出可读文案。
func validateLengths(fields ...lengthField) error {
	for _, f := range fields {
		if len([]rune(f.value)) > f.max {
			return badRequest("%s长度不能超过%d个字符", f.label, f.max)
		}
	}
	return nil
}

// wrapWriteErr 统一处理事务写错误：唯一索引冲突转成业务冲突，其余转为内部错误。
func wrapWriteErr(err error, msg string) error {
	switch {
	case err == nil:
		return nil
	case errors.Is(err, ErrConflict), errors.Is(err, ErrInvalidInput), errors.Is(err, ErrNotFound), errors.Is(err, ErrSelfOperation):
		return err
	case isDuplicateErr(err):
		return conflict("用户名已存在")
	default:
		return internal(msg, err)
	}
}

// isDuplicateErr 判断是否为唯一索引冲突（sys_users.username 上有 uk_username）。
func isDuplicateErr(err error) bool {
	return err != nil && strings.Contains(strings.ToLower(err.Error()), "duplicate entry")
}

// isNoRows 判断 GORM 的「记录不存在」（含包装错误）。
func isNoRows(err error) bool { return errors.Is(err, gorm.ErrRecordNotFound) }

// offsetOf 计算分页偏移（与 internal/order 的做法一致，含整型溢出保护）。
func offsetOf(pageNum, pageSize int) int {
	if pageNum <= 1 || pageSize <= 0 {
		return 0
	}
	offset := (pageNum - 1) * pageSize
	if offset < 0 {
		return 0
	}
	return offset
}

// nowText 返回统一格式的当前时间字符串。
func nowText() string { return time.Now().Format(TimeLayout) }

// stringValue 取字符串指针的值（nil 返回空串），让上游构造语句更紧凑。
func stringValue(v *string) string {
	if v == nil {
		return ""
	}
	return *v
}

// anyString 取 map 中的字符串值（非字符串返回空串），用于更新集合的长度校验。
func anyString(v any) string {
	s, _ := v.(string)
	return s
}

// intValue 取整型指针的值（nil 返回 0）。
func intValue(v *int) int {
	if v == nil {
		return 0
	}
	return *v
}
