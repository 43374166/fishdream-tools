package notification

import (
	"context"
	"strings"
	"time"

	"gorm.io/gorm"
)

// Repository 通知领域的全部 SQL。只依赖 *gorm.DB，不感知 HTTP。
type Repository struct {
	db *gorm.DB
}

// NewRepository 创建通知仓储。
func NewRepository(db *gorm.DB) *Repository { return &Repository{db: db} }

// Create 写入一条通知。
func (r *Repository) Create(ctx context.Context, n *Notification) error {
	return r.db.WithContext(ctx).Create(n).Error
}

// FindByID 按主键读取通知本体。
func (r *Repository) FindByID(ctx context.Context, id int64) (*Notification, error) {
	var n Notification
	if err := r.db.WithContext(ctx).Where("id = ?", id).First(&n).Error; err != nil {
		return nil, err
	}
	return &n, nil
}

// listRow 是列表查询的扫描目标：通知本体 + 当前用户已读状态。
type listRow struct {
	ID          int64  `gorm:"column:id"`
	Title       string `gorm:"column:title"`
	Content     string `gorm:"column:content"`
	Type        string `gorm:"column:type"`
	Level       string `gorm:"column:level"`
	BizType     string `gorm:"column:biz_type"`
	BizID       string `gorm:"column:biz_id"`
	Link        string `gorm:"column:link"`
	PublisherID int64  `gorm:"column:publisher_id"`
	Publisher   string `gorm:"column:publisher"`
	CreateTime  string `gorm:"column:create_time"`
	IsRead      int8   `gorm:"column:is_read"`
}

// listWhere 拼出列表 / 计数共用的 FROM + WHERE，返回 SQL 片段与参数。
//
// 注意：隐藏状态只影响「当前用户」，因此过滤条件必须落在 JOIN 出来的
// sys_notification_read 上，不能用通知本体的列。
func listWhere(userID int64, q ListQuery) (string, []any) {
	var b strings.Builder
	args := make([]any, 0, 6)

	b.WriteString(` FROM sys_notification n
		LEFT JOIN sys_notification_read r
		       ON r.notification_id = n.id AND r.user_id = ?
		WHERE (r.is_hidden IS NULL OR r.is_hidden = 0)`)
	args = append(args, userID)

	if t := strings.TrimSpace(q.Type); t != "" {
		b.WriteString(" AND n.type = ?")
		args = append(args, t)
	}
	if q.IsRead != nil {
		b.WriteString(" AND IFNULL(r.is_read, 0) = ?")
		args = append(args, *q.IsRead)
	}
	if kw := strings.TrimSpace(q.Keyword); kw != "" {
		b.WriteString(" AND (n.title LIKE ? OR n.content LIKE ?)")
		like := "%" + kw + "%"
		args = append(args, like, like)
	}
	return b.String(), args
}

// List 分页查询当前用户可见的通知（按 id 倒序）。
func (r *Repository) List(ctx context.Context, userID int64, q ListQuery) ([]Item, int64, error) {
	where, args := listWhere(userID, q)

	var total int64
	if err := r.db.WithContext(ctx).
		Raw("SELECT COUNT(*)"+where, args...).
		Scan(&total).Error; err != nil {
		return nil, 0, err
	}
	if total == 0 {
		return []Item{}, 0, nil
	}

	offset := (q.PageNum - 1) * q.PageSize
	if offset < 0 {
		offset = 0
	}
	sql := `SELECT n.id, n.title, n.content, n.type, n.level, n.biz_type, n.biz_id,
		       n.link, n.publisher_id, n.publisher, n.create_time,
		       IFNULL(r.is_read, 0) AS is_read` + where +
		" ORDER BY n.id DESC LIMIT ? OFFSET ?"

	rows := make([]listRow, 0, q.PageSize)
	if err := r.db.WithContext(ctx).
		Raw(sql, append(args, q.PageSize, offset)...).
		Scan(&rows).Error; err != nil {
		return nil, 0, err
	}

	items := make([]Item, 0, len(rows))
	for _, row := range rows {
		items = append(items, Item{
			Notification: Notification{
				ID:          row.ID,
				Title:       row.Title,
				Content:     row.Content,
				Type:        row.Type,
				Level:       row.Level,
				BizType:     row.BizType,
				BizID:       row.BizID,
				Link:        row.Link,
				PublisherID: row.PublisherID,
				Publisher:   row.Publisher,
				CreateTime:  row.CreateTime,
			},
			IsRead: row.IsRead,
		})
	}
	return items, total, nil
}

// UnreadCount 当前用户的未读数（排除已隐藏）。
func (r *Repository) UnreadCount(ctx context.Context, userID int64) (int64, error) {
	const sql = `SELECT COUNT(*) FROM sys_notification n
		LEFT JOIN sys_notification_read r
		       ON r.notification_id = n.id AND r.user_id = ?
		WHERE (r.is_hidden IS NULL OR r.is_hidden = 0)
		  AND IFNULL(r.is_read, 0) = 0`
	var total int64
	err := r.db.WithContext(ctx).Raw(sql, userID).Scan(&total).Error
	return total, err
}

// MarkRead 把指定通知标记为已读（不存在的 id 会被 SELECT 自然忽略）。
func (r *Repository) MarkRead(ctx context.Context, userID int64, ids []int64) error {
	if len(ids) == 0 {
		return nil
	}
	now := time.Now().Format(TimeLayout)
	sql := `INSERT INTO sys_notification_read
		       (notification_id, user_id, is_read, is_hidden, read_time, update_time)
		SELECT id, ?, 1, 0, ?, ? FROM sys_notification WHERE id IN (` + placeholders(len(ids)) + `)
		ON DUPLICATE KEY UPDATE
		    is_read = 1,
		    read_time = VALUES(read_time),
		    update_time = VALUES(update_time)`

	args := make([]any, 0, 3+len(ids))
	args = append(args, userID, now, now)
	for _, id := range ids {
		args = append(args, id)
	}
	return r.db.WithContext(ctx).Exec(sql, args...).Error
}

// MarkAllRead 把全部可见通知标记为已读。
func (r *Repository) MarkAllRead(ctx context.Context, userID int64) error {
	now := time.Now().Format(TimeLayout)
	const sql = `INSERT INTO sys_notification_read
		       (notification_id, user_id, is_read, is_hidden, read_time, update_time)
		SELECT id, ?, 1, 0, ?, ? FROM sys_notification
		ON DUPLICATE KEY UPDATE
		    is_read = 1,
		    read_time = VALUES(read_time),
		    update_time = VALUES(update_time)`
	return r.db.WithContext(ctx).Exec(sql, userID, now, now).Error
}

// Hide 把指定通知从当前用户的列表里隐藏（视为已读）。
func (r *Repository) Hide(ctx context.Context, userID int64, ids []int64) error {
	if len(ids) == 0 {
		return nil
	}
	now := time.Now().Format(TimeLayout)
	sql := `INSERT INTO sys_notification_read
		       (notification_id, user_id, is_read, is_hidden, read_time, update_time)
		SELECT id, ?, 1, 1, ?, ? FROM sys_notification WHERE id IN (` + placeholders(len(ids)) + `)
		ON DUPLICATE KEY UPDATE
		    is_read = 1,
		    is_hidden = 1,
		    read_time = VALUES(read_time),
		    update_time = VALUES(update_time)`

	args := make([]any, 0, 3+len(ids))
	args = append(args, userID, now, now)
	for _, id := range ids {
		args = append(args, id)
	}
	return r.db.WithContext(ctx).Exec(sql, args...).Error
}

// HideAll 清空当前用户的通知列表。
func (r *Repository) HideAll(ctx context.Context, userID int64) error {
	now := time.Now().Format(TimeLayout)
	const sql = `INSERT INTO sys_notification_read
		       (notification_id, user_id, is_read, is_hidden, read_time, update_time)
		SELECT id, ?, 1, 1, ?, ? FROM sys_notification
		ON DUPLICATE KEY UPDATE
		    is_read = 1,
		    is_hidden = 1,
		    read_time = VALUES(read_time),
		    update_time = VALUES(update_time)`
	return r.db.WithContext(ctx).Exec(sql, userID, now, now).Error
}

// Delete 删除通知本体（后台管理动作，所有用户都不再看到）。
func (r *Repository) Delete(ctx context.Context, id int64) (int64, error) {
	var affected int64
	err := r.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		res := tx.Exec("DELETE FROM sys_notification WHERE id = ?", id)
		if res.Error != nil {
			return res.Error
		}
		affected = res.RowsAffected
		// 状态表是复合主键、没有外键级联，这里显式清理，避免留下孤儿行
		return tx.Exec("DELETE FROM sys_notification_read WHERE notification_id = ?", id).Error
	})
	return affected, err
}

// placeholders 生成 "?, ?, ?" 形式的占位符串（n <= 0 时返回空串）。
func placeholders(n int) string {
	if n <= 0 {
		return ""
	}
	return strings.TrimSuffix(strings.Repeat("?,", n), ",")
}
