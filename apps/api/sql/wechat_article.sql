-- 公众号 AI 排版：用户素材元数据。
-- 图片二进制不落库；真实上传由后端代理微信 media/uploadimg，mock 模式保存占位 URL。

CREATE TABLE IF NOT EXISTS `wechat_article_assets` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `asset_id` varchar(64) NOT NULL,
  `user_id` bigint NOT NULL,
  `filename` varchar(180) NOT NULL,
  `wx_url` varchar(512) NOT NULL,
  `width` int NOT NULL DEFAULT 0,
  `height` int NOT NULL DEFAULT 0,
  `status` varchar(16) NOT NULL,
  `created_at` varchar(32) NOT NULL DEFAULT '',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_wechat_asset_id` (`asset_id`),
  KEY `idx_wechat_asset_user_created` (`user_id`, `created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- 公众号 AI 排版：用户自动保存草稿。
-- 正文保存富文本 HTML，图片通过 data-asset-id 关联素材表，前端恢复后重新绑定地址。

CREATE TABLE IF NOT EXISTS `wechat_article_drafts` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `draft_id` varchar(64) NOT NULL,
  `user_id` bigint NOT NULL,
  `title` varchar(160) NOT NULL DEFAULT '',
  `html` longtext NOT NULL,
  `theme` varchar(32) NOT NULL DEFAULT 'minimal',
  `theme_config` varchar(512) NOT NULL DEFAULT '',
  `topic` varchar(255) NOT NULL DEFAULT '',
  `outline` text NOT NULL,
  `tone` varchar(32) NOT NULL DEFAULT 'friendly',
  `word_count` int NOT NULL DEFAULT 0,
  `created_at` varchar(32) NOT NULL DEFAULT '',
  `updated_at` varchar(32) NOT NULL DEFAULT '',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_wechat_draft_id` (`draft_id`),
  KEY `idx_wechat_draft_user_updated` (`user_id`, `updated_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- 公众号 AI 排版：AI 生成记录（保存结构化 blocks，可再次渲染与恢复）。

CREATE TABLE IF NOT EXISTS `wechat_article_generations` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `generation_id` varchar(64) NOT NULL,
  `user_id` bigint NOT NULL,
  `title` varchar(160) NOT NULL DEFAULT '',
  `topic` varchar(255) NOT NULL DEFAULT '',
  `outline` text NOT NULL,
  `tone` varchar(32) NOT NULL DEFAULT 'friendly',
  `theme` varchar(32) NOT NULL DEFAULT 'minimal',
  `blocks_json` longtext NOT NULL,
  `model` varchar(100) NOT NULL DEFAULT '',
  `mock` tinyint(1) NOT NULL DEFAULT 0,
  `cached` tinyint(1) NOT NULL DEFAULT 0,
  `word_count` int NOT NULL DEFAULT 0,
  `created_at` varchar(32) NOT NULL DEFAULT '',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_wechat_generation_id` (`generation_id`),
  KEY `idx_wechat_generation_user_created` (`user_id`, `created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
