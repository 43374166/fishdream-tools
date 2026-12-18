-- ============================================================
-- 激活码签发（ECDSA P-256 / SHA-256，裸 r||s + base64url）
-- 表结构由 GORM AutoMigrate 自动创建（models.License），
-- 本文件用于手工建表 / 排查 / 在别的库上补记录。
-- ============================================================

-- 1) 签发记录表（bootstrap 时 database.InitDB 会 AutoMigrate，通常无需手工执行）
CREATE TABLE IF NOT EXISTS `license_records` (
  `id`           int NOT NULL AUTO_INCREMENT COMMENT '主键',
  `buyer`        varchar(64)  NOT NULL COMMENT '买家编号，如 A-0007',
  `name`         varchar(128) NOT NULL DEFAULT '' COMMENT '买家名称',
  `machine`      varchar(32)  NOT NULL DEFAULT '' COMMENT '机器码，16 位小写十六进制；空=不绑定',
  `issued`       varchar(16)  NOT NULL COMMENT '签发日期 YYYY-MM-DD',
  `expires`      varchar(16)  NOT NULL DEFAULT '' COMMENT '到期日期 YYYY-MM-DD；空=永久',
  `license_code` text         NOT NULL COMMENT '激活码 base64url(payload).base64url(签名)',
  `payload`      text         NOT NULL COMMENT '被签名的原始 JSON 字节',
  `remark`       varchar(255) NOT NULL DEFAULT '' COMMENT '备注（渠道/订单号等）',
  `user_id`      int          NOT NULL DEFAULT 0 COMMENT '签发人（后台用户 ID）',
  `create_time`  varchar(32)  DEFAULT NULL COMMENT '创建时间',
  `update_time`  varchar(32)  DEFAULT NULL COMMENT '更新时间',
  PRIMARY KEY (`id`),
  KEY `idx_license_buyer`   (`buyer`),
  KEY `idx_license_machine` (`machine`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='激活码签发记录';

-- 2) 后台菜单：小工具(Gadgets) -> 激活码签发。
--    服务启动时 database.ensureLicenseMenu() 会幂等写入同样的一条，
--    这里保留 SQL 便于手工补写或在别的环境同步。
INSERT INTO `sys_menu` (`parentId`, `component`, `name`, `url`, `perms`, `type`, `icon`, `orderNum`, `isShow`, `status`, `createTime`, `updateTime`, `remark`)
SELECT g.`id`, 'License', '激活码签发', '/license', '', 'M', '', 10, 1, 1, NOW(), NOW(), '激活码签发（ECDSA P-256 / SHA-256，裸 r||s）'
FROM `sys_menu` g
WHERE g.`component` = 'Gadgets'
  AND NOT EXISTS (
    SELECT 1 FROM (SELECT * FROM `sys_menu`) m
    WHERE m.`component` = 'License' AND m.`parentId` = g.`id`
  );

-- 3) 授权给超级管理员角色（与 AddMenu 行为一致：role_id = 2）
INSERT INTO `sys_role_menu` (`role_id`, `menu_id`)
SELECT 2, m.`id`
FROM `sys_menu` m
WHERE m.`component` = 'License'
  AND NOT EXISTS (
    SELECT 1 FROM (SELECT * FROM `sys_role_menu`) rm
    WHERE rm.`role_id` = 2 AND rm.`menu_id` = m.`id`
  );
