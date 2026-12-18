package operationlog

import (
	"context"
	"strings"

	"gorm.io/gorm"
)

// Repository 操作日志的全部 SQL。
type Repository struct {
	db *gorm.DB
}

// NewRepository 创建操作日志仓储。
func NewRepository(db *gorm.DB) *Repository { return &Repository{db: db} }

// Create 写入一条日志。
func (r *Repository) Create(ctx context.Context, l *Log) error {
	return r.db.WithContext(ctx).Create(l).Error
}

// where 拼出列表 / 计数共用的 WHERE 子句。
func where(q ListQuery) (string, []any) {
	var b strings.Builder
	args := make([]any, 0, 8)
	b.WriteString(" WHERE 1 = 1")

	if kw := strings.TrimSpace(q.Keyword); kw != "" {
		b.WriteString(" AND (username LIKE ? OR path LIKE ?)")
		like := "%" + kw + "%"
		args = append(args, like, like)
	}
	if v := strings.TrimSpace(q.Username); v != "" {
		b.WriteString(" AND username = ?")
		args = append(args, v)
	}
	if v := strings.TrimSpace(q.Module); v != "" {
		b.WriteString(" AND module = ?")
		args = append(args, v)
	}
	if v := strings.TrimSpace(q.Action); v != "" {
		b.WriteString(" AND action = ?")
		args = append(args, v)
	}
	if q.Status != nil {
		b.WriteString(" AND status = ?")
		args = append(args, *q.Status)
	}
	if v := normalizeTimeParam(q.StartTime, false); v != "" {
		b.WriteString(" AND create_time >= ?")
		args = append(args, v)
	}
	if v := normalizeTimeParam(q.EndTime, true); v != "" {
		b.WriteString(" AND create_time <= ?")
		args = append(args, v)
	}
	return b.String(), args
}

// List 分页查询操作日志（按 id 倒序）。
func (r *Repository) List(ctx context.Context, q ListQuery) ([]Log, int64, error) {
	cond, args := where(q)

	var total int64
	if err := r.db.WithContext(ctx).
		Raw("SELECT COUNT(*) FROM sys_operation_log"+cond, args...).
		Scan(&total).Error; err != nil {
		return nil, 0, err
	}
	if total == 0 {
		return []Log{}, 0, nil
	}

	offset := (q.PageNum - 1) * q.PageSize
	if offset < 0 {
		offset = 0
	}
	sql := "SELECT * FROM sys_operation_log" + cond + " ORDER BY id DESC LIMIT ? OFFSET ?"
	rows := make([]Log, 0, q.PageSize)
	if err := r.db.WithContext(ctx).
		Raw(sql, append(args, q.PageSize, offset)...).
		Scan(&rows).Error; err != nil {
		return nil, 0, err
	}
	return rows, total, nil
}

// FindByID 读取单条日志详情。
func (r *Repository) FindByID(ctx context.Context, id int64) (*Log, error) {
	var l Log
	if err := r.db.WithContext(ctx).Where("id = ?", id).First(&l).Error; err != nil {
		return nil, err
	}
	return &l, nil
}

// DeleteByIDs 批量删除，返回实际删除行数。
func (r *Repository) DeleteByIDs(ctx context.Context, ids []int64) (int64, error) {
	if len(ids) == 0 {
		return 0, nil
	}
	res := r.db.WithContext(ctx).Exec("DELETE FROM sys_operation_log WHERE id IN ("+placeholders(len(ids))+")", toAny(ids)...)
	return res.RowsAffected, res.Error
}

// Clear 清空日志；before 非空时只删除该时间之前的记录。
func (r *Repository) Clear(ctx context.Context, before string) (int64, error) {
	if v := normalizeTimeParam(before, true); v != "" {
		res := r.db.WithContext(ctx).Exec("DELETE FROM sys_operation_log WHERE create_time <= ?", v)
		return res.RowsAffected, res.Error
	}
	res := r.db.WithContext(ctx).Exec("DELETE FROM sys_operation_log")
	return res.RowsAffected, res.Error
}

// normalizeTimeParam 把 "2026-10-01" 补成当天起点 / 终点，便于字符串比较。
func normalizeTimeParam(raw string, endOfDay bool) string {
	v := strings.TrimSpace(raw)
	if v == "" {
		return ""
	}
	// 只传日期时：起点补 00:00:00，终点补 23:59:59
	if len(v) == 10 {
		if endOfDay {
			return v + " 23:59:59"
		}
		return v + " 00:00:00"
	}
	return v
}

// placeholders 生成 "?, ?, ?" 占位符。
func placeholders(n int) string {
	if n <= 0 {
		return ""
	}
	return strings.TrimSuffix(strings.Repeat("?,", n), ",")
}

// toAny 把 int64 切片转成 []any，供可变参数使用。
func toAny(ids []int64) []any {
	out := make([]any, 0, len(ids))
	for _, id := range ids {
		out = append(out, id)
	}
	return out
}
