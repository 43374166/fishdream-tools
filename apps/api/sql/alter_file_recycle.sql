-- 文件回收站字段迁移（对已存在的数据库执行一次；fd_website 库）
-- 说明：fish-dream-go 后端使用 GORM AutoMigrate 会自动补列，此脚本供手工执行/备份用。

ALTER TABLE `file_info`
  ADD COLUMN `is_deleted` tinyint NOT NULL DEFAULT 0 COMMENT '0 正常 1 回收站',
  ADD COLUMN `deleted_at` varchar(32) DEFAULT '' COMMENT '进入回收站时间',
  MODIFY COLUMN `url` varchar(500) NOT NULL COMMENT '访问URL';

-- 左侧导航：把「文件管理」菜单挂到「设置」目录(id=4, component='Setting')下
INSERT INTO `sys_menu` (`parentId`,`component`,`name`,`url`,`perms`,`type`,`icon`,`orderNum`,`isShow`,`status`,`remark`)
SELECT id, 'File', '文件管理', '/system/file', '', 'M', '', 5, 1, 1, '文件管理(上传到OBS)'
FROM `sys_menu` WHERE `name` = '设置' ORDER BY id LIMIT 1;
