-- 本地工具导出授权：仅保存元数据、签名授权记录、配额与导出日志，
-- 不保存任何用户图片、透明图层或合成结果。

CREATE TABLE IF NOT EXISTS `gadget_export_authorizations` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `token_id` varchar(64) NOT NULL,
  `user_id` bigint NOT NULL,
  `module` varchar(32) NOT NULL DEFAULT 'cutout_grid',
  `export_mode` varchar(16) NOT NULL,
  `target_width` int NOT NULL DEFAULT 0,
  `target_height` int NOT NULL DEFAULT 0,
  `grid_count` int NOT NULL DEFAULT 9,
  `want_original_quality` tinyint(1) NOT NULL DEFAULT 0,
  `is_pro` tinyint(1) NOT NULL DEFAULT 0,
  `max_long_edge` int NOT NULL DEFAULT 0,
  `allow_zip` tinyint(1) NOT NULL DEFAULT 0,
  `watermark_enabled` tinyint(1) NOT NULL DEFAULT 0,
  `watermark_text` varchar(128) NOT NULL DEFAULT '',
  `watermark_opacity` double NOT NULL DEFAULT 0,
  `status` varchar(16) NOT NULL DEFAULT 'issued',
  `expires_at` bigint NOT NULL DEFAULT 0,
  `created_at` varchar(32) NOT NULL DEFAULT '',
  `confirmed_at` varchar(32) NOT NULL DEFAULT '',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_gadget_export_token` (`token_id`),
  KEY `idx_gadget_auth_user_status` (`user_id`, `status`),
  KEY `idx_gadget_export_authorizations_expires_at` (`expires_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE IF NOT EXISTS `gadget_export_daily_usage` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `user_id` bigint NOT NULL,
  `usage_date` varchar(10) NOT NULL,
  `used_count` int NOT NULL DEFAULT 0,
  `updated_at` varchar(32) NOT NULL DEFAULT '',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_gadget_export_usage_day` (`user_id`, `usage_date`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE IF NOT EXISTS `gadget_export_logs` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `authorization_id` bigint unsigned NOT NULL,
  `token_id` varchar(64) NOT NULL,
  `user_id` bigint NOT NULL,
  `module` varchar(32) NOT NULL,
  `export_mode` varchar(16) NOT NULL,
  `target_width` int NOT NULL DEFAULT 0,
  `target_height` int NOT NULL DEFAULT 0,
  `grid_count` int NOT NULL DEFAULT 9,
  `want_original_quality` tinyint(1) NOT NULL DEFAULT 0,
  `is_pro` tinyint(1) NOT NULL DEFAULT 0,
  `max_long_edge` int NOT NULL DEFAULT 0,
  `allow_zip` tinyint(1) NOT NULL DEFAULT 0,
  `watermark_enabled` tinyint(1) NOT NULL DEFAULT 0,
  `watermark_text` varchar(128) NOT NULL DEFAULT '',
  `watermark_opacity` double NOT NULL DEFAULT 0,
  `created_at` varchar(32) NOT NULL DEFAULT '',
  PRIMARY KEY (`id`),
  KEY `idx_gadget_export_logs_authorization_id` (`authorization_id`),
  KEY `idx_gadget_export_logs_token_id` (`token_id`),
  KEY `idx_gadget_export_logs_user_id` (`user_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
