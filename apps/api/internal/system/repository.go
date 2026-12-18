package system

import (
	"context"
	"strings"

	"gorm.io/gorm"

	"FishDreamGo/internal/models"
)

// 表名常量：显式指定，避免依赖 GORM 的命名推导
// （本项目 NamingStrategy.NoLowerCase=true，推导规则与表名并不一致）。
const (
	tableDept     = "sys_dept"
	tableRole     = "sys_role"
	tableMenu     = "sys_menu"
	tableRoleMenu = "sys_role_menu"
	tableUserRole = "sys_user_role"
	tableUsers    = "sys_users"
	tableUserInfo = "sys_users_info"
)

// 逻辑删除标记（sys_dept.del_flag / sys_role.del_flag）。
const (
	flagExists  = "0" // 存在
	flagDeleted = "1" // 已删除
)

// UserRoleRow 用户-角色联表查询行（列表接口批量取角色用）。
type UserRoleRow struct {
	UserID   int64  `gorm:"column:user_id"`
	RoleID   int64  `gorm:"column:role_id"`
	RoleName string `gorm:"column:role_name"`
	RoleKey  string `gorm:"column:role_key"`
}

// DeptListFilter 部门列表查询条件。
type DeptListFilter struct {
	Keyword   string
	DeptName  string
	DeptCode  string
	OrderBy   string // 已过白名单的列名
	SortOrder string // ASC / DESC
	Offset    int
	Limit     int
}

// RoleListFilter 角色列表查询条件。
type RoleListFilter struct {
	Keyword   string
	RoleName  string
	RoleKey   string
	OrderBy   string
	SortOrder string
	Offset    int
	Limit     int
}

// UserListFilter 系统用户列表查询条件。
type UserListFilter struct {
	Keyword   string
	Username  string
	Nickname  string
	Email     string
	Phone     string
	Status    int // <0 表示不过滤
	OrderBy   string
	SortOrder string
	Offset    int
	Limit     int
}

// Repository 系统管理数据访问层：全部 SQL 集中于此，便于替换与测试。
type Repository struct {
	db *gorm.DB
}

// NewRepository 创建系统管理仓储。
func NewRepository(db *gorm.DB) *Repository { return &Repository{db: db} }

// Tx 在同一事务中执行 fn：fn 收到绑定该事务的仓储副本，
// 多表写入（角色+菜单、用户+扩展信息+角色）必须走这里，避免半成品数据。
func (r *Repository) Tx(ctx context.Context, fn func(tx *Repository) error) error {
	return r.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		return fn(&Repository{db: tx})
	})
}

// ==================== 部门 ====================

// deptScope 组装部门列表的过滤条件（del_flag='0' + 关键词/名称/编码）。
func (r *Repository) deptScope(ctx context.Context, f DeptListFilter) *gorm.DB {
	db := r.db.WithContext(ctx).Table(tableDept).Where("del_flag = ?", flagExists)
	if kw := strings.TrimSpace(f.Keyword); kw != "" {
		like := "%" + escapeLike(kw) + "%"
		db = db.Where("dept_name LIKE ? OR dept_code LIKE ?", like, like)
	}
	if name := strings.TrimSpace(f.DeptName); name != "" {
		db = db.Where("dept_name LIKE ?", "%"+escapeLike(name)+"%")
	}
	if code := strings.TrimSpace(f.DeptCode); code != "" {
		db = db.Where("dept_code LIKE ?", "%"+escapeLike(code)+"%")
	}
	return db
}

// ListDepts 分页查询部门，返回列表行与总数。
func (r *Repository) ListDepts(ctx context.Context, f DeptListFilter) ([]DeptListItem, int64, error) {
	var total int64
	if err := r.deptScope(ctx, f).Count(&total).Error; err != nil {
		return nil, 0, err
	}

	rows := make([]models.Dept, 0, f.Limit)
	if err := r.deptScope(ctx, f).
		Order(orderClause(f.OrderBy, f.SortOrder, "order_num ASC, dept_id ASC")).
		Offset(f.Offset).Limit(f.Limit).Find(&rows).Error; err != nil {
		return nil, 0, err
	}

	items := make([]DeptListItem, 0, len(rows))
	for _, dept := range rows {
		items = append(items, DeptListItem{Dept: dept, ID: dept.DeptID})
	}
	return items, total, nil
}

// AllDepts 查询全部未删除部门（部门量级很小，树结构一次取全量）。
func (r *Repository) AllDepts(ctx context.Context) ([]models.Dept, error) {
	depts := make([]models.Dept, 0, 32)
	if err := r.db.WithContext(ctx).Table(tableDept).
		Where("del_flag = ?", flagExists).
		Order("order_num ASC, dept_id ASC").Find(&depts).Error; err != nil {
		return nil, err
	}
	return depts, nil
}

// FindDept 按主键查询未删除部门（不存在返回 gorm.ErrRecordNotFound）。
func (r *Repository) FindDept(ctx context.Context, deptID int64) (*models.Dept, error) {
	var dept models.Dept
	if err := r.db.WithContext(ctx).Table(tableDept).
		Where("dept_id = ? AND del_flag = ?", deptID, flagExists).Take(&dept).Error; err != nil {
		return nil, err
	}
	return &dept, nil
}

// CountChildDepts 统计未删除的下级部门数量。
func (r *Repository) CountChildDepts(ctx context.Context, parentID int64) (int64, error) {
	var count int64
	err := r.db.WithContext(ctx).Table(tableDept).
		Where("parent_id = ? AND del_flag = ?", parentID, flagExists).Count(&count).Error
	return count, err
}

// CreateDept 新增部门。
func (r *Repository) CreateDept(ctx context.Context, dept *models.Dept) error {
	return r.db.WithContext(ctx).Table(tableDept).Create(dept).Error
}

// UpdateDept 按主键更新部门（列白名单由 service 给出的 map 保证），返回受影响行数。
func (r *Repository) UpdateDept(ctx context.Context, deptID int64, fields map[string]any) (int64, error) {
	res := r.db.WithContext(ctx).Table(tableDept).
		Where("dept_id = ? AND del_flag = ?", deptID, flagExists).Updates(fields)
	return res.RowsAffected, res.Error
}

// ==================== 角色 ====================

// roleScope 组装角色列表的过滤条件。
func (r *Repository) roleScope(ctx context.Context, f RoleListFilter) *gorm.DB {
	db := r.db.WithContext(ctx).Table(tableRole).Where("del_flag = ?", flagExists)
	if kw := strings.TrimSpace(f.Keyword); kw != "" {
		like := "%" + escapeLike(kw) + "%"
		db = db.Where("role_name LIKE ? OR role_key LIKE ?", like, like)
	}
	if name := strings.TrimSpace(f.RoleName); name != "" {
		db = db.Where("role_name LIKE ?", "%"+escapeLike(name)+"%")
	}
	if key := strings.TrimSpace(f.RoleKey); key != "" {
		db = db.Where("role_key LIKE ?", "%"+escapeLike(key)+"%")
	}
	return db
}

// ListRoles 分页查询角色，返回列表与总数。
func (r *Repository) ListRoles(ctx context.Context, f RoleListFilter) ([]models.Role, int64, error) {
	var total int64
	if err := r.roleScope(ctx, f).Count(&total).Error; err != nil {
		return nil, 0, err
	}

	rows := make([]models.Role, 0, f.Limit)
	if err := r.roleScope(ctx, f).
		Order(orderClause(f.OrderBy, f.SortOrder, "role_sort ASC, role_id ASC")).
		Offset(f.Offset).Limit(f.Limit).Find(&rows).Error; err != nil {
		return nil, 0, err
	}
	return rows, total, nil
}

// AllRoles 查询全部未删除角色（GET /system/roles/all）。
func (r *Repository) AllRoles(ctx context.Context) ([]models.Role, error) {
	roles := make([]models.Role, 0, 16)
	if err := r.db.WithContext(ctx).Table(tableRole).
		Where("del_flag = ?", flagExists).
		Order("role_sort ASC, role_id ASC").Find(&roles).Error; err != nil {
		return nil, err
	}
	return roles, nil
}

// FindRole 按主键查询未删除角色。
func (r *Repository) FindRole(ctx context.Context, roleID int64) (*models.Role, error) {
	var role models.Role
	if err := r.db.WithContext(ctx).Table(tableRole).
		Where("role_id = ? AND del_flag = ?", roleID, flagExists).Take(&role).Error; err != nil {
		return nil, err
	}
	return &role, nil
}

// FindRoleByKey 按角色标识查询未删除角色，excludeID > 0 时排除该角色（编辑时用）。
func (r *Repository) FindRoleByKey(ctx context.Context, roleKey string, excludeID int64) (*models.Role, error) {
	var role models.Role
	db := r.db.WithContext(ctx).Table(tableRole).
		Where("role_key = ? AND del_flag = ?", roleKey, flagExists)
	if excludeID > 0 {
		db = db.Where("role_id <> ?", excludeID)
	}
	if err := db.Take(&role).Error; err != nil {
		return nil, err
	}
	return &role, nil
}

// CreateRole 新增角色。
func (r *Repository) CreateRole(ctx context.Context, role *models.Role) error {
	return r.db.WithContext(ctx).Table(tableRole).Create(role).Error
}

// UpdateRole 按主键更新角色，返回受影响行数。
//
// 注意：MySQL 的 affected-rows 是「实际发生变化的行数」，
// 提交与库中完全相同的值时 RowsAffected 可能为 0，因此 service 不为 0 直接判定 404，
// 而是先做过存在性校验（删除类操作依赖 del_flag 变化，0 才等价于「已删除」）。
func (r *Repository) UpdateRole(ctx context.Context, roleID int64, fields map[string]any) (int64, error) {
	res := r.db.WithContext(ctx).Table(tableRole).
		Where("role_id = ? AND del_flag = ?", roleID, flagExists).Updates(fields)
	return res.RowsAffected, res.Error
}

// CountRoleUsers 统计仍在使用该角色的用户数量（删除角色前的占用检查）。
func (r *Repository) CountRoleUsers(ctx context.Context, roleID int64) (int64, error) {
	var count int64
	err := r.db.WithContext(ctx).Table(tableUserRole).
		Where("role_id = ?", roleID).Count(&count).Error
	return count, err
}

// ExistingRoleIDs 返回给定 ID 中真实存在且未删除的角色 ID。
func (r *Repository) ExistingRoleIDs(ctx context.Context, roleIDs []int64) ([]int64, error) {
	ids := make([]int64, 0, len(roleIDs))
	if len(roleIDs) == 0 {
		return ids, nil
	}
	err := r.db.WithContext(ctx).Table(tableRole).
		Where("role_id IN ? AND del_flag = ?", roleIDs, flagExists).
		Pluck("role_id", &ids).Error
	return ids, err
}

// MenusOfRole 查询角色已分配的菜单 ID。
func (r *Repository) MenusOfRole(ctx context.Context, roleID int64) ([]int64, error) {
	ids := make([]int64, 0, 32)
	if err := r.db.WithContext(ctx).Table(tableRoleMenu).
		Where("role_id = ?", roleID).Order("menu_id ASC").Pluck("menu_id", &ids).Error; err != nil {
		return nil, err
	}
	return ids, nil
}

// AllMenus 一次取全量菜单（按 orderNum, id 稳定排序）。
//
// 角色菜单的「包含下级」闭包在内存中计算，避免旧实现的逐节点递归查询。
func (r *Repository) AllMenus(ctx context.Context) ([]models.Menu, error) {
	menus := make([]models.Menu, 0, 64)
	if err := r.db.WithContext(ctx).Table(tableMenu).
		Order("orderNum ASC, id ASC").Find(&menus).Error; err != nil {
		return nil, err
	}
	return menus, nil
}

// DeleteRoleMenus 清空角色的菜单关联，返回受影响行数。
func (r *Repository) DeleteRoleMenus(ctx context.Context, roleID int64) (int64, error) {
	res := r.db.WithContext(ctx).Table(tableRoleMenu).
		Where("role_id = ?", roleID).Delete(&models.RoleMenu{})
	return res.RowsAffected, res.Error
}

// InsertRoleMenus 批量写入角色菜单关联（sys_role_menu 主键为 role_id+menu_id，必须去重）。
func (r *Repository) InsertRoleMenus(ctx context.Context, roleID int64, menuIDs []int64) error {
	if len(menuIDs) == 0 {
		return nil
	}
	rows := make([]map[string]any, 0, len(menuIDs))
	for _, menuID := range menuIDs {
		if menuID <= 0 {
			continue
		}
		rows = append(rows, map[string]any{"role_id": roleID, "menu_id": menuID})
	}
	if len(rows) == 0 {
		return nil
	}
	return r.db.WithContext(ctx).Table(tableRoleMenu).CreateInBatches(rows, 200).Error
}

// ==================== 系统用户 ====================

// userScope 组装用户列表的过滤条件。
func (r *Repository) userScope(ctx context.Context, f UserListFilter) *gorm.DB {
	db := r.db.WithContext(ctx).Table(tableUsers)
	if kw := strings.TrimSpace(f.Keyword); kw != "" {
		like := "%" + escapeLike(kw) + "%"
		db = db.Where("username LIKE ? OR email LIKE ? OR phone LIKE ?", like, like, like)
	}
	if name := strings.TrimSpace(f.Username); name != "" {
		db = db.Where("username LIKE ?", "%"+escapeLike(name)+"%")
	}
	if email := strings.TrimSpace(f.Email); email != "" {
		db = db.Where("email LIKE ?", "%"+escapeLike(email)+"%")
	}
	if phone := strings.TrimSpace(f.Phone); phone != "" {
		db = db.Where("phone LIKE ?", "%"+escapeLike(phone)+"%")
	}
	if nickname := strings.TrimSpace(f.Nickname); nickname != "" {
		// 昵称在 sys_users_info，用子查询过滤，避免 JOIN 后分页计数失真
		db = db.Where("id IN (?)", r.db.WithContext(ctx).Table(tableUserInfo).
			Select("user_id").Where("nickname LIKE ?", "%"+escapeLike(nickname)+"%"))
	}
	if f.Status >= 0 {
		db = db.Where("status = ?", f.Status)
	}
	return db
}

// ListUsers 分页查询系统用户（不含密码哈希的业务字段由 models.User 的 json 标签兜底）。
func (r *Repository) ListUsers(ctx context.Context, f UserListFilter) ([]models.User, int64, error) {
	var total int64
	if err := r.userScope(ctx, f).Count(&total).Error; err != nil {
		return nil, 0, err
	}

	rows := make([]models.User, 0, f.Limit)
	if err := r.userScope(ctx, f).
		Order(orderClause(f.OrderBy, f.SortOrder, "id ASC")).
		Offset(f.Offset).Limit(f.Limit).Find(&rows).Error; err != nil {
		return nil, 0, err
	}
	return rows, total, nil
}

// FindUser 按主键查询用户。
func (r *Repository) FindUser(ctx context.Context, userID int64) (*models.User, error) {
	var user models.User
	if err := r.db.WithContext(ctx).Table(tableUsers).Where("id = ?", userID).Take(&user).Error; err != nil {
		return nil, err
	}
	return &user, nil
}

// FindUserByUsername 按用户名查询用户（uk_username 唯一）。
func (r *Repository) FindUserByUsername(ctx context.Context, username string) (*models.User, error) {
	var user models.User
	if err := r.db.WithContext(ctx).Table(tableUsers).
		Where("username = ?", username).Take(&user).Error; err != nil {
		return nil, err
	}
	return &user, nil
}

// CreateUser 新增用户：只写入显式设置的列，其余交给表默认值。
//
// sys_users 的 lastLoginTime / createdAt / updatedAt 是 timestamp 列，
// 结构体里的零值 "" 在 MySQL 严格模式下会被拒绝（Incorrect datetime value），
// 因此用 Select 限定插入列，让 DEFAULT / ON UPDATE 生效。
func (r *Repository) CreateUser(ctx context.Context, user *models.User) error {
	return r.db.WithContext(ctx).Table(tableUsers).
		Select("username", "password", "email", "phone", "status").
		Create(user).Error
}

// UpdateUser 按主键更新用户，返回受影响行数。
func (r *Repository) UpdateUser(ctx context.Context, userID int64, fields map[string]any) (int64, error) {
	res := r.db.WithContext(ctx).Table(tableUsers).Where("id = ?", userID).Updates(fields)
	return res.RowsAffected, res.Error
}

// DeleteUser 按主键删除用户，返回受影响行数（0 表示用户不存在）。
func (r *Repository) DeleteUser(ctx context.Context, userID int64) (int64, error) {
	res := r.db.WithContext(ctx).Table(tableUsers).Where("id = ?", userID).Delete(&models.User{})
	return res.RowsAffected, res.Error
}

// ExtByUsers 批量查询用户扩展信息（列表接口一页一次查询）。
func (r *Repository) ExtByUsers(ctx context.Context, userIDs []int64) ([]models.UserExtInfo, error) {
	infos := make([]models.UserExtInfo, 0, len(userIDs))
	if len(userIDs) == 0 {
		return infos, nil
	}
	if err := r.db.WithContext(ctx).Table(tableUserInfo).
		Where("user_id IN ?", userIDs).Find(&infos).Error; err != nil {
		return nil, err
	}
	return infos, nil
}

// RolesByUsers 批量查询用户的角色（列表接口一页一次查询，替代 N+1）。
func (r *Repository) RolesByUsers(ctx context.Context, userIDs []int64) ([]UserRoleRow, error) {
	rows := make([]UserRoleRow, 0, len(userIDs))
	if len(userIDs) == 0 {
		return rows, nil
	}
	if err := r.db.WithContext(ctx).Table(tableUserRole+" AS ur").
		Select("ur.user_id, r.role_id, r.role_name, r.role_key").
		Joins("JOIN "+tableRole+" r ON r.role_id = ur.role_id AND r.del_flag = ?", flagExists).
		Where("ur.user_id IN ?", userIDs).
		Order("ur.user_id ASC, r.role_id ASC").
		Scan(&rows).Error; err != nil {
		return nil, err
	}
	return rows, nil
}

// RolesOfUser 查询单个用户拥有的角色（GET /system/user/roles/:userId）。
func (r *Repository) RolesOfUser(ctx context.Context, userID int64) ([]models.Role, error) {
	roles := make([]models.Role, 0, 4)
	if err := r.db.WithContext(ctx).Table(tableRole+" AS r").
		Select("r.*").
		Joins("JOIN "+tableUserRole+" ur ON ur.role_id = r.role_id").
		Where("ur.user_id = ? AND r.del_flag = ?", userID, flagExists).
		Order("r.role_id ASC").
		Find(&roles).Error; err != nil {
		return nil, err
	}
	return roles, nil
}

// FindExt 查询用户扩展信息。
func (r *Repository) FindExt(ctx context.Context, userID int64) (*models.UserExtInfo, error) {
	var info models.UserExtInfo
	if err := r.db.WithContext(ctx).Table(tableUserInfo).
		Where("user_id = ?", userID).Take(&info).Error; err != nil {
		return nil, err
	}
	return &info, nil
}

// UpsertExt 写入用户扩展信息：不存在则建档（sys_users_info.user_id 上有唯一索引）。
//
// 先查后写而不是判断 RowsAffected：MySQL 在「值未变化」时也返回 0，
// 误判会导致重复插入撞唯一索引。
func (r *Repository) UpsertExt(ctx context.Context, userID int64, fields map[string]any) error {
	_, err := r.FindExt(ctx, userID)
	switch {
	case err == nil:
		if len(fields) == 0 {
			return nil
		}
		return r.db.WithContext(ctx).Table(tableUserInfo).
			Where("user_id = ?", userID).Updates(fields).Error
	case isNoRows(err):
		row := make(map[string]any, len(fields)+1)
		for k, v := range fields {
			row[k] = v
		}
		row["user_id"] = userID
		return r.db.WithContext(ctx).Table(tableUserInfo).Create(row).Error
	default:
		return err
	}
}

// DeleteUserExt 删除用户扩展信息（删除用户时清理，避免孤儿行）。
func (r *Repository) DeleteUserExt(ctx context.Context, userID int64) (int64, error) {
	res := r.db.WithContext(ctx).Table(tableUserInfo).
		Where("user_id = ?", userID).Delete(&models.UserExtInfo{})
	return res.RowsAffected, res.Error
}

// DeleteUserRoles 清空用户的角色关联，返回受影响行数。
func (r *Repository) DeleteUserRoles(ctx context.Context, userID int64) (int64, error) {
	res := r.db.WithContext(ctx).Table(tableUserRole).
		Where("user_id = ?", userID).Delete(&models.UserRole{})
	return res.RowsAffected, res.Error
}

// ReplaceUserRoles 整体替换用户角色（事务内调用；sys_user_role 主键为 user_id+role_id）。
func (r *Repository) ReplaceUserRoles(ctx context.Context, userID int64, roleIDs []int64) error {
	if _, err := r.DeleteUserRoles(ctx, userID); err != nil {
		return err
	}
	if len(roleIDs) == 0 {
		return nil
	}
	rows := make([]map[string]any, 0, len(roleIDs))
	for _, roleID := range roleIDs {
		if roleID <= 0 {
			continue
		}
		rows = append(rows, map[string]any{"user_id": userID, "role_id": roleID})
	}
	if len(rows) == 0 {
		return nil
	}
	return r.db.WithContext(ctx).Table(tableUserRole).CreateInBatches(rows, 100).Error
}

// ==================== 公共辅助 ====================

// orderClause 组装 ORDER BY 片段。
//
// 列名必须来自 handler 的固定白名单（绝不拼接请求原值）；
// 方向只接受 ASC，其余一律按 DESC 处理。
func orderClause(column, direction, fallback string) string {
	if column == "" {
		return fallback
	}
	if !strings.EqualFold(strings.TrimSpace(direction), "ASC") {
		direction = "DESC"
	}
	return column + " " + strings.ToUpper(strings.TrimSpace(direction))
}

// escapeLike 转义 LIKE 通配符，让用户输入的 % 和 _ 按字面量匹配。
func escapeLike(s string) string {
	s = strings.ReplaceAll(s, "\\", "\\\\")
	s = strings.ReplaceAll(s, "%", "\\%")
	s = strings.ReplaceAll(s, "_", "\\_")
	return s
}
