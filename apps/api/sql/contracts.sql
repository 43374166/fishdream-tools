-- 合同管理工作台。
-- 服务启动且 DB_AUTO_MIGRATE=true 时会由 GORM 自动补齐；
-- 生产环境关闭自动迁移时，请先执行本脚本。

CREATE TABLE IF NOT EXISTS `contracts` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `user_id` bigint NOT NULL COMMENT '合同归属用户',
  `title` varchar(255) NOT NULL,
  `contract_type` varchar(64) NOT NULL DEFAULT '通用合同',
  `status` varchar(24) NOT NULL DEFAULT 'draft' COMMENT 'draft/pending/signed/archived',
  `source_type` varchar(24) NOT NULL DEFAULT 'manual' COMMENT 'manual/ai/import',
  `content` longtext COMMENT '可编辑合同正文',
  `preview` varchar(500) NOT NULL DEFAULT '',
  `word_count` int NOT NULL DEFAULT 0,
  `file_id` bigint unsigned NOT NULL DEFAULT 0 COMMENT '原文件 file_info.id',
  `file_name` varchar(255) NOT NULL DEFAULT '',
  `file_url` varchar(1000) NOT NULL DEFAULT '',
  `revision` int NOT NULL DEFAULT 1 COMMENT '每次保存递增',
  `created_at` varchar(32) NOT NULL DEFAULT '',
  `updated_at` varchar(32) NOT NULL DEFAULT '',
  PRIMARY KEY (`id`),
  KEY `idx_contract_user_status` (`user_id`, `status`),
  KEY `idx_contracts_file_id` (`file_id`),
  KEY `idx_contracts_created_at` (`created_at`),
  KEY `idx_contracts_updated_at` (`updated_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
