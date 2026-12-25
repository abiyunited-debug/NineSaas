-- Auto-exported BuildingMGV2 Tenant Schema
SET FOREIGN_KEY_CHECKS = 0;

CREATE TABLE IF NOT EXISTS `buildings` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `name` varchar(150) NOT NULL,
  `location` varchar(255) DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE IF NOT EXISTS `contract_agreements` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `contractId` int(11) NOT NULL,
  `contractDate` varchar(30) DEFAULT NULL,
  `signingDateDisplay` varchar(50) DEFAULT NULL,
  `lessorCompany` varchar(255) DEFAULT NULL,
  `lessorGM` varchar(255) DEFAULT NULL,
  `lessorGMNationality` varchar(100) DEFAULT NULL,
  `lessorAddress` varchar(255) DEFAULT NULL,
  `lessorTel` varchar(100) DEFAULT NULL,
  `lessorRep` varchar(255) DEFAULT NULL,
  `lessorRepNationality` varchar(100) DEFAULT NULL,
  `lessorPoaNo` varchar(150) DEFAULT NULL,
  `lessorPoaDate` varchar(100) DEFAULT NULL,
  `lessorRepAddress` varchar(255) DEFAULT NULL,
  `lessorRepTel` varchar(100) DEFAULT NULL,
  `lesseeName` varchar(255) DEFAULT NULL,
  `lesseeGM` varchar(255) DEFAULT NULL,
  `lesseeNationality` varchar(100) DEFAULT NULL,
  `lesseeAddress` varchar(255) DEFAULT NULL,
  `lesseeTel` varchar(100) DEFAULT NULL,
  `lesseeMobile` varchar(100) DEFAULT NULL,
  `lesseeEmail` varchar(150) DEFAULT NULL,
  `lesseeWorkingPlace` varchar(255) DEFAULT NULL,
  `lesseeNatureOfWork` varchar(255) DEFAULT NULL,
  `propertyCity` varchar(150) DEFAULT NULL,
  `formerWoredaKebele` varchar(150) DEFAULT NULL,
  `currentSubCityWoreda` varchar(150) DEFAULT NULL,
  `upiNumber` varchar(100) DEFAULT NULL,
  `plotArea` varchar(100) DEFAULT NULL,
  `titleDeedDate` varchar(100) DEFAULT NULL,
  `buildingHouseNo` varchar(100) DEFAULT NULL,
  `floorNumber` varchar(100) DEFAULT NULL,
  `roomNumbers` varchar(500) DEFAULT NULL,
  `purposeOfUse` varchar(255) DEFAULT NULL,
  `vatPercent` decimal(5,2) DEFAULT 15.00,
  `advanceMonths` int(11) DEFAULT 6,
  `paymentGraceDays` int(11) DEFAULT 5,
  `durationText` varchar(100) DEFAULT 'One year',
  `noticePeriodMonths` int(11) DEFAULT 3,
  `witness1` varchar(255) DEFAULT NULL,
  `witness2` varchar(255) DEFAULT NULL,
  `renewalNote` text DEFAULT NULL,
  `amContractDateText` varchar(100) DEFAULT NULL,
  `amLessorCompany` varchar(255) DEFAULT NULL,
  `amLessorGM` varchar(255) DEFAULT NULL,
  `amLessorGMNationality` varchar(100) DEFAULT NULL,
  `amLessorAddress` varchar(255) DEFAULT NULL,
  `amLessorTel` varchar(100) DEFAULT NULL,
  `amLessorRep` varchar(255) DEFAULT NULL,
  `amLessorRepNationality` varchar(100) DEFAULT NULL,
  `amLessorPoaNo` varchar(150) DEFAULT NULL,
  `amLessorPoaDate` varchar(100) DEFAULT NULL,
  `amLessorRepAddress` varchar(255) DEFAULT NULL,
  `amLessorRepTel` varchar(100) DEFAULT NULL,
  `amLesseeNameAndTitle` varchar(255) DEFAULT NULL,
  `amLesseeAddress` varchar(255) DEFAULT NULL,
  `amLesseeTel` varchar(100) DEFAULT NULL,
  `amLesseeRepName` varchar(255) DEFAULT NULL,
  `amLesseeRepNationality` varchar(100) DEFAULT NULL,
  `amLesseeRepPoaNo` varchar(150) DEFAULT NULL,
  `amLesseeRepPoaDate` varchar(100) DEFAULT NULL,
  `amLesseeRepAddress` varchar(255) DEFAULT NULL,
  `amLesseeRepTel` varchar(100) DEFAULT NULL,
  `amFormerAddress` varchar(255) DEFAULT NULL,
  `amCurrentAddress` varchar(255) DEFAULT NULL,
  `amTitleDeedDate` varchar(100) DEFAULT NULL,
  `amBuildingFloors` varchar(150) DEFAULT NULL,
  `amFloorNumber` varchar(100) DEFAULT NULL,
  `amPurposeOfUse` varchar(255) DEFAULT NULL,
  `amDurationText` varchar(100) DEFAULT NULL,
  `amStartDateEth` varchar(100) DEFAULT NULL,
  `amEndDateEth` varchar(100) DEFAULT NULL,
  `amWitness1` varchar(255) DEFAULT NULL,
  `amWitness2` varchar(255) DEFAULT NULL,
  `updatedAt` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `contractId` (`contractId`),
  KEY `idx_ca_contract` (`contractId`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE IF NOT EXISTS `contract_terminations` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `contractId` int(11) NOT NULL,
  `terminationType` varchar(150) DEFAULT NULL,
  `vacateDate` varchar(30) DEFAULT NULL,
  `utilityDeposit` decimal(15,2) DEFAULT 0.00,
  `damageCost` decimal(15,2) DEFAULT 0.00,
  `netRefund` decimal(15,2) DEFAULT 0.00,
  `reason` text DEFAULT NULL,
  `chkInspection` tinyint(1) DEFAULT 1,
  `chkSigns` tinyint(1) DEFAULT 1,
  `chkBills` tinyint(1) DEFAULT 1,
  `chkEstimate` tinyint(1) DEFAULT 1,
  `chkKeys` tinyint(1) DEFAULT 1,
  `terminatedAt` varchar(40) DEFAULT NULL,
  `createdAt` timestamp NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `contractId` (`contractId`),
  KEY `idx_ct_contract` (`contractId`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE IF NOT EXISTS `contract_units` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `contractId` int(11) NOT NULL,
  `unitId` int(11) NOT NULL,
  `unitSize` decimal(12,2) DEFAULT 0.00,
  `monthlyRent` decimal(15,2) DEFAULT 0.00,
  `createdAt` timestamp NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_contract_unit` (`contractId`,`unitId`),
  KEY `idx_cu_contract` (`contractId`),
  KEY `idx_cu_unit` (`unitId`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE IF NOT EXISTS `contracts` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `contractNumber` varchar(50) DEFAULT NULL,
  `unitId` int(11) NOT NULL,
  `tenantId` int(11) NOT NULL,
  `startDate` date NOT NULL,
  `endDate` date NOT NULL,
  `status` varchar(30) DEFAULT 'Active',
  `unitPrice` decimal(12,2) NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `parentContractId` int(11) DEFAULT NULL,
  `renewedToContractId` int(11) DEFAULT NULL,
  `renewalCount` int(11) DEFAULT 0,
  PRIMARY KEY (`id`),
  UNIQUE KEY `contractNumber` (`contractNumber`),
  KEY `idx_contract_unit` (`unitId`),
  KEY `idx_contract_tenant` (`tenantId`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE IF NOT EXISTS `invoice_units` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `invoiceId` int(11) NOT NULL,
  `contractId` int(11) NOT NULL,
  `unitId` int(11) NOT NULL,
  `unitName` varchar(100) DEFAULT NULL,
  `unitSize` decimal(12,2) DEFAULT 0.00,
  `months` int(11) DEFAULT 1,
  `unitPrice` decimal(15,2) DEFAULT 0.00,
  `subtotal` decimal(15,2) DEFAULT 0.00,
  `vat` decimal(15,2) DEFAULT 0.00,
  `whd` decimal(15,2) DEFAULT 0.00,
  `total` decimal(15,2) DEFAULT 0.00,
  `createdAt` timestamp NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_invoice_unit` (`invoiceId`,`unitId`),
  KEY `idx_iu_invoice` (`invoiceId`),
  KEY `idx_iu_contract` (`contractId`),
  KEY `idx_iu_unit` (`unitId`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE IF NOT EXISTS `invoices` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `invoiceNumber` varchar(50) DEFAULT NULL,
  `contractId` int(11) NOT NULL,
  `unitPrice` decimal(12,2) NOT NULL,
  `months` int(11) DEFAULT 1,
  `month` varchar(30) NOT NULL,
  `subtotal` decimal(12,2) NOT NULL,
  `vat` decimal(12,2) DEFAULT 0.00,
  `whd` decimal(12,2) DEFAULT 0.00,
  `total` decimal(12,2) NOT NULL,
  `status` enum('Unpaid','Paid','Partially Paid','Cancelled') DEFAULT 'Unpaid',
  `paymentMethodId` int(11) DEFAULT NULL,
  `reference` varchar(100) DEFAULT NULL,
  `fsNumber` varchar(100) DEFAULT NULL,
  `invoiceDate` date DEFAULT NULL,
  `dueDate` date DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `invoiceNumber` (`invoiceNumber`),
  KEY `idx_invoice_contract` (`contractId`),
  KEY `idx_invoice_payment` (`paymentMethodId`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE IF NOT EXISTS `license` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `licenseKey` text NOT NULL,
  `updatedAt` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE IF NOT EXISTS `payment_methods` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `bankName` varchar(100) NOT NULL,
  `accountNo` varchar(60) NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE IF NOT EXISTS `roles` (
  `roleId` int(11) NOT NULL AUTO_INCREMENT,
  `role` varchar(50) NOT NULL,
  `permissions` longtext DEFAULT NULL,
  PRIMARY KEY (`roleId`),
  UNIQUE KEY `role` (`role`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE IF NOT EXISTS `settings` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `companyName` varchar(255) DEFAULT 'Building Management System',
  `address` varchar(255) DEFAULT 'Addis Ababa, Ethiopia',
  `tin` varchar(50) DEFAULT '',
  `phone` varchar(50) DEFAULT '',
  `document_header` longtext DEFAULT NULL,
  `telegramBotToken` varchar(255) DEFAULT NULL,
  `telegramChatId` text DEFAULT NULL,
  `salesHeader` varchar(255) DEFAULT NULL,
  `purchaseHeader` varchar(255) DEFAULT NULL,
  `deliveryHeader` varchar(255) DEFAULT NULL,
  `orderHeader` varchar(255) DEFAULT NULL,
  `proformaHeader` varchar(255) DEFAULT NULL,
  `lastDailyAlertDate` varchar(20) DEFAULT NULL,
  `smsGatewayMode` varchar(50) DEFAULT 'PHONE_LINK',
  `smsGatewayUrl` varchar(255) DEFAULT NULL,
  `smsGatewayUser` varchar(150) DEFAULT NULL,
  `smsGatewayPass` varchar(255) DEFAULT NULL,
  `smsAutoSendDue` tinyint(1) DEFAULT 0,
  `smsTemplate` text DEFAULT NULL,
  `lastDailySmsDate` varchar(20) DEFAULT NULL,
  `contractTemplateJson` longtext DEFAULT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE IF NOT EXISTS `tenants` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `companyName` varchar(180) NOT NULL,
  `companyNameAm` varchar(255) DEFAULT NULL,
  `tin` varchar(30) DEFAULT NULL,
  `contactName` varchar(120) NOT NULL,
  `contactNameAm` varchar(255) DEFAULT NULL,
  `contactPhone` varchar(50) NOT NULL,
  `secondContactName` varchar(120) DEFAULT NULL,
  `secondPhone` varchar(50) DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `addressEn` varchar(255) DEFAULT NULL,
  `addressAm` varchar(255) DEFAULT NULL,
  `email` varchar(150) DEFAULT NULL,
  `natureOfWork` varchar(255) DEFAULT NULL,
  `repNameAm` varchar(255) DEFAULT NULL,
  `repPoaNo` varchar(100) DEFAULT NULL,
  `repPoaDate` varchar(100) DEFAULT NULL,
  `repAddressAm` varchar(255) DEFAULT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE IF NOT EXISTS `unit_types` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `name` varchar(80) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `name` (`name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE IF NOT EXISTS `units` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `buildingId` int(11) NOT NULL,
  `name` varchar(100) NOT NULL,
  `status` enum('Available','Occupied','Maintenance','Reserved','Archived') DEFAULT 'Available',
  `unitTypeId` int(11) DEFAULT NULL,
  `size` decimal(10,2) DEFAULT 0.00,
  `price` decimal(12,2) NOT NULL DEFAULT 0.00,
  `isArchived` tinyint(1) DEFAULT 0,
  `archivedAt` datetime DEFAULT NULL,
  `archiveReason` varchar(255) DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `idx_unit_building` (`buildingId`),
  KEY `idx_unit_type` (`unitTypeId`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE IF NOT EXISTS `users` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `firstName` varchar(100) NOT NULL,
  `lastName` varchar(100) NOT NULL,
  `username` varchar(50) NOT NULL,
  `password` varchar(255) NOT NULL,
  `roleId` int(11) DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `username` (`username`),
  KEY `roleId` (`roleId`),
  CONSTRAINT `users_ibfk_1` FOREIGN KEY (`roleId`) REFERENCES `roles` (`roleId`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE IF NOT EXISTS `utility_bills` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `billNumber` varchar(50) DEFAULT NULL,
  `unitId` int(11) NOT NULL,
  `tenantId` int(11) NOT NULL,
  `utilityType` varchar(150) NOT NULL DEFAULT 'Electricity',
  `amount` decimal(12,2) NOT NULL DEFAULT 0.00,
  `billDate` date NOT NULL,
  `status` enum('Unpaid','Paid') DEFAULT 'Unpaid',
  `paymentMethodId` int(11) DEFAULT NULL,
  `reference` varchar(100) DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `billNumber` (`billNumber`),
  KEY `idx_utility_unit` (`unitId`),
  KEY `idx_utility_tenant` (`tenantId`),
  KEY `idx_utility_payment` (`paymentMethodId`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE IF NOT EXISTS `utility_types` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `name` varchar(150) NOT NULL,
  `description` varchar(255) DEFAULT NULL,
  `createdAt` timestamp NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `name` (`name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

SET FOREIGN_KEY_CHECKS = 1;
