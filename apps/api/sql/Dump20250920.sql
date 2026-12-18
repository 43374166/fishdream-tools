-- MySQL dump 10.13  Distrib 8.0.34, for Win64 (x86_64)
--
-- Host: 127.0.0.1    Database: fd_website
-- ------------------------------------------------------
-- Server version	8.0.35

/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!50503 SET NAMES utf8 */;
/*!40103 SET @OLD_TIME_ZONE=@@TIME_ZONE */;
/*!40103 SET TIME_ZONE='+00:00' */;
/*!40014 SET @OLD_UNIQUE_CHECKS=@@UNIQUE_CHECKS, UNIQUE_CHECKS=0 */;
/*!40014 SET @OLD_FOREIGN_KEY_CHECKS=@@FOREIGN_KEY_CHECKS, FOREIGN_KEY_CHECKS=0 */;
/*!40101 SET @OLD_SQL_MODE=@@SQL_MODE, SQL_MODE='NO_AUTO_VALUE_ON_ZERO' */;
/*!40111 SET @OLD_SQL_NOTES=@@SQL_NOTES, SQL_NOTES=0 */;

--
-- Table structure for table `orders`
--

DROP TABLE IF EXISTS `orders`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `orders` (
  `id` int NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  `order_no` varchar(255) DEFAULT NULL COMMENT '订单编号',
  `total_count` varchar(50) DEFAULT NULL COMMENT '原料总数',
  `model` int DEFAULT NULL COMMENT '机型',
  `warp_count` varchar(20) DEFAULT NULL COMMENT '经纱个数',
  `warp_weight` varchar(20) DEFAULT NULL COMMENT '经纱克重',
  `warp_sets` varchar(20) DEFAULT NULL COMMENT '经纱付数',
  `single_set_time` varchar(20) DEFAULT NULL COMMENT '单付经纱消耗时间',
  `startup_days` varchar(20) DEFAULT NULL COMMENT '单经开机消耗天数',
  `multi_set_time` varchar(20) DEFAULT NULL COMMENT '多付经纱消耗时间',
  `weft_weight` varchar(20) DEFAULT NULL COMMENT '纬纱重量',
  `specification` varchar(100) DEFAULT NULL COMMENT '规格',
  `batch_no` varchar(50) DEFAULT NULL COMMENT '批号',
  `twist_direction` varchar(10) DEFAULT NULL COMMENT '捻向',
  `spindle_speed` int DEFAULT NULL COMMENT '锭速',
  `twist` decimal(10,2) DEFAULT NULL COMMENT '捻度',
  `draw_ratio` float DEFAULT NULL COMMENT '拉比',
  `feed_roller` varchar(20) DEFAULT NULL COMMENT '喂入罗拉(i)',
  `twist_i` varchar(20) DEFAULT NULL COMMENT '捻度(i)',
  `winding_i` varchar(20) DEFAULT NULL COMMENT '卷取(i)',
  `A1` varchar(20) DEFAULT NULL COMMENT 'A1',
  `A2` varchar(20) DEFAULT NULL COMMENT 'A2',
  `A3` varchar(20) DEFAULT NULL COMMENT 'A3',
  `A4` varchar(20) DEFAULT NULL COMMENT 'A4',
  `B1` varchar(20) DEFAULT NULL COMMENT 'B1',
  `B2` varchar(20) DEFAULT NULL COMMENT 'B2',
  `B3` varchar(20) DEFAULT NULL COMMENT 'B3',
  `B4` varchar(20) DEFAULT NULL COMMENT 'B4',
  `C1` varchar(20) DEFAULT NULL COMMENT 'C1',
  `C2` varchar(20) DEFAULT NULL COMMENT 'C2',
  `C3` varchar(20) DEFAULT NULL COMMENT 'C3',
  `C4` varchar(20) DEFAULT NULL COMMENT 'C4',
  `spandex_denier` varchar(20) DEFAULT NULL COMMENT '氨纶纤度',
  `nylon_denier` varchar(20) DEFAULT NULL COMMENT '锦纶纤度',
  `nylon_batch_no` varchar(50) DEFAULT NULL COMMENT '锦纶批号',
  `nylon_tube_color` varchar(50) DEFAULT NULL COMMENT '锦纶纸管颜色',
  `nylon_twist_direction` varchar(10) DEFAULT NULL COMMENT '锦纶捻向',
  `spandex_batch_no` varchar(50) DEFAULT NULL COMMENT '氨纶批号',
  `spandex_tube_color` varchar(50) DEFAULT NULL COMMENT '氨纶纸管颜色',
  `aluminum_tube_size` varchar(20) DEFAULT NULL COMMENT '铝管尺寸',
  `down_tube_counter` varchar(20) DEFAULT NULL COMMENT '落筒计长器',
  `finished_roll_weight` varchar(20) DEFAULT NULL COMMENT '成品卷重',
  `set_timer` varchar(20) DEFAULT NULL COMMENT '设定计时器',
  `guide_position` varchar(50) DEFAULT NULL COMMENT '导丝器位置',
  `finished_tube_color` varchar(50) DEFAULT NULL COMMENT '成品纸管颜色',
  `start_time` datetime DEFAULT NULL COMMENT '上机时间',
  `end_time` datetime DEFAULT NULL COMMENT '下机时间',
  `daily_output` varchar(20) DEFAULT NULL COMMENT '台日产量',
  `monthly_output` varchar(20) DEFAULT NULL COMMENT '台月产量',
  `standard_length` int DEFAULT '9000' COMMENT '标准长度',
  `weight_conversion` int DEFAULT '1000' COMMENT '重量换算',
  `comprehensive_denier` varchar(20) DEFAULT NULL COMMENT '综合纤度',
  `output_speed` varchar(20) DEFAULT NULL COMMENT '出线速度',
  `time_days` int DEFAULT '1440' COMMENT '时间天数(分)',
  `time_months` int DEFAULT NULL COMMENT '时间月数',
  `remark` text COMMENT '备注',
  `create_time` datetime DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  `update_time` datetime DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  PRIMARY KEY (`id`),
  UNIQUE KEY `id_UNIQUE` (`id`),
  KEY `idx_order_no` (`order_no`),
  KEY `idx_batch_no` (`batch_no`)
) ENGINE=InnoDB AUTO_INCREMENT=4 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='订单表';
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `orders`
--

LOCK TABLES `orders` WRITE;
/*!40000 ALTER TABLE `orders` DISABLE KEYS */;
INSERT INTO `orders` VALUES (3,'4070/68F恒申消光DTY+40D可龙4101  工艺：捻度800+拉比3.3   经纱：1430个筒子*780克   纬纱配650KG','1500KG',216,'1430','780','1','9.02','5','9.02','650kg','4070/68F','aKHsHDDF','z',11800,800.00,3.3,'1.4171','1.6825','1.0000','56','62','62','36','74','58','58','44','54','64','64','66','40','70','70D/68F恒申.FD.DTY/D7068ZV1WH','蓝方块','Z','40D可龙4101','灰黑条','100mm','85483.39','780','5795.48','27/26平角','红+绿',NULL,NULL,'41.86','1255.86',9000,1000,'82.12','14.75',1440,30,'','2025-09-20 17:29:12','2025-09-20 17:29:12');
/*!40000 ALTER TABLE `orders` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `sys_dict_data`
--

DROP TABLE IF EXISTS `sys_dict_data`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `sys_dict_data` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `dictTypeId` bigint NOT NULL COMMENT '字典ID',
  `dictLabel` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '字典项标签',
  `dictValue` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '字典项值',
  `remark` varchar(500) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '描述',
  `cssClass` varchar(500) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT 'css样式',
  `dictSort` int DEFAULT '0' COMMENT '排序',
  `listClass` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '样式',
  `isDefault` char(1) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT 'N' COMMENT '是否默认（Y是 N否）',
  `createdAt` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updatedAt` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_dict_item` (`dictTypeId`,`dictValue`) /*!80000 INVISIBLE */,
  CONSTRAINT `sys_dict_data_ibfk_1` FOREIGN KEY (`dictTypeId`) REFERENCES `sys_dict_type` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=14 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='字典项表';
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `sys_dict_data`
--

LOCK TABLES `sys_dict_data` WRITE;
/*!40000 ALTER TABLE `sys_dict_data` DISABLE KEYS */;
INSERT INTO `sys_dict_data` VALUES (5,1,'未知','0','','',0,'white','N','2025-08-13 15:54:40','2025-08-14 13:55:48'),(6,1,'男','1','','',0,'blue','N','2025-08-13 16:32:58','2025-08-14 13:55:53'),(7,1,'女','2','','',0,'green','N','2025-08-13 16:33:17','2025-08-14 13:56:00'),(8,2,'启用','1','','',1,'green','N','2025-08-15 08:16:43','2025-08-15 08:16:43'),(9,2,'禁用','0','','',0,'red','N','2025-08-15 08:17:04','2025-08-15 08:17:04'),(10,3,'是','1','','',0,'green','N','2025-08-15 08:29:49','2025-08-15 08:30:25'),(11,3,'否','0','','',0,'red','N','2025-08-15 08:29:57','2025-08-15 08:30:29'),(12,4,'目录','C','','',0,'white','N','2025-08-15 08:32:56','2025-08-15 08:32:56'),(13,4,'菜单','M','','',0,'white','N','2025-08-15 08:33:06','2025-08-15 08:33:06');
/*!40000 ALTER TABLE `sys_dict_data` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `sys_dict_type`
--

DROP TABLE IF EXISTS `sys_dict_type`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `sys_dict_type` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `dictName` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '字典名称',
  `dictType` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '字典编码',
  `remark` varchar(500) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '备注',
  `createdAt` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updatedAt` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_dict_code` (`dictType`)
) ENGINE=InnoDB AUTO_INCREMENT=5 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='字典表';
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `sys_dict_type`
--

LOCK TABLES `sys_dict_type` WRITE;
/*!40000 ALTER TABLE `sys_dict_type` DISABLE KEYS */;
INSERT INTO `sys_dict_type` VALUES (1,'用户性别','sys_user_sex','用户性别 0-未知 1-男 2-女','2025-08-12 15:59:30','2025-08-12 16:29:49'),(2,'菜单状态','sys_menu_status','','2025-08-15 07:58:10','2025-08-15 07:58:10'),(3,'是否显示','common_Y_N','','2025-08-15 08:29:28','2025-08-15 08:29:28'),(4,'菜单类型','sys_menu_type','','2025-08-15 08:30:58','2025-08-15 08:30:58');
/*!40000 ALTER TABLE `sys_dict_type` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `sys_menu`
--

DROP TABLE IF EXISTS `sys_menu`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `sys_menu` (
  `id` bigint NOT NULL AUTO_INCREMENT COMMENT '菜单ID',
  `parentId` bigint DEFAULT NULL COMMENT '父菜单ID，一级菜单为0',
  `component` varchar(45) DEFAULT NULL COMMENT '组件名字一般用于跳转',
  `name` varchar(50) NOT NULL COMMENT '菜单名称',
  `url` varchar(200) DEFAULT NULL COMMENT '菜单URL',
  `perms` varchar(500) DEFAULT NULL COMMENT '授权(多个用逗号分隔，如：user:list,user:create)',
  `type` varchar(500) DEFAULT 'C' COMMENT '类型 0:目录 1:菜单 2:按钮',
  `icon` varchar(50) DEFAULT NULL COMMENT '菜单图标',
  `orderNum` int DEFAULT NULL COMMENT '排序',
  `isShow` tinyint DEFAULT '1' COMMENT '状态(0:不显示,1:显示)',
  `status` tinyint DEFAULT '1' COMMENT '状态(0:禁用,1:启用)',
  `createTime` datetime DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  `updateTime` datetime DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '修改时间',
  `remark` varchar(500) DEFAULT NULL COMMENT '备注',
  PRIMARY KEY (`id`),
  UNIQUE KEY `id_UNIQUE` (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=14 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='菜单权限表';
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `sys_menu`
--

LOCK TABLES `sys_menu` WRITE;
/*!40000 ALTER TABLE `sys_menu` DISABLE KEYS */;
INSERT INTO `sys_menu` VALUES (1,0,'Root','根目录','','','C','',0,1,1,'2025-08-15 10:14:59','2025-08-15 16:36:08',''),(2,1,'Editor','Markdown','/editor','','M','',1,1,1,'2025-08-15 10:57:16','2025-08-15 21:59:32',''),(4,1,'Setting','设置','','','C','',5,1,1,'2025-08-15 11:56:40','2025-08-15 22:00:09',''),(5,4,'Dict','字典管理','/dict','','M','',0,1,1,'2025-08-15 11:57:12','2025-08-15 16:36:08',''),(6,4,'Menu','菜单管理','/menu','','M','',0,1,1,'2025-08-15 15:08:58','2025-08-15 16:36:08',''),(7,1,'Gadgets','小玩意','','','C','',4,1,1,'2025-08-15 15:11:55','2025-08-15 22:00:20',''),(8,7,'QrCode','二维码','/qrcode','','M','',0,1,1,'2025-08-15 15:12:25','2025-08-15 16:36:08',''),(9,7,'PasswordStrengthMeter','密码强度','/password-strength','','M','',0,1,1,'2025-08-15 21:50:52','2025-08-15 21:50:52',''),(10,7,'Jwt','JWT','/jwt','','M','',0,1,1,'2025-08-15 21:51:20','2025-08-15 21:51:20',''),(11,7,'Crypto','文本加密','/crypto','','M','',0,1,1,'2025-08-15 21:51:59','2025-08-15 21:51:59','');
/*!40000 ALTER TABLE `sys_menu` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `sys_users`
--

DROP TABLE IF EXISTS `sys_users`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `sys_users` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `username` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '用户名',
  `password` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '密码',
  `email` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '邮箱',
  `phone` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '手机号',
  `status` tinyint DEFAULT '1' COMMENT '状态(1:启用 0:禁用)',
  `lastLoginTime` timestamp NULL DEFAULT NULL COMMENT '最后登录时间',
  `createdAt` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updatedAt` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_username` (`username`)
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='用户表';
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `sys_users`
--

LOCK TABLES `sys_users` WRITE;
/*!40000 ALTER TABLE `sys_users` DISABLE KEYS */;
INSERT INTO `sys_users` VALUES (1,'admin','$2a$10$05BVXXipj2CtfyUV4aFXbeCDfmd106v3yu8t7ePXB2TCSoAgl.oq6',NULL,NULL,1,NULL,'2025-08-12 14:06:43','2025-08-12 14:06:43');
/*!40000 ALTER TABLE `sys_users` ENABLE KEYS */;
UNLOCK TABLES;
/*!40103 SET TIME_ZONE=@OLD_TIME_ZONE */;

/*!40101 SET SQL_MODE=@OLD_SQL_MODE */;
/*!40014 SET FOREIGN_KEY_CHECKS=@OLD_FOREIGN_KEY_CHECKS */;
/*!40014 SET UNIQUE_CHECKS=@OLD_UNIQUE_CHECKS */;
/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
/*!40111 SET SQL_NOTES=@OLD_SQL_NOTES */;

-- Dump completed on 2025-09-20 19:43:34
