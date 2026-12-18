-- ============================================================================
--  广告位表（internal/ad 领域）
--
--  公开接口：GET /ad/list?position=app_banner      （无需登录，桌面端轮播位）
--  后台接口：/ad/manage/*                          （需要 ad:manage:* 权限）
--
--  生产环境（DB_AUTO_MIGRATE=false）用本脚本建表；
--  开发环境可以依赖启动时的 GORM AutoMigrate。
--
--  执行：mysql -u root -p fd_website < sql/ads.sql
-- ============================================================================

CREATE TABLE IF NOT EXISTS `ads` (
  `id`          INT          NOT NULL AUTO_INCREMENT COMMENT '主键',
  `title`       VARCHAR(128) NOT NULL DEFAULT ''  COMMENT '广告标题',
  `image_url`   VARCHAR(512) NOT NULL             COMMENT '图片地址（OBS/CDN 绝对地址或站内相对路径）',
  `link_url`    VARCHAR(512) NOT NULL DEFAULT ''  COMMENT '点击跳转地址，空表示不可点击',
  `position`    VARCHAR(64)  NOT NULL DEFAULT 'app_banner' COMMENT '广告位标识：app_banner=文件找回客户端，web_home=官网首页',
  `sort`        INT          NOT NULL DEFAULT 0   COMMENT '同广告位内排序，小的在前',
  `status`      TINYINT      NOT NULL DEFAULT 1   COMMENT '1=启用 0=停用',
  `start_time`  VARCHAR(32)  NOT NULL DEFAULT ''  COMMENT '投放开始时间，空=立即生效',
  `end_time`    VARCHAR(32)  NOT NULL DEFAULT ''  COMMENT '投放结束时间，空=长期有效',
  `remark`      VARCHAR(255) NOT NULL DEFAULT ''  COMMENT '备注',
  `create_time` VARCHAR(32)  NOT NULL DEFAULT ''  COMMENT '创建时间',
  `update_time` VARCHAR(32)  NOT NULL DEFAULT ''  COMMENT '更新时间',
  PRIMARY KEY (`id`),
  KEY `idx_ads_position_status` (`position`, `status`),
  KEY `idx_ads_create_time` (`create_time`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='轮播广告位（客户端 / 官网读取）';

-- ── 后台菜单：设置 -> 广告管理（component=Ad，页面 src/pages/System/Ad）────────
-- 正常情况下无需手工执行：服务启动时会由 EnsureAdMenu 幂等写入并授权给超级管理员。
-- 若 DB_AUTO_MIGRATE=false 且希望手工补菜单，可参考下面语句（父级 id 按实际库里
-- 「设置」目录的 id 调整，通常是 4）：
--
-- INSERT INTO `sys_menu` (`parentId`, `component`, `name`, `url`, `perms`, `type`,
--                         `icon`, `orderNum`, `isShow`, `status`, `createTime`, `updateTime`, `remark`)
-- SELECT `id`, 'Ad', '广告管理', '/system/ad', 'ad:manage:*', 'M',
--        '', 6, 1, 1, NOW(), NOW(), '客户端/官网轮播广告位'
-- FROM `sys_menu` WHERE `component` = 'Setting' ORDER BY `id` LIMIT 1;
