package auth

import (
	"context"
	"strings"
	"sync"
	"time"

	"gorm.io/gorm"

	"FishDreamGo/internal/platform/config"
)

// Principal 当前登录用户的身份与权限快照。
type Principal struct {
	UserID     int
	Username   string
	Status     int8
	RoleIDs    []int64
	RoleKeys   []string
	Perms      map[string]struct{}
	SuperAdmin bool
	loadedAt   time.Time
}

// Can 判断是否拥有某个权限标识。超级管理员恒为 true。
//
// 匹配顺序：
//  1. 精确匹配：用户有 system:user:add，需求 system:user:add；
//  2. 模块通配（用户侧）：需求 system:user:add，用户有 system:user:* 或 system:*；
//  3. 模块通配（需求侧）：需求 order:*，用户拥有「同一模块」下任意粒度的权限即命中
//     —— order:list、xjfz:order:list、*:order:* 都算。
//
// 第 3 条是刻意放宽的：权限标识在历史数据里是自由文本，此前只用于前端渲染，
// 格式从未统一（现网实际存在 `xjfz:order:list` 这类写法）。若严格要求与
// `order:*` 完全一致，会出现「菜单看得见、接口全 403」这种最难排查的状态。
// 代价是：拿到模块下任一权限即可访问该模块的所有接口（当前路由表本就是
// 按模块整组授权的，没有更细的粒度）。
func (p *Principal) Can(perm string) bool {
	if p == nil {
		return false
	}
	if p.SuperAdmin {
		return true
	}
	if perm == "" {
		return true
	}
	if _, ok := p.Perms["*:*:*"]; ok {
		return true
	}
	if _, ok := p.Perms[perm]; ok {
		return true
	}

	// 需求侧带通配：order:* 覆盖 order:list / order:create
	if strings.HasSuffix(perm, ":*") {
		module := strings.TrimSuffix(perm, ":*")
		if p.hasModulePerm(module) {
			return true
		}
	}

	// 用户侧带通配：需求 system:user:add，用户有 system:user:* 或 system:*
	if i := strings.LastIndex(perm, ":"); i > 0 {
		if _, ok := p.Perms[perm[:i]+":*"]; ok {
			return true
		}
		if i2 := strings.LastIndex(perm[:i], ":"); i2 > 0 {
			if _, ok := p.Perms[perm[:i2]+":*"]; ok {
				return true
			}
		}
	}
	return false
}

// hasModulePerm 判断用户是否拥有指定模块下的任意权限。
//
// 按冒号切段后做「连续段」比较：
//   - 单段模块 order    命中 order:list、xjfz:order:list、*:order:*
//   - 多段模块 system:menu 命中 system:menu:list、xjfz:system:menu:list
//
// 用整段比较而不是子串包含，避免 order 误匹配 preorder。
func (p *Principal) hasModulePerm(module string) bool {
	if module == "" {
		return false
	}
	modSegs := strings.Split(module, ":")
	for got := range p.Perms {
		if got == module || got == module+":*" {
			return true
		}
		segs := strings.Split(got, ":")
		for i := 0; i+len(modSegs) <= len(segs); i++ {
			matched := true
			for j, ms := range modSegs {
				if segs[i+j] != ms {
					matched = false
					break
				}
			}
			if matched {
				return true
			}
		}
	}
	return false
}

// HasRole 判断是否拥有某个角色标识。
func (p *Principal) HasRole(key string) bool {
	if p == nil {
		return false
	}
	for _, k := range p.RoleKeys {
		if k == key {
			return true
		}
	}
	return false
}

// Store 权限加载与缓存。
//
// 每次请求都 JOIN 三张表代价过高，因此按用户缓存 Principal，默认 60s TTL；
// 角色/菜单/用户变更时调用 Invalidate/InvalidateAll 立即失效。
type Store struct {
	db  *gorm.DB
	cfg config.RBACConfig

	mu    sync.RWMutex
	cache map[int]*Principal
}

// NewStore 创建权限存储。
func NewStore(db *gorm.DB, cfg config.RBACConfig) *Store {
	if cfg.CacheTTL <= 0 {
		cfg.CacheTTL = time.Minute
	}
	return &Store{db: db, cfg: cfg, cache: make(map[int]*Principal)}
}

// Get 读取（并缓存）指定用户的身份与权限。
func (s *Store) Get(ctx context.Context, userID int) (*Principal, error) {
	if p := s.fromCache(userID); p != nil {
		return p, nil
	}
	p, err := s.load(ctx, userID)
	if err != nil {
		return nil, err
	}
	s.mu.Lock()
	s.cache[userID] = p
	s.mu.Unlock()
	return p, nil
}

// Invalidate 失效单个用户的缓存（角色变更、停用、删除后调用）。
func (s *Store) Invalidate(userID int) {
	s.mu.Lock()
	delete(s.cache, userID)
	s.mu.Unlock()
}

// InvalidateAll 清空全部缓存（菜单/角色权限批量变更后调用）。
func (s *Store) InvalidateAll() {
	s.mu.Lock()
	s.cache = make(map[int]*Principal)
	s.mu.Unlock()
}

func (s *Store) fromCache(userID int) *Principal {
	s.mu.RLock()
	p, ok := s.cache[userID]
	s.mu.RUnlock()
	if !ok || p == nil {
		return nil
	}
	if time.Since(p.loadedAt) > s.cfg.CacheTTL {
		return nil
	}
	return p
}

type roleRow struct {
	RoleID  int64  `gorm:"column:role_id"`
	RoleKey string `gorm:"column:role_key"`
}

func (s *Store) load(ctx context.Context, userID int) (*Principal, error) {
	p := &Principal{UserID: userID, Perms: map[string]struct{}{}, loadedAt: time.Now()}

	// 1) 用户基本信息（含启用状态，禁用用户不允许继续访问）
	var u struct {
		ID       int64  `gorm:"column:id"`
		Username string `gorm:"column:username"`
		Status   int8   `gorm:"column:status"`
	}
	if err := s.db.WithContext(ctx).Table("sys_users").
		Select("id, username, status").Where("id = ?", userID).Take(&u).Error; err != nil {
		return nil, err
	}
	p.Username = u.Username
	p.Status = u.Status

	// 2) 角色：仅取未删除且启用的角色
	var roles []roleRow
	if err := s.db.WithContext(ctx).Table("sys_role AS r").
		Select("r.role_id, r.role_key").
		Joins("JOIN sys_user_role ur ON ur.role_id = r.role_id").
		Where("ur.user_id = ? AND r.del_flag = '0' AND r.status = '0'", userID).
		Order("r.role_id ASC").
		Scan(&roles).Error; err != nil {
		return nil, err
	}
	for _, r := range roles {
		p.RoleIDs = append(p.RoleIDs, r.RoleID)
		p.RoleKeys = append(p.RoleKeys, r.RoleKey)
	}

	// 3) 超级管理员判定：角色标识匹配，或命中配置的历史超管角色 ID
	for _, k := range p.RoleKeys {
		if strings.EqualFold(strings.TrimSpace(k), s.cfg.SuperAdminRoleKey) {
			p.SuperAdmin = true
			break
		}
	}
	if !p.SuperAdmin {
		for _, id := range p.RoleIDs {
			for _, superID := range s.cfg.SuperAdminRoleIDs {
				if id == superID {
					p.SuperAdmin = true
					break
				}
			}
		}
	}
	if p.SuperAdmin {
		p.Perms["*:*:*"] = struct{}{}
	}

	// 4) 权限标识：角色 -> 菜单 -> perms（逗号分隔）
	if len(p.RoleIDs) > 0 {
		var perms []string
		if err := s.db.WithContext(ctx).Table("sys_menu AS m").
			Select("DISTINCT m.perms").
			Joins("JOIN sys_role_menu rm ON rm.menu_id = m.id").
			Where("rm.role_id IN ? AND m.perms IS NOT NULL AND m.perms <> '' AND m.status = 1", p.RoleIDs).
			Pluck("m.perms", &perms).Error; err != nil {
			return nil, err
		}
		for _, group := range perms {
			for _, one := range strings.Split(group, ",") {
				if one = strings.TrimSpace(one); one != "" {
					p.Perms[one] = struct{}{}
				}
			}
		}
	}

	return p, nil
}
