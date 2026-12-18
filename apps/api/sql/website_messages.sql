-- ============================================================
-- 反馈意见（工具内反馈 + 官网联系表单 -> 后台「反馈意见」）
--
-- 表结构由 GORM AutoMigrate 自动创建（internal/website/model.go 的 Message），
-- 服务启动时会逐表迁移（internal/bootstrap/database.go）；
-- 本文件用于手工建表 / 排查 / 在别的库上补记录。
--
-- 索引名与 GORM 默认命名保持一致（idx_<表名>_<列名>），
-- 否则 AutoMigrate 会在同一列上再建一个同名索引，造成重复索引。
-- ============================================================

-- 1) 留言表
CREATE TABLE IF NOT EXISTS `website_messages` (
  `id`           int          NOT NULL AUTO_INCREMENT COMMENT '主键',
  `user_id`      bigint       NOT NULL DEFAULT 0 COMMENT '提交用户 ID（官网匿名留言为 0）',
  `username`     varchar(64)  NOT NULL DEFAULT '' COMMENT '提交用户名',
  `name`         varchar(64)  NOT NULL DEFAULT '' COMMENT '联系人姓名',
  `phone`        varchar(32)  NOT NULL DEFAULT '' COMMENT '联系电话',
  `contact`      varchar(128) NOT NULL DEFAULT '' COMMENT '反馈联系方式（邮箱 / QQ / 手机号）',
  `company`      varchar(128) NOT NULL DEFAULT '' COMMENT '公司名称（可选）',
  `demand_types` varchar(255) NOT NULL DEFAULT '' COMMENT '需求类型，逗号分隔，如 Web,小程序',
  `message`      text         NOT NULL COMMENT '反馈内容 / 需求描述',
  `source`       varchar(64)  NOT NULL DEFAULT '官网' COMMENT '来源（鱼梦工具 / 官网等）',
  `page_url`     varchar(512) NOT NULL DEFAULT '' COMMENT '提交页面地址',
  `ip`           varchar(64)  NOT NULL DEFAULT '' COMMENT '提交来源 IP',
  `user_agent`   varchar(255) NOT NULL DEFAULT '' COMMENT '浏览器 UA',
  `status`       tinyint      NOT NULL DEFAULT 0 COMMENT '处理状态：0=待处理 1=已处理 2=已关闭',
  `remark`       varchar(255) NOT NULL DEFAULT '' COMMENT '处理备注',
  `create_time`  varchar(32)  NOT NULL DEFAULT '' COMMENT '创建时间',
  `update_time`  varchar(32)  NOT NULL DEFAULT '' COMMENT '更新时间',
  PRIMARY KEY (`id`),
  KEY `idx_website_messages_user_id`     (`user_id`),
  KEY `idx_website_messages_username`    (`username`),
  KEY `idx_website_messages_phone`       (`phone`),
  KEY `idx_website_messages_status`      (`status`),
  KEY `idx_website_messages_create_time` (`create_time`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='反馈意见与官网联系留言';

-- 2) 后台菜单：一级菜单「反馈意见」。
--    服务启动时 bootstrap.EnsureWebsiteMenu() 会幂等写入同样的一条，
--    这里保留 SQL 便于手工补写或在别的环境同步。
--    一级菜单的父节点是 sys_menu 里的根目录（parentId = 0 的 Root），此处不硬编码 id。
INSERT INTO `sys_menu` (`parentId`, `component`, `name`, `url`, `perms`, `type`, `icon`, `orderNum`, `isShow`, `status`, `createTime`, `updateTime`, `remark`)
SELECT r.`id`, 'Message', '反馈意见', '/website/message', 'website:message:*', 'M', '', 6, 1, 1, NOW(), NOW(),
       '用户反馈意见与官网联系留言（POST /feedback/submit、/website/contact）'
FROM `sys_menu` r
WHERE r.`parentId` = 0
  AND NOT EXISTS (
    SELECT 1 FROM (SELECT * FROM `sys_menu`) m WHERE m.`url` = '/website/message'
  )
ORDER BY r.`id` ASC
LIMIT 1;

-- 3) 授权给超级管理员角色（按 role_key 解析，避免硬编码 role_id）
INSERT INTO `sys_role_menu` (`role_id`, `menu_id`)
SELECT ro.`role_id`, m.`id`
FROM `sys_role` ro
JOIN `sys_menu` m ON m.`url` = '/website/message'
WHERE ro.`role_key` = 'superadmin'
  AND ro.`del_flag` = '0'
  AND NOT EXISTS (
    SELECT 1 FROM (SELECT * FROM `sys_role_menu`) rm
    WHERE rm.`role_id` = ro.`role_id` AND rm.`menu_id` = m.`id`
  );
