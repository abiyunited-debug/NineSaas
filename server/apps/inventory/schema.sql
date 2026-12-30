-- MariaDB dump 10.19  Distrib 10.4.32-MariaDB, for Win64 (AMD64)
--
-- Host: localhost    Database: inventoryv8_db
-- ------------------------------------------------------
-- Server version	10.4.32-MariaDB

/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!40101 SET NAMES utf8mb4 */;
/*!40103 SET @OLD_TIME_ZONE=@@TIME_ZONE */;
/*!40103 SET TIME_ZONE='+00:00' */;
/*!40014 SET @OLD_UNIQUE_CHECKS=@@UNIQUE_CHECKS, UNIQUE_CHECKS=0 */;
/*!40014 SET @OLD_FOREIGN_KEY_CHECKS=@@FOREIGN_KEY_CHECKS, FOREIGN_KEY_CHECKS=0 */;
/*!40101 SET @OLD_SQL_MODE=@@SQL_MODE, SQL_MODE='NO_AUTO_VALUE_ON_ZERO' */;
/*!40111 SET @OLD_SQL_NOTES=@@SQL_NOTES, SQL_NOTES=0 */;

--
-- Table structure for table `adjustments`
--

DROP TABLE IF EXISTS `adjustments`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `adjustments` (
  `id` varchar(50) NOT NULL,
  `date` datetime DEFAULT current_timestamp(),
  `itemId` varchar(50) DEFAULT NULL,
  `warehouseId` int(11) DEFAULT NULL,
  `adjustmentType` enum('Increase','Decrease') DEFAULT NULL,
  `quantity` decimal(15,2) DEFAULT 0.00,
  `reason` varchar(255) DEFAULT NULL,
  `userId` int(11) DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `itemId` (`itemId`),
  KEY `warehouseId` (`warehouseId`),
  CONSTRAINT `adjustments_ibfk_1` FOREIGN KEY (`itemId`) REFERENCES `items` (`id`) ON DELETE SET NULL,
  CONSTRAINT `adjustments_ibfk_2` FOREIGN KEY (`warehouseId`) REFERENCES `warehouses` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `bank_ledger`
--

DROP TABLE IF EXISTS `bank_ledger`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `bank_ledger` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `PaymentMethodId` int(11) NOT NULL,
  `TransactionType` varchar(50) NOT NULL,
  `ReferenceId` varchar(100) DEFAULT NULL,
  `DebitAmount` decimal(15,2) DEFAULT 0.00,
  `CreditAmount` decimal(15,2) DEFAULT 0.00,
  `Amount` decimal(15,2) DEFAULT 0.00,
  `Flow` enum('Debit','Credit','Info') NOT NULL,
  `RunningBalance` decimal(15,2) NOT NULL DEFAULT 0.00,
  `CounterpartyName` varchar(150) DEFAULT NULL,
  `CounterpartyAccount` varchar(100) DEFAULT NULL,
  `TransactionDate` datetime NOT NULL,
  `Description` text DEFAULT NULL,
  `Category` varchar(100) DEFAULT 'General',
  `Reconciled` tinyint(1) DEFAULT 0,
  `UserId` int(11) DEFAULT NULL,
  `TransferGroupId` varchar(64) DEFAULT NULL,
  `CreatedAt` datetime DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `idx_pm_date` (`PaymentMethodId`,`TransactionDate`),
  KEY `idx_pm_txdate` (`PaymentMethodId`,`TransactionDate`,`id`),
  KEY `idx_transfer_group` (`TransferGroupId`),
  KEY `idx_ref` (`ReferenceId`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `bank_transaction_categories`
--

DROP TABLE IF EXISTS `bank_transaction_categories`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `bank_transaction_categories` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `name` varchar(100) NOT NULL,
  `type` varchar(50) DEFAULT 'Both',
  `createdAt` datetime DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `idx_name` (`name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `beginning_balances`
--

DROP TABLE IF EXISTS `beginning_balances`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `beginning_balances` (
  `id` varchar(50) NOT NULL,
  `itemId` varchar(50) DEFAULT NULL,
  `quantity` decimal(15,2) DEFAULT 0.00,
  `warehouseId` int(11) DEFAULT NULL,
  `date` datetime DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `itemId` (`itemId`),
  KEY `warehouseId` (`warehouseId`),
  CONSTRAINT `beginning_balances_ibfk_1` FOREIGN KEY (`itemId`) REFERENCES `items` (`id`) ON DELETE SET NULL,
  CONSTRAINT `beginning_balances_ibfk_2` FOREIGN KEY (`warehouseId`) REFERENCES `warehouses` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `bincards`
--

DROP TABLE IF EXISTS `bincards`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `bincards` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `date` datetime DEFAULT current_timestamp(),
  `itemId` varchar(50) DEFAULT NULL,
  `warehouseId` int(11) DEFAULT NULL,
  `referenceId` varchar(50) DEFAULT NULL,
  `quantityIn` decimal(15,2) DEFAULT 0.00,
  `quantityOut` decimal(15,2) DEFAULT 0.00,
  `userId` int(11) DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `itemId` (`itemId`),
  KEY `warehouseId` (`warehouseId`),
  CONSTRAINT `bincards_ibfk_1` FOREIGN KEY (`itemId`) REFERENCES `items` (`id`) ON DELETE SET NULL,
  CONSTRAINT `bincards_ibfk_2` FOREIGN KEY (`warehouseId`) REFERENCES `warehouses` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `categories`
--

DROP TABLE IF EXISTS `categories`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `categories` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `name` varchar(100) NOT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `codes`
--

DROP TABLE IF EXISTS `codes`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `codes` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `name` varchar(255) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `name` (`name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `credit_payments`
--

DROP TABLE IF EXISTS `credit_payments`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `credit_payments` (
  `id` varchar(50) NOT NULL,
  `CreditSaleId` varchar(50) NOT NULL,
  `AmountPaid` decimal(15,2) NOT NULL DEFAULT 0.00,
  `PaymentDate` date NOT NULL,
  `PaymentMethodId` int(11) DEFAULT NULL,
  `Notes` text DEFAULT NULL,
  `CreatedAt` datetime DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `CreditSaleId` (`CreditSaleId`),
  KEY `PaymentMethodId` (`PaymentMethodId`),
  CONSTRAINT `credit_payments_ibfk_1` FOREIGN KEY (`CreditSaleId`) REFERENCES `credit_sales` (`id`) ON DELETE CASCADE,
  CONSTRAINT `credit_payments_ibfk_2` FOREIGN KEY (`PaymentMethodId`) REFERENCES `paymentmethod` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `credit_purchases`
--

DROP TABLE IF EXISTS `credit_purchases`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `credit_purchases` (
  `id` varchar(50) NOT NULL,
  `PurchaseId` varchar(50) NOT NULL,
  `VendorId` varchar(50) NOT NULL,
  `TotalAmount` decimal(15,2) NOT NULL DEFAULT 0.00,
  `AmountPaid` decimal(15,2) NOT NULL DEFAULT 0.00,
  `RemainingAmount` decimal(15,2) NOT NULL DEFAULT 0.00,
  `Status` varchar(50) NOT NULL DEFAULT 'Unpaid',
  `CreatedAt` datetime NOT NULL,
  PRIMARY KEY (`id`),
  KEY `PurchaseId` (`PurchaseId`),
  KEY `VendorId` (`VendorId`),
  CONSTRAINT `credit_purchases_ibfk_1` FOREIGN KEY (`PurchaseId`) REFERENCES `purchase` (`ID`) ON DELETE CASCADE,
  CONSTRAINT `credit_purchases_ibfk_2` FOREIGN KEY (`VendorId`) REFERENCES `vendors` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `credit_sales`
--

DROP TABLE IF EXISTS `credit_sales`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `credit_sales` (
  `id` varchar(50) NOT NULL,
  `SalesId` varchar(50) NOT NULL DEFAULT '',
  `CustomerId` varchar(50) DEFAULT NULL,
  `TotalAmount` decimal(15,2) NOT NULL DEFAULT 0.00,
  `AmountPaid` decimal(15,2) NOT NULL DEFAULT 0.00,
  `RemainingAmount` decimal(15,2) NOT NULL DEFAULT 0.00,
  `Status` enum('Unpaid','Partial','Settled') NOT NULL DEFAULT 'Unpaid',
  `Notes` text DEFAULT NULL,
  `CreatedAt` datetime DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `idx_salesid` (`SalesId`),
  KEY `idx_customerid` (`CustomerId`),
  CONSTRAINT `cs_fk_customer` FOREIGN KEY (`CustomerId`) REFERENCES `customers` (`id`) ON DELETE SET NULL,
  CONSTRAINT `cs_fk_sales` FOREIGN KEY (`SalesId`) REFERENCES `sales` (`ID`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `customer_inquiries`
--

DROP TABLE IF EXISTS `customer_inquiries`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `customer_inquiries` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `requestId` varchar(50) DEFAULT NULL,
  `customerId` varchar(50) DEFAULT NULL,
  `customerName` varchar(255) DEFAULT NULL,
  `customerPhone` varchar(100) DEFAULT NULL,
  `Date` date DEFAULT NULL,
  `SubPric` decimal(15,2) DEFAULT 0.00,
  `VAT` decimal(15,2) DEFAULT 0.00,
  `TotalPrice` decimal(15,2) DEFAULT 0.00,
  `itemId` varchar(50) DEFAULT NULL,
  `itemDescription` varchar(255) DEFAULT NULL,
  `quantity` decimal(10,2) DEFAULT 1.00,
  `targetPrice` decimal(15,2) DEFAULT 0.00,
  `priority` varchar(50) DEFAULT 'Normal',
  `status` varchar(50) DEFAULT 'Pending',
  `remark` text DEFAULT NULL,
  `notes` text DEFAULT NULL,
  `warehouseId` int(11) DEFAULT NULL,
  `salesOrderId` varchar(50) DEFAULT NULL,
  `proformaId` varchar(50) DEFAULT NULL,
  `saleId` varchar(50) DEFAULT NULL,
  `convertedAt` datetime DEFAULT NULL,
  `userId` int(11) DEFAULT NULL,
  `createdAt` datetime DEFAULT current_timestamp(),
  `updatedAt` datetime DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_ci_request_id` (`requestId`),
  KEY `idx_ci_status` (`status`),
  KEY `idx_ci_user` (`userId`),
  KEY `idx_ci_customer` (`customerId`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

DROP TABLE IF EXISTS `customer_inquiry_items`;
CREATE TABLE `customer_inquiry_items` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `inquiryId` int(11) NOT NULL,
  `ItemId` varchar(50) DEFAULT NULL,
  `itemDescription` varchar(255) NOT NULL,
  `Quantity` decimal(10,2) DEFAULT 1.00,
  `Price` decimal(15,2) DEFAULT 0.00,
  `Discount` decimal(5,2) DEFAULT 0.00,
  `VAT` decimal(15,2) DEFAULT 0.00,
  `TotalPrice` decimal(15,2) DEFAULT 0.00,
  `isService` tinyint(1) DEFAULT 0,
  `taxPercentage` decimal(5,2) DEFAULT 0.00,
  `notes` text DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_cii_inquiry` (`inquiryId`),
  KEY `idx_cii_item` (`ItemId`),
  CONSTRAINT `fk_cii_inquiry` FOREIGN KEY (`inquiryId`) REFERENCES `customer_inquiries` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

DROP TABLE IF EXISTS `customer_inquiry_followups`;
CREATE TABLE `customer_inquiry_followups` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `inquiryId` int(11) NOT NULL,
  `authorUserId` int(11) DEFAULT NULL,
  `authorName` varchar(150) NOT NULL,
  `note` text NOT NULL,
  `kind` enum('note','status_change','conversion','catalog_map','customer_link') DEFAULT 'note',
  `createdAt` datetime DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `idx_cif_inquiry` (`inquiryId`),
  CONSTRAINT `fk_cif_inquiry` FOREIGN KEY (`inquiryId`) REFERENCES `customer_inquiries` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `customer_ledger`
--

DROP TABLE IF EXISTS `customer_ledger`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `customer_ledger` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `CustomerId` varchar(50) NOT NULL,
  `TransactionType` varchar(50) NOT NULL,
  `ReferenceId` varchar(50) NOT NULL,
  `Detail` varchar(255) DEFAULT '',
  `DebitAmount` decimal(15,2) DEFAULT 0.00,
  `CreditAmount` decimal(15,2) DEFAULT 0.00,
  `Amount` decimal(15,2) DEFAULT 0.00,
  `Flow` enum('Debit','Credit','Info') NOT NULL,
  `RunningBalance` decimal(15,2) NOT NULL,
  `TransactionDate` datetime NOT NULL,
  `CreatedAt` datetime DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `idx_customer_date` (`CustomerId`,`TransactionDate`),
  KEY `idx_ref` (`ReferenceId`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `customer_wallet`
--

DROP TABLE IF EXISTS `customer_wallet`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `customer_wallet` (
  `id` varchar(50) NOT NULL,
  `CustomerId` varchar(50) NOT NULL,
  `DepositAmount` decimal(15,2) NOT NULL DEFAULT 0.00,
  `UsedAmount` decimal(15,2) NOT NULL DEFAULT 0.00,
  `AvailableBalance` decimal(15,2) NOT NULL DEFAULT 0.00,
  `BankName` varchar(100) DEFAULT NULL,
  `PaymentMethodIds` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin DEFAULT NULL CHECK (json_valid(`PaymentMethodIds`)),
  `ReferenceNo` varchar(100) DEFAULT NULL,
  `DepositDate` datetime NOT NULL,
  `Notes` text DEFAULT NULL,
  `CreatedAt` datetime DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `CustomerId` (`CustomerId`),
  CONSTRAINT `customer_wallet_ibfk_1` FOREIGN KEY (`CustomerId`) REFERENCES `customers` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `customer_wallet_balance`
--

DROP TABLE IF EXISTS `customer_wallet_balance`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `customer_wallet_balance` (
  `CustomerId` varchar(50) NOT NULL,
  `TotalDeposited` decimal(15,2) NOT NULL DEFAULT 0.00,
  `TotalUsed` decimal(15,2) NOT NULL DEFAULT 0.00,
  `AvailableBalance` decimal(15,2) NOT NULL DEFAULT 0.00,
  `UpdatedAt` datetime DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`CustomerId`),
  CONSTRAINT `cwb_fk_customer` FOREIGN KEY (`CustomerId`) REFERENCES `customers` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `customers`
--

DROP TABLE IF EXISTS `customers`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `customers` (
  `id` varchar(50) NOT NULL,
  `partnerType` varchar(20) NOT NULL DEFAULT 'Company',
  `name` varchar(150) NOT NULL,
  `contactName` varchar(150) DEFAULT NULL,
  `contactPosition` varchar(100) DEFAULT NULL,
  `tin` char(10) DEFAULT NULL,
  `phone1` varchar(20) DEFAULT NULL,
  `phone2` varchar(20) DEFAULT NULL,
  `address` varchar(255) DEFAULT NULL,
  `telegramChatId` varchar(255) DEFAULT NULL,
  `salesPersonId` int(11) DEFAULT NULL,
  `salesPersonName` varchar(255) DEFAULT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `delivery`
--

DROP TABLE IF EXISTS `delivery`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `delivery` (
  `ID` varchar(50) NOT NULL,
  `Type` varchar(50) DEFAULT NULL,
  `Date` datetime DEFAULT current_timestamp(),
  `Status` varchar(50) DEFAULT NULL,
  `userId` int(11) DEFAULT NULL,
  PRIMARY KEY (`ID`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `deliveryitem`
--

DROP TABLE IF EXISTS `deliveryitem`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `deliveryitem` (
  `Id` varchar(50) NOT NULL,
  `DeliveryId` varchar(50) DEFAULT NULL,
  `ItemId` varchar(50) DEFAULT NULL,
  `Quantity` decimal(15,2) DEFAULT 0.00,
  `warehouseId` int(11) DEFAULT NULL,
  PRIMARY KEY (`Id`),
  KEY `DeliveryId` (`DeliveryId`),
  KEY `ItemId` (`ItemId`),
  KEY `warehouseId` (`warehouseId`),
  CONSTRAINT `deliveryitem_ibfk_1` FOREIGN KEY (`DeliveryId`) REFERENCES `delivery` (`ID`) ON DELETE CASCADE,
  CONSTRAINT `deliveryitem_ibfk_2` FOREIGN KEY (`ItemId`) REFERENCES `items` (`id`) ON DELETE SET NULL,
  CONSTRAINT `deliveryitem_ibfk_3` FOREIGN KEY (`warehouseId`) REFERENCES `warehouses` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `items`
--

DROP TABLE IF EXISTS `items`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `items` (
  `id` varchar(50) NOT NULL,
  `description` varchar(255) NOT NULL,
  `unitId` int(11) DEFAULT NULL,
  `price` decimal(10,2) DEFAULT NULL,
  `categoryId` int(11) DEFAULT NULL,
  `modelId` int(11) DEFAULT NULL,
  `taxId` int(11) DEFAULT NULL,
  `isService` tinyint(1) DEFAULT 0,
  `lowStockAlertQuantity` decimal(15,2) DEFAULT 0.00,
  `image` longtext DEFAULT NULL,
  `itemTypeId` int(11) DEFAULT NULL,
  `sizeId` int(11) DEFAULT NULL,
  `codeId` int(11) DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `unitId` (`unitId`),
  KEY `categoryId` (`categoryId`),
  KEY `modelId` (`modelId`),
  KEY `taxId` (`taxId`),
  KEY `fk_item_type` (`itemTypeId`),
  KEY `fk_size` (`sizeId`),
  KEY `fk_item_code` (`codeId`),
  CONSTRAINT `fk_item_code` FOREIGN KEY (`codeId`) REFERENCES `codes` (`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_item_type` FOREIGN KEY (`itemTypeId`) REFERENCES `itemtypes` (`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_size` FOREIGN KEY (`sizeId`) REFERENCES `sizes` (`id`) ON DELETE SET NULL,
  CONSTRAINT `items_ibfk_1` FOREIGN KEY (`unitId`) REFERENCES `units` (`unitId`) ON DELETE SET NULL,
  CONSTRAINT `items_ibfk_2` FOREIGN KEY (`categoryId`) REFERENCES `categories` (`id`) ON DELETE SET NULL,
  CONSTRAINT `items_ibfk_3` FOREIGN KEY (`modelId`) REFERENCES `models` (`id`) ON DELETE SET NULL,
  CONSTRAINT `items_ibfk_4` FOREIGN KEY (`taxId`) REFERENCES `taxes` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `itemtypes`
--

DROP TABLE IF EXISTS `itemtypes`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `itemtypes` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `name` varchar(255) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `name` (`name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `license`
--

DROP TABLE IF EXISTS `license`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `license` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `licenseKey` text NOT NULL,
  `updatedAt` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `models`
--

DROP TABLE IF EXISTS `models`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `models` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `name` varchar(100) NOT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `paymentmethod`
--

DROP TABLE IF EXISTS `paymentmethod`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `paymentmethod` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `name` varchar(100) NOT NULL,
  `AccountNo` varchar(100) DEFAULT NULL,
  `HolderName` varchar(150) DEFAULT NULL,
  `AccountType` varchar(50) DEFAULT 'Bank',
  `OpeningBalance` decimal(15,2) DEFAULT 0.00,
  `OpeningBalanceDate` date DEFAULT NULL,
  `CurrentBalance` decimal(15,2) DEFAULT 0.00,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `production_order_items`
--

DROP TABLE IF EXISTS `production_order_items`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `production_order_items` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `productionOrderId` varchar(50) NOT NULL,
  `itemId` varchar(50) NOT NULL,
  `requestedQty` decimal(12,2) NOT NULL,
  `issuedQty` decimal(12,2) DEFAULT 0.00,
  `warehouseId` int(11) DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `productionOrderId` (`productionOrderId`),
  KEY `itemId` (`itemId`),
  CONSTRAINT `production_order_items_ibfk_1` FOREIGN KEY (`productionOrderId`) REFERENCES `production_orders` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `production_orders`
--

DROP TABLE IF EXISTS `production_orders`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `production_orders` (
  `id` varchar(50) NOT NULL,
  `date` date NOT NULL,
  `targetItemId` varchar(50) NOT NULL,
  `targetQty` decimal(12,2) NOT NULL,
  `producedQty` decimal(12,2) DEFAULT 0.00,
  `status` varchar(30) DEFAULT 'Requested',
  `notes` text DEFAULT NULL,
  `targetWarehouseId` int(11) DEFAULT NULL,
  `userId` int(11) DEFAULT NULL,
  `createdAt` timestamp NOT NULL DEFAULT current_timestamp(),
  `updatedAt` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `targetItemId` (`targetItemId`),
  KEY `status` (`status`),
  KEY `date` (`date`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `proforma`
--

DROP TABLE IF EXISTS `proforma`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `proforma` (
  `ID` varchar(50) NOT NULL,
  `CustomerId` varchar(50) DEFAULT NULL,
  `userId` int(11) DEFAULT NULL,
  `Date` datetime DEFAULT current_timestamp(),
  `ExpirationDate` datetime DEFAULT NULL,
  `Type` varchar(50) DEFAULT 'Proforma',
  `SubPric` decimal(15,2) DEFAULT 0.00,
  `VAT` decimal(15,2) DEFAULT 0.00,
  `TotalPrice` decimal(15,2) DEFAULT 0.00,
  `Status` varchar(50) DEFAULT 'Pending',
  PRIMARY KEY (`ID`),
  KEY `CustomerId` (`CustomerId`),
  CONSTRAINT `proforma_ibfk_1` FOREIGN KEY (`CustomerId`) REFERENCES `customers` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `proformaitem`
--

DROP TABLE IF EXISTS `proformaitem`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `proformaitem` (
  `Id` varchar(50) NOT NULL,
  `ProformaId` varchar(50) DEFAULT NULL,
  `ItemId` varchar(50) DEFAULT NULL,
  `Quantity` decimal(15,2) DEFAULT 0.00,
  `Price` decimal(15,2) DEFAULT 0.00,
  `Discount` decimal(10,2) DEFAULT 0.00,
  `VAT` decimal(15,2) DEFAULT 0.00,
  `TotalPrice` decimal(15,2) DEFAULT 0.00,
  PRIMARY KEY (`Id`),
  KEY `ProformaId` (`ProformaId`),
  KEY `ItemId` (`ItemId`),
  CONSTRAINT `proformaitem_ibfk_1` FOREIGN KEY (`ProformaId`) REFERENCES `proforma` (`ID`) ON DELETE CASCADE,
  CONSTRAINT `proformaitem_ibfk_2` FOREIGN KEY (`ItemId`) REFERENCES `items` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `purchase`
--

DROP TABLE IF EXISTS `purchase`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `purchase` (
  `ID` varchar(50) NOT NULL,
  `userId` int(11) DEFAULT NULL,
  `VendorId` varchar(50) DEFAULT NULL,
  `Date` datetime DEFAULT current_timestamp(),
  `SubPric` decimal(15,2) DEFAULT 0.00,
  `VAT` decimal(15,2) DEFAULT 0.00,
  `TotalPrice` decimal(15,2) DEFAULT 0.00,
  `Withholding` decimal(15,2) DEFAULT 0.00,
  `FsNumber` varchar(50) DEFAULT NULL,
  `RefNumber` varchar(50) DEFAULT NULL,
  `MRC` varchar(50) DEFAULT NULL,
  `status` varchar(50) DEFAULT 'Pending',
  `PaymentMethodId` int(11) DEFAULT NULL,
  `BankReferenc` varchar(100) DEFAULT NULL,
  PRIMARY KEY (`ID`),
  KEY `VendorId` (`VendorId`),
  KEY `PaymentMethodId` (`PaymentMethodId`),
  CONSTRAINT `purchase_ibfk_1` FOREIGN KEY (`VendorId`) REFERENCES `vendors` (`id`) ON DELETE SET NULL,
  CONSTRAINT `purchase_ibfk_2` FOREIGN KEY (`PaymentMethodId`) REFERENCES `paymentmethod` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `purchase_deposits`
--

DROP TABLE IF EXISTS `purchase_deposits`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `purchase_deposits` (
  `id` varchar(50) NOT NULL,
  `PurchaseId` varchar(50) NOT NULL,
  `VendorId` varchar(50) DEFAULT NULL,
  `DepositAmount` decimal(15,2) NOT NULL DEFAULT 0.00,
  `AppliedToCreditId` varchar(50) DEFAULT NULL,
  `BankName` varchar(100) DEFAULT NULL,
  `PaymentMethodIds` longtext DEFAULT NULL,
  `ReferenceNo` varchar(100) DEFAULT NULL,
  `DepositDate` datetime NOT NULL,
  `Notes` text DEFAULT NULL,
  `CreatedAt` datetime DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `PurchaseId` (`PurchaseId`),
  KEY `VendorId` (`VendorId`),
  KEY `AppliedToCreditId` (`AppliedToCreditId`),
  CONSTRAINT `purchase_deposits_ibfk_1` FOREIGN KEY (`PurchaseId`) REFERENCES `purchase` (`ID`) ON DELETE CASCADE,
  CONSTRAINT `purchase_deposits_ibfk_2` FOREIGN KEY (`VendorId`) REFERENCES `vendors` (`id`) ON DELETE SET NULL,
  CONSTRAINT `purchase_deposits_ibfk_3` FOREIGN KEY (`AppliedToCreditId`) REFERENCES `credit_purchases` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `purchaseitem`
--

DROP TABLE IF EXISTS `purchaseitem`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `purchaseitem` (
  `Id` varchar(50) NOT NULL,
  `ItemId` varchar(50) DEFAULT NULL,
  `Quantity` decimal(15,2) DEFAULT 0.00,
  `Price` decimal(15,2) DEFAULT 0.00,
  `VAT` decimal(15,2) DEFAULT 0.00,
  `TotalPrice` decimal(15,2) DEFAULT 0.00,
  `PurchaseId` varchar(50) DEFAULT NULL,
  `warehouseId` int(11) DEFAULT NULL,
  PRIMARY KEY (`Id`),
  KEY `ItemId` (`ItemId`),
  KEY `PurchaseId` (`PurchaseId`),
  CONSTRAINT `purchaseitem_ibfk_1` FOREIGN KEY (`ItemId`) REFERENCES `items` (`id`) ON DELETE SET NULL,
  CONSTRAINT `purchaseitem_ibfk_2` FOREIGN KEY (`PurchaseId`) REFERENCES `purchase` (`ID`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `quantities`
--

DROP TABLE IF EXISTS `quantities`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `quantities` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `itemsId` varchar(50) DEFAULT NULL,
  `onHand` decimal(15,2) DEFAULT 0.00,
  `committed` decimal(15,2) DEFAULT 0.00,
  `available` decimal(15,2) DEFAULT 0.00,
  PRIMARY KEY (`id`),
  KEY `itemsId` (`itemsId`),
  CONSTRAINT `quantities_ibfk_1` FOREIGN KEY (`itemsId`) REFERENCES `items` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `roles`
--

DROP TABLE IF EXISTS `roles`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `roles` (
  `roleId` int(11) NOT NULL AUTO_INCREMENT,
  `role` varchar(50) NOT NULL,
  `description` varchar(255) DEFAULT NULL,
  `permissions` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin DEFAULT NULL CHECK (json_valid(`permissions`)),
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`roleId`),
  UNIQUE KEY `role` (`role`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `sale_deposits`
--

DROP TABLE IF EXISTS `sale_deposits`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `sale_deposits` (
  `id` varchar(50) NOT NULL,
  `SalesId` varchar(50) NOT NULL,
  `CustomerId` varchar(50) DEFAULT NULL,
  `DepositAmount` decimal(15,2) NOT NULL DEFAULT 0.00,
  `AppliedToCreditId` varchar(50) DEFAULT NULL,
  `BankName` varchar(100) DEFAULT NULL,
  `PaymentMethodIds` longtext DEFAULT NULL,
  `ReferenceNo` varchar(100) DEFAULT NULL,
  `DepositDate` datetime NOT NULL,
  `Notes` text DEFAULT NULL,
  `CreatedAt` datetime DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `SalesId` (`SalesId`),
  KEY `CustomerId` (`CustomerId`),
  KEY `AppliedToCreditId` (`AppliedToCreditId`),
  CONSTRAINT `sale_deposits_ibfk_1` FOREIGN KEY (`SalesId`) REFERENCES `sales` (`ID`) ON DELETE CASCADE,
  CONSTRAINT `sale_deposits_ibfk_2` FOREIGN KEY (`CustomerId`) REFERENCES `customers` (`id`) ON DELETE SET NULL,
  CONSTRAINT `sale_deposits_ibfk_3` FOREIGN KEY (`AppliedToCreditId`) REFERENCES `credit_sales` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `salelinkeddelivery`
--

DROP TABLE IF EXISTS `salelinkeddelivery`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `salelinkeddelivery` (
  `DeliveryId` varchar(50) NOT NULL,
  `SalesId` varchar(50) DEFAULT NULL,
  PRIMARY KEY (`DeliveryId`),
  KEY `SalesId` (`SalesId`),
  CONSTRAINT `salelinkeddelivery_ibfk_1` FOREIGN KEY (`DeliveryId`) REFERENCES `delivery` (`ID`) ON DELETE CASCADE,
  CONSTRAINT `salelinkeddelivery_ibfk_2` FOREIGN KEY (`SalesId`) REFERENCES `sales` (`ID`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `sales`
--

DROP TABLE IF EXISTS `sales`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `sales` (
  `ID` varchar(50) NOT NULL,
  `TranId` varchar(50) DEFAULT NULL,
  `CustomerId` varchar(50) DEFAULT NULL,
  `userId` int(11) DEFAULT NULL,
  `Date` datetime DEFAULT current_timestamp(),
  `SubPric` decimal(15,2) DEFAULT 0.00,
  `VAT` decimal(15,2) DEFAULT 0.00,
  `TotalPrice` decimal(15,2) DEFAULT 0.00,
  `Withholding` decimal(15,2) DEFAULT 0.00,
  `FsNumber` varchar(50) DEFAULT NULL,
  `RefNumber` varchar(50) DEFAULT NULL,
  `PaymentMethodId` int(11) DEFAULT NULL,
  `BankReferenc` varchar(100) DEFAULT NULL,
  PRIMARY KEY (`ID`),
  KEY `CustomerId` (`CustomerId`),
  KEY `PaymentMethodId` (`PaymentMethodId`),
  CONSTRAINT `sales_ibfk_1` FOREIGN KEY (`CustomerId`) REFERENCES `customers` (`id`) ON DELETE SET NULL,
  CONSTRAINT `sales_ibfk_2` FOREIGN KEY (`PaymentMethodId`) REFERENCES `paymentmethod` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `salesitem`
--

DROP TABLE IF EXISTS `salesitem`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `salesitem` (
  `Id` varchar(50) NOT NULL,
  `ItemId` varchar(50) DEFAULT NULL,
  `Quantity` decimal(15,2) DEFAULT 0.00,
  `Price` decimal(15,2) DEFAULT 0.00,
  `Discount` decimal(15,2) DEFAULT 0.00,
  `VAT` decimal(15,2) DEFAULT 0.00,
  `TotalPrice` decimal(15,2) DEFAULT 0.00,
  `SalesID` varchar(50) DEFAULT NULL,
  `TransactionId` varchar(50) DEFAULT NULL,
  PRIMARY KEY (`Id`),
  KEY `ItemId` (`ItemId`),
  KEY `SalesID` (`SalesID`),
  CONSTRAINT `salesitem_ibfk_1` FOREIGN KEY (`ItemId`) REFERENCES `items` (`id`) ON DELETE SET NULL,
  CONSTRAINT `salesitem_ibfk_2` FOREIGN KEY (`SalesID`) REFERENCES `sales` (`ID`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `salesorder`
--

DROP TABLE IF EXISTS `salesorder`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `salesorder` (
  `ID` varchar(50) NOT NULL,
  `CustomerId` varchar(50) DEFAULT NULL,
  `userId` int(11) DEFAULT NULL,
  `Date` datetime DEFAULT current_timestamp(),
  `SubPric` decimal(15,2) DEFAULT 0.00,
  `VAT` decimal(15,2) DEFAULT 0.00,
  `TotalPrice` decimal(15,2) DEFAULT 0.00,
  `Status` varchar(50) DEFAULT 'Pending',
  PRIMARY KEY (`ID`),
  KEY `CustomerId` (`CustomerId`),
  CONSTRAINT `salesorder_ibfk_1` FOREIGN KEY (`CustomerId`) REFERENCES `customers` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `salesorderitem`
--

DROP TABLE IF EXISTS `salesorderitem`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `salesorderitem` (
  `Id` varchar(50) NOT NULL,
  `SalesOrderId` varchar(50) DEFAULT NULL,
  `ItemId` varchar(50) DEFAULT NULL,
  `Quantity` decimal(15,2) DEFAULT 0.00,
  `Price` decimal(15,2) DEFAULT 0.00,
  `Discount` decimal(10,2) DEFAULT 0.00,
  `VAT` decimal(15,2) DEFAULT 0.00,
  `TotalPrice` decimal(15,2) DEFAULT 0.00,
  PRIMARY KEY (`Id`),
  KEY `SalesOrderId` (`SalesOrderId`),
  KEY `ItemId` (`ItemId`),
  CONSTRAINT `salesorderitem_ibfk_1` FOREIGN KEY (`SalesOrderId`) REFERENCES `salesorder` (`ID`) ON DELETE CASCADE,
  CONSTRAINT `salesorderitem_ibfk_2` FOREIGN KEY (`ItemId`) REFERENCES `items` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `settings`
--

DROP TABLE IF EXISTS `settings`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `settings` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `companyName` varchar(255) DEFAULT NULL,
  `address` varchar(255) DEFAULT NULL,
  `tin` varchar(50) DEFAULT NULL,
  `phone` varchar(50) DEFAULT NULL,
  `salesHeader` varchar(255) DEFAULT NULL,
  `purchaseHeader` varchar(255) DEFAULT NULL,
  `orderHeader` varchar(255) DEFAULT NULL,
  `proformaHeader` varchar(255) DEFAULT NULL,
  `deliveryHeader` varchar(255) DEFAULT NULL,
  `document_header` longtext DEFAULT NULL,
  `telegramBotToken` varchar(255) DEFAULT NULL,
  `telegramChatId` varchar(255) DEFAULT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `sizes`
--

DROP TABLE IF EXISTS `sizes`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `sizes` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `name` varchar(255) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `name` (`name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `standalonedelivery`
--

DROP TABLE IF EXISTS `standalonedelivery`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `standalonedelivery` (
  `DeliveryId` varchar(50) NOT NULL,
  `CustomerId` varchar(50) DEFAULT NULL,
  `ReturnStatus` varchar(50) DEFAULT NULL,
  PRIMARY KEY (`DeliveryId`),
  KEY `CustomerId` (`CustomerId`),
  CONSTRAINT `standalonedelivery_ibfk_1` FOREIGN KEY (`DeliveryId`) REFERENCES `delivery` (`ID`) ON DELETE CASCADE,
  CONSTRAINT `standalonedelivery_ibfk_2` FOREIGN KEY (`CustomerId`) REFERENCES `customers` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `taxes`
--

DROP TABLE IF EXISTS `taxes`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `taxes` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `name` varchar(100) NOT NULL,
  `amount` decimal(10,2) NOT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `transactions`
--

DROP TABLE IF EXISTS `transactions`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `transactions` (
  `id` varchar(50) NOT NULL,
  `date` datetime DEFAULT current_timestamp(),
  `tranIDs` varchar(100) DEFAULT NULL,
  `quantity` decimal(15,2) DEFAULT 0.00,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `units`
--

DROP TABLE IF EXISTS `units`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `units` (
  `unitId` int(11) NOT NULL AUTO_INCREMENT,
  `name` varchar(100) NOT NULL,
  `unitCode` varchar(50) NOT NULL,
  PRIMARY KEY (`unitId`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `users`
--

DROP TABLE IF EXISTS `users`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `users` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `firstName` varchar(100) NOT NULL,
  `lastName` varchar(100) NOT NULL,
  `username` varchar(50) NOT NULL,
  `email` varchar(120) DEFAULT NULL,
  `phone` varchar(30) DEFAULT NULL,
  `password` varchar(255) NOT NULL,
  `roleId` int(11) DEFAULT NULL,
  `isActive` tinyint(1) NOT NULL DEFAULT 1,
  `lastLoginAt` datetime DEFAULT NULL,
  `lastPasswordChangedAt` datetime DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `username` (`username`),
  KEY `roleId` (`roleId`),
  CONSTRAINT `users_ibfk_1` FOREIGN KEY (`roleId`) REFERENCES `roles` (`roleId`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `vendor_ledger`
--

DROP TABLE IF EXISTS `vendor_ledger`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `vendor_ledger` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `VendorId` varchar(50) NOT NULL,
  `TransactionType` varchar(50) NOT NULL,
  `ReferenceId` varchar(50) NOT NULL,
  `Detail` varchar(255) DEFAULT '',
  `DebitAmount` decimal(15,2) DEFAULT 0.00,
  `CreditAmount` decimal(15,2) DEFAULT 0.00,
  `Amount` decimal(15,2) DEFAULT 0.00,
  `Flow` enum('Debit','Credit','Info') NOT NULL,
  `RunningBalance` decimal(15,2) NOT NULL,
  `TransactionDate` datetime NOT NULL,
  `CreatedAt` datetime DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `idx_vendor_date` (`VendorId`,`TransactionDate`),
  KEY `idx_ref` (`ReferenceId`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `vendor_types`
--

DROP TABLE IF EXISTS `vendor_types`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `vendor_types` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `name` varchar(100) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `name` (`name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `vendor_wallet`
--

DROP TABLE IF EXISTS `vendor_wallet`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `vendor_wallet` (
  `id` varchar(50) NOT NULL,
  `VendorId` varchar(50) NOT NULL,
  `DepositAmount` decimal(15,2) NOT NULL DEFAULT 0.00,
  `UsedAmount` decimal(15,2) NOT NULL DEFAULT 0.00,
  `AvailableBalance` decimal(15,2) NOT NULL DEFAULT 0.00,
  `BankName` varchar(100) DEFAULT NULL,
  `PaymentMethodIds` longtext DEFAULT NULL,
  `ReferenceNo` varchar(100) DEFAULT NULL,
  `DepositDate` datetime NOT NULL,
  `Notes` text DEFAULT NULL,
  `CreatedAt` datetime DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `VendorId` (`VendorId`),
  CONSTRAINT `vendor_wallet_ibfk_1` FOREIGN KEY (`VendorId`) REFERENCES `vendors` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `vendor_wallet_applications`
--

DROP TABLE IF EXISTS `vendor_wallet_applications`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `vendor_wallet_applications` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `WalletId` varchar(50) NOT NULL,
  `CreditPurchaseId` varchar(50) NOT NULL,
  `AmountApplied` decimal(15,2) NOT NULL,
  `AppliedAt` datetime DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `WalletId` (`WalletId`),
  KEY `CreditPurchaseId` (`CreditPurchaseId`),
  CONSTRAINT `vendor_wallet_applications_ibfk_1` FOREIGN KEY (`WalletId`) REFERENCES `vendor_wallet` (`id`) ON DELETE CASCADE,
  CONSTRAINT `vendor_wallet_applications_ibfk_2` FOREIGN KEY (`CreditPurchaseId`) REFERENCES `credit_purchases` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `vendor_wallet_balance`
--

DROP TABLE IF EXISTS `vendor_wallet_balance`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `vendor_wallet_balance` (
  `VendorId` varchar(50) NOT NULL,
  `TotalDeposited` decimal(15,2) NOT NULL DEFAULT 0.00,
  `TotalUsed` decimal(15,2) NOT NULL DEFAULT 0.00,
  `AvailableBalance` decimal(15,2) NOT NULL DEFAULT 0.00,
  `UpdatedAt` datetime DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`VendorId`),
  CONSTRAINT `vendor_wallet_balance_ibfk_1` FOREIGN KEY (`VendorId`) REFERENCES `vendors` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `vendors`
--

DROP TABLE IF EXISTS `vendors`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `vendors` (
  `id` varchar(50) NOT NULL,
  `partnerType` varchar(20) NOT NULL DEFAULT 'Company',
  `name` varchar(150) NOT NULL,
  `contactName` varchar(150) DEFAULT NULL,
  `contactPosition` varchar(100) DEFAULT NULL,
  `tin` char(10) DEFAULT NULL,
  `phone1` varchar(20) DEFAULT NULL,
  `phone2` varchar(20) DEFAULT NULL,
  `address` varchar(255) DEFAULT NULL,
  `vendorTypeId` int(11) DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `vendorTypeId` (`vendorTypeId`),
  CONSTRAINT `vendors_ibfk_1` FOREIGN KEY (`vendorTypeId`) REFERENCES `vendor_types` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `wallet_applications`
--

DROP TABLE IF EXISTS `wallet_applications`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `wallet_applications` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `WalletId` varchar(50) NOT NULL,
  `CreditSaleId` varchar(50) NOT NULL,
  `AmountApplied` decimal(15,2) NOT NULL DEFAULT 0.00,
  `AppliedAt` datetime DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `WalletId` (`WalletId`),
  KEY `CreditSaleId` (`CreditSaleId`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `warehouse_stock`
--

DROP TABLE IF EXISTS `warehouse_stock`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `warehouse_stock` (
  `itemId` varchar(50) NOT NULL,
  `warehouseId` int(11) NOT NULL,
  `onHand` decimal(15,2) DEFAULT 0.00,
  PRIMARY KEY (`itemId`,`warehouseId`),
  KEY `warehouseId` (`warehouseId`),
  CONSTRAINT `warehouse_stock_ibfk_1` FOREIGN KEY (`itemId`) REFERENCES `items` (`id`) ON DELETE CASCADE,
  CONSTRAINT `warehouse_stock_ibfk_2` FOREIGN KEY (`warehouseId`) REFERENCES `warehouses` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `warehouse_transfers`
--

DROP TABLE IF EXISTS `warehouse_transfers`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `warehouse_transfers` (
  `id` varchar(50) NOT NULL,
  `date` datetime DEFAULT current_timestamp(),
  `itemId` varchar(50) DEFAULT NULL,
  `fromId` int(11) DEFAULT NULL,
  `toId` int(11) DEFAULT NULL,
  `quantity` decimal(15,2) DEFAULT 0.00,
  `userId` int(11) DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `itemId` (`itemId`),
  KEY `fromId` (`fromId`),
  KEY `toId` (`toId`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `warehouses`
--

DROP TABLE IF EXISTS `warehouses`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `warehouses` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `name` varchar(100) NOT NULL,
  `location` varchar(255) DEFAULT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40103 SET TIME_ZONE=@OLD_TIME_ZONE */;

/*!40101 SET SQL_MODE=@OLD_SQL_MODE */;
/*!40014 SET FOREIGN_KEY_CHECKS=@OLD_FOREIGN_KEY_CHECKS */;
/*!40014 SET UNIQUE_CHECKS=@OLD_UNIQUE_CHECKS */;
/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
/*!40111 SET SQL_NOTES=@OLD_SQL_NOTES */;

-- Dump completed on 2026-11-22 16:49:09
