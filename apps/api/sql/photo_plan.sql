-- 故事感拍照策划模块（photo_plan）
-- 生产环境 DB_AUTO_MIGRATE=false 时，可先执行本脚本，再部署新版本服务。
-- 默认部署环境 DB_AUTO_MIGRATE=true，会由 bootstrap.Migrate 幂等建表。

CREATE TABLE IF NOT EXISTS `photo_plan_projects` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `project_id` varchar(64) NOT NULL,
  `user_id` int NOT NULL,
  `title` varchar(160) NOT NULL,
  `topic` varchar(160) NOT NULL,
  `mode` varchar(16) NOT NULL DEFAULT 'template',
  `doc_json` longtext NOT NULL,
  `asset_storage_json` longtext NOT NULL,
  `revision` int NOT NULL DEFAULT 1,
  `last_edited_by` varchar(80) NOT NULL DEFAULT '',
  `read_token_hash` varchar(64) NOT NULL DEFAULT '',
  `collab_token_hash` varchar(64) NOT NULL DEFAULT '',
  `share_expires_at` bigint NOT NULL DEFAULT 0,
  `allow_read_original` tinyint(1) NOT NULL DEFAULT 0,
  `created_at` varchar(32) NOT NULL,
  `updated_at` varchar(32) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_photo_plan_project_id` (`project_id`),
  KEY `idx_photo_plan_user_updated` (`user_id`, `created_at`),
  KEY `idx_photo_plan_read_token` (`read_token_hash`),
  KEY `idx_photo_plan_collab_token` (`collab_token_hash`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `photo_plan_generations` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `generation_id` varchar(64) NOT NULL,
  `user_id` int NOT NULL,
  `project_id` varchar(64) NOT NULL,
  `topic` varchar(160) NOT NULL,
  `mode` varchar(16) NOT NULL,
  `model` varchar(100) NOT NULL DEFAULT '',
  `fallback` tinyint(1) NOT NULL DEFAULT 0,
  `created_at` varchar(32) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_photo_plan_generation_id` (`generation_id`),
  KEY `idx_photo_plan_generation_user_created` (`user_id`, `created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
