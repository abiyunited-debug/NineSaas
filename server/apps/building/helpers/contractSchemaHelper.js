const db = require('../config/db');

const AGREEMENT_COLUMNS = [
    'contractDate', 'signingDateDisplay',
    'lessorCompany', 'lessorGM', 'lessorGMNationality', 'lessorAddress', 'lessorTel',
    'lessorRep', 'lessorRepNationality', 'lessorPoaNo', 'lessorPoaDate', 'lessorRepAddress', 'lessorRepTel',
    'lesseeName', 'lesseeGM', 'lesseeNationality', 'lesseeAddress', 'lesseeTel', 'lesseeMobile',
    'lesseeEmail', 'lesseeWorkingPlace', 'lesseeNatureOfWork',
    'propertyCity', 'formerWoredaKebele', 'currentSubCityWoreda', 'upiNumber', 'plotArea',
    'titleDeedDate', 'buildingHouseNo', 'floorNumber', 'roomNumbers', 'purposeOfUse',
    'vatPercent', 'advanceMonths', 'paymentGraceDays', 'durationText', 'noticePeriodMonths',
    'witness1', 'witness2', 'renewalNote',
    'amContractDateText', 'amLessorCompany', 'amLessorGM', 'amLessorGMNationality',
    'amLessorAddress', 'amLessorTel', 'amLessorRep', 'amLessorRepNationality',
    'amLessorPoaNo', 'amLessorPoaDate', 'amLessorRepAddress', 'amLessorRepTel',
    'amLesseeNameAndTitle', 'amLesseeAddress', 'amLesseeTel',
    'amLesseeRepName', 'amLesseeRepNationality', 'amLesseeRepPoaNo', 'amLesseeRepPoaDate',
    'amLesseeRepAddress', 'amLesseeRepTel',
    'amFormerAddress', 'amCurrentAddress', 'amTitleDeedDate', 'amBuildingFloors',
    'amFloorNumber', 'amPurposeOfUse', 'amDurationText', 'amStartDateEth', 'amEndDateEth',
    'amWitness1', 'amWitness2'
];

const TERMINATION_COLUMNS = [
    'terminationType', 'vacateDate', 'utilityDeposit', 'damageCost', 'netRefund',
    'reason', 'chkInspection', 'chkSigns', 'chkBills', 'chkEstimate', 'chkKeys', 'terminatedAt'
];

function parseJsonSafe(val) {
    if (!val) return null;
    if (typeof val === 'object') return val;
    try { return JSON.parse(val); } catch (_) { return null; }
}

async function ensureNormalizedTables() {
    // 1. contract_units (1 Contract -> Many Units)
    await db.query(`
        CREATE TABLE IF NOT EXISTS contract_units (
            id INT AUTO_INCREMENT PRIMARY KEY,
            contractId INT NOT NULL,
            unitId INT NOT NULL,
            unitSize DECIMAL(12,2) DEFAULT 0,
            monthlyRent DECIMAL(15,2) DEFAULT 0,
            createdAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            UNIQUE KEY uk_contract_unit (contractId, unitId),
            INDEX idx_cu_contract (contractId),
            INDEX idx_cu_unit (unitId)
        )
    `);

    // 2. invoice_units (1 Invoice -> Many Units itemized separately)
    await db.query(`
        CREATE TABLE IF NOT EXISTS invoice_units (
            id INT AUTO_INCREMENT PRIMARY KEY,
            invoiceId INT NOT NULL,
            contractId INT NOT NULL,
            unitId INT NOT NULL,
            unitName VARCHAR(100) DEFAULT NULL,
            unitSize DECIMAL(12,2) DEFAULT 0,
            months INT DEFAULT 1,
            unitPrice DECIMAL(15,2) DEFAULT 0,
            subtotal DECIMAL(15,2) DEFAULT 0,
            vat DECIMAL(15,2) DEFAULT 0,
            whd DECIMAL(15,2) DEFAULT 0,
            total DECIMAL(15,2) DEFAULT 0,
            createdAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            UNIQUE KEY uk_invoice_unit (invoiceId, unitId),
            INDEX idx_iu_invoice (invoiceId),
            INDEX idx_iu_contract (contractId),
            INDEX idx_iu_unit (unitId)
        )
    `);

    // 3. contract_agreements (1-to-1 Normalized Table for Lease Agreement Details)
    await db.query(`
        CREATE TABLE IF NOT EXISTS contract_agreements (
            id INT AUTO_INCREMENT PRIMARY KEY,
            contractId INT NOT NULL UNIQUE,
            contractDate VARCHAR(30) DEFAULT NULL,
            signingDateDisplay VARCHAR(50) DEFAULT NULL,
            lessorCompany VARCHAR(255) DEFAULT NULL,
            lessorGM VARCHAR(255) DEFAULT NULL,
            lessorGMNationality VARCHAR(100) DEFAULT NULL,
            lessorAddress VARCHAR(255) DEFAULT NULL,
            lessorTel VARCHAR(100) DEFAULT NULL,
            lessorRep VARCHAR(255) DEFAULT NULL,
            lessorRepNationality VARCHAR(100) DEFAULT NULL,
            lessorPoaNo VARCHAR(150) DEFAULT NULL,
            lessorPoaDate VARCHAR(100) DEFAULT NULL,
            lessorRepAddress VARCHAR(255) DEFAULT NULL,
            lessorRepTel VARCHAR(100) DEFAULT NULL,
            lesseeName VARCHAR(255) DEFAULT NULL,
            lesseeGM VARCHAR(255) DEFAULT NULL,
            lesseeNationality VARCHAR(100) DEFAULT NULL,
            lesseeAddress VARCHAR(255) DEFAULT NULL,
            lesseeTel VARCHAR(100) DEFAULT NULL,
            lesseeMobile VARCHAR(100) DEFAULT NULL,
            lesseeEmail VARCHAR(150) DEFAULT NULL,
            lesseeWorkingPlace VARCHAR(255) DEFAULT NULL,
            lesseeNatureOfWork VARCHAR(255) DEFAULT NULL,
            propertyCity VARCHAR(150) DEFAULT NULL,
            formerWoredaKebele VARCHAR(150) DEFAULT NULL,
            currentSubCityWoreda VARCHAR(150) DEFAULT NULL,
            upiNumber VARCHAR(100) DEFAULT NULL,
            plotArea VARCHAR(100) DEFAULT NULL,
            titleDeedDate VARCHAR(100) DEFAULT NULL,
            buildingHouseNo VARCHAR(100) DEFAULT NULL,
            floorNumber VARCHAR(100) DEFAULT NULL,
            roomNumbers VARCHAR(500) DEFAULT NULL,
            purposeOfUse VARCHAR(255) DEFAULT NULL,
            vatPercent DECIMAL(5,2) DEFAULT 15.00,
            advanceMonths INT DEFAULT 6,
            paymentGraceDays INT DEFAULT 5,
            durationText VARCHAR(100) DEFAULT 'One year',
            noticePeriodMonths INT DEFAULT 3,
            witness1 VARCHAR(255) DEFAULT NULL,
            witness2 VARCHAR(255) DEFAULT NULL,
            renewalNote TEXT DEFAULT NULL,
            amContractDateText VARCHAR(100) DEFAULT NULL,
            amLessorCompany VARCHAR(255) DEFAULT NULL,
            amLessorGM VARCHAR(255) DEFAULT NULL,
            amLessorGMNationality VARCHAR(100) DEFAULT NULL,
            amLessorAddress VARCHAR(255) DEFAULT NULL,
            amLessorTel VARCHAR(100) DEFAULT NULL,
            amLessorRep VARCHAR(255) DEFAULT NULL,
            amLessorRepNationality VARCHAR(100) DEFAULT NULL,
            amLessorPoaNo VARCHAR(150) DEFAULT NULL,
            amLessorPoaDate VARCHAR(100) DEFAULT NULL,
            amLessorRepAddress VARCHAR(255) DEFAULT NULL,
            amLessorRepTel VARCHAR(100) DEFAULT NULL,
            amLesseeNameAndTitle VARCHAR(255) DEFAULT NULL,
            amLesseeAddress VARCHAR(255) DEFAULT NULL,
            amLesseeTel VARCHAR(100) DEFAULT NULL,
            amLesseeRepName VARCHAR(255) DEFAULT NULL,
            amLesseeRepNationality VARCHAR(100) DEFAULT NULL,
            amLesseeRepPoaNo VARCHAR(150) DEFAULT NULL,
            amLesseeRepPoaDate VARCHAR(100) DEFAULT NULL,
            amLesseeRepAddress VARCHAR(255) DEFAULT NULL,
            amLesseeRepTel VARCHAR(100) DEFAULT NULL,
            amFormerAddress VARCHAR(255) DEFAULT NULL,
            amCurrentAddress VARCHAR(255) DEFAULT NULL,
            amTitleDeedDate VARCHAR(100) DEFAULT NULL,
            amBuildingFloors VARCHAR(150) DEFAULT NULL,
            amFloorNumber VARCHAR(100) DEFAULT NULL,
            amPurposeOfUse VARCHAR(255) DEFAULT NULL,
            amDurationText VARCHAR(100) DEFAULT NULL,
            amStartDateEth VARCHAR(100) DEFAULT NULL,
            amEndDateEth VARCHAR(100) DEFAULT NULL,
            amWitness1 VARCHAR(255) DEFAULT NULL,
            amWitness2 VARCHAR(255) DEFAULT NULL,
            updatedAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            INDEX idx_ca_contract (contractId)
        )
    `);

    // 4. contract_terminations (1-to-1 Normalized Table for Contract Termination & Evacuation Clearance)
    await db.query(`
        CREATE TABLE IF NOT EXISTS contract_terminations (
            id INT AUTO_INCREMENT PRIMARY KEY,
            contractId INT NOT NULL UNIQUE,
            terminationType VARCHAR(150) DEFAULT NULL,
            vacateDate VARCHAR(30) DEFAULT NULL,
            utilityDeposit DECIMAL(15,2) DEFAULT 0,
            damageCost DECIMAL(15,2) DEFAULT 0,
            netRefund DECIMAL(15,2) DEFAULT 0,
            reason TEXT DEFAULT NULL,
            chkInspection TINYINT(1) DEFAULT 1,
            chkSigns TINYINT(1) DEFAULT 1,
            chkBills TINYINT(1) DEFAULT 1,
            chkEstimate TINYINT(1) DEFAULT 1,
            chkKeys TINYINT(1) DEFAULT 1,
            terminatedAt VARCHAR(40) DEFAULT NULL,
            createdAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            INDEX idx_ct_contract (contractId)
        )
    `);

    // Backfill existing contracts into contract_units, contract_agreements, contract_terminations
    const [existingContracts] = await db.query(`SELECT * FROM contracts`);
    for (const c of existingContracts) {
        const [[cuCount]] = await db.query(`SELECT COUNT(*) as count FROM contract_units WHERE contractId = ?`, [c.id]);
        if ((cuCount?.count || 0) === 0) {
            let uIds = parseJsonSafe(c.unitIds);
            if (!Array.isArray(uIds) || uIds.length === 0) uIds = [c.unitId];
            await saveContractUnits(c.id, uIds, c.unitPrice);
        }

        if (c.agreementDetails) {
            const [[caCount]] = await db.query(`SELECT COUNT(*) as count FROM contract_agreements WHERE contractId = ?`, [c.id]);
            if ((caCount?.count || 0) === 0) {
                const parsedAg = parseJsonSafe(c.agreementDetails);
                if (parsedAg) await saveContractAgreement(c.id, parsedAg);
            }
        }

        if (c.terminationDetails) {
            const [[ctCount]] = await db.query(`SELECT COUNT(*) as count FROM contract_terminations WHERE contractId = ?`, [c.id]);
            if ((ctCount?.count || 0) === 0) {
                const parsedTerm = parseJsonSafe(c.terminationDetails);
                if (parsedTerm) await saveContractTermination(c.id, parsedTerm);
            }
        }
    }

    // Backfill existing invoices into invoice_units
    const [existingInvoices] = await db.query(`SELECT * FROM invoices`);
    for (const inv of existingInvoices) {
        const [[iuCount]] = await db.query(`SELECT COUNT(*) as count FROM invoice_units WHERE invoiceId = ?`, [inv.id]);
        if ((iuCount?.count || 0) === 0 && inv.contractId) {
            await saveInvoiceUnits(
                inv.id,
                inv.contractId,
                inv.months || 1,
                inv.subtotal,
                inv.vat,
                inv.whd,
                inv.total
            );
        }
    }

    // Drop redundant un-normalized columns from contracts table now that data is in normalized tables
    const redundantContractCols = ['unitIds', 'unitNames', 'agreementDetails', 'terminationDetails'];
    for (const colName of redundantContractCols) {
        try {
            const [cols] = await db.query(`SHOW COLUMNS FROM contracts LIKE ?`, [colName]);
            if (cols.length > 0) {
                await db.query(`ALTER TABLE contracts DROP COLUMN \`${colName}\``);
                console.log(`[DB] Dropped redundant column '${colName}' from contracts table`);
            }
        } catch (_) {}
    }
}

async function saveContractUnits(contractId, unitIdsArray, totalContractMonthlyRent) {
    if (!contractId) return { unitNames: '', totalSize: 0, leasedUnits: [] };
    const cleanIds = [...new Set((Array.isArray(unitIdsArray) ? unitIdsArray : [unitIdsArray]).map(Number).filter(Boolean))];
    if (cleanIds.length === 0) return { unitNames: '', totalSize: 0, leasedUnits: [] };

    const placeholders = cleanIds.map(() => '?').join(',');
    const [uRows] = await db.query(
        `SELECT id, name, size, price FROM units WHERE id IN (${placeholders})`,
        cleanIds
    );
    const orderedUnits = cleanIds
        .map(id => uRows.find(u => Number(u.id) === Number(id)))
        .filter(Boolean);

    const sumStandardPrice = orderedUnits.reduce((acc, u) => acc + (Number(u.price) || 0), 0);
    const contractRentNum = Number(totalContractMonthlyRent) || sumStandardPrice || 0;

    await db.query(`DELETE FROM contract_units WHERE contractId = ?`, [contractId]);

    const leasedUnits = [];
    for (let i = 0; i < orderedUnits.length; i++) {
        const u = orderedUnits[i];
        const stdPrice = Number(u.price) || 0;
        let allocatedMonthlyRent = 0;
        if (orderedUnits.length === 1) {
            allocatedMonthlyRent = contractRentNum;
        } else if (sumStandardPrice > 0) {
            allocatedMonthlyRent = Math.round((contractRentNum * (stdPrice / sumStandardPrice)) * 100) / 100;
        } else {
            allocatedMonthlyRent = Math.round((contractRentNum / orderedUnits.length) * 100) / 100;
        }

        await db.query(
            `INSERT INTO contract_units (contractId, unitId, unitSize, monthlyRent) VALUES (?, ?, ?, ?)`,
            [contractId, u.id, Number(u.size) || 0, allocatedMonthlyRent]
        );
        leasedUnits.push({
            unitId: u.id,
            unitName: u.name,
            unitSize: Number(u.size) || 0,
            monthlyRent: allocatedMonthlyRent
        });
    }

    const unitNames = orderedUnits.map(u => u.name).join(', ');
    const totalSize = Math.round(orderedUnits.reduce((acc, u) => acc + (Number(u.size) || 0), 0) * 100) / 100;
    return { unitNames, totalSize, leasedUnits };
}

async function saveContractAgreement(contractId, agreementDetails) {
    if (!contractId || !agreementDetails || typeof agreementDetails !== 'object') return;
    const cols = ['contractId', ...AGREEMENT_COLUMNS];
    const values = [
        contractId,
        ...AGREEMENT_COLUMNS.map(col => {
            const val = agreementDetails[col];
            if (val === undefined || val === null) return null;
            if (col === 'vatPercent') return Number(val) || 15;
            if (col === 'advanceMonths') return parseInt(val) || 6;
            if (col === 'paymentGraceDays') return parseInt(val) || 5;
            if (col === 'noticePeriodMonths') return parseInt(val) || 3;
            return String(val);
        })
    ];
    const placeholders = cols.map(() => '?').join(', ');
    const updates = AGREEMENT_COLUMNS.map(col => `${col} = VALUES(${col})`).join(', ');

    await db.query(
        `INSERT INTO contract_agreements (${cols.join(', ')}) VALUES (${placeholders})
         ON DUPLICATE KEY UPDATE ${updates}`,
        values
    );
}

async function saveContractTermination(contractId, terminationDetails) {
    if (!contractId || !terminationDetails || typeof terminationDetails !== 'object') return;
    const cols = ['contractId', ...TERMINATION_COLUMNS];
    const values = [
        contractId,
        ...TERMINATION_COLUMNS.map(col => {
            const val = terminationDetails[col];
            if (val === undefined || val === null) return null;
            if (['utilityDeposit', 'damageCost', 'netRefund'].includes(col)) return Number(val) || 0;
            if (col.startsWith('chk')) return val ? 1 : 0;
            return String(val);
        })
    ];
    const placeholders = cols.map(() => '?').join(', ');
    const updates = TERMINATION_COLUMNS.map(col => `${col} = VALUES(${col})`).join(', ');

    await db.query(
        `INSERT INTO contract_terminations (${cols.join(', ')}) VALUES (${placeholders})
         ON DUPLICATE KEY UPDATE ${updates}`,
        values
    );
}

async function saveInvoiceUnits(invoiceId, contractId, numMonths, subtotal, vat, whd, total, customUnits = null) {
    if (!invoiceId || !contractId) return;
    const monthsVal = parseInt(numMonths) || 1;
    const invSubtotal = parseFloat(subtotal) || 0;
    const invVat = parseFloat(vat) || 0;
    const invWhd = parseFloat(whd) || 0;
    const invTotal = parseFloat(total) || 0;

    let contractUnitRows = [];
    if (Array.isArray(customUnits) && customUnits.length > 0) {
        contractUnitRows = customUnits;
    } else {
        const [cuRows] = await db.query(`
            SELECT cu.unitId, cu.unitSize, cu.monthlyRent, u.name as unitName, u.size as fallbackSize, u.price as fallbackPrice
            FROM contract_units cu
            JOIN units u ON cu.unitId = u.id
            WHERE cu.contractId = ?
            ORDER BY cu.id ASC
        `, [contractId]);

        if (cuRows.length > 0) {
            contractUnitRows = cuRows.map(r => ({
                unitId: r.unitId,
                unitName: r.unitName,
                unitSize: Number(r.unitSize) || Number(r.fallbackSize) || 0,
                monthlyRent: Number(r.monthlyRent) || Number(r.fallbackPrice) || 0
            }));
        } else {
            // Fallback to primary unitId on contracts table
            const [[cRow]] = await db.query(`
                SELECT c.unitId, c.unitPrice, u.name as unitName, u.size as unitSize
                FROM contracts c
                JOIN units u ON c.unitId = u.id
                WHERE c.id = ?
            `, [contractId]);
            if (cRow) {
                contractUnitRows = [{
                    unitId: cRow.unitId,
                    unitName: cRow.unitName,
                    unitSize: Number(cRow.unitSize) || 0,
                    monthlyRent: Number(cRow.unitPrice) || 0
                }];
            }
        }
    }

    if (contractUnitRows.length === 0) return;

    await db.query(`DELETE FROM invoice_units WHERE invoiceId = ?`, [invoiceId]);

    const totalMonthlyRentSum = contractUnitRows.reduce((acc, u) => acc + (Number(u.monthlyRent) || 0), 0);

    for (const u of contractUnitRows) {
        const share = contractUnitRows.length === 1
            ? 1
            : (totalMonthlyRentSum > 0 ? (Number(u.monthlyRent) / totalMonthlyRentSum) : (1 / contractUnitRows.length));

        const uPrice = Math.round((invSubtotal / monthsVal) * share * 100) / 100;
        const uSub = Math.round(invSubtotal * share * 100) / 100;
        const uVat = Math.round(invVat * share * 100) / 100;
        const uWhd = Math.round(invWhd * share * 100) / 100;
        const uTot = Math.round(invTotal * share * 100) / 100;

        await db.query(`
            INSERT INTO invoice_units
            (invoiceId, contractId, unitId, unitName, unitSize, months, unitPrice, subtotal, vat, whd, total)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `, [
            invoiceId,
            contractId,
            u.unitId,
            u.unitName || null,
            Number(u.unitSize) || 0,
            monthsVal,
            uPrice,
            uSub,
            uVat,
            uWhd,
            uTot
        ]);
    }
}

async function attachContractsRelationalData(contractRows) {
    if (!contractRows || contractRows.length === 0) return [];
    const contractIds = contractRows.map(r => r.id);
    const placeholders = contractIds.map(() => '?').join(',');

    const [cuRows] = await db.query(`
        SELECT cu.*, u.name as unitName, u.size as actualSize, u.price as standardPrice, b.name as buildingName
        FROM contract_units cu
        JOIN units u ON cu.unitId = u.id
        JOIN buildings b ON u.buildingId = b.id
        WHERE cu.contractId IN (${placeholders})
        ORDER BY cu.id ASC
    `, contractIds);

    const [caRows] = await db.query(`
        SELECT * FROM contract_agreements WHERE contractId IN (${placeholders})
    `, contractIds);

    const [ctRows] = await db.query(`
        SELECT * FROM contract_terminations WHERE contractId IN (${placeholders})
    `, contractIds);

    const unitsByContract = new Map();
    cuRows.forEach(cu => {
        if (!unitsByContract.has(cu.contractId)) unitsByContract.set(cu.contractId, []);
        unitsByContract.get(cu.contractId).push({
            id: cu.id,
            unitId: cu.unitId,
            unitName: cu.unitName,
            buildingName: cu.buildingName,
            unitSize: Number(cu.unitSize) || Number(cu.actualSize) || 0,
            monthlyRent: Number(cu.monthlyRent) || 0
        });
    });

    const agreementByContract = new Map();
    caRows.forEach(ca => {
        const cleanObj = {};
        AGREEMENT_COLUMNS.forEach(col => {
            if (ca[col] !== null && ca[col] !== undefined) {
                cleanObj[col] = ca[col];
            }
        });
        agreementByContract.set(ca.contractId, cleanObj);
    });

    const terminationByContract = new Map();
    ctRows.forEach(ct => {
        const cleanTerm = {};
        TERMINATION_COLUMNS.forEach(col => {
            if (ct[col] !== null && ct[col] !== undefined) {
                cleanTerm[col] = col.startsWith('chk') ? Boolean(ct[col]) : ct[col];
            }
        });
        terminationByContract.set(ct.contractId, cleanTerm);
    });

    return contractRows.map(r => {
        const leasedUnits = unitsByContract.get(r.id) || [];
        const unitIds = leasedUnits.length > 0
            ? leasedUnits.map(lu => lu.unitId)
            : (r.unitId ? [Number(r.unitId)] : []);
        const combinedUnitName = leasedUnits.length > 0
            ? leasedUnits.map(lu => lu.unitName).join(', ')
            : (r.unitName || r.primaryUnitName);

        const agreementFromTable = agreementByContract.get(r.id);
        const fallbackAgreement = parseJsonSafe(r.agreementDetails);
        const terminationFromTable = terminationByContract.get(r.id);
        const fallbackTermination = parseJsonSafe(r.terminationDetails);

        return {
            ...r,
            unitName: combinedUnitName,
            unitIds,
            unitCount: unitIds.length,
            leasedUnits,
            agreementDetails: agreementFromTable || fallbackAgreement || null,
            terminationDetails: terminationFromTable || fallbackTermination || null
        };
    });
}

async function attachInvoicesRelationalData(invoiceRows) {
    if (!invoiceRows || invoiceRows.length === 0) return [];
    const invoiceIds = invoiceRows.map(r => r.id);
    const placeholders = invoiceIds.map(() => '?').join(',');

    const [iuRows] = await db.query(`
        SELECT iu.*, u.name as actualUnitName, b.name as buildingName
        FROM invoice_units iu
        LEFT JOIN units u ON iu.unitId = u.id
        LEFT JOIN buildings b ON u.buildingId = b.id
        WHERE iu.invoiceId IN (${placeholders})
        ORDER BY iu.id ASC
    `, invoiceIds);

    const unitsByInvoice = new Map();
    iuRows.forEach(iu => {
        if (!unitsByInvoice.has(iu.invoiceId)) unitsByInvoice.set(iu.invoiceId, []);
        unitsByInvoice.get(iu.invoiceId).push({
            id: iu.id,
            invoiceId: iu.invoiceId,
            contractId: iu.contractId,
            unitId: iu.unitId,
            unitName: iu.actualUnitName || iu.unitName,
            buildingName: iu.buildingName,
            unitSize: Number(iu.unitSize) || 0,
            months: Number(iu.months) || 1,
            unitPrice: Number(iu.unitPrice) || 0,
            subtotal: Number(iu.subtotal) || 0,
            vat: Number(iu.vat) || 0,
            whd: Number(iu.whd) || 0,
            total: Number(iu.total) || 0
        });
    });

    return invoiceRows.map(inv => {
        const invoiceUnits = unitsByInvoice.get(inv.id) || [];
        const combinedUnitName = invoiceUnits.length > 0
            ? invoiceUnits.map(iu => iu.unitName).join(', ')
            : inv.unitName;
        return {
            ...inv,
            unitName: combinedUnitName,
            invoiceUnits
        };
    });
}

module.exports = {
    ensureNormalizedTables,
    saveContractUnits,
    saveContractAgreement,
    saveContractTermination,
    saveInvoiceUnits,
    attachContractsRelationalData,
    attachInvoicesRelationalData
};

