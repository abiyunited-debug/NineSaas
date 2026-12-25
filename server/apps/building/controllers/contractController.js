const db = require('../config/db');
const { sendTelegramNotification } = require('../services/telegramService');
const {
    saveContractUnits,
    saveContractAgreement,
    saveContractTermination,
    attachContractsRelationalData
} = require('../helpers/contractSchemaHelper');

function parseJsonSafe(val) {
    if (!val) return null;
    if (typeof val === 'object') return val;
    try { return JSON.parse(val); } catch (_) { return null; }
}

function serializeJsonSafe(val) {
    if (!val) return null;
    if (typeof val === 'string') return val;
    try { return JSON.stringify(val); } catch (_) { return null; }
}

function extractUnitIds(primaryUnitId, unitIdsRaw) {
    const parsed = Array.isArray(unitIdsRaw) ? unitIdsRaw : parseJsonSafe(unitIdsRaw);
    const list = [];
    if (Array.isArray(parsed)) {
        parsed.forEach(id => {
            const num = Number(id);
            if (num && !list.includes(num)) list.push(num);
        });
    }
    const primaryNum = Number(primaryUnitId);
    if (primaryNum && !list.includes(primaryNum)) {
        list.unshift(primaryNum);
    }
    return list;
}

// Sync unit status helper using normalized contract_units table + primary unitId
async function syncUnitsStatus(targetUnitIds) {
    const ids = Array.isArray(targetUnitIds)
        ? targetUnitIds.map(Number).filter(Boolean)
        : [Number(targetUnitIds)].filter(Boolean);
    const uniqueIds = [...new Set(ids)];
    if (uniqueIds.length === 0) return;

    const [activeCuRows] = await db.query(`
        SELECT DISTINCT cu.unitId
        FROM contract_units cu
        JOIN contracts c ON cu.contractId = c.id
        WHERE c.status = 'Active'
    `);
    const [activePrimaryRows] = await db.query(`
        SELECT DISTINCT unitId FROM contracts WHERE status = 'Active'
    `);
    const occupiedSet = new Set();
    activeCuRows.forEach(r => occupiedSet.add(Number(r.unitId)));
    activePrimaryRows.forEach(r => occupiedSet.add(Number(r.unitId)));

    for (const uId of uniqueIds) {
        const newStatus = occupiedSet.has(uId) ? 'Occupied' : 'Available';
        await db.query("UPDATE units SET status = ? WHERE id = ? AND isArchived = 0", [newStatus, uId]);
    }
}

exports.getContracts = async (req, res) => {
    try {
        const [rows] = await db.query(`
            SELECT c.*, 
                   pc.contractNumber as parentContractNumber,
                   rc.contractNumber as renewedToContractNumber,
                   u.name as primaryUnitName,
                   u.name as unitName, 
                   u.size as unitSize,
                   u.price as unitStandardPrice,
                   b.id as buildingId,
                   b.name as buildingName,
                   b.location as buildingLocation,
                   t.companyName as tenantCompanyName,
                   t.companyNameAm as tenantCompanyNameAm,
                   t.tin as tenantTin,
                   t.contactName as tenantContactName,
                   t.contactNameAm as tenantContactNameAm,
                   t.contactPhone as tenantPhone,
                   t.secondContactName as tenantSecondContact,
                   t.secondPhone as tenantSecondPhone,
                   t.addressEn as tenantAddressEn,
                   t.addressAm as tenantAddressAm,
                   t.email as tenantEmail,
                   t.natureOfWork as tenantNatureOfWork,
                   t.repNameAm as tenantRepNameAm,
                   t.repPoaNo as tenantRepPoaNo,
                   t.repPoaDate as tenantRepPoaDate,
                   t.repAddressAm as tenantRepAddressAm,
                   DATEDIFF(c.endDate, CURDATE()) as daysRemaining,
                   GREATEST(1, ROUND((DATEDIFF(c.endDate, c.startDate) + 1) / 30.4375)) as totalMonths,
                   COALESCE((
                       SELECT SUM(COALESCE(i.months, 1))
                       FROM invoices i
                       WHERE i.contractId = c.id AND i.status != 'Cancelled'
                   ), 0) as invoicedMonths
            FROM contracts c
            JOIN units u ON c.unitId = u.id
            JOIN buildings b ON u.buildingId = b.id
            JOIN tenants t ON c.tenantId = t.id
            LEFT JOIN contracts pc ON c.parentContractId = pc.id
            LEFT JOIN contracts rc ON c.renewedToContractId = rc.id
            ORDER BY c.id DESC
        `);
        const formatted = await attachContractsRelationalData(rows);
        res.json(formatted);
    } catch (e) {
        console.error('getContracts error:', e);
        res.status(500).json({ error: e.message });
    }
};

exports.getContractById = async (req, res) => {
    try {
        const [rows] = await db.query(`
            SELECT c.*, 
                   pc.contractNumber as parentContractNumber,
                   rc.contractNumber as renewedToContractNumber,
                   u.name as primaryUnitName,
                   u.name as unitName, 
                   u.size as unitSize,
                   b.name as buildingName,
                   b.location as buildingLocation,
                   t.companyName as tenantCompanyName,
                   t.companyNameAm as tenantCompanyNameAm,
                   t.tin as tenantTin,
                   t.contactName as tenantContactName,
                   t.contactNameAm as tenantContactNameAm,
                   t.contactPhone as tenantPhone,
                   t.secondContactName as tenantSecondContact,
                   t.secondPhone as tenantSecondPhone,
                   t.addressEn as tenantAddressEn,
                   t.addressAm as tenantAddressAm,
                   t.email as tenantEmail,
                   t.natureOfWork as tenantNatureOfWork,
                   t.repNameAm as tenantRepNameAm,
                   t.repPoaNo as tenantRepPoaNo,
                   t.repPoaDate as tenantRepPoaDate,
                   t.repAddressAm as tenantRepAddressAm
            FROM contracts c
            JOIN units u ON c.unitId = u.id
            JOIN buildings b ON u.buildingId = b.id
            JOIN tenants t ON c.tenantId = t.id
            LEFT JOIN contracts pc ON c.parentContractId = pc.id
            LEFT JOIN contracts rc ON c.renewedToContractId = rc.id
            WHERE c.id = ?
        `, [req.params.id]);

        if (rows.length === 0) return res.status(404).json({ message: 'Contract not found' });
        const [contract] = await attachContractsRelationalData(rows);
        res.json(contract);
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

exports.createContract = async (req, res) => {
    try {
        const { unitId, unitIds, tenantId, startDate, endDate, status, unitPrice, agreementDetails, parentContractId, renewalCount } = req.body;
        const resolvedUnitIds = extractUnitIds(unitId, unitIds);
        const primaryUnitId = resolvedUnitIds[0];

        if (!primaryUnitId || !tenantId || !startDate || !endDate) {
            return res.status(400).json({ message: 'At least one Unit, Tenant, Start Date, and End Date are required.' });
        }

        // Generate contract code: CON-{ID}
        const [[maxRow]] = await db.query('SELECT MAX(id) as maxId FROM contracts');
        const nextId = (maxRow?.maxId || 0) + 1;
        const contractNumber = `CON-${nextId}`;

        const contractStatus = status || 'Active';
        const [result] = await db.query(
            'INSERT INTO contracts (contractNumber, unitId, tenantId, startDate, endDate, status, unitPrice, parentContractId, renewalCount) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
            [
                contractNumber,
                primaryUnitId,
                tenantId,
                startDate,
                endDate,
                contractStatus,
                unitPrice || 0,
                parentContractId || null,
                renewalCount || 0
            ]
        );

        const contractId = result.insertId;
        const { unitNames, totalSize } = await saveContractUnits(contractId, resolvedUnitIds, unitPrice);

        const finalAgreement = agreementDetails ? { ...agreementDetails } : {};
        if (!finalAgreement.roomNumbers && unitNames) finalAgreement.roomNumbers = unitNames;
        if (!finalAgreement.plotArea && totalSize) finalAgreement.plotArea = String(totalSize);

        await saveContractAgreement(contractId, finalAgreement);
        await syncUnitsStatus(resolvedUnitIds);

        res.status(201).json({ id: contractId, contractNumber, message: 'Lease contract created successfully' });
    } catch (e) {
        console.error('createContract error:', e);
        res.status(500).json({ error: e.message });
    }
};

exports.updateContract = async (req, res) => {
    try {
        const { unitId, unitIds, tenantId, startDate, endDate, status, unitPrice, agreementDetails, terminationDetails } = req.body;
        const contractId = req.params.id;

        const [[existing]] = await db.query('SELECT unitId FROM contracts WHERE id = ?', [contractId]);
        if (!existing) return res.status(404).json({ message: 'Contract not found' });

        const [oldCuRows] = await db.query('SELECT unitId FROM contract_units WHERE contractId = ?', [contractId]);
        const oldUnitIds = oldCuRows.length > 0
            ? oldCuRows.map(r => Number(r.unitId))
            : [Number(existing.unitId)];

        const newUnitIds = extractUnitIds(unitId || existing.unitId, unitIds !== undefined ? unitIds : oldUnitIds);
        const primaryUnitId = newUnitIds[0] || existing.unitId;

        await saveContractUnits(contractId, newUnitIds, unitPrice);

        if (agreementDetails && typeof agreementDetails === 'object') {
            await saveContractAgreement(contractId, agreementDetails);
        }
        if (terminationDetails && typeof terminationDetails === 'object') {
            await saveContractTermination(contractId, terminationDetails);
        }

        await db.query(
            'UPDATE contracts SET unitId = ?, tenantId = ?, startDate = ?, endDate = ?, status = ?, unitPrice = ? WHERE id = ?',
            [primaryUnitId, tenantId, startDate, endDate, status, unitPrice, contractId]
        );

        // Sync both old units and new units status
        await syncUnitsStatus([...oldUnitIds, ...newUnitIds]);

        res.json({ message: 'Contract updated successfully' });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

exports.renewContract = async (req, res) => {
    try {
        const oldContractId = req.params.id;
        const { startDate, endDate, unitPrice, renewalNote, agreementDetails } = req.body;

        const [oldRows] = await db.query('SELECT * FROM contracts WHERE id = ?', [oldContractId]);
        if (oldRows.length === 0) return res.status(404).json({ message: 'Original contract not found' });
        const [oldContract] = await attachContractsRelationalData(oldRows);

        if (!startDate || !endDate) {
            return res.status(400).json({ message: 'New Start Date and End Date are required for renewal.' });
        }

        const contractUnitIds = oldContract.unitIds && oldContract.unitIds.length > 0
            ? oldContract.unitIds
            : [Number(oldContract.unitId)];

        const oldAgreement = oldContract.agreementDetails || {};
        const mergedAgreement = {
            ...oldAgreement,
            ...(agreementDetails || {}),
            contractDate: new Date().toISOString().slice(0, 10),
            signingDateDisplay: new Date().toLocaleDateString('en-GB'),
            renewalNote: renewalNote || 'Renewed upon due date with written consent of Lessor (Art. 13.3)'
        };

        const [[maxRow]] = await db.query('SELECT MAX(id) as maxId FROM contracts');
        const nextId = (maxRow?.maxId || 0) + 1;
        const nextRenewalCount = (Number(oldContract.renewalCount) || 0) + 1;
        const newContractNumber = `CON-${nextId}-R${nextRenewalCount}`;
        const nextRent = unitPrice !== undefined ? unitPrice : oldContract.unitPrice;

        const [insertRes] = await db.query(
            `INSERT INTO contracts 
             (contractNumber, unitId, tenantId, startDate, endDate, status, unitPrice, parentContractId, renewalCount)
             VALUES (?, ?, ?, ?, ?, 'Active', ?, ?, ?)`,
            [
                newContractNumber,
                oldContract.unitId,
                oldContract.tenantId,
                startDate,
                endDate,
                nextRent,
                oldContract.id,
                nextRenewalCount
            ]
        );

        const newContractId = insertRes.insertId;
        await saveContractUnits(newContractId, contractUnitIds, nextRent);
        await saveContractAgreement(newContractId, mergedAgreement);

        // Mark previous contract as Renewed and link to new contract
        await db.query(
            `UPDATE contracts SET status = 'Renewed', renewedToContractId = ? WHERE id = ?`,
            [newContractId, oldContract.id]
        );

        await syncUnitsStatus(contractUnitIds);

        res.status(201).json({
            id: newContractId,
            contractNumber: newContractNumber,
            parentContractId: oldContract.id,
            message: `Contract ${oldContract.contractNumber} marked as Renewed and new contract ${newContractNumber} created!`
        });
    } catch (e) {
        console.error('renewContract error:', e);
        res.status(500).json({ error: e.message });
    }
};

exports.terminateContract = async (req, res) => {
    try {
        const contractId = req.params.id;
        const terminationDetails = req.body;

        const [[existing]] = await db.query('SELECT * FROM contracts WHERE id = ?', [contractId]);
        if (!existing) return res.status(404).json({ message: 'Contract not found' });

        await saveContractTermination(contractId, terminationDetails);
        await db.query(
            `UPDATE contracts SET status = 'Terminated' WHERE id = ?`,
            [contractId]
        );

        const [cuRows] = await db.query('SELECT unitId FROM contract_units WHERE contractId = ?', [contractId]);
        const contractUnitIds = cuRows.length > 0
            ? cuRows.map(r => Number(r.unitId))
            : [Number(existing.unitId)];
        await syncUnitsStatus(contractUnitIds);

        res.json({
            message: `Contract ${existing.contractNumber} terminated and ${contractUnitIds.length} unit(s) status updated.`
        });
    } catch (e) {
        console.error('terminateContract error:', e);
        res.status(500).json({ error: e.message });
    }
};

exports.deleteContract = async (req, res) => {
    try {
        const [[existing]] = await db.query('SELECT unitId FROM contracts WHERE id = ?', [req.params.id]);
        if (!existing) return res.status(404).json({ message: 'Contract not found' });

        const [[invoiceCount]] = await db.query('SELECT COUNT(*) as count FROM invoices WHERE contractId = ?', [req.params.id]);
        if (invoiceCount.count > 0) {
            return res.status(400).json({ message: 'Cannot delete contract with associated invoices. Terminate the contract instead.' });
        }

        const [cuRows] = await db.query('SELECT unitId FROM contract_units WHERE contractId = ?', [req.params.id]);
        const contractUnitIds = cuRows.length > 0
            ? cuRows.map(r => Number(r.unitId))
            : [Number(existing.unitId)];

        await db.query('DELETE FROM contract_units WHERE contractId = ?', [req.params.id]);
        await db.query('DELETE FROM contract_agreements WHERE contractId = ?', [req.params.id]);
        await db.query('DELETE FROM contract_terminations WHERE contractId = ?', [req.params.id]);
        await db.query('DELETE FROM contracts WHERE id = ?', [req.params.id]);
        await syncUnitsStatus(contractUnitIds);

        res.json({ message: 'Contract deleted successfully' });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

// Check and send Telegram notification for contracts expiring in <= 30 days
exports.notifyExpiringContractsTelegram = async (req, res) => {
    try {
        const { id } = req.params; // optional specific contract ID
        let query = `
            SELECT c.*, 
                   u.name as unitName, 
                   b.name as buildingName,
                   t.companyName as tenantCompanyName,
                   t.contactName as tenantContactName,
                   t.contactPhone as tenantPhone,
                   DATEDIFF(c.endDate, CURDATE()) as daysRemaining
            FROM contracts c
            JOIN units u ON c.unitId = u.id
            JOIN buildings b ON u.buildingId = b.id
            JOIN tenants t ON c.tenantId = t.id
            WHERE c.status = 'Active' AND DATEDIFF(c.endDate, CURDATE()) <= 15 AND DATEDIFF(c.endDate, CURDATE()) >= 0
        `;
        const params = [];

        if (id) {
            query += ` AND c.id = ?`;
            params.push(id);
        }

        query += ` ORDER BY daysRemaining ASC`;

        const [rows] = await db.query(query, params);

        if (rows.length === 0) {
            return res.json({ 
                success: true, 
                count: 0, 
                message: id ? 'Contract is not currently expiring within 15 days.' : 'No active lease contracts are expiring within the next 15 days.' 
            });
        }

        let msg = `⚠️ *Lease Contract Expiry Alert* ⚠️\n`;
        msg += `The following *${rows.length} lease agreement(s)* will expire in *15 days or less*:\n\n`;

        rows.forEach((c, idx) => {
            const urgency = c.daysRemaining <= 7 ? '🚨 CRITICAL' : '⚠️ URGENT';
            msg += `${idx + 1}. *${c.contractNumber}* (${urgency})\n`;
            msg += `   • *Tenant:* ${c.tenantCompanyName || c.tenantContactName}\n`;
            msg += `   • *Space:* ${c.unitName} (${c.buildingName})\n`;
            msg += `   • *End Date:* ${new Date(c.endDate).toISOString().slice(0, 10)} (*${c.daysRemaining} days remaining*)\n`;
            msg += `   • *Monthly Rent:* ETB ${Number(c.unitPrice).toLocaleString()}\n`;
            if (c.tenantPhone) msg += `   • *Tenant Phone:* ${c.tenantPhone}\n`;
            msg += `\n`;
        });

        msg += `Please initiate lease renewal or vacation notice procedures.`;

        const result = await sendTelegramNotification(msg);
        if (result.success) {
            return res.json({ 
                success: true, 
                count: rows.length, 
                message: `Telegram alert successfully sent for ${rows.length} expiring lease agreement(s).` 
            });
        } else {
            return res.status(400).json({ 
                success: false, 
                count: rows.length, 
                message: result.message || 'Failed to send Telegram message. Please check Telegram Bot settings.' 
            });
        }
    } catch (e) {
        console.error('notifyExpiringContractsTelegram error:', e);
        res.status(500).json({ error: e.message });
    }
};
