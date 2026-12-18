-- ============================================================================
--  20261025_notification_operation_log.sql
--
--  站内通知 + 操作日志：
--    1. sys_notification       通知本体（广播）
--    2. sys_notification_read  每人已读 / 隐藏状态
--    3. sys_operation_log      后台写操作审计日志
--    4. 字典：通知类型 / 通知级别 / 操作模块 / 操作动作
--    5. 菜单：系统管理 → 操作日志
--
--  说明：
--    · 全部语句幂等（IF NOT EXISTS / NOT EXISTS），可重复执行；
--    · 时间字段沿用项目约定，用 varchar 存 'YYYY-MM-DD HH:MM:SS'；
--    · 兼容 MySQL 8.0 / 8.4。
-- ============================================================================

-- ── 1. 通知本体 ─────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS `sys_notification` (
  `id`           BIGINT       NOT NULL AUTO_INCREMENT COMMENT '通知ID',
  `title`        VARCHAR(200) NOT NULL DEFAULT '' COMMENT '标题',
  `content`      VARCHAR(1000) NOT NULL DEFAULT '' COMMENT '正文',
  `type`         VARCHAR(32)  NOT NULL DEFAULT 'system' COMMENT '类型：字典 sys_notice_type',
  `level`        VARCHAR(16)  NOT NULL DEFAULT 'info' COMMENT '级别：字典 sys_notice_level',
  `biz_type`     VARCHAR(32)  NOT NULL DEFAULT '' COMMENT '关联业务类型',
  `biz_id`       VARCHAR(64)  NOT NULL DEFAULT '' COMMENT '关联业务ID',
  `link`         VARCHAR(255) NOT NULL DEFAULT '' COMMENT '点击跳转的前端路由',
  `publisher_id` BIGINT       NOT NULL DEFAULT 0 COMMENT '发布人ID（0=系统）',
  `publisher`    VARCHAR(64)  NOT NULL DEFAULT '' COMMENT '发布人用户名',
  `create_time`  VARCHAR(32)  NOT NULL DEFAULT '' COMMENT '创建时间',
  PRIMARY KEY (`id`),
  KEY `idx_notification_type` (`type`),
  KEY `idx_notification_create_time` (`create_time`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='站内通知';

-- ── 2. 每人已读 / 隐藏状态 ──────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS `sys_notification_read` (
  `notification_id` BIGINT      NOT NULL COMMENT '通知ID',
  `user_id`         BIGINT      NOT NULL COMMENT '用户ID',
  `is_read`         TINYINT     NOT NULL DEFAULT 0 COMMENT '是否已读：0否 1是',
  `is_hidden`       TINYINT     NOT NULL DEFAULT 0 COMMENT '是否隐藏：0否 1是',
  `read_time`       VARCHAR(32) NOT NULL DEFAULT '' COMMENT '已读时间',
  `update_time`     VARCHAR(32) NOT NULL DEFAULT '' COMMENT '更新时间',
  PRIMARY KEY (`notification_id`, `user_id`),
  KEY `idx_notification_read_user` (`user_id`, `is_read`, `is_hidden`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='通知已读状态';

-- ── 3. 操作日志 ─────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS `sys_operation_log` (
  `id`           BIGINT       NOT NULL AUTO_INCREMENT COMMENT '日志ID',
  `user_id`      BIGINT       NOT NULL DEFAULT 0 COMMENT '操作人ID',
  `username`     VARCHAR(64)  NOT NULL DEFAULT '' COMMENT '操作人用户名',
  `module`       VARCHAR(32)  NOT NULL DEFAULT '' COMMENT '业务模块：字典 sys_oper_module',
  `action`       VARCHAR(32)  NOT NULL DEFAULT '' COMMENT '动作：字典 sys_oper_action',
  `method`       VARCHAR(10)  NOT NULL DEFAULT '' COMMENT 'HTTP 方法',
  `path`         VARCHAR(255) NOT NULL DEFAULT '' COMMENT '请求路径',
  `query`        VARCHAR(500) NOT NULL DEFAULT '' COMMENT '查询串',
  `ip`           VARCHAR(64)  NOT NULL DEFAULT '' COMMENT '来源IP',
  `user_agent`   VARCHAR(255) NOT NULL DEFAULT '' COMMENT '浏览器UA',
  `status`       TINYINT      NOT NULL DEFAULT 1 COMMENT '结果：0失败 1成功',
  `http_status`  INT          NOT NULL DEFAULT 200 COMMENT 'HTTP 状态码',
  `duration_ms`  BIGINT       NOT NULL DEFAULT 0 COMMENT '耗时（毫秒）',
  `request_body` TEXT         NULL COMMENT '请求体（脱敏 + 截断 4KB）',
  `error_msg`    VARCHAR(500) NOT NULL DEFAULT '' COMMENT '错误信息',
  `create_time`  VARCHAR(32)  NOT NULL DEFAULT '' COMMENT '创建时间',
  PRIMARY KEY (`id`),
  KEY `idx_operlog_user` (`username`),
  KEY `idx_operlog_module` (`module`),
  KEY `idx_operlog_action` (`action`),
  KEY `idx_operlog_status` (`status`),
  KEY `idx_operlog_create_time` (`create_time`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='操作日志';

-- ── 4. 字典类型 ─────────────────────────────────────────────────────────────
INSERT INTO `sys_dict_type` (`dictName`, `dictType`, `remark`, `createdAt`, `updatedAt`)
SELECT '通知类型', 'sys_notice_type', '站内通知分类：系统 / 留言 / 订单 / 安全', NOW(), NOW()
WHERE NOT EXISTS (SELECT 1 FROM `sys_dict_type` WHERE `dictType` = 'sys_notice_type');

INSERT INTO `sys_dict_type` (`dictName`, `dictType`, `remark`, `createdAt`, `updatedAt`)
SELECT '通知级别', 'sys_notice_level', '站内通知的视觉级别：提示 / 成功 / 警告 / 严重', NOW(), NOW()
WHERE NOT EXISTS (SELECT 1 FROM `sys_dict_type` WHERE `dictType` = 'sys_notice_level');

INSERT INTO `sys_dict_type` (`dictName`, `dictType`, `remark`, `createdAt`, `updatedAt`)
SELECT '操作模块', 'sys_oper_module', '操作日志的业务模块', NOW(), NOW()
WHERE NOT EXISTS (SELECT 1 FROM `sys_dict_type` WHERE `dictType` = 'sys_oper_module');

INSERT INTO `sys_dict_type` (`dictName`, `dictType`, `remark`, `createdAt`, `updatedAt`)
SELECT '操作动作', 'sys_oper_action', '操作日志的动作类型', NOW(), NOW()
WHERE NOT EXISTS (SELECT 1 FROM `sys_dict_type` WHERE `dictType` = 'sys_oper_action');

INSERT INTO `sys_dict_type` (`dictName`, `dictType`, `remark`, `createdAt`, `updatedAt`)
SELECT '操作结果', 'sys_oper_result', '操作日志的执行结果：成功 / 失败', NOW(), NOW()
WHERE NOT EXISTS (SELECT 1 FROM `sys_dict_type` WHERE `dictType` = 'sys_oper_result');

-- ── 5. 字典数据 ─────────────────────────────────────────────────────────────
-- 通知类型
INSERT INTO `sys_dict_data` (`dictTypeId`, `dictLabel`, `dictValue`, `dictSort`, `listClass`, `isDefault`, `remark`, `createdAt`, `updatedAt`)
SELECT t.id, v.label, v.value, v.sort, v.color, 'N', '', NOW(), NOW()
FROM `sys_dict_type` t
JOIN (
  SELECT 'system'   AS value, '系统'   AS label, 1 AS sort, 'blue'   AS color
  UNION ALL SELECT 'website', '官网留言', 2, 'green'
  UNION ALL SELECT 'order',   '工厂订单', 3, 'orange'
  UNION ALL SELECT 'security','安全提醒', 4, 'red'
) v
WHERE t.dictType = 'sys_notice_type'
  AND NOT EXISTS (SELECT 1 FROM `sys_dict_data` d WHERE d.dictTypeId = t.id AND d.dictValue = v.value);

-- 通知级别
INSERT INTO `sys_dict_data` (`dictTypeId`, `dictLabel`, `dictValue`, `dictSort`, `listClass`, `isDefault`, `remark`, `createdAt`, `updatedAt`)
SELECT t.id, v.label, v.value, v.sort, v.color, 'N', '', NOW(), NOW()
FROM `sys_dict_type` t
JOIN (
  SELECT 'info'    AS value, '提示' AS label, 1 AS sort, 'blue'   AS color
  UNION ALL SELECT 'success', '成功', 2, 'green'
  UNION ALL SELECT 'warning', '警告', 3, 'orange'
  UNION ALL SELECT 'danger',  '严重', 4, 'red'
) v
WHERE t.dictType = 'sys_notice_level'
  AND NOT EXISTS (SELECT 1 FROM `sys_dict_data` d WHERE d.dictTypeId = t.id AND d.dictValue = v.value);

-- 操作模块（与 internal/operationlog 的 resolveModule 输出一一对应）
INSERT INTO `sys_dict_data` (`dictTypeId`, `dictLabel`, `dictValue`, `dictSort`, `listClass`, `isDefault`, `remark`, `createdAt`, `updatedAt`)
SELECT t.id, v.label, v.value, v.sort, 'white', 'N', '', NOW(), NOW()
FROM `sys_dict_type` t
JOIN (
  SELECT 'auth'         AS value, '登录认证' AS label, 1  AS sort
  UNION ALL SELECT 'user',        '用户',     2
  UNION ALL SELECT 'role',        '角色',     3
  UNION ALL SELECT 'menu',        '菜单',     4
  UNION ALL SELECT 'dict',        '字典',     5
  UNION ALL SELECT 'dept',        '部门',     6
  UNION ALL SELECT 'file',        '文件',     7
  UNION ALL SELECT 'upload',      '上传',     8
  UNION ALL SELECT 'order',       '订单',     9
  UNION ALL SELECT 'license',     '激活码',  10
  UNION ALL SELECT 'ad',          '广告',    11
  UNION ALL SELECT 'website',     '官网留言',12
  UNION ALL SELECT 'notification','通知',    13
  UNION ALL SELECT 'operlog',     '操作日志',14
  UNION ALL SELECT 'system',      '系统',    15
  UNION ALL SELECT 'other',       '其它',    99
) v
WHERE t.dictType = 'sys_oper_module'
  AND NOT EXISTS (SELECT 1 FROM `sys_dict_data` d WHERE d.dictTypeId = t.id AND d.dictValue = v.value);

-- 操作动作
INSERT INTO `sys_dict_data` (`dictTypeId`, `dictLabel`, `dictValue`, `dictSort`, `listClass`, `isDefault`, `remark`, `createdAt`, `updatedAt`)
SELECT t.id, v.label, v.value, v.sort, v.color, 'N', '', NOW(), NOW()
FROM `sys_dict_type` t
JOIN (
  SELECT 'create' AS value, '新增' AS label, 1 AS sort, 'green'  AS color
  UNION ALL SELECT 'update', '修改', 2, 'blue'
  UNION ALL SELECT 'delete', '删除', 3, 'red'
  UNION ALL SELECT 'login',  '登录', 4, 'purple'
  UNION ALL SELECT 'read',   '已读', 5, 'grey'
  UNION ALL SELECT 'other',  '其它', 9, 'white'
) v
WHERE t.dictType = 'sys_oper_action'
  AND NOT EXISTS (SELECT 1 FROM `sys_dict_data` d WHERE d.dictTypeId = t.id AND d.dictValue = v.value);

-- 操作结果
INSERT INTO `sys_dict_data` (`dictTypeId`, `dictLabel`, `dictValue`, `dictSort`, `listClass`, `isDefault`, `remark`, `createdAt`, `updatedAt`)
SELECT t.id, v.label, v.value, v.sort, v.color, 'N', '', NOW(), NOW()
FROM `sys_dict_type` t
JOIN (
  SELECT '1' AS value, '成功' AS label, 1 AS sort, 'green' AS color
  UNION ALL SELECT '0', '失败', 2, 'red'
) v
WHERE t.dictType = 'sys_oper_result'
  AND NOT EXISTS (SELECT 1 FROM `sys_dict_data` d WHERE d.dictTypeId = t.id AND d.dictValue = v.value);

-- ── 6. 菜单：系统管理 → 操作日志 ────────────────────────────────────────────
INSERT INTO `sys_menu`
  (`parentId`, `component`, `name`, `url`, `perms`, `type`, `icon`, `orderNum`, `isShow`, `status`, `createTime`, `updateTime`, `remark`)
SELECT 4, 'OperationLog', '操作日志', '/system/operation-log', 'system:operlog:*', 'M', 'semi:IconHistory', 6, 1, 1, NOW(), NOW(), '后台写操作审计日志'
WHERE NOT EXISTS (SELECT 1 FROM `sys_menu` WHERE `component` = 'OperationLog');

-- 超级管理员角色默认可见
INSERT IGNORE INTO `sys_role_menu` (`role_id`, `menu_id`)
SELECT r.role_id, m.id
FROM `sys_role` r
JOIN `sys_menu` m ON m.component = 'OperationLog'
WHERE r.role_key = 'superadmin';

-- ── 7. 初始化两条通知（仅当通知表为空）──────────────────────────────────────
INSERT INTO `sys_notification`
  (`title`, `content`, `type`, `level`, `biz_type`, `biz_id`, `link`, `publisher_id`, `publisher`, `create_time`)
SELECT '消息通知已启用',
       '官网留言、系统公告等消息会实时出现在右上角铃铛里，支持已读与清空。',
       'system', 'success', 'system', 'welcome', '', 0, 'system',
       DATE_FORMAT(NOW(), '%Y-%m-%d %H:%i:%s')
WHERE NOT EXISTS (SELECT 1 FROM `sys_notification`);

INSERT INTO `sys_notification`
  (`title`, `content`, `type`, `level`, `biz_type`, `biz_id`, `link`, `publisher_id`, `publisher`, `create_time`)
SELECT '操作日志已启用',
       '后台的新增 / 修改 / 删除操作会记录到「系统管理 → 操作日志」，可筛选、查看详情。',
       'system', 'info', 'system', 'operlog-welcome', '/system/operation-log', 0, 'system',
       DATE_FORMAT(NOW(), '%Y-%m-%d %H:%i:%s')
WHERE NOT EXISTS (SELECT 1 FROM `sys_notification` WHERE `biz_id` = 'operlog-welcome');
