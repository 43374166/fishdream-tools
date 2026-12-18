-- MySQL dump 10.13  Distrib 8.0.42, for Win64 (x86_64)
--
-- Host: localhost    Database: fd_website
-- ------------------------------------------------------
-- Server version	8.0.42

/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!50503 SET NAMES utf8mb4 */;
/*!40103 SET @OLD_TIME_ZONE=@@TIME_ZONE */;
/*!40103 SET TIME_ZONE='+00:00' */;
/*!40014 SET @OLD_UNIQUE_CHECKS=@@UNIQUE_CHECKS, UNIQUE_CHECKS=0 */;
/*!40014 SET @OLD_FOREIGN_KEY_CHECKS=@@FOREIGN_KEY_CHECKS, FOREIGN_KEY_CHECKS=0 */;
/*!40101 SET @OLD_SQL_MODE=@@SQL_MODE, SQL_MODE='NO_AUTO_VALUE_ON_ZERO' */;
/*!40111 SET @OLD_SQL_NOTES=@@SQL_NOTES, SQL_NOTES=0 */;

--
-- Current Database: `fd_website`
--

CREATE DATABASE /*!32312 IF NOT EXISTS*/ `fd_website` /*!40100 DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci */ /*!80016 DEFAULT ENCRYPTION='N' */;

USE `fd_website`;

--
-- Table structure for table `file_info`
--

DROP TABLE IF EXISTS `file_info`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `file_info` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `file_name` varchar(255) COLLATE utf8mb4_general_ci NOT NULL,
  `file_hash` varchar(64) COLLATE utf8mb4_general_ci NOT NULL,
  `file_size` bigint NOT NULL,
  `mime_type` varchar(128) COLLATE utf8mb4_general_ci DEFAULT '',
  `ext` varchar(20) COLLATE utf8mb4_general_ci DEFAULT '',
  `store_path` varchar(255) COLLATE utf8mb4_general_ci NOT NULL,
  `url` varchar(500) COLLATE utf8mb4_general_ci NOT NULL,
  `is_deleted` tinyint DEFAULT '0',
  `deleted_at` varchar(32) COLLATE utf8mb4_general_ci DEFAULT '',
  `create_time` varchar(255) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `owner_id` bigint DEFAULT '0',
  PRIMARY KEY (`id`),
  UNIQUE KEY `idx_file_info_FileHash` (`file_hash`),
  KEY `idx_file_info_OwnerID` (`owner_id`)
) ENGINE=InnoDB AUTO_INCREMENT=3 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `file_info`
--

LOCK TABLES `file_info` WRITE;
/*!40000 ALTER TABLE `file_info` DISABLE KEYS */;
/*!40000 ALTER TABLE `file_info` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `license_records`
--

DROP TABLE IF EXISTS `license_records`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `license_records` (
  `id` int NOT NULL AUTO_INCREMENT COMMENT '主键',
  `buyer` varchar(64) NOT NULL,
  `name` varchar(128) NOT NULL DEFAULT '',
  `machine` varchar(32) NOT NULL DEFAULT '',
  `issued` varchar(16) NOT NULL,
  `expires` varchar(16) NOT NULL DEFAULT '',
  `license_code` text NOT NULL,
  `payload` text NOT NULL,
  `remark` varchar(255) NOT NULL DEFAULT '',
  `user_id` bigint NOT NULL DEFAULT '0',
  `create_time` varchar(32) DEFAULT NULL,
  `update_time` varchar(32) DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_license_buyer` (`buyer`),
  KEY `idx_license_machine` (`machine`),
  KEY `idx_license_records_Buyer` (`buyer`),
  KEY `idx_license_records_Machine` (`machine`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='激活码签发记录';
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `license_records`
--

LOCK TABLES `license_records` WRITE;
/*!40000 ALTER TABLE `license_records` DISABLE KEYS */;
/*!40000 ALTER TABLE `license_records` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `orders`
--

DROP TABLE IF EXISTS `orders`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `orders` (
  `id` int NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  `user_id` bigint NOT NULL,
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
  `expected_end_time` datetime DEFAULT NULL COMMENT '预计下机时间',
  `daily_output` varchar(20) DEFAULT NULL COMMENT '台日产量',
  `monthly_output` varchar(20) DEFAULT NULL COMMENT '台月产量',
  `standard_length` int DEFAULT '9000' COMMENT '标准长度',
  `weight_conversion` int DEFAULT '1000' COMMENT '重量换算',
  `comprehensive_denier` varchar(20) DEFAULT NULL COMMENT '综合纤度',
  `output_speed` varchar(20) DEFAULT NULL COMMENT '出线速度',
  `time_days` int DEFAULT '1440' COMMENT '时间天数(分)',
  `time_months` int DEFAULT NULL COMMENT '时间月数',
  `remark` text COMMENT '备注',
  `images` text,
  `create_time` datetime DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  `update_time` datetime DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  PRIMARY KEY (`id`),
  UNIQUE KEY `id_UNIQUE` (`id`),
  KEY `idx_order_no` (`order_no`),
  KEY `idx_batch_no` (`batch_no`),
  KEY `fk_orders` (`user_id`),
  CONSTRAINT `fk_orders` FOREIGN KEY (`user_id`) REFERENCES `sys_users` (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=15 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='订单表';
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `orders`
--

LOCK TABLES `orders` WRITE;
/*!40000 ALTER TABLE `orders` DISABLE KEYS */;
INSERT INTO `orders` VALUES (5,1,'4070/68F恒申消光DTY+40D可龙4101  工艺：捻度800+拉比3.3   经纱：1430个筒子*780克   纬纱配650KG','1500KG',216,'1430','780','1','9.18','5','9.18','650kg','4070/68F','aKHsHDDF','z',11350,800.00,3.3,'1.5588','1.6825','0.9351','56','62','62','36','74','58','58','44','54','64','64','66','40','70','70D/68F恒申.FD.DTY/D7068ZV1WH','蓝方块','Z','40D可龙4101','灰黑条','100mm','85483.39','780','6025.26','27/26平角','红+绿','2025-09-23 18:47:04','2025-09-22 18:29:21','2025-09-27 23:12:19','40.27','1207.97',9000,1000,'82.12','14.19',1440,30,'','{\"filename\":\"微信图片_20251004210616_19_35.jpg\",\"name\":\"微信图片_20251004210616_19_35.jpg\",\"objectKey\":\"orders/微信图片_20251004210616_19_35.jpg\",\"preview\":true,\"size\":980730,\"status\":\"success\",\"uid\":\"2025-10-04T21:06:47.062116399+08:00\",\"url\":\"https://xjzflf.obs.cn-north-4.myhuaweicloud.com/orders/微信图片_20251004210616_19_35.jpg\"}','2025-09-22 18:29:23','2025-10-24 21:57:31'),(6,1,'2040/34F恒光DTY   工艺：900捻+拉比3.0   经纱：1485个×570克    ','3850KG',216,'1485','570','5','10.76','5','53.82','0','2040/34F','KHsEEDF','z',11920,900.00,3,'1.5395','1.4956','0.9458','40','64','64','26','66','66','66','44','48','78','78','58','20','40','40D/34F恒申.FD.DTY/D4034ZT1WH','红黑斜条','Z','20D可龙2101-01线','天蓝','84mm铝管','109928.57','570','8299.98','27/26斜角','桔红+天蓝','2025-09-12 08:30:37','2025-09-22 18:49:26','2025-09-18 02:50:35','21.36','640.82',9000,1000,'46.67','13.24',1440,30,'第一台','{\"filename\":\"微信图片_2040.jpg\",\"name\":\"微信图片_2040.jpg\",\"objectKey\":\"orders/微信图片_2040.jpg\",\"preview\":true,\"size\":1037505,\"status\":\"success\",\"uid\":\"2025-09-26T19:05:59.514450251+08:00\",\"url\":\"https://xjzflf.obs.cn-north-4.myhuaweicloud.com/orders/微信图片_2040.jpg\"}','2025-09-23 22:56:00','2025-10-24 20:41:12'),(7,1,'4075/36F盛虹消光DTY   工艺：650捻+拉比3.0   经纱：990个×450克    原料：397.8KG','397.8KG',216,'990','450','1','4.74','3','4.74','0','4075/36F','KShEB+DF','z',11920,650.00,3,'2.1317','2.0708','0.9670','68','58','58','32','58','68','68','28','44','62','62','52','40','75','75D/36F盛虹涤纶.FD.DTY/K322/M030','粉红/果绿','S','40D可龙4101','灰/黑条','84mm','45849.06','450','2500.16','28/27','粉红/黑圆点','2025-10-03 09:10:36','2025-10-05 03:30:52','2025-10-05 02:50:45','55.98','1679.51',9000,1000,'88.33','18.34',1440,30,'','{\"filename\":\"微信图片_20251004205924_17_35.jpg\",\"name\":\"微信图片_20251004205924_17_35.jpg\",\"objectKey\":\"orders/微信图片_20251004205924_17_35.jpg\",\"preview\":true,\"size\":1180522,\"status\":\"success\",\"uid\":\"2025-10-08T20:34:01.67177459+08:00\",\"url\":\"https://xjzflf.obs.cn-north-4.myhuaweicloud.com/orders/微信图片_20251004205924_17_35.jpg\"}','2025-10-04 21:02:19','2025-10-24 20:41:22'),(8,1,'75D/48F盛虹涤纶吸排消光DTY+40D可龙氨纶  650捻+3.0 Z捻 纬纱原料15箱387公斤','387kg',234,'1087','422','1','3.63','2','3.63','456kg','4075/48F','KShEaB+DF','z',11920,650.00,3,'1.9185','2.0708','0.9670','80','58','58','42','58','72','72','28','44','64','64','52','40','75','75D/48F盛虹涤纶.FD.DTY/K328/DH10','红/咖','S','40D可龙4101','灰/黑条','84mm','42996.23','422','2344.59','27/26平角','黑色','2025-10-03 20:32:56','2025-10-05 20:33:10','2025-10-05 11:37:31','60.65','1819.47',9000,1000,'88.33','18.34',1440,30,'456kg纬纱已完                              2025年10月10日  （21号机下层 ）  20：55开机随机打样4075/48F涤纶。FD.DTY(桔黄/果绿）13个纱5个网纱，2025.10.11早上已完成。  角度27/26   氨纶：40D可龙4101     下次再做应降低卷取。','{\"filename\":\"微信图片_20251004205924_17_35.jpg\",\"name\":\"微信图片_20251004205924_17_35.jpg\",\"objectKey\":\"orders/微信图片_20251004205924_17_35.jpg\",\"preview\":true,\"size\":1180522,\"status\":\"success\",\"uid\":\"2025-10-08T20:34:01.67177459+08:00\",\"url\":\"https://xjzflf.obs.cn-north-4.myhuaweicloud.com/orders/微信图片_20251004205924_17_35.jpg\"}','2025-10-08 20:34:36','2025-10-24 20:41:22'),(9,1,'30/34消光DTY(恒申)+30D泰光氨纶   （3772-19） Z捻  机包 1100捻+拉3.2 经纱:1485个筒子*530克','790kg',234,'1488','530','1','21.06','14','21.06','246kg','3030/34F','aTHsGaGDF','z',13100,1100.00,3.2,'1.0628','1.2236','0.9231','70','62','62','66','44','78','78','36','42','68','68','52','30','30','30D/34F恒申.FD.DTY/D3034ZH1WH','蓝点','Z','30D泰光3772-19','黄黑叉','76铝管','121142.86','530','10172.30','27/26平角','白玫红','2025-10-07 12:45:28','2025-10-14 20:54:32','2025-10-14 14:17:46','17.56','526.69',9000,1000,'39.38','11.91',1440,30,'1付经纱','{\"filename\":\"微信图片_20251008204029_21_35.jpg\",\"name\":\"微信图片_20251008204029_21_35.jpg\",\"objectKey\":\"orders/微信图片_20251008204029_21_35.jpg\",\"preview\":true,\"size\":1070670,\"status\":\"success\",\"uid\":\"2025-10-08T20:56:47.599531593+08:00\",\"url\":\"https://xjzflf.obs.cn-north-4.myhuaweicloud.com/orders/微信图片_20251008204029_21_35.jpg\"}','2025-10-08 21:27:44','2025-10-24 20:41:22'),(10,1,'2020/24F恒申N6半光.DTY+20D可龙氨纶2101-03-AA   1000捻+拉比3.0   Z捻做纬纱   订单20天内完成','1130kg',234,'3718','405','1','11.96','4','11.96','1506kg','2020/24F','KHsEaFDS','z',11920,1000.00,3,'1.2470','1.3460','0.9388','72','62','62','58','70','66','66','52','46','64','64','56','20','20','20D/24F恒申N6半光.DTY/S2024ZV1WG','本色天蓝','Z',' 20D可龙2101-03-AA','绿色','76铝管','136687.50','405','11467.07','27/26','天蓝淡黄','2025-10-14 13:50:18','2025-10-22 15:25:16','2025-10-22 12:57:22','11.90','357.03',9000,1000,'26.67','11.92',1440,30,'湿度控制在62%  温度：30最佳    油剂少容易断头   用胶木管做最佳。','{\"filename\":\"微信图片_20251016145204_23_35.jpg\",\"name\":\"微信图片_20251016145204_23_35.jpg\",\"objectKey\":\"orders/微信图片_20251016145204_23_35.jpg\",\"preview\":true,\"size\":1016904,\"status\":\"success\",\"uid\":\"2025-10-16T14:53:21.21314261+08:00\",\"url\":\"https://xjzflf.obs.cn-north-4.myhuaweicloud.com/orders/微信图片_20251016145204_23_35.jpg\"}转接-转接{\"filename\":\"微信图片_20251016145203_22_35.jpg\",\"name\":\"微信图片_20251016145203_22_35.jpg\",\"objectKey\":\"orders/微信图片_20251016145203_22_35.jpg\",\"preview\":true,\"size\":209853,\"status\":\"success\",\"uid\":\"2025-10-16T14:53:26.269933221+08:00\",\"url\":\"https://xjzflf.obs.cn-north-4.myhuaweicloud.com/orders/微信图片_20251016145203_22_35.jpg\"}','2025-10-16 14:53:35','2025-10-24 20:41:22'),(11,1,'@刘先飞 @周海彬  打样订单（急） 涤纶20/24F再生半光FDY+20D可龙氨纶，900捻，牵伸2.6，S捻， 做纬纱， 原料17个筒子39.1公斤今天下午货车带回。25年10月14','39.1kg',216,'214','260','1','4.97','1','4.97','54.138kg','2020/24F','KDyBEFS','s',13300,900.00,2.6,'1.8073','1.4956','0.9748','76','58','58','42','72','66','66','48','58','64','64','68','20','20','20D/24F再生涤纶半光FDY/G1023','桔黄','无','20D可龙2101-01线','天蓝','76铝管','84500.00','260','5718.05','28/27斜角','塑料管天蓝','2025-10-17 03:30:13','2025-10-21 03:30:54','2025-10-21 02:48:16','14.14','424.29',9000,1000,'27.69','14.78',1440,30,'','{\"filename\":\"微信图片_20251023203140_24_35.jpg\",\"name\":\"微信图片_20251023203140_24_35.jpg\",\"objectKey\":\"orders/微信图片_20251023203140_24_35.jpg\",\"preview\":true,\"size\":195405,\"status\":\"success\",\"uid\":\"2025-10-23T20:33:26.749582534+08:00\",\"url\":\"https://xjzflf.obs.cn-north-4.myhuaweicloud.com/orders/微信图片_20251023203140_24_35.jpg\"}转接-转接{\"filename\":\"微信图片_20251023203158_25_35.jpg\",\"name\":\"微信图片_20251023203158_25_35.jpg\",\"objectKey\":\"orders/微信图片_20251023203158_25_35.jpg\",\"preview\":true,\"size\":244402,\"status\":\"success\",\"uid\":\"2025-10-23T20:33:33.380499352+08:00\",\"url\":\"https://xjzflf.obs.cn-north-4.myhuaweicloud.com/orders/微信图片_20251023203158_25_35.jpg\"}转接-转接{\"filename\":\"微信图片_20251023203213_26_35.jpg\",\"name\":\"微信图片_20251023203213_26_35.jpg\",\"objectKey\":\"orders/微信图片_20251023203213_26_35.jpg\",\"preview\":true,\"size\":233091,\"status\":\"success\",\"uid\":\"2025-10-23T20:33:39.912959712+08:00\",\"url\":\"https://xjzflf.obs.cn-north-4.myhuaweicloud.com/orders/微信图片_20251023203213_26_35.jpg\"}','2025-10-23 20:33:53','2025-10-24 20:41:22'),(12,1,'2040/34  N6 半光DTY  Z捻  3.2/800捻,  经纱:1450个筒子*430克 做7付经纱','3912KG',216,'1452','435','7','5.54','2','38.75','无','2040/34F','KHsGDDS','z',13300,800.00,3.2,'1.6125','1.6825','0.9524','58','72','72','36','74','60','60','44','50','58','58','60','20','40','40D/34F恒申.SD.DTY/S4034ZL2WL','白桃心  8*3kg/个','Z','20D可龙2101-01线','天蓝','76铝管','84648.65','435','5091.65','26/25斜角','大红/黑','2025-10-19 22:15:40','2025-10-22 22:15:59','2025-10-23 11:07:19','26.57','797.20',9000,1000,'46.25','16.62',1440,30,'','{\"filename\":\"微信图片_20251025190509_30_35.jpg\",\"name\":\"微信图片_20251025190509_30_35.jpg\",\"objectKey\":\"orders/微信图片_20251025190509_30_35.jpg\",\"preview\":true,\"size\":888588,\"status\":\"success\",\"uid\":\"2025-10-25T19:17:52.221526068+08:00\",\"url\":\"https://xjzflf.obs.cn-north-4.myhuaweicloud.com/orders/微信图片_20251025190509_30_35.jpg\"}','2025-10-24 22:17:03','2025-10-26 19:12:04'),(13,1,'2030/24 N 半光Dty  Z 捻，2.9/1000捻 经纱:1450个筒子*350克 做7付经纱  原料25年10月19早上7点到','3050kg+440kg',234,'1452','350','7','9.46','5','66.20','无','2030/24F','KHsDaFDS','z',13300,1000.00,2.9,'1.2900','1.3460','0.9524','80','68','68','62','70','60','60','52','40','60','60','48','20','30','30D/24F恒申N6半光DTY/S3024ZN1WL','蓝菱形','Z','20D可龙2101-01线','天蓝','76胶木管','85373.83','350','6419.09','26/25平角','天蓝/白','2025-10-19 14:55:13','2025-10-24 14:55:42','2025-10-24 01:54:18','18.37','551.18',9000,1000,'36.90','13.30',1440,30,'','{\"filename\":\"微信图片_20251025190509_30_35.jpg\",\"name\":\"微信图片_20251025190509_30_35.jpg\",\"objectKey\":\"orders/微信图片_20251025190509_30_35.jpg\",\"preview\":true,\"size\":888588,\"status\":\"success\",\"uid\":\"2025-10-25T19:17:52.221526068+08:00\",\"url\":\"https://xjzflf.obs.cn-north-4.myhuaweicloud.com/orders/微信图片_20251025190509_30_35.jpg\"}','2025-10-25 18:59:26','2025-10-26 19:15:27'),(14,1,'订单: 40D可龙氨纶（5402）+70D/24F锦纶半光DTY（恒申） 工艺:650捻+拉伸3.5 Z捻， 做纬纱，原料10箱254.3公斤25年10月24日已到','254.3kg',216,'216','700','1','4.08','1','4.08','296kg','4070/24F','KHsKBDS','z',11350,650.00,3.5,'1.7986','2.0708','1.1925','22','44','44','36','34','22','22','46','48','58','58','46','40','70','70D/24F恒申N6半光DTY/S7024ZV5WG','桔黄','Z','40D可龙L5402','混色','98mm胶木管','77368.42','700','4430.79','27/26斜角','未定','2025-10-26 19:17:06','2025-10-29 19:17:15','2025-10-29 21:07:53','49.14','1474.19',9000,1000,'81.43','17.46',1440,30,'','{\"filename\":\"微信图片_20251025190509_30_35.jpg\",\"name\":\"微信图片_20251025190509_30_35.jpg\",\"objectKey\":\"orders/微信图片_20251025190509_30_35.jpg\",\"preview\":true,\"size\":888588,\"status\":\"success\",\"uid\":\"2025-10-25T19:17:52.221526068+08:00\",\"url\":\"https://xjzflf.obs.cn-north-4.myhuaweicloud.com/orders/微信图片_20251025190509_30_35.jpg\"}','2025-10-25 19:17:58','2025-10-25 19:17:58');
/*!40000 ALTER TABLE `orders` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `sys_dept`
--

DROP TABLE IF EXISTS `sys_dept`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `sys_dept` (
  `dept_id` bigint NOT NULL AUTO_INCREMENT COMMENT '部门ID',
  `parent_id` bigint DEFAULT NULL COMMENT '父部门ID',
  `dept_name` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '部门名称',
  `dept_code` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '部门编码',
  `order_num` int DEFAULT '0' COMMENT '显示顺序',
  `leader` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '负责人',
  `phone` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '联系电话',
  `email` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '邮箱',
  `status` char(1) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT '0' COMMENT '状态（0正常 1停用）',
  `del_flag` char(1) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT '0' COMMENT '删除标志（0存在 1删除）',
  `create_by` varchar(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '创建者',
  `create_time` datetime DEFAULT NULL COMMENT '创建时间',
  `update_by` varchar(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '更新者',
  `update_time` datetime DEFAULT NULL COMMENT '更新时间',
  `remark` varchar(500) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '备注',
  PRIMARY KEY (`dept_id`),
  KEY `idx_parent_id` (`parent_id`),
  KEY `idx_dept_code` (`dept_code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='部门表';
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `sys_dept`
--

LOCK TABLES `sys_dept` WRITE;
/*!40000 ALTER TABLE `sys_dept` DISABLE KEYS */;
/*!40000 ALTER TABLE `sys_dept` ENABLE KEYS */;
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
) ENGINE=InnoDB AUTO_INCREMENT=19 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='菜单权限表';
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `sys_menu`
--

LOCK TABLES `sys_menu` WRITE;
/*!40000 ALTER TABLE `sys_menu` DISABLE KEYS */;
INSERT INTO `sys_menu` VALUES (1,0,'Root','根目录','','','C','',0,1,1,'2025-08-15 10:14:59','2025-08-15 16:36:08',''),(2,1,'Editor','Markdown','/editor','','M','',1,1,1,'2025-08-15 10:57:16','2025-08-15 21:59:32',''),(4,1,'Setting','设置','','','C','',5,1,1,'2025-08-15 11:56:40','2025-08-15 22:00:09',''),(5,4,'Dict','字典管理','/dict','system:dict:*','M','',0,1,1,'2025-08-15 11:57:12','2026-09-21 17:16:59',''),(6,4,'Menu','菜单管理','/menu','system:menu:*','M','',0,1,1,'2025-08-15 15:08:58','2026-09-21 17:16:59',''),(7,1,'Gadgets','小玩意','','','C','',4,1,1,'2025-08-15 15:11:55','2025-08-15 22:00:20',''),(8,7,'QrCode','二维码','/qrcode','','M','',0,1,1,'2025-08-15 15:12:25','2025-08-15 16:36:08',''),(9,7,'PasswordStrengthMeter','密码强度','/password-strength','','M','',0,1,1,'2025-08-15 21:50:52','2025-08-15 21:50:52',''),(10,7,'Jwt','JWT','/jwt','','M','',0,1,1,'2025-08-15 21:51:20','2025-08-15 21:51:20',''),(11,7,'Crypto','文本加密','/crypto','','M','',0,1,1,'2025-08-15 21:51:59','2025-08-15 21:51:59',''),(14,1,'FactoryOrders','工厂订单','/factory-orders','order:*','M','',0,1,1,'2025-09-23 17:37:06','2026-09-21 17:16:59',''),(16,4,'Upload','上传管理','/upload','file:upload:*','M','',0,1,1,'2025-10-01 12:11:21','2026-09-21 17:16:59',''),(17,4,'File','文件管理','/system/file','file:manage:*','M','',5,1,1,'2025-10-31 12:00:00','2026-09-21 17:16:59','文件管理(上传到OBS)'),(18,7,'License','激活码签发','/license','license:*','M','',10,1,1,'2026-09-21 17:06:22','2026-09-21 17:16:59','激活码签发（ECDSA P-256 / SHA-256，裸 r||s）');
/*!40000 ALTER TABLE `sys_menu` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `sys_role`
--

DROP TABLE IF EXISTS `sys_role`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `sys_role` (
  `role_id` bigint NOT NULL AUTO_INCREMENT COMMENT '角色ID',
  `role_name` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '角色名称',
  `role_key` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '角色权限字符串',
  `role_sort` int DEFAULT '0' COMMENT '显示顺序',
  `data_scope` char(1) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT '1' COMMENT '数据范围（1：全部数据权限 2：自定数据权限 3：本部门数据权限 4：本部门及以下数据权限 5：仅本人数据权限）',
  `status` char(1) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT '0' COMMENT '状态（0正常 1停用）',
  `del_flag` char(1) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT '0' COMMENT '删除标志（0存在 1删除）',
  `create_by` varchar(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '创建者',
  `create_time` datetime DEFAULT NULL COMMENT '创建时间',
  `update_by` varchar(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '更新者',
  `update_time` datetime DEFAULT NULL COMMENT '更新时间',
  `remark` varchar(500) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '备注',
  PRIMARY KEY (`role_id`),
  KEY `idx_role_key` (`role_key`)
) ENGINE=InnoDB AUTO_INCREMENT=3 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='角色表';
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `sys_role`
--

LOCK TABLES `sys_role` WRITE;
/*!40000 ALTER TABLE `sys_role` DISABLE KEYS */;
INSERT INTO `sys_role` VALUES (1,'超级管理员','superadmin',0,'1','0','0','system','2026-09-21 17:16:59','system','2026-09-21 17:16:59','系统初始化自动创建：拥有全部权限');
/*!40000 ALTER TABLE `sys_role` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `sys_role_menu`
--

DROP TABLE IF EXISTS `sys_role_menu`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `sys_role_menu` (
  `role_id` bigint NOT NULL COMMENT '角色ID',
  `menu_id` bigint NOT NULL COMMENT '菜单ID',
  PRIMARY KEY (`role_id`,`menu_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='角色和菜单关联表';
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `sys_role_menu`
--

LOCK TABLES `sys_role_menu` WRITE;
/*!40000 ALTER TABLE `sys_role_menu` DISABLE KEYS */;
INSERT INTO `sys_role_menu` VALUES (1,1),(1,2),(1,4),(1,5),(1,6),(1,7),(1,8),(1,9),(1,10),(1,11),(1,14),(1,16),(1,17),(1,18);
/*!40000 ALTER TABLE `sys_role_menu` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `sys_user_role`
--

DROP TABLE IF EXISTS `sys_user_role`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `sys_user_role` (
  `user_id` bigint NOT NULL COMMENT '用户ID',
  `role_id` bigint NOT NULL COMMENT '角色ID',
  PRIMARY KEY (`user_id`,`role_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='用户和角色关联表';
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `sys_user_role`
--

LOCK TABLES `sys_user_role` WRITE;
/*!40000 ALTER TABLE `sys_user_role` DISABLE KEYS */;
INSERT INTO `sys_user_role` VALUES (1,1),(2,1);
/*!40000 ALTER TABLE `sys_user_role` ENABLE KEYS */;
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
) ENGINE=InnoDB AUTO_INCREMENT=4 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='用户表';
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `sys_users`
--

LOCK TABLES `sys_users` WRITE;
/*!40000 ALTER TABLE `sys_users` DISABLE KEYS */;
INSERT INTO `sys_users` VALUES (1,'admin','$2a$10$05BVXXipj2CtfyUV4aFXbeCDfmd106v3yu8t7ePXB2TCSoAgl.oq6','320043337@qq.com','15398341809',1,NULL,'2025-08-12 14:06:43','2025-10-24 03:35:36'),(2,'linglei','$2a$10$3uGKWz4bwg.u3ark1aHOyOUG5zFZU632lJkgAdTtBK1GV4CdQfNJO','320043337@qq.com','15398341809',1,'2026-09-23 07:11:07','2025-10-24 12:54:33','2026-09-23 07:11:07'),(3,'devtest','$2a$10$9pdUjwYLnqEvHDX9r8Wz0.DjGoejh0rsFaouVGamYkcY7SALSR2hq',NULL,NULL,1,'2026-09-21 11:25:08','2026-09-21 09:17:53','2026-09-21 11:25:07');
/*!40000 ALTER TABLE `sys_users` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `sys_users_info`
--

DROP TABLE IF EXISTS `sys_users_info`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `sys_users_info` (
  `id` bigint NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  `user_id` bigint NOT NULL COMMENT '关联用户ID',
  `nickname` varchar(50) DEFAULT '' COMMENT '用户昵称',
  `avatar` varchar(255) DEFAULT '' COMMENT '头像URL',
  `gender` tinyint DEFAULT '0' COMMENT '性别(0-未知 1-男 2-女)',
  `birthday` date DEFAULT NULL COMMENT '生日',
  `signature` varchar(255) DEFAULT '' COMMENT '个性签名',
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  `updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  PRIMARY KEY (`id`),
  UNIQUE KEY `idx_user_id` (`user_id`),
  CONSTRAINT `fk_user_info` FOREIGN KEY (`user_id`) REFERENCES `sys_users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=6 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='用户扩展信息表';
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `sys_users_info`
--

LOCK TABLES `sys_users_info` WRITE;
/*!40000 ALTER TABLE `sys_users_info` DISABLE KEYS */;
INSERT INTO `sys_users_info` VALUES (1,1,'FishDream','https://xjzflf.obs.cn-north-4.myhuaweicloud.com/avatars/1761295692302768000.jpg',1,'2001-09-05','hhhhhhhhhhhhh...','2025-10-24 07:08:27','2025-10-24 16:48:12'),(5,2,'余梦','https://xjzflf.obs.cn-north-4.myhuaweicloud.com/avatars/1761310610361103900.jpg',1,'2000-02-19','哈哈哈哈哈哈哈哈哈哈哈哈...','2025-10-24 12:56:45','2025-10-24 20:56:50');
/*!40000 ALTER TABLE `sys_users_info` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Dumping events for database 'fd_website'
--

--
-- Dumping routines for database 'fd_website'
--
/*!40103 SET TIME_ZONE=@OLD_TIME_ZONE */;

/*!40101 SET SQL_MODE=@OLD_SQL_MODE */;
/*!40014 SET FOREIGN_KEY_CHECKS=@OLD_FOREIGN_KEY_CHECKS */;
/*!40014 SET UNIQUE_CHECKS=@OLD_UNIQUE_CHECKS */;
/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
/*!40111 SET SQL_NOTES=@OLD_SQL_NOTES */;

-- Dump completed on 2026-09-23 19:27:07
