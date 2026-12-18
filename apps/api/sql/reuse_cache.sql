-- 通用结果复用缓存：相同用户 + 模块 + 内容哈希直接返回历史数据，避免重复解析或调用 AI。
CREATE TABLE IF NOT EXISTS `reuse_cache` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `user_id` bigint NOT NULL,
  `module` varchar(64) NOT NULL,
  `cache_key` varchar(64) NOT NULL,
  `payload_json` longtext,
  `model` varchar(100) NOT NULL DEFAULT '',
  `prompt_tokens` int NOT NULL DEFAULT 0,
  `completion_tokens` int NOT NULL DEFAULT 0,
  `created_at` varchar(32) NOT NULL DEFAULT '',
  `updated_at` varchar(32) NOT NULL DEFAULT '',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_reuse_scope` (`user_id`, `module`, `cache_key`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
