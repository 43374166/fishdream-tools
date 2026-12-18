// Package database 负责 GORM/MySQL 的连接、连接池、事务与健康检查。
package database

import (
	"context"
	"database/sql"
	"fmt"
	"log/slog"
	"time"

	"gorm.io/driver/mysql"
	"gorm.io/gorm"
	gormlogger "gorm.io/gorm/logger"
	"gorm.io/gorm/schema"

	"FishDreamGo/internal/platform/config"
)

// DB 封装 *gorm.DB 与底层 *sql.DB，暴露连接池与健康检查能力。
type DB struct {
	*gorm.DB

	sqlDB *sql.DB
	cfg   config.DBConfig
}

// Open 建立数据库连接并按配置设置连接池。
func Open(cfg *config.Config) (*DB, error) {
	gormCfg := &gorm.Config{
		// 保持既有行为：表名/列名不做自动小写与下划线转换
		NamingStrategy: schema.NamingStrategy{NoLowerCase: true},
		// 单条写入不再包一层事务（GORM 默认会包），减少一次 BEGIN/COMMIT 往返
		SkipDefaultTransaction: true,
		// 缓存预编译语句，降低高并发下的 SQL 解析开销
		PrepareStmt: true,
		// AutoMigrate 不创建外键约束（避免与既有 dump 里的约束冲突）
		DisableForeignKeyConstraintWhenMigrating: true,
		NowFunc:                                  func() time.Time { return time.Now().Local() },
		Logger:                                   newGormLogger(cfg),
	}

	db, err := gorm.Open(mysql.Open(cfg.DB.DSN()), gormCfg)
	if err != nil {
		return nil, fmt.Errorf("连接数据库失败(%s): %w", cfg.DB.RedactedDSN(), err)
	}

	sqlDB, err := db.DB()
	if err != nil {
		return nil, fmt.Errorf("获取底层连接池失败: %w", err)
	}
	sqlDB.SetMaxOpenConns(cfg.DB.MaxOpenConns)
	sqlDB.SetMaxIdleConns(cfg.DB.MaxIdleConns)
	sqlDB.SetConnMaxLifetime(cfg.DB.ConnMaxLifetime)
	sqlDB.SetConnMaxIdleTime(cfg.DB.ConnMaxIdleTime)

	ctx, cancel := context.WithTimeout(context.Background(), cfg.DB.DialTimeout)
	defer cancel()
	if err := sqlDB.PingContext(ctx); err != nil {
		_ = sqlDB.Close()
		return nil, fmt.Errorf("数据库连通性检查失败(%s): %w", cfg.DB.RedactedDSN(), err)
	}

	slog.Info("数据库连接就绪",
		"dsn", cfg.DB.RedactedDSN(),
		"max_open_conns", cfg.DB.MaxOpenConns,
		"max_idle_conns", cfg.DB.MaxIdleConns,
		"conn_max_lifetime", cfg.DB.ConnMaxLifetime,
	)

	return &DB{DB: db, sqlDB: sqlDB, cfg: cfg.DB}, nil
}

// Close 关闭连接池。
func (d *DB) Close() error {
	if d == nil || d.sqlDB == nil {
		return nil
	}
	return d.sqlDB.Close()
}

// Ping 健康检查（/readyz 使用）。
func (d *DB) Ping(ctx context.Context) error {
	if d == nil || d.sqlDB == nil {
		return fmt.Errorf("数据库未初始化")
	}
	return d.sqlDB.PingContext(ctx)
}

// Stats 返回连接池实时指标（供 /metrics 使用）。
func (d *DB) Stats() sql.DBStats {
	if d == nil || d.sqlDB == nil {
		return sql.DBStats{}
	}
	return d.sqlDB.Stats()
}

// WithTimeout 返回带查询超时的会话，调用方必须 defer cancel()。
// 示例：
//
//	tx, cancel := db.WithTimeout(ctx)
//	defer cancel()
//	tx.Find(&rows)
func (d *DB) WithTimeout(ctx context.Context) (*gorm.DB, context.CancelFunc) {
	if d.cfg.QueryTimeout <= 0 {
		return d.DB.WithContext(ctx), func() {}
	}
	c, cancel := context.WithTimeout(ctx, d.cfg.QueryTimeout)
	return d.DB.WithContext(c), cancel
}

// Tx 在事务中执行 fn，自动提交/回滚，并统一处理 panic。
func (d *DB) Tx(ctx context.Context, fn func(tx *gorm.DB) error) error {
	return d.DB.WithContext(ctx).Transaction(fn)
}

// newGormLogger 构造 GORM 日志器：慢查询与错误走 slog，其余静默。
func newGormLogger(cfg *config.Config) gormlogger.Interface {
	level := gormlogger.Warn
	if cfg.Env == config.EnvDevelopment && cfg.Log.Level == "debug" {
		level = gormlogger.Info
	}
	return gormlogger.New(
		slog.NewLogLogger(slog.Default().Handler(), slog.LevelWarn),
		gormlogger.Config{
			SlowThreshold:             cfg.DB.SlowThreshold,
			LogLevel:                  level,
			IgnoreRecordNotFoundError: true,
			Colorful:                  false,
		},
	)
}
