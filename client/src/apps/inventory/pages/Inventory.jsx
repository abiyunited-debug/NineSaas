import React, { useState, useEffect, useLayoutEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import axios from 'axios';
import * as XLSX from 'xlsx';
import { Plus, Edit2, Trash2, CheckCircle, AlertTriangle, Package, Printer, FileDown, Tag, Upload, Camera, Search, ChevronDown, ChevronUp, TrendingUp, History, Move, Settings2, Box, AlertCircle, Clock, X } from 'lucide-react';
import { QRCodeCanvas } from 'qrcode.react';
import QRScannerModal from '../components/QRScannerModal';
import { useLanguage } from '../../../context/LanguageContext';
import { hasPermission, hasTabPermission, getFirstAllowedTab } from '../../../utils/authUtils';

import API_URL from '../config';
import ResponsiveTabs from '../components/ResponsiveTabs';

const API_BASE = `${API_URL}/inventory`;

const SearchableSelect = ({ options, value, onChange, placeholder, isDisabled, className }) => {
    const [searchTerm, setSearchTerm] = useState('');
    const [isOpen, setIsOpen] = useState(false);
    const [coords, setCoords] = useState({ top: 0, left: 0, width: 0 });
    const wrapperRef = useRef(null);

    useEffect(() => {
        function handleClickOutside(event) {
            if (wrapperRef.current && !wrapperRef.current.contains(event.target) && !event.target.closest('.searchable-select-dropdown')) {
                setIsOpen(false);
            }
        }
        document.addEventListener("mousedown", handleClickOutside);
        return () => document.removeEventListener("mousedown", handleClickOutside);
    }, [wrapperRef]);

    const handleToggle = () => {
        if (!isDisabled) {
            if (!isOpen && wrapperRef.current) {
                const rect = wrapperRef.current.getBoundingClientRect();
                setCoords({
                    top: rect.bottom + window.scrollY,
                    left: rect.left + window.scrollX,
                    width: rect.width
                });
            }
            setIsOpen(!isOpen);
        }
    };

    const filteredOptions = (options || []).filter(opt =>
        ((opt.label || '') + ' ' + (opt.searchText || '')).toLowerCase().includes(searchTerm.toLowerCase())
    );

    const selectedOption = (options || []).find(opt => opt.value === value);

    const dropdown = isOpen && createPortal(
        <div
            className="searchable-select-dropdown shadow-lg animate-slide-up"
            style={{
                position: 'absolute',
                top: coords.top + 8,
                left: coords.left,
                width: Math.max(coords.width, 240),
                zIndex: 99999,
                background: 'rgba(255, 255, 255, 0.98)',
                backdropFilter: 'blur(20px)',
                border: '1px solid rgba(0,0,0,0.08)',
                borderRadius: '16px',
                overflow: 'hidden',
                boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 10px 10px -5px rgba(0, 0, 0, 0.04)',
            }}
            onClick={e => e.stopPropagation()}
        >
            <div style={{ padding: '12px', borderBottom: '1px solid #f1f5f9', background: '#f8fafc' }}>
                <div style={{ position: 'relative' }}>
                    <Search size={14} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
                    <input
                        type="text"
                        style={{
                            width: '100%',
                            padding: '8px 12px 8px 32px',
                            border: '1px solid #e2e8f0',
                            borderRadius: '10px',
                            outline: 'none',
                            fontSize: '13px',
                            color: '#334155',
                            transition: 'border-color 0.2s'
                        }}
                        className="search-input-field"
                        placeholder="Filter list..."
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        autoFocus
                    />
                </div>
            </div>
            <div className="searchable-select-options custom-scrollbar" style={{ maxHeight: '250px', overflowY: 'auto', padding: '6px' }}>
                {filteredOptions.length > 0 ? (
                    filteredOptions.map(opt => (
                        <div
                            key={opt.value}
                            style={{
                                padding: '10px 14px',
                                cursor: 'pointer',
                                fontSize: '13px',
                                borderRadius: '10px',
                                transition: 'all 0.2s',
                                marginBottom: '2px',
                                background: opt.value === value ? 'var(--odoo-primary-lt)' : 'transparent',
                                color: opt.value === value ? 'var(--odoo-primary)' : '#475569',
                                fontWeight: opt.value === value ? '700' : '500'
                            }}
                            className="select-item-opt"
                            onClick={() => {
                                onChange(opt.value);
                                setIsOpen(false);
                                setSearchTerm('');
                            }}
                        >
                            {opt.label}
                        </div>
                    ))
                ) : (
                    <div style={{ padding: '20px', textAlign: 'center', color: '#94a3b8', fontSize: '13px' }}>
                        <Box size={20} style={{ margin: '0 auto 8px', opacity: 0.5 }} />
                        <div>No matches found</div>
                    </div>
                )}
            </div>
        </div>,
        document.body
    );

    return (
        <div ref={wrapperRef} className={`searchable-select-container ${className || ''}`} style={{ position: 'relative', width: '100%' }}>
            <div
                className={`modern-input ${isDisabled ? 'disabled' : ''}`}
                onClick={handleToggle}
                style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    cursor: isDisabled ? 'not-allowed' : 'pointer',
                    minHeight: '44px',
                    opacity: isDisabled ? 0.6 : 1,
                    background: isOpen ? '#fff' : '',
                    borderColor: isOpen ? 'var(--odoo-primary)' : ''
                }}
            >
                <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', fontSize: '13.5px' }}>
                    {selectedOption ? selectedOption.label : placeholder}
                </span>
                <span style={{ color: '#94a3b8', display: 'flex', alignItems: 'center' }}>
                    {isOpen ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
                </span>
            </div>
            {dropdown}
        </div>
    );
};

const Inventory = ({ user: propUser }) => {
    const user = propUser || JSON.parse(localStorage.getItem('user') || '{}');
    const canAdd = hasPermission(user, 'inventory', 'add');
    const canEdit = hasPermission(user, 'inventory', 'edit');
    const canDelete = hasPermission(user, 'inventory', 'delete');
    const handleExportCSV = (dtInstance, filename) => {
        if (!dtInstance) return;
        const headers = [];
        const actionIndexes = [];
        dtInstance.columns().header().each((th, idx) => {
            if (th.innerText.toLowerCase() === 'actions' || th.innerText === '') actionIndexes.push(idx);
            else headers.push(`"${th.innerText.replace(/"/g, '""')}"`);
        });
        const rows = dtInstance.rows({ search: 'applied' }).nodes();
        let csvContent = headers.join(',') + '\n';
        Array.from(rows).forEach(row => {
            const cells = [];
            Array.from(row.querySelectorAll('td')).forEach((td, idx) => {
                if (!actionIndexes.includes(idx)) {
                    let text = td.innerText.replace(/"/g, '""').replace(/\n/g, ' ').trim();
                    // Strip currency label so price exports as a plain number
                    text = text.replace(/\s*ETB\s*/gi, '').trim();
                    // Strip tax rate suffix so tax exports as name only e.g. "VAT" not "VAT (15%)"
                    text = text.replace(/\s*\(\d+(\.\d+)?%\)\s*$/g, '').trim();
                    cells.push(`"${text}"`);
                }
            });
            csvContent += cells.join(',') + '\n';
        });
        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
        const link = document.createElement("a");
        link.href = URL.createObjectURL(blob);
        link.download = `${filename}_Export.csv`;
        link.click();
    };
    const { t } = useLanguage();
    const ALL_INVENTORY_TABS = ['Items', 'Quantities', 'Adjustments', 'BeginBalances', 'Units', 'Sizes', 'Codes', 'Categories', 'Item Types', 'Models', 'Taxes'];
    const allowedInventoryTabs = ALL_INVENTORY_TABS.filter(tab => hasTabPermission(user, 'inventory', tab));
    const [activeTab, setActiveTab] = useState(() => getFirstAllowedTab(user, 'inventory', ALL_INVENTORY_TABS, 'Items'));

    useEffect(() => {
        if (allowedInventoryTabs.length > 0 && !hasTabPermission(user, 'inventory', activeTab)) {
            setActiveTab(allowedInventoryTabs[0]);
        }
    }, [user, activeTab]);

    const [data, setData] = useState(null);
    const [isSaving, setIsSaving] = useState(false);
    const savingRef = useRef(false);
    const [quickAddModal, setQuickAddModal] = useState(null); // { type: 'category'|'model'|'code'|'size', label, endpoint, fieldKey }
    const [quickAddName, setQuickAddName] = useState('');
    const [isQuickAdding, setIsQuickAdding] = useState(false);
    const quickAddRef = useRef(false);
    const tableRef = useRef(null);
    const dtInstanceRef = useRef(null); // stores the live DataTable instance
    const fileInputRef = useRef(null);

    const handleFileUpload = (e) => {
        const file = e.target.files[0];
        if (!file) return;

        const isExcel = file.name.endsWith('.xlsx') || file.name.endsWith('.xls');
        const reader = new FileReader();

        reader.onload = async (event) => {
            try {
                let parsedRows = [];
                let headers = [];

                if (isExcel) {
                    const data = new Uint8Array(event.target.result);
                    const workbook = XLSX.read(data, { type: 'array' });
                    const sheet = workbook.Sheets[workbook.SheetNames[0]];
                    parsedRows = XLSX.utils.sheet_to_json(sheet, { defval: '' });
                    if (parsedRows.length > 0) {
                        headers = Object.keys(parsedRows[0]);
                    }
                } else {
                    let cleanText = (event.target.result || '').replace(/^\uFEFF/, '');

                    // Auto-detect delimiter: comma or semicolon (frequent in Windows Excel exports)
                    const firstLine = cleanText.split(/\r\n|\n|\r/)[0] || '';
                    const commaCount = (firstLine.match(/,/g) || []).length;
                    const semiCount = (firstLine.match(/;/g) || []).length;
                    const delimiter = (semiCount > commaCount) ? ';' : ',';

                    let row = [];
                    let inQuotes = false;
                    let currentValue = '';

                    for (let i = 0; i < cleanText.length; i++) {
                        let char = cleanText[i];
                        if (inQuotes) {
                            if (char === '"') {
                                if (i + 1 < cleanText.length && cleanText[i + 1] === '"') {
                                    currentValue += '"';
                                    i++;
                                } else {
                                    inQuotes = false;
                                }
                            } else {
                                currentValue += char;
                            }
                        } else {
                            if (char === '"') {
                                inQuotes = true;
                            } else if (char === delimiter) {
                                row.push(currentValue.trim());
                                currentValue = '';
                            } else if (char === '\n' || char === '\r') {
                                row.push(currentValue.trim());
                                if (headers.length === 0) {
                                    headers = row.map(h => h.replace(/^\uFEFF/, '').replace(/^"|"$/g, '').trim());
                                } else if (row.join('') !== '') {
                                    let obj = {};
                                    headers.forEach((h, idx) => {
                                        obj[h] = row[idx];
                                        if (h) obj[h.toLowerCase()] = row[idx];
                                    });
                                    parsedRows.push(obj);
                                }
                                row = [];
                                currentValue = '';
                                if (char === '\r' && i + 1 < cleanText.length && cleanText[i + 1] === '\n') {
                                    i++;
                                }
                            } else {
                                currentValue += char;
                            }
                        }
                    }
                    if (currentValue !== '' || row.length > 0) {
                        row.push(currentValue.trim());
                        if (headers.length === 0) {
                            headers = row.map(h => h.replace(/^\uFEFF/, '').replace(/^"|"$/g, '').trim());
                        } else if (row.join('') !== '') {
                            let obj = {};
                            headers.forEach((h, idx) => {
                                obj[h] = row[idx];
                                if (h) obj[h.toLowerCase()] = row[idx];
                            });
                            parsedRows.push(obj);
                        }
                    }
                }

                if (parsedRows.length === 0) throw new Error("File is empty or missing data rows");

                // --- PRICE-ONLY / BULK PRICE UPDATE DETECTION (ITEMS TAB) ---
                if (activeTab === 'Items') {
                    const firstRow = parsedRows[0] || {};
                    const hasPrice = (firstRow['PRICE'] ?? firstRow['Price'] ?? firstRow['price'] ?? firstRow['New Price'] ?? firstRow['new price'] ?? firstRow['SELLING PRICE'] ?? firstRow['selling price'] ?? firstRow['Unit Price'] ?? firstRow['unit price']) !== undefined;
                    const hasCategory = (firstRow['CATEGORY'] ?? firstRow['Category'] ?? firstRow['category']) !== undefined;
                    const hasUnit = (firstRow['UNIT'] ?? firstRow['Unit'] ?? firstRow['unit']) !== undefined;
                    const hasModel = (firstRow['MODEL'] ?? firstRow['Model'] ?? firstRow['model']) !== undefined;
                    const hasTax = (firstRow['TAX'] ?? firstRow['Tax'] ?? firstRow['tax']) !== undefined;
                    const hasId = (firstRow['ID'] ?? firstRow['id'] ?? firstRow['Id'] ?? firstRow['Item ID'] ?? firstRow['item id']) !== undefined;

                    // It's a price-only update if:
                    // 1) It has a Price column but lacks creation-required fields (Category, Unit, Model, Tax), OR
                    // 2) It has an ID column and rows match existing items in the catalog
                    const hasExistingId = hasId && parsedRows.some(r => {
                        const rawId = r['ID'] ?? r['id'] ?? r['Id'] ?? r['Item ID'];
                        if (!rawId) return false;
                        const idStr = String(rawId).trim().toLowerCase();
                        return itemsList.some(i => String(i.id).toLowerCase() === idStr || String(i.id).toLowerCase() === ('itm-' + idStr));
                    });

                    const isPriceOnlyMode = hasPrice && (!hasCategory || !hasUnit || !hasModel || !hasTax || hasExistingId);

                    if (isPriceOnlyMode) {
                        const pricePayload = [];
                        for (let rowIdx = 0; rowIdx < parsedRows.length; rowIdx++) {
                            const r = parsedRows[rowIdx];
                            const rowNum = rowIdx + 2;

                            const rawId = r['ID'] ?? r['id'] ?? r['Id'] ?? r['Item ID'] ?? r['item id'];
                            const rawCode = r['CODE'] ?? r['code'] ?? r['Code'] ?? r['Item Code'] ?? r['item code'];
                            const rawDesc = r['DESCRIPTION'] ?? r['description'] ?? r['Description'] ?? r['Desc'] ?? r['desc'] ?? r['Item'] ?? r['item'] ?? r['NAME'] ?? r['name'];
                            const rawPrice = r['PRICE'] ?? r['Price'] ?? r['price'] ?? r['New Price'] ?? r['new price'] ?? r['SELLING PRICE'] ?? r['selling price'] ?? r['Unit Price'] ?? r['unit price'];

                            if (!rawId && !rawCode && !rawDesc) {
                                throw new Error(`Row ${rowNum}: Missing item identifier. Provide an 'ID', 'Code', or 'Description'.`);
                            }
                            if (rawPrice === undefined || rawPrice === null || String(rawPrice).trim() === '') {
                                throw new Error(`Row ${rowNum}: 'Price' is empty or missing.`);
                            }

                            const cleanPrice = parseFloat(String(rawPrice).replace(/[^\d.-]/g, ''));
                            if (isNaN(cleanPrice) || cleanPrice < 0) {
                                throw new Error(`Row ${rowNum}: Invalid price '${rawPrice}'. Must be a valid positive number.`);
                            }

                            pricePayload.push({
                                id: rawId ? String(rawId).trim() : null,
                                code: rawCode ? String(rawCode).trim() : null,
                                description: rawDesc ? String(rawDesc).trim() : null,
                                price: cleanPrice
                            });
                        }

                        const res = await axios.post(`${API_BASE}/items/prices/bulk`, pricePayload);
                        showNotification(res.data.message || `Successfully updated prices for ${res.data.updatedCount} items!`);
                        fetchData('Items');
                        loadDependencies();
                        return;
                    }
                }

                // --- TRANSFORMATION & BUSINESS RULES (NEW ITEM CREATION / OTHER TABS) ---
                const payload = [];
                for (let rowIdx = 0; rowIdx < parsedRows.length; rowIdx++) {
                    const r = parsedRows[rowIdx];
                    const rowNum = rowIdx + 2; // +2: 1 for header row, 1 for 1-based
                    let newRow = {};
                    if (['Categories', 'Models', 'Sizes', 'Codes', 'Item Types'].includes(activeTab)) {
                        if (!r['NAME'] || r['NAME'].trim() === '') throw new Error(`Row ${rowNum}: 'NAME' column is empty.`);
                        const nameToImport = r['NAME'].trim();
                        const nameLower = nameToImport.toLowerCase();

                        let existingList = [];
                        if (activeTab === 'Categories') existingList = categoriesList;
                        else if (activeTab === 'Models') existingList = modelsList;
                        else if (activeTab === 'Sizes') existingList = sizesList;
                        else if (activeTab === 'Codes') existingList = codesList;
                        else if (activeTab === 'Item Types') existingList = itemTypesList;

                        if (existingList.some(item => (item.name || '').toLowerCase() === nameLower)) {
                            throw new Error(`Row ${rowNum}: '${nameToImport}' already exists in the system.`);
                        }
                        if (payload.some(p => (p.name || '').toLowerCase() === nameLower)) {
                            throw new Error(`Row ${rowNum}: '${nameToImport}' is duplicated within the CSV file.`);
                        }

                        newRow.name = nameToImport;
                    } else if (activeTab === 'Units') {
                        newRow.name = r['NAME'];
                        newRow.unitCode = r['CODE'];
                    } else if (activeTab === 'Taxes') {
                        newRow.name = r['NAME'];
                        newRow.amount = parseFloat((r['AMOUNT (%)'] || '0').replace('%', ''));
                    } else if (activeTab === 'Items') {
                        // Expected columns: CODE | DESCRIPTION | PRICE | UNIT | SIZE | CATEGORY | MODEL | TAX | SERVICE
                        if (!r['DESCRIPTION']) throw new Error(`Row ${rowNum}: 'DESCRIPTION' column is empty or missing.`);
                        newRow.description = r['DESCRIPTION'];
                        newRow.price = parseFloat((r['PRICE'] || '0').toString().replace(/[^\d.]/g, ''));
                        newRow.isService = r['SERVICE'] && r['SERVICE'].toUpperCase() === 'YES';

                        if (!r['CODE']) throw new Error(`Row ${rowNum} ('${r['DESCRIPTION']}'): 'CODE' column is empty.`);
                        const cd = codesList.find(x => x.name === r['CODE']);
                        if (!cd) throw new Error(`Row ${rowNum} ('${r['DESCRIPTION']}'): Code '${r['CODE']}' not found in system. Check spelling or add it first.`);
                        newRow.codeId = cd.id;

                        if (!r['UNIT']) throw new Error(`Row ${rowNum} ('${r['DESCRIPTION']}'): 'UNIT' column is empty.`);
                        const u = unitsList.find(x => x.name === r['UNIT'] || x.unitId === r['UNIT']);
                        if (!u) throw new Error(`Row ${rowNum} ('${r['DESCRIPTION']}'): Unit '${r['UNIT']}' not found in system. Check spelling or add it first.`);
                        newRow.unitId = u.unitId;

                        // SIZE is optional — skip if blank
                        if (r['SIZE'] && r['SIZE'].trim() !== '') {
                            const sz = sizesList.find(x => x.name === r['SIZE']);
                            if (!sz) throw new Error(`Row ${rowNum} ('${r['DESCRIPTION']}'): Size '${r['SIZE']}' not found in system. Check spelling or add it first.`);
                            newRow.sizeId = sz.id;
                        }

                        if (!r['CATEGORY']) throw new Error(`Row ${rowNum} ('${r['DESCRIPTION']}'): 'CATEGORY' column is empty.`);
                        const c = categoriesList.find(x => x.name === r['CATEGORY']);
                        if (!c) throw new Error(`Row ${rowNum} ('${r['DESCRIPTION']}'): Category '${r['CATEGORY']}' not found in system. Check spelling or add it first.`);
                        newRow.categoryId = c.id;

                        if (!r['MODEL']) throw new Error(`Row ${rowNum} ('${r['DESCRIPTION']}'): 'MODEL' column is empty.`);
                        const m = modelsList.find(x => x.name === r['MODEL']);
                        if (!m) throw new Error(`Row ${rowNum} ('${r['DESCRIPTION']}'): Model '${r['MODEL']}' not found in system. Check spelling or add it first.`);
                        newRow.modelId = m.id;

                        if (!r['TAX']) throw new Error(`Row ${rowNum} ('${r['DESCRIPTION']}'): 'TAX' column is empty.`);
                        const taxNameOnly = r['TAX'].split(' (')[0].trim();
                        const t = taxesList.find(x => x.name === taxNameOnly);
                        if (!t) throw new Error(`Row ${rowNum} ('${r['DESCRIPTION']}'): Tax '${r['TAX']}' not found in system. Check spelling or add it first.`);
                        newRow.taxId = t.id;
                    } else if (activeTab === 'BeginBalances') {
                        // Accept multiple header name variations: Item, item, ITEM, DESCRIPTION, Description, Item Name
                        const rawItem = r['Item'] ?? r['item'] ?? r['ITEM'] ?? r['DESCRIPTION'] ?? r['Description'] ?? r['description'] ?? r['Item Name'] ?? r['item name'] ?? r['Item Description'];
                        if (rawItem === undefined || rawItem === null || String(rawItem).trim() === '') {
                            throw new Error(`Row ${rowNum}: 'Item' or 'Description' column is missing or empty. (Headers detected: ${headers.join(', ')})`);
                        }

                        const itemSearch = String(rawItem).trim().toLowerCase();
                        const iObj = itemsList.find(x =>
                            (x.description && x.description.trim().toLowerCase() === itemSearch) ||
                            (x.id && String(x.id).trim().toLowerCase() === itemSearch) ||
                            (x.codeName && String(x.codeName).trim().toLowerCase() === itemSearch)
                        );
                        if (!iObj) throw new Error(`Row ${rowNum}: Item '${rawItem}' not found in system. Please verify spelling against your Items catalog.`);
                        if (iObj.isService) throw new Error(`Business Rule Violation (Row ${rowNum}): Cannot add beginning balance for Service Item '${rawItem}'.`);

                        newRow.itemId = iObj.id;

                        // Accept multiple quantity header variations: Quantity, quantity, QUANTITY, Qty, QTY, qty
                        const rawQty = r['Quantity'] ?? r['quantity'] ?? r['QUANTITY'] ?? r['Qty'] ?? r['QTY'] ?? r['qty'] ?? '0';
                        newRow.quantity = parseFloat(String(rawQty).replace(/[^\d.-]/g, '') || '0');

                        // Accept multiple warehouse header variations: Warehouse, warehouse, WAREHOUSE, Name, NAME, Location, LOCATION
                        const rawWh = r['Warehouse'] ?? r['warehouse'] ?? r['WAREHOUSE'] ?? r['Name'] ?? r['name'] ?? r['NAME'] ?? r['Location'] ?? r['location'];
                        if (rawWh) {
                            const whSearch = String(rawWh).trim().toLowerCase();
                            const wObj = warehousesList.find(x => x.name && x.name.trim().toLowerCase() === whSearch);
                            newRow.warehouseId = wObj ? wObj.id : (warehousesList[0]?.id || 1);
                        } else {
                            newRow.warehouseId = warehousesList[0]?.id || 1;
                        }
                    }
                    payload.push(newRow);
                }

                const endpoint = activeTab === 'Item Types' ? 'itemtypes' : activeTab.toLowerCase();
                const res = await axios.post(`${API_BASE}/${endpoint}/bulk`, payload);
                showNotification(res.data.message || `${activeTab} imported successfully!`);
                fetchData(activeTab);
            } catch (err) {
                console.error(err);
                showNotification(err.response?.data?.error || err.message || "Failed to process import file", 'error');
            } finally {
                if (fileInputRef.current) fileInputRef.current.value = '';
            }
        };

        if (isExcel) {
            reader.readAsArrayBuffer(file);
        } else {
            reader.readAsText(file);
        }
    };

    const [visibleInventoryCols, setVisibleInventoryCols] = useState({
        // Items
        ID: true, Image: true, Code: true, Desc: true, Price: true, Unit: true, Size: true, Category: true, Model: true, Tax: true, Available: true, Service: true,
        // Quantities
        Item: true, OnHand: true, Committed: true,
        // Warehouses/Locations
        Location: true,
        // Transfers & Adjustments
        Reason: true, From: true, To: true, Type: true,
        // General
        Name: true, Date: true, Quantity: true, Status: true, QR: false
    });
    const [showColSelector, setShowColSelector] = useState(false);
    const [isScannerOpen, setIsScannerOpen] = useState(false);
    const [scanResult, setScanResult] = useState(null);

    // UI state
    const [notification, setNotification] = useState(null); // { message: '', type: 'success|error' }
    const [loading, setLoading] = useState(false);

    const formatNumber = (num, decimals = 2) => {
        return new Intl.NumberFormat('en-US', {
            minimumFractionDigits: decimals,
            maximumFractionDigits: decimals
        }).format(num || 0);
    };

    const formatQty = (num) => {
        return new Intl.NumberFormat('en-US', {
            minimumFractionDigits: 0,
            maximumFractionDigits: 2
        }).format(Number(num) || 0);
    };

    const getPriceWithTax = (item) => {
        const base = parseFloat(item?.price || 0);
        const taxPct = parseFloat(item?.taxAmount || 0);
        return base + (base * taxPct / 100);
    };

    const [showModal, setShowModal] = useState(false);
    const [deleteId, setDeleteId] = useState(null); // Used to show confirmation alert
    const [formData, setFormData] = useState({});
    const [selectedAdjustment, setSelectedAdjustment] = useState(null);

    // Dependencies lists for dropdowns

    const [unitsList, setUnitsList] = useState([]);
    const [categoriesList, setCategoriesList] = useState([]);
    const [modelsList, setModelsList] = useState([]);
    const [warehousesList, setWarehousesList] = useState([]);
    const [itemsList, setItemsList] = useState([]);
    const [taxesList, setTaxesList] = useState([]);
    const [itemTypesList, setItemTypesList] = useState([]);
    const [sizesList, setSizesList] = useState([]);
    const [codesList, setCodesList] = useState([]);

    // Calculate metrics
    const InventoryMetrics = () => {
        const totalItems = itemsList ? itemsList.length : 0;
        const lowStock = itemsList ? itemsList.filter(i => !i.isService && (i.qtyAvailable || 0) < 10).length : 0;
        const totalCat = categoriesList ? categoriesList.length : 0;
        const totalModels = modelsList ? modelsList.length : 0;

        return (
            null /* Metric Cards Removed */
        );
    };

    const tabs = allowedInventoryTabs;

    // Destroy DT before React re-renders with a new tab (must happen BEFORE state change)
    const handleTabChange = (tab) => {
        if (dtInstanceRef.current) {
            try { dtInstanceRef.current.destroy(); } catch (e) { }
            dtInstanceRef.current = null;
        }
        setActiveTab(tab);
    };

    useEffect(() => {
        setData(null);
        fetchData(activeTab);
        if (activeTab === 'Items' || activeTab === 'Quantities' || activeTab === 'BeginBalances' || activeTab === 'Transfers' || activeTab === 'Adjustments') {
            loadDependencies();
        }
    }, [activeTab]);

    useEffect(() => {
        if (showModal && activeTab === 'Items' && !formData.isService) {
            const catObj = categoriesList.find(c => String(c.id) === String(formData.categoryId));
            const modObj = modelsList.find(m => String(m.id) === String(formData.modelId));
            const sizeObj = sizesList.find(s => String(s.id) === String(formData.sizeId));

            if (catObj && modObj) {
                const newDesc = `${catObj.name} ${modObj.name}${sizeObj ? ` ${sizeObj.name}` : ''}`;
                if (formData.description !== newDesc) {
                    setFormData(prev => ({ ...prev, description: newDesc }));
                }
            } else if (!formData.id && (!catObj || !modObj)) {
                // If creating a new item and not all required fields are filled, clear description
                if (formData.description) {
                    setFormData(prev => ({ ...prev, description: '' }));
                }
            }
        }
    }, [formData.categoryId, formData.modelId, formData.sizeId, showModal, activeTab, categoriesList, modelsList, sizesList]);

    const showNotification = (message, type = 'success') => {
        setNotification({ message, type });
        setTimeout(() => setNotification(null), 3000);
    };

    // Step 2: Once real data has arrived, init DataTable after React paints the DOM
    useLayoutEffect(() => {
        if (data === null) return;

        // Suppress DataTables annoying alert popups when React DOM updates conflict slightly
        if (window.$ && window.$.fn && window.$.fn.dataTable) {
            window.$.fn.dataTable.ext.errMode = 'none';
        }

        const timer = setTimeout(() => {
            if (tableRef.current && window.$ && window.$.fn && window.$.fn.DataTable) {
                // Check if already is a DataTable and destroy it
                if (window.$.fn.DataTable.isDataTable(tableRef.current)) {
                    window.$(tableRef.current).DataTable().destroy();
                }

                dtInstanceRef.current = window.$(tableRef.current).DataTable({
                    paging: true,
                    searching: true,
                    pageLength: 10,
                    order: [[0, 'desc']],
                    destroy: true,
                    responsive: true,
                    dom: 'Blfrtip',
                    autoWidth: false,
                    buttons: [
                        { extend: 'copy', className: 'custom-dt-button', exportOptions: { columns: ':visible' } },
                        { extend: 'csv', className: 'custom-dt-button', title: `Inventory_${activeTab}`, exportOptions: { columns: ':visible' } },
                        { extend: 'excel', className: 'custom-dt-button', title: `Inventory_${activeTab}`, exportOptions: { columns: ':visible' } },
                        { extend: 'pdf', className: 'custom-dt-button', title: `Inventory_${activeTab}`, orientation: 'landscape', exportOptions: { columns: ':visible' } },
                        { extend: 'print', className: 'custom-dt-button', exportOptions: { columns: ':visible' } }
                    ],
                    language: { emptyTable: `No records found in ${activeTab}.` },
                    createdRow: (row) => {
                        const api = window.$(row).closest('table').DataTable();
                        window.$(row).find('td').each(function (i) {
                            const headers = api.columns({ visible: true }).header();
                            if (headers[i]) {
                                window.$(this).attr('data-label', headers[i].innerText.trim());
                            }
                        });
                    }
                });
            }
        }, 200);
        return () => {
            clearTimeout(timer);
            if (dtInstanceRef.current) {
                try {
                    dtInstanceRef.current.destroy(false);
                    dtInstanceRef.current = null;
                } catch (e) { }
            }
        };
    }, [data, visibleInventoryCols]);

    const loadDependencies = async () => {
        try {
            const results = await Promise.allSettled([
                axios.get(`${API_BASE}/units`),
                axios.get(`${API_BASE}/categories`),
                axios.get(`${API_BASE}/models`),
                axios.get(`${API_BASE}/warehouses`),
                axios.get(`${API_BASE}/items`),
                axios.get(`${API_BASE}/taxes`),
                axios.get(`${API_BASE}/itemtypes`),
                axios.get(`${API_BASE}/sizes`),
                axios.get(`${API_BASE}/codes`)
            ]);
            if (results[0].status === 'fulfilled') setUnitsList(results[0].value.data);
            if (results[1].status === 'fulfilled') setCategoriesList(results[1].value.data);
            if (results[2].status === 'fulfilled') setModelsList(results[2].value.data);
            if (results[3].status === 'fulfilled') setWarehousesList(results[3].value.data);
            if (results[4].status === 'fulfilled') setItemsList(results[4].value.data);
            if (results[5].status === 'fulfilled') setTaxesList(results[5].value.data);
            if (results[6].status === 'fulfilled') setItemTypesList(results[6].value.data);
            if (results[7].status === 'fulfilled') setSizesList(results[7].value.data);
            if (results[8].status === 'fulfilled') setCodesList(results[8].value.data);
        } catch (err) {
            showNotification('Failed to load dropdown options', 'error');
        }
    };

    const fetchData = async (tab) => {
        try {
            if (dtInstanceRef.current) {
                try { dtInstanceRef.current.destroy(); } catch (e) { }
                dtInstanceRef.current = null;
            }
            setData(null); // Force React to clear the DOM
            const endpoint = tab === 'Item Types' ? 'itemtypes' : tab.toLowerCase();
            const res = await axios.get(`${API_BASE}/${endpoint}?_=${new Date().getTime()}`);
            setData(res.data);
            if (tab === 'Items') setItemsList(res.data);
        } catch (err) {
            showNotification(`Failed to load ${tab}`, 'error');
        }
    };

    const openQuickAdd = (type) => {
        const configMap = {
            category: { type: 'category', label: 'Category', endpoint: 'categories', fieldKey: 'categoryId' },
            model: { type: 'model', label: 'Model', endpoint: 'models', fieldKey: 'modelId' },
            code: { type: 'code', label: 'Code', endpoint: 'codes', fieldKey: 'codeId' },
            size: { type: 'size', label: 'Size', endpoint: 'sizes', fieldKey: 'sizeId' }
        };
        setQuickAddName('');
        setQuickAddModal(configMap[type]);
    };

    const handleQuickAddSave = async (e) => {
        e.preventDefault();
        if (!quickAddModal || quickAddRef.current) return;
        const trimmedName = quickAddName.trim();
        if (!trimmedName) {
            showNotification(`Please enter a ${quickAddModal.label.toLowerCase()} name`, 'error');
            return;
        }
        quickAddRef.current = true;
        setIsQuickAdding(true);
        try {
            const createRes = await axios.post(`${API_BASE}/${quickAddModal.endpoint}`, { name: trimmedName });
            const listRes = await axios.get(`${API_BASE}/${quickAddModal.endpoint}?_=${Date.now()}`);
            const updatedList = listRes.data || [];

            if (quickAddModal.type === 'category') setCategoriesList(updatedList);
            else if (quickAddModal.type === 'model') setModelsList(updatedList);
            else if (quickAddModal.type === 'code') setCodesList(updatedList);
            else if (quickAddModal.type === 'size') setSizesList(updatedList);

            const createdItem = createRes.data?.id
                ? updatedList.find(x => String(x.id) === String(createRes.data.id))
                : updatedList.find(x => (x.name || '').trim().toLowerCase() === trimmedName.toLowerCase());

            if (createdItem) {
                setFormData(prev => ({ ...prev, [quickAddModal.fieldKey]: createdItem.id }));
            }

            showNotification(`${quickAddModal.label} "${trimmedName}" created!`);
            setQuickAddModal(null);
            setQuickAddName('');
        } catch (err) {
            showNotification(err.response?.data?.error || err.response?.data?.message || `Error creating ${quickAddModal.label.toLowerCase()}`, 'error');
        } finally {
            quickAddRef.current = false;
            setIsQuickAdding(false);
        }
    };

    const handleSave = async (e) => {
        e.preventDefault();
        if (savingRef.current) return;
        savingRef.current = true;
        setIsSaving(true);
        const tabLower = activeTab === 'Item Types' ? 'itemtypes' : activeTab.toLowerCase();
        console.log(`DEBUG: Final formData before save:`, formData);
        try {
            if (activeTab === 'BeginBalances' && formData.itemId) {
                const selectedItem = itemsList.find(i => i.id === formData.itemId);
                if (selectedItem && selectedItem.isService) {
                    showNotification("Service item cannot be added as a beginning balance.", 'error');
                    return;
                }
            }

            const isEdit = activeTab === 'Units' ? !!formData.unitId : !!formData.id;
            const editId = activeTab === 'Units' ? formData.unitId : formData.id;

            if (activeTab === 'Transfers' || activeTab === 'Adjustments' || activeTab === 'BeginBalances') {
                const user = JSON.parse(localStorage.getItem('user') || '{}');
                formData.userId = user.id;
                if (activeTab === 'Adjustments') {
                    formData.date = formData.adjustmentDate || new Date().toISOString().split('T')[0];
                }
            }

            if (isEdit) { // Edit
                console.log(`DEBUG: Executing PUT to ${tabLower}/${editId}`);
                await axios.put(`${API_BASE}/${tabLower}/${editId}`, formData);
                showNotification(`${activeTab} updated successfully!`);
            } else { // Create
                console.log(`DEBUG: Executing POST to ${tabLower}`);
                await axios.post(`${API_BASE}/${tabLower}`, formData);
                showNotification(`${activeTab} created successfully!`);
            }
            setShowModal(false);
            setFormData({});
            fetchData(activeTab);
        } catch (err) {
            showNotification(err.response?.data?.message || err.response?.data?.error || "Error saving record", 'error');
        } finally {
            savingRef.current = false;
            setIsSaving(false);
        }
    };

    const handleCheckboxChange = (e) => {
        const { name, checked } = e.target;
        console.log(`DEBUG: Checkbox '${name}' toggled to:`, checked);
        setFormData(prev => ({ ...prev, [name]: checked }));
    };

    const handleScan = async (decodedText) => {
        console.log("Scanned:", decodedText);
        // Pattern: ITEM_ITM-1 or ITEM_1
        if (decodedText.startsWith('ITEM_')) {
            let idPart = decodedText.split('_')[1];

            setLoading(true);
            try {
                // Fetch the absolute latest details for THIS item to ensure live stock levels
                const res = await axios.get(`${API_BASE}/items`);
                const latestItems = res.data;
                const item = latestItems.find(i => String(i.id).toUpperCase() === idPart.toUpperCase());

                if (item) {
                    setScanResult(item);
                } else {
                    showNotification(`Item '${idPart}' not found in database`, 'error');
                }
            } catch (err) {
                showNotification("Failed to lookup item from server", 'error');
            } finally {
                setLoading(false);
            }
        } else {
            showNotification("Invalid QR Code for item identification", 'error');
        }
    };

    const confirmDelete = async () => {
        if (!deleteId) return;
        const tabLower = activeTab === 'Item Types' ? 'itemtypes' : activeTab.toLowerCase().replace(/\s+/g, '');
        try {
            await axios.delete(`${API_BASE}/${tabLower}/${deleteId}`);
            showNotification(`${activeTab} deleted successfully!`);
            setDeleteId(null);
            fetchData(activeTab);
        } catch (err) {
            showNotification("Error deleting record", 'error');
            setDeleteId(null);
        }
    };

    const openEditModal = (row) => {
        console.log("DEBUG: Opening edit modal for row:", row);
        setFormData({ ...row, isService: !!row.isService });
        setShowModal(true);
    };

    const openCreateModal = () => {
        setFormData({ isService: false });
        setShowModal(true);
    };

    // Form builder based on active tab
    const handleImageUpload = (e) => {
        const file = e.target.files[0];
        if (!file) return;

        const reader = new FileReader();
        reader.readAsDataURL(file);
        reader.onload = (event) => {
            const img = new Image();
            img.src = event.target.result;
            img.onload = () => {
                const canvas = document.createElement('canvas');
                const MAX_WIDTH = 150;
                const MAX_HEIGHT = 150;
                let width = img.width;
                let height = img.height;

                if (width > height) {
                    if (width > MAX_WIDTH) {
                        height *= MAX_WIDTH / width;
                        width = MAX_WIDTH;
                    }
                } else {
                    if (height > MAX_HEIGHT) {
                        width *= MAX_HEIGHT / height;
                        height = MAX_HEIGHT;
                    }
                }
                canvas.width = width;
                canvas.height = height;
                const ctx = canvas.getContext('2d');
                ctx.drawImage(img, 0, 0, width, height);
                const dataUrl = canvas.toDataURL('image/jpeg', 0.7);
                setFormData(prev => ({ ...prev, image: dataUrl }));
            };
        };
    };

    const renderFormFields = () => {
        switch (activeTab) {
            case 'Categories':
            case 'Models':
            case 'Sizes':
            case 'Item Types':
                return (
                    <div className="form-group">
                        <label className="form-label">Name</label>
                        <input className="modern-input" value={formData.name || ''} onChange={e => setFormData({ ...formData, name: e.target.value })} required placeholder="Enter name..." />
                    </div>
                );
            case 'Units':
                return (
                    <>
                        <div className="form-group"><label className="form-label">Name</label><input className="modern-input" value={formData.name || ''} onChange={e => setFormData({ ...formData, name: e.target.value })} required placeholder="e.g. Kilogram" /></div>
                        <div className="form-group"><label className="form-label">Unit Code</label><input className="modern-input" value={formData.unitCode || ''} onChange={e => setFormData({ ...formData, unitCode: e.target.value })} required placeholder="e.g. KG" /></div>
                    </>
                );
            case 'Warehouses':
                return (
                    <>
                        <div className="form-group"><label className="form-label">Name</label><input className="modern-input" value={formData.name || ''} onChange={e => setFormData({ ...formData, name: e.target.value })} required placeholder="Warehouse Name" /></div>
                        <div className="form-group"><label className="form-label">Location</label><input className="modern-input" value={formData.location || ''} onChange={e => setFormData({ ...formData, location: e.target.value })} required placeholder="Physical Location" /></div>
                    </>
                );
            case 'Taxes':
                return (
                    <>
                        <div className="form-group"><label className="form-label">Name</label><input className="modern-input" value={formData.name || ''} onChange={e => setFormData({ ...formData, name: e.target.value })} required placeholder="e.g. VAT" /></div>
                        <div className="form-group"><label className="form-label">Amount</label><input className="modern-input" type="number" step="0.01" value={formData.amount || ''} onChange={e => setFormData({ ...formData, amount: e.target.value })} required placeholder="0.00" /></div>
                    </>
                );
            case 'Codes':
                return (
                    <div className="form-group"><label className="form-label">Code</label><input className="modern-input" value={formData.name || ''} onChange={e => setFormData({ ...formData, name: e.target.value })} required placeholder="e.g. SKU12345" /></div>
                );
            case 'Items':
                return (
                    <>
                        {formData.id && (
                            <div className="premium-summary-card p-4 mb-4 d-flex align-items-center justify-content-between no-print" style={{ background: 'var(--odoo-primary-lt)', border: '1px solid var(--odoo-primary-shadow)' }}>
                                <div className="d-flex align-items-center gap-4">
                                    <div id="printable-qr" style={{ background: 'white', padding: '12px', borderRadius: '16px', border: '1px solid #e2e8f0', boxShadow: '0 4px 6px rgba(0,0,0,0.05)' }}>
                                        <QRCodeCanvas value={`ITEM_${formData.id}`} size={70} level="H" />
                                    </div>
                                    <div>
                                        <h4 style={{ margin: '0 0 4px 0', fontSize: '1rem', fontWeight: 850, color: '#1e293b' }}>Item Asset Tag</h4>
                                        <div className="badge-status badge-info" style={{ fontSize: '11px' }}>ITEM_{formData.id}</div>
                                    </div>
                                </div>
                                <button type="button" className="btn-modern btn-secondary shadow-sm" style={{ background: 'white', border: 'none' }} onClick={() => {
                                    const printWindow = window.open('', '_blank');
                                    const qrCanvas = document.querySelector('#printable-qr canvas');
                                    if (qrCanvas) {
                                        const esc = (v) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
                                        const qrDataUrl = qrCanvas.toDataURL();
                                        const catObj = categoriesList.find(c => String(c.id) === String(formData.categoryId));
                                        const modObj = modelsList.find(m => String(m.id) === String(formData.modelId));
                                        const unitObj = unitsList.find(u => String(u.unitId) === String(formData.unitId));

                                        printWindow.document.write(`
                                            <html>
                                                <head>
                                                    <title>Asset Tag - ${esc(formData.description)}</title>
                                                    <style>
                                                        body { display: flex; align-items: center; justify-content: center; height: 100vh; margin: 0; font-family: 'Inter', sans-serif; background: #fff; }
                                                        .label-card { border: 2px solid #000; padding: 25px; text-align: center; border-radius: 15px; width: 320px; }
                                                        img { width: 170px; height: 170px; margin-bottom: 15px; }
                                                        h2 { margin: 8px 0; font-size: 20px; font-weight: 800; color: #000; }
                                                        .spec-line { margin: 4px 0; color: #444; font-size: 13px; font-weight: 600; }
                                                        .tag-id { margin-top: 10px; color: #000; font-size: 15px; font-weight: 800; letter-spacing: 1px; }
                                                    </style>
                                                </head>
                                                <body onload="window.print(); window.close();">
                                                    <div class="label-card">
                                                        <img src="${qrDataUrl}" />
                                                        <h2>${esc(formData.description)}</h2>
                                                        ${catObj ? `<div class="spec-line">Category: ${esc(catObj.name)}</div>` : ''}
                                                        ${modObj ? `<div class="spec-line">Model: ${esc(modObj.name)}</div>` : ''}
                                                        ${unitObj ? `<div class="spec-line">Unit: ${esc(unitObj.name)}</div>` : ''}
                                                        <div class="tag-id">ID: ITEM_${esc(formData.id)}</div>
                                                    </div>
                                                </body>
                                            </html>
                                        `);
                                        printWindow.document.close();
                                    }
                                }}>
                                    <Printer size={18} /> <span className="desktop-only">Print Asset Tag</span>
                                </button>
                            </div>
                        )}
                        <div className="row g-4">
                            {/* Left Column: Core Details */}
                            <div className="col-md-6">
                                <div style={{ background: '#f8fafc', padding: '24px', borderRadius: '16px', border: '1px solid #e2e8f0', height: '100%' }}>
                                    <h4 style={{ margin: '0 0 20px 0', fontSize: '1rem', color: '#0f172a', fontWeight: '700', display: 'flex', alignItems: 'center', gap: '8px', borderBottom: '1px solid #e2e8f0', paddingBottom: '12px' }}>
                                        <Package size={18} color="#3b82f6" /> Core Details
                                    </h4>
                                    <div className="form-group"><label className="form-label">{formData.isService ? 'Description' : 'Description (Auto-generated)'}</label><input className="modern-input" value={formData.description || ''} readOnly={!formData.isService} onChange={e => setFormData({ ...formData, description: e.target.value })} style={!formData.isService ? { backgroundColor: '#f1f5f9', cursor: 'not-allowed', color: '#64748b' } : {}} required placeholder={formData.isService ? "Brief description of the service" : "Auto-generated from Category, Model, and Size"} /></div>
                                    <div className="form-group">
                                        <label className="form-label">Item Classification (Type)</label>
                                        <select className="modern-input" value={formData.itemTypeId || ''} onChange={e => {
                                            const val = e.target.value;
                                            const selectedType = itemTypesList.find(t => String(t.id) === String(val));
                                            const isServiceType = selectedType && selectedType.name.toLowerCase().includes('service');
                                            setFormData({ ...formData, itemTypeId: val, isService: isServiceType });
                                        }} required>
                                            <option value="">-- Select Type --</option>
                                            {itemTypesList.map(type => <option key={type.id} value={type.id}>{type.name}</option>)}
                                        </select>
                                    </div>
                                    <div className="row g-3">
                                        {/* Tax - full width on top */}
                                        <div className="col-12">
                                            <div className="form-group mb-0">
                                                <label className="form-label">Tax</label>
                                                <select className="modern-input" value={formData.taxId || ''} onChange={e => {
                                                    const newTaxId = e.target.value;
                                                    if (formData._priceInclusive && formData._rawInclusivePrice) {
                                                        const taxObj = taxesList.find(t => String(t.id) === String(newTaxId));
                                                        const rate = taxObj ? parseFloat(taxObj.amount) : 0;
                                                        const preTax = rate > 0 ? (parseFloat(formData._rawInclusivePrice) / (1 + rate / 100)).toFixed(4) : formData._rawInclusivePrice;
                                                        setFormData({ ...formData, taxId: newTaxId, price: preTax });
                                                    } else {
                                                        setFormData({ ...formData, taxId: newTaxId });
                                                    }
                                                }} required>
                                                    <option value="">Select Tax</option>
                                                    {taxesList.map(t => <option key={t.id} value={t.id}>{t.name} ({t.amount}%)</option>)}
                                                </select>
                                            </div>
                                        </div>
                                        {/* Price - full width below, with inline checkbox */}
                                        <div className="col-12">
                                            <div className="form-group mb-0">
                                                <label className="form-label">Price (Before Tax)</label>
                                                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                                    <div style={{ position: 'relative', flex: 1 }}>
                                                        <span style={{ position: 'absolute', left: '12px', top: '9px', color: '#94a3b8', fontWeight: 600, fontSize: '0.9rem' }}>ETB</span>
                                                        <input
                                                            className="modern-input"
                                                            type="number"
                                                            step="0.01"
                                                            required
                                                            placeholder="0.00"
                                                            style={{ paddingLeft: '45px' }}
                                                            value={formData._priceInclusive ? (formData._rawInclusivePrice || '') : (formData.price || '')}
                                                            onChange={e => {
                                                                const raw = e.target.value;
                                                                if (formData._priceInclusive) {
                                                                    const taxObj = taxesList.find(t => String(t.id) === String(formData.taxId));
                                                                    const rate = taxObj ? parseFloat(taxObj.amount) : 0;
                                                                    const preTax = rate > 0 ? (parseFloat(raw) / (1 + rate / 100)).toFixed(4) : raw;
                                                                    setFormData({ ...formData, price: preTax, _rawInclusivePrice: raw });
                                                                } else {
                                                                    setFormData({ ...formData, price: raw, _rawInclusivePrice: '' });
                                                                }
                                                            }}
                                                        />
                                                    </div>
                                                    {/* Compact inline checkbox */}
                                                    <div title="Price includes tax — will be divided by tax rate"
                                                        style={{ display: 'flex', alignItems: 'center', gap: '5px', cursor: 'pointer', flexShrink: 0, padding: '6px 10px', borderRadius: '8px', background: formData._priceInclusive ? '#eff6ff' : '#f8fafc', border: `1px solid ${formData._priceInclusive ? '#bfdbfe' : '#e2e8f0'}`, transition: 'all 0.2s' }}
                                                        onClick={() => {
                                                            if (formData._priceInclusive) {
                                                                // Switching OFF — keep the raw pre-tax price that was calculated
                                                                setFormData({ ...formData, _priceInclusive: false, _rawInclusivePrice: '' });
                                                            } else {
                                                                // Switching ON — if user already typed a price, treat it as inclusive and calculate immediately
                                                                const existingPrice = formData.price;
                                                                if (existingPrice) {
                                                                    const taxObj = taxesList.find(t => String(t.id) === String(formData.taxId));
                                                                    const rate = taxObj ? parseFloat(taxObj.amount) : 0;
                                                                    const preTax = rate > 0 ? (parseFloat(existingPrice) / (1 + rate / 100)).toFixed(4) : existingPrice;
                                                                    setFormData({ ...formData, _priceInclusive: true, _rawInclusivePrice: existingPrice, price: preTax });
                                                                } else {
                                                                    setFormData({ ...formData, _priceInclusive: true, price: '', _rawInclusivePrice: '' });
                                                                }
                                                            }
                                                        }}
                                                    >
                                                        <div style={{ width: '15px', height: '15px', borderRadius: '4px', background: formData._priceInclusive ? '#3b82f6' : '#fff', border: `2px solid ${formData._priceInclusive ? '#3b82f6' : '#cbd5e1'}`, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, transition: 'all 0.2s' }}>
                                                            {formData._priceInclusive && <span style={{ color: '#fff', fontSize: '9px', fontWeight: 900, lineHeight: 1 }}>✓</span>}
                                                        </div>
                                                        <span style={{ fontSize: '11px', fontWeight: 600, color: formData._priceInclusive ? '#2563eb' : '#94a3b8', userSelect: 'none', whiteSpace: 'nowrap' }}>Incl. Tax</span>
                                                    </div>
                                                </div>
                                                {/* Show extracted pre-tax amount when inclusive mode is on */}
                                                {formData._priceInclusive && formData.price && (
                                                    <div style={{ marginTop: '5px', fontSize: '11.5px', color: '#3b82f6', fontWeight: 600 }}>
                                                        Pre-tax: ETB {parseFloat(formData.price).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {/* Right Column: Attributes & Media */}
                            <div className="col-md-6 d-flex flex-column gap-4">
                                <div style={{ background: '#f8fafc', padding: '24px', borderRadius: '16px', border: '1px solid #e2e8f0' }}>
                                    <h4 style={{ margin: '0 0 20px 0', fontSize: '1rem', color: '#0f172a', fontWeight: '700', display: 'flex', alignItems: 'center', gap: '8px', borderBottom: '1px solid #e2e8f0', paddingBottom: '12px' }}>
                                        <Tag size={18} color="#10b981" /> Attributes
                                    </h4>
                                    <div className="row g-3">
                                        <div className="col-6">
                                            <div className="form-group mb-0">
                                                <div className="d-flex justify-content-between align-items-center mb-1">
                                                    <label className="form-label mb-0">Category</label>
                                                    {canAdd && (
                                                        <button type="button" onClick={() => openQuickAdd('category')} title="Add New Category" style={{ width: '24px', height: '24px', borderRadius: '6px', border: '1px solid #cbd5e1', background: '#fff', color: 'var(--odoo-primary)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', padding: 0 }}>
                                                            <Plus size={14} />
                                                        </button>
                                                    )}
                                                </div>
                                                <SearchableSelect
                                                    options={categoriesList.map(c => ({ value: c.id, label: c.name }))}
                                                    value={formData.categoryId || ''}
                                                    onChange={v => setFormData({ ...formData, categoryId: v })}
                                                    placeholder="Search category..."
                                                />
                                            </div>
                                        </div>
                                        <div className="col-6">
                                            <div className="form-group mb-0">
                                                <div className="d-flex justify-content-between align-items-center mb-1">
                                                    <label className="form-label mb-0">Model</label>
                                                    {canAdd && (
                                                        <button type="button" onClick={() => openQuickAdd('model')} title="Add New Model" style={{ width: '24px', height: '24px', borderRadius: '6px', border: '1px solid #cbd5e1', background: '#fff', color: 'var(--odoo-primary)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', padding: 0 }}>
                                                            <Plus size={14} />
                                                        </button>
                                                    )}
                                                </div>
                                                <SearchableSelect
                                                    options={modelsList.map(m => ({ value: m.id, label: m.name }))}
                                                    value={formData.modelId || ''}
                                                    onChange={v => setFormData({ ...formData, modelId: v })}
                                                    placeholder="Search model..."
                                                />
                                            </div>
                                        </div>
                                        <div className="col-6">
                                            <div className="form-group mb-0">
                                                <div className="d-flex justify-content-between align-items-center mb-1">
                                                    <label className="form-label mb-0">Code</label>
                                                    {canAdd && (
                                                        <button type="button" onClick={() => openQuickAdd('code')} title="Add New Code" style={{ width: '24px', height: '24px', borderRadius: '6px', border: '1px solid #cbd5e1', background: '#fff', color: 'var(--odoo-primary)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', padding: 0 }}>
                                                            <Plus size={14} />
                                                        </button>
                                                    )}
                                                </div>
                                                <SearchableSelect
                                                    options={codesList.map(cd => ({ value: cd.id, label: cd.name }))}
                                                    value={formData.codeId || ''}
                                                    onChange={v => setFormData({ ...formData, codeId: v })}
                                                    placeholder="Search code..."
                                                />
                                            </div>
                                        </div>
                                        <div className="col-6">
                                            <div className="form-group mb-0">
                                                <div className="d-flex justify-content-between align-items-center mb-1">
                                                    <label className="form-label mb-0">Size (Optional)</label>
                                                    {canAdd && (
                                                        <button type="button" onClick={() => openQuickAdd('size')} title="Add New Size" style={{ width: '24px', height: '24px', borderRadius: '6px', border: '1px solid #cbd5e1', background: '#fff', color: 'var(--odoo-primary)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', padding: 0 }}>
                                                            <Plus size={14} />
                                                        </button>
                                                    )}
                                                </div>
                                                <SearchableSelect
                                                    options={sizesList.map(s => ({ value: s.id, label: s.name }))}
                                                    value={formData.sizeId || ''}
                                                    onChange={v => setFormData({ ...formData, sizeId: v })}
                                                    placeholder="Search size..."
                                                />
                                            </div>
                                        </div>
                                        <div className="col-12">
                                            <div className="form-group mb-0">
                                                <label className="form-label">Unit</label>
                                                <SearchableSelect
                                                    options={unitsList.map(u => ({ value: u.unitId, label: u.name }))}
                                                    value={formData.unitId || ''}
                                                    onChange={v => setFormData({ ...formData, unitId: v })}
                                                    placeholder="Search unit..."
                                                />
                                            </div>
                                        </div>
                                    </div>
                                </div>

                                <div style={{ background: '#f8fafc', padding: '24px', borderRadius: '16px', border: '1px solid #e2e8f0', flexGrow: 1 }}>
                                    <h4 style={{ margin: '0 0 20px 0', fontSize: '1rem', color: '#0f172a', fontWeight: '700', display: 'flex', alignItems: 'center', gap: '8px', borderBottom: '1px solid #e2e8f0', paddingBottom: '12px' }}>
                                        <Camera size={18} color="#8b5cf6" /> Media
                                    </h4>
                                    <div className="d-flex align-items-center gap-3">
                                        <div style={{ flexGrow: 1 }}>
                                            <input type="file" accept="image/*" onChange={handleImageUpload} className="modern-input" style={{ padding: '8px' }} />
                                        </div>
                                        {formData.image && (
                                            <div className="d-flex align-items-center gap-2">
                                                <img src={formData.image} alt="Preview" style={{ width: '45px', height: '45px', objectFit: 'cover', border: '1px solid #e2e8f0', borderRadius: '8px', background: '#fff' }} />
                                                <button type="button" onClick={() => setFormData(prev => ({ ...prev, image: null }))} style={{ background: '#fee2e2', color: '#ef4444', border: '1px solid #fca5a5', padding: '8px', borderRadius: '8px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }} title="Remove Image">
                                                    <Trash2 size={16} />
                                                </button>
                                            </div>
                                        )}
                                    </div>
                                </div>
                            </div>
                        </div>
                    </>
                );
            case 'BeginBalances':
                return (
                    <>
                        <div className="form-group">
                            <label className="form-label">Item</label>
                            <SearchableSelect
                                options={itemsList.filter(i => !i.isService).map(i => ({
                                    value: i.id,
                                    label: i.code ? `${i.description} (${i.code})` : i.description,
                                    searchText: `${i.description} ${i.code || ''}`
                                }))}
                                value={formData.itemId || ''}
                                onChange={v => setFormData({ ...formData, itemId: v })}
                                placeholder="Search & select item..."
                            />
                            <input tabIndex={-1} style={{ opacity: 0, width: 0, height: 0, position: 'absolute', pointerEvents: 'none' }} value={formData.itemId || ''} onChange={() => { }} required />
                        </div>
                        <div className="form-group"><label className="form-label">Quantity</label><input className="modern-input" type="number" step="any" min="0" value={formData.quantity || ''} onChange={e => setFormData({ ...formData, quantity: e.target.value })} required /></div>
                        <div className="form-group"><label className="form-label">Warehouse</label><select className="modern-input" value={formData.warehouseId || ''} onChange={e => setFormData({ ...formData, warehouseId: e.target.value })} required><option value="">Select Warehouse</option>{warehousesList.map(w => <option key={w.id} value={w.id}>{w.name}</option>)}</select></div>
                    </>
                );
            case 'Transfers':
                return (
                    <>
                        <div className="form-group"><label className="form-label">Transfer Date</label><input type="date" className="modern-input" value={formData.transferDate || ''} onChange={e => setFormData({ ...formData, transferDate: e.target.value })} required /></div>
                        <div className="form-group"><label className="form-label">From Warehouse</label><select className="modern-input" value={formData.fromWarehouseId || ''} onChange={e => setFormData({ ...formData, fromWarehouseId: e.target.value })} required><option value="">Select Origin</option>{warehousesList.map(w => <option key={w.id} value={w.id}>{w.name}</option>)}</select></div>
                        <div className="form-group"><label className="form-label">To Warehouse</label><select className="modern-input" value={formData.toWarehouseId || ''} onChange={e => setFormData({ ...formData, toWarehouseId: e.target.value })} required><option value="">Select Destination</option>{warehousesList.map(w => <option key={w.id} value={w.id}>{w.name}</option>)}</select></div>
                    </>
                );
            case 'Adjustments':
                return (
                    <div className="row g-3">
                        <div className="col-md-6">
                            <label className="form-label">Adjustment Date</label>
                            <input 
                                type="date" 
                                className="modern-input" 
                                value={formData.adjustmentDate || new Date().toISOString().split('T')[0]} 
                                onChange={e => setFormData({ ...formData, adjustmentDate: e.target.value })} 
                                required 
                            />
                        </div>
                        <div className="col-md-6">
                            <label className="form-label">Warehouse</label>
                            <SearchableSelect
                                options={warehousesList.map(w => ({ value: w.id, label: w.name }))}
                                value={formData.warehouseId || ''}
                                onChange={v => setFormData({ ...formData, warehouseId: v })}
                                placeholder="Select Warehouse"
                            />
                            <input tabIndex={-1} style={{ opacity: 0, width: 0, height: 0, position: 'absolute', pointerEvents: 'none' }} value={formData.warehouseId || ''} onChange={() => { }} required />
                        </div>
                        <div className="col-12">
                            <label className="form-label">Item</label>
                            <SearchableSelect
                                options={itemsList.filter(i => !i.isService).map(i => ({
                                    value: i.id,
                                    label: i.code ? `${i.description} (${i.code})` : i.description,
                                    searchText: `${i.description} ${i.code || ''}`
                                }))}
                                value={formData.itemId || ''}
                                onChange={v => setFormData({ ...formData, itemId: v })}
                                placeholder="Search & select item..."
                            />
                            <input tabIndex={-1} style={{ opacity: 0, width: 0, height: 0, position: 'absolute', pointerEvents: 'none' }} value={formData.itemId || ''} onChange={() => { }} required />
                            {formData.itemId && (
                                <div className="mt-2 d-flex flex-wrap gap-1">
                                    {(() => {
                                        const selectedItem = itemsList.find(i => String(i.id) === String(formData.itemId));
                                        const avail = selectedItem ? parseFloat(selectedItem.qtyAvailable ?? selectedItem.available ?? 0) : 0;
                                        return (
                                            <span style={{ fontSize: '11px', fontWeight: 700, padding: '3px 8px', borderRadius: '6px', background: avail > 0 ? '#f0fdf4' : '#fff1f2', color: avail > 0 ? '#16a34a' : '#e11d48' }}>
                                                {avail > 0 ? `Total Available Stock: ${formatQty(avail)}` : 'Out of Stock / 0 Available'}
                                            </span>
                                        );
                                    })()}
                                </div>
                            )}
                        </div>
                        <div className="col-md-6">
                            <label className="form-label">Type</label>
                            <select className="modern-input" value={formData.adjustmentType || ''} onChange={e => setFormData({ ...formData, adjustmentType: e.target.value })} required>
                                <option value="">Select Type</option>
                                <option value="Increase">Increase (+)</option>
                                <option value="Decrease">Decrease (-)</option>
                            </select>
                        </div>
                        <div className="col-md-6">
                            <label className="form-label">Quantity</label>
                            <input className="modern-input" type="number" min="0.01" step="any" value={formData.quantity || ''} onChange={e => setFormData({ ...formData, quantity: e.target.value })} required placeholder="e.g. 5 or 2.5" />
                        </div>
                        <div className="col-12">
                            <label className="form-label">Reason / Reference</label>
                            <input className="modern-input" value={formData.reason || ''} onChange={e => setFormData({ ...formData, reason: e.target.value })} required placeholder="Reason for adjustment" />
                        </div>
                    </div>
                );
            default: return null;
        }
    };

    const h = (label, colKey, align = 'left') => visibleInventoryCols[colKey] !== false ? <th style={{ textAlign: align }}>{label}</th> : null;

    const renderTableHeaders = () => {
        switch (activeTab) {
            case 'Items': return <tr>{h('ID', 'ID')}{h('Image', 'Image')}{h('Code', 'Code')}{h('Description', 'Desc')}{h('Price', 'Price')}{h('Unit', 'Unit')}{h('Size', 'Size')}{h('Category', 'Category')}{h('Model', 'Model')}{h('Tax', 'Tax')}{h('Available Qty', 'Available', 'right')}{h('Service', 'Service')}</tr>;
            case 'Quantities': return <tr>{h('ID', 'ID')}{h('Item', 'Item')}{h('On Hand', 'OnHand', 'right')}{h('Committed', 'Committed', 'right')}{h('Available', 'Available', 'right')}</tr>;
            case 'Warehouses': return <tr>{h('ID', 'ID')}{h('Location', 'Location')}</tr>;
            case 'Adjustments': return <tr>{h('ID', 'ID')}{h('Date', 'Date')}{h('Item', 'Item')}{h('Warehouse', 'Name')}{h('Type', 'Type')}{h('Qty', 'Quantity', 'right')}{h('Reason', 'Reason')}{h('User', 'Name')}</tr>;
            case 'Transfers': return <tr>{h('ID', 'ID')}{h('Date', 'Date')}{h('From Warehouse', 'From')}{h('To Warehouse', 'To')}{h('Status', 'Status')}</tr>;
            case 'Units': return <tr>{h('ID', 'ID')}{h('CODE', 'Code')}{h('NAME', 'Name')}</tr>;
            case 'Categories':
            case 'Models':
            case 'Sizes':
            case 'Codes':
            case 'Item Types': return <tr>{h('ID', 'ID')}{h('NAME', 'Name')}</tr>;
            case 'Taxes': return <tr>{h('ID', 'ID')}{h('NAME', 'Name')}{h('AMOUNT (%)', 'Quantity')}</tr>;
            case 'BeginBalances': return <tr><th>ID</th><th>Item</th><th style={{ textAlign: 'right' }}>Quantity</th><th>Warehouse</th></tr>;
            default: return null;
        }
    };

    const renderTableRows = () => {
        if (!data) return null;
        return data.map(row => {
            const rowId = row.id || row.unitId;
            const isClickable = !['Quantities', 'Transactions', 'Transfers'].includes(activeTab);
            const v = (key) => visibleInventoryCols[key] !== false;
            return (
                <tr key={rowId} onClick={(e) => {
                    if (e.target.closest('.dtr-control')) return;
                    if (activeTab === 'Adjustments') {
                        setSelectedAdjustment(row);
                    } else if (isClickable) {
                        openEditModal(row);
                    }
                }} style={{ cursor: isClickable || activeTab === 'Adjustments' ? 'pointer' : 'default' }}>
                    {v('ID') && <td data-order={rowId}><span style={{ fontWeight: 600 }}>{rowId}</span></td>}
                    {(activeTab === 'Categories' || activeTab === 'Models' || activeTab === 'Sizes' || activeTab === 'Codes' || activeTab === 'Item Types') && v('Name') && <td><span style={{ fontWeight: 500 }}>{row.name}</span></td>}
                    {activeTab === 'Units' && <>{v('Code') && <td>{row.unitCode}</td>}{v('Name') && <td><span style={{ fontWeight: 500 }}>{row.name}</span></td>}</>}
                    {activeTab === 'Taxes' && <>{v('Name') && <td><span style={{ fontWeight: 500 }}>{row.name}</span></td>}{v('Quantity') && <td><span style={{ fontWeight: 600 }}>{formatNumber(row.amount)}%</span></td>}</>}
                    {activeTab === 'Items' && <>
                        {v('Image') && <td>{row.image ? <img src={row.image} alt="Thumb" style={{ width: '30px', height: '30px', objectFit: 'contain', borderRadius: '4px', border: '1px solid #e2e8f0', background: '#fff' }} /> : '-'}</td>}
                        {v('Code') && <td>{row.codeName || '-'}</td>}
                        {v('Desc') && <td><span style={{ fontWeight: 600 }}>{row.description}</span></td>}
                        {v('Price') && (
                            <td>
                                <div style={{ fontWeight: 700 }}>{formatNumber(getPriceWithTax(row))} ETB</div>
                                {parseFloat(row.taxAmount || 0) > 0 && (
                                    <div style={{ fontSize: '10.5px', color: '#64748b' }}>
                                        Base: {formatNumber(row.price)} (+{formatQty(row.taxAmount)}%)
                                    </div>
                                )}
                            </td>
                        )}
                        {v('Unit') && <td><span style={{ background: 'rgba(255,255,255,0.4)', padding: '2px 8px', borderRadius: '8px', fontSize: '11px' }}>{row.unitName || row.unitId}</span></td>}
                        {v('Size') && <td>{row.sizeName || '-'}</td>}
                        {v('Category') && <td>{row.categoryName || '-'}</td>}
                        {v('Model') && <td>{row.modelName || '-'}</td>}
                        {v('Tax') && <td><span style={{ background: 'rgba(16,185,129,0.2)', color: 'var(--accent-color)', padding: '2px 8px', borderRadius: '8px', fontSize: '11px' }}>{row.taxName ? `${row.taxName} (${formatNumber(row.taxAmount)}%)` : '-'}</span></td>}
                        {v('Available') && <td><span style={{ fontWeight: 700, color: row.qtyAvailable > 0 ? '#10b981' : row.qtyAvailable === 0 ? '#ef4444' : '#64748b' }}>{row.isService ? '-' : formatQty(row.qtyAvailable)}</span></td>}
                        {v('Service') && <td><div style={{ background: row.isService ? 'rgba(59, 130, 246, 0.2)' : 'rgba(100, 116, 139, 0.2)', color: row.isService ? '#3b82f6' : '#64748b', padding: '4px 10px', borderRadius: '20px', fontSize: '11px', fontWeight: 700, textAlign: 'center', display: 'inline-block', minWidth: '45px' }}>{row.isService ? 'YES' : 'NO'}</div></td>}
                    </>}
                    {activeTab === 'Quantities' && <>{v('Item') && <td>{row.itemDesc}</td>}{v('OnHand') && <td>{formatQty(row.onHand)}</td>}{v('Committed') && <td>{formatQty(row.committed)}</td>}{v('Available') && <td>{formatQty(row.available)}</td>}</>}
                    {activeTab === 'Adjustments' && <>
                        {v('Date') && <td>{new Date(row.date).toLocaleString()}</td>}
                        {v('Item') && <td><span style={{ fontWeight: 600 }}>{row.itemDesc}</span></td>}
                        {v('Name') && <td>{row.warehouseName}</td>}
                        {v('Type') && <td><div style={{ background: row.adjustmentType === 'Increase' ? 'rgba(16,185,129,0.2)' : 'rgba(239,68,68,0.2)', color: row.adjustmentType === 'Increase' ? '#10b981' : '#ef4444', padding: '4px 10px', borderRadius: '20px', fontSize: '11px', fontWeight: 700, textAlign: 'center' }}>{(row.adjustmentType || '').toUpperCase()}</div></td>}
                        {v('Quantity') && <td><span style={{ fontWeight: 700 }}>{formatQty(row.quantity)}</span></td>}
                        {v('Reason') && <td>{row.reason}</td>}
                        {v('Name') && <td>{row.userName}</td>}
                    </>}
                    {activeTab === 'BeginBalances' && <>
                        <td><span style={{ fontWeight: 600 }}>{row.itemDesc || '-'}</span></td>
                        <td style={{ textAlign: 'right' }}><span style={{ fontWeight: 700 }}>{formatQty(row.quantity)}</span></td>
                        <td>{row.warehouseName || '-'}</td>
                    </>}
                </tr>
            );
        });
    };


    return (
        <div className="page-relative-root">
            {/* Global Notification Banner */}
            {notification && (
                <div style={{
                    position: 'fixed', top: '20px', left: '50%', transform: 'translateX(-50%)', zIndex: 9999,
                    background: notification.type === 'success' ? '#10b981' : '#ef4444', color: 'white',
                    padding: '12px 24px', borderRadius: '30px', fontWeight: 600,
                    display: 'flex', alignItems: 'center', gap: '8px',
                    boxShadow: '0 10px 25px rgba(0,0,0,0.2)', animation: 'slideDown 0.3s ease-out'
                }}>
                    {notification.type === 'success' ? <CheckCircle size={18} /> : <AlertTriangle size={18} />}
                    {notification.message}
                </div>
            )}

            {/* DASHBOARD HEADER */}
            <div className="dashboard-header no-print">
                <div className="header-content">
                    <div className="modal-icon-box" style={{ width: '64px', height: '64px', borderRadius: '18px' }}>
                        <Package size={32} />
                    </div>
                    <div className="header-text">
                        <h2>{t('inventory.title', 'Inventory Navigator')}</h2>
                        <p>{t('inventory.subtitle', 'Master your stock, logistics, and warehouse movement')}</p>
                    </div>
                </div>

                <div className="header-actions">
                    <div className="d-flex gap-3">
                        {activeTab === 'Items' && (
                            <button className="btn-modern btn-secondary" onClick={() => setIsScannerOpen(true)}>
                                <Camera size={20} /> <span className="desktop-only">{t('Scan', 'Scan QR')}</span>
                            </button>
                        )}
                        <button className="btn-modern btn-secondary" onClick={() => handleTabChange(activeTab)}>
                            <Clock size={20} /> <span className="desktop-only">{t('Sync Data', 'Sync Data')}</span>
                        </button>
                        {tabs.length > 0 && canAdd && hasTabPermission(user, 'inventory', activeTab) && activeTab !== 'Quantities' && activeTab !== 'Transactions' && (
                            <button className="btn-modern btn-primary" onClick={openCreateModal} style={{ background: 'var(--odoo-primary)', boxShadow: '0 8px 20px var(--odoo-primary-shadow)', padding: '0 24px' }}>
                                <Plus size={20} /> <span>{t('New', 'Create')} {t(activeTab, activeTab)}</span>
                            </button>
                        )}
                    </div>
                </div>
            </div>

            {/* METRICS SECTION */}
            <InventoryMetrics />

            {/* MAIN CONTENT AREA */}
            <div className="premium-table-container mx-4">
                <div className="no-print d-flex flex-column flex-md-row justify-content-between align-items-stretch align-items-md-center gap-3 mb-5 px-3 pt-2">
                    <ResponsiveTabs activeLabel={activeTab}>

                        {tabs.map(tab => (
                            <button key={tab}
                                className={`premium-tab-btn ${activeTab === tab ? 'active' : ''}`}
                                onClick={() => handleTabChange(tab)}
                            >
                                {t(tab, tab)}
                            </button>
                        ))}

                    </ResponsiveTabs>

                    {tabs.length === 0 && (
                        <div style={{ padding: '60px 20px', textAlign: 'center', background: '#f8fafc', borderRadius: '16px', border: '1px solid #e2e8f0', margin: '20px 0', width: '100%' }}>
                            <div style={{ fontSize: '2rem', marginBottom: '8px' }}>🔒</div>
                            <h4 style={{ fontWeight: 700, color: '#334155' }}>Access Restricted</h4>
                            <p style={{ color: '#64748b', margin: 0 }}>You do not have permission to view any tabs in the Inventory module. Please contact your administrator.</p>
                        </div>
                    )}

                    <div className="d-flex gap-4 align-items-center">
                        {['Items', 'Taxes', 'Units', 'Categories', 'Models', 'BeginBalances', 'Sizes', 'Codes', 'Item Types'].includes(activeTab) && (
                            <div className="d-flex gap-2">
                                {canAdd && (
                                    <button className="btn-modern btn-secondary" onClick={() => fileInputRef.current?.click()} style={{ fontSize: '12px', padding: '8px 16px', borderRadius: '10px' }}>
                                        <Upload size={16} /> {t('Import', 'Import')}
                                    </button>
                                )}
                                <button className="btn-modern btn-secondary" onClick={() => handleExportCSV(dtInstanceRef.current, activeTab)} style={{ fontSize: '12px', padding: '8px 16px', borderRadius: '10px' }}>
                                    <FileDown size={16} /> {t('Export', 'Export')}
                                </button>
                                <input type="file" accept=".csv, .xlsx, .xls" ref={fileInputRef} style={{ display: 'none' }} onChange={handleFileUpload} />
                            </div>
                        )}
                        <div className="border-start ps-4 position-relative">
                            <button className="btn-modern btn-secondary" onClick={() => setShowColSelector(!showColSelector)} style={{ borderRadius: '10px' }}>
                                <Settings2 size={18} /> <span className="desktop-only">{t('Columns', 'Columns')}</span>
                            </button>
                            {showColSelector && (
                                <div className="premium-modal shadow-lg animate-slide-up" style={{ position: 'absolute', top: '100%', right: 0, zIndex: 1000, width: '240px', padding: '20px', marginTop: '12px', border: '1px solid rgba(0,0,0,0.08)', background: 'white', borderRadius: '20px' }}>
                                    <div className="d-flex align-items-center gap-2 mb-3">
                                        <Tag size={16} className="text-primary" />
                                        <h5 className="premium-label m-0">Display Fields</h5>
                                    </div>
                                    <div className="custom-scrollbar" style={{ maxHeight: '300px', overflowY: 'auto' }}>
                                        {Object.keys(visibleInventoryCols).map(col => (
                                            <label key={col} className="d-flex align-items-center gap-3 py-2 px-1 hover-bg-light rounded-3" style={{ cursor: 'pointer', fontSize: '13px', transition: '0.2s' }}>
                                                <input type="checkbox" className="form-check-input m-0" checked={visibleInventoryCols[col]} onChange={() => setVisibleInventoryCols(prev => ({ ...prev, [col]: !prev[col] }))} />
                                                <span style={{ fontWeight: 500, color: '#475569' }}>{col.replace(/([A-Z])/g, ' $1').replace(/^./, str => str.toUpperCase())}</span>
                                            </label>
                                        ))}
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>
                </div>

                <div style={{ minHeight: '400px' }}>
                    <div key={`${activeTab}-${JSON.stringify(visibleInventoryCols)}`} className="table-responsive">
                        <table ref={tableRef} className="premium-table mb-0" style={{ width: '100%' }}>
                            <thead>{renderTableHeaders()}</thead>
                            <tbody>{renderTableRows()}</tbody>
                        </table>
                    </div>
                </div>
            </div>

            {/* CREATE/EDIT MODAL */}
            {showModal && (
                <div className="modal-overlay">
                    <div className="modal-content premium-modal animate-slide-up" style={{ maxWidth: activeTab === 'Items' ? '800px' : '500px' }}>
                        <div className="modal-header-premium">
                            <div className="d-flex align-items-center gap-3">
                                <div className="modal-icon-box">
                                    <Settings2 size={24} />
                                </div>
                                <div>
                                    <h3 className="modal-title-premium">{(activeTab === 'Units' ? formData.unitId : formData.id) ? 'Update' : 'Create New'} {activeTab.slice(0, -1)}</h3>
                                    <p className="modal-subtitle-premium">Fill in the details for the inventory record</p>
                                </div>
                            </div>
                            <button className="close-btn-premium" onClick={() => setShowModal(false)}><X size={24} /></button>
                        </div>

                        <div className="modal-body-scroll">
                            <form id="inventoryForm" onSubmit={handleSave}>
                                <fieldset disabled={(activeTab === 'Units' ? formData.unitId : formData.id) ? !canEdit : !canAdd} style={{ border: 'none', padding: 0, margin: 0 }}>
                                    <div className="row g-4">
                                        <div className="col-12">
                                            <div className="premium-summary-card">
                                                {renderFormFields()}
                                            </div>
                                        </div>
                                    </div>
                                </fieldset>
                            </form>
                        </div>

                        <div className="modal-footer-premium">
                            <div className="d-flex justify-content-between align-items-center w-100">
                                <div>
                                    {(activeTab === 'Units' ? formData.unitId : formData.id) && canDelete && (
                                        <button type="button" className="btn-modern px-4" style={{ background: '#fee2e2', color: '#ef4444', border: '1px solid #fca5a5', borderRadius: '12px' }} onClick={() => { setShowModal(false); setDeleteId(activeTab === 'Units' ? formData.unitId : formData.id); }}>
                                            <Trash2 size={20} /> <span>Archive / Delete</span>
                                        </button>
                                    )}
                                </div>
                                <div style={{ display: 'flex', gap: '16px' }}>
                                    <button type="button" className="btn-modern btn-secondary px-4" style={{ borderRadius: '12px' }} onClick={() => setShowModal(false)}>Discard</button>
                                    {((activeTab === 'Units' ? formData.unitId : formData.id) ? canEdit : canAdd) && (
                                        <button type="submit" form="inventoryForm" disabled={isSaving} className="btn-modern btn-primary px-5" style={{ background: 'var(--odoo-primary)', boxShadow: '0 8px 16px var(--odoo-primary-shadow)', borderRadius: '12px', opacity: isSaving ? 0.65 : 1 }}>
                                            {isSaving ? 'Saving...' : ((activeTab === 'Units' ? formData.unitId : formData.id) ? 'Push Updates' : 'Commit Record')}
                                        </button>
                                    )}
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* QUICK-ADD ATTRIBUTE MODAL (Category / Model / Code / Size) */}
            {quickAddModal && (
                <div className="modal-overlay" style={{ zIndex: 10050 }}>
                    <div className="modal-content premium-modal animate-slide-up" style={{ maxWidth: '420px' }}>
                        <div className="modal-header-premium">
                            <div className="d-flex align-items-center gap-3">
                                <div className="modal-icon-box" style={{ width: '42px', height: '42px' }}>
                                    <Plus size={20} />
                                </div>
                                <div>
                                    <h3 className="modal-title-premium" style={{ fontSize: '1.1rem' }}>Add New {quickAddModal.label}</h3>
                                    <p className="modal-subtitle-premium">Create and select immediately</p>
                                </div>
                            </div>
                            <button type="button" className="close-btn-premium" onClick={() => setQuickAddModal(null)}><X size={20} /></button>
                        </div>
                        <form onSubmit={handleQuickAddSave} className="p-4">
                            <div className="form-group mb-4">
                                <label className="form-label">{quickAddModal.label} Name</label>
                                <input
                                    className="modern-input"
                                    value={quickAddName}
                                    onChange={e => setQuickAddName(e.target.value)}
                                    placeholder={`Enter ${quickAddModal.label.toLowerCase()} name...`}
                                    autoFocus
                                    required
                                />
                            </div>
                            <div className="d-flex justify-content-end gap-2">
                                <button type="button" className="btn-modern btn-secondary px-4" onClick={() => setQuickAddModal(null)}>Cancel</button>
                                <button type="submit" disabled={isQuickAdding} className="btn-modern btn-primary px-4" style={{ background: 'var(--odoo-primary)', opacity: isQuickAdding ? 0.65 : 1 }}>
                                    {isQuickAdding ? 'Saving...' : `Add ${quickAddModal.label}`}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* DELETE CONFIRMATION ALERT MODAL */}
            {deleteId !== null && (
                <div className="modal-overlay">
                    <div className="modal-content" style={{ textAlign: 'center', maxWidth: '400px' }}>
                        <div style={{ width: '64px', height: '64px', borderRadius: '50%', background: '#fee2e2', color: '#ef4444', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 20px' }}>
                            <AlertTriangle size={32} />
                        </div>
                        <h3 className="modal-title" style={{ marginBottom: '12px', fontSize: '1.4rem' }}>Confirm Deletion</h3>
                        <p style={{ color: '#64748b', marginBottom: '25px', lineHeight: '1.6' }}>
                            Are you absolutely sure you want to delete this record? This action cannot be undone and may affect associated items.
                        </p>
                        <div style={{ display: 'flex', gap: '12px' }}>
                            <button type="button" className="btn-modern btn-secondary" style={{ flex: 1 }} onClick={() => setDeleteId(null)}>Cancel</button>
                            <button type="button" className="btn-modern" style={{ flex: 1, background: '#ef4444', color: 'white', boxShadow: '0 4px 6px -1px rgba(239, 68, 68, 0.3)' }} onClick={confirmDelete}>Yes, Delete</button>
                        </div>
                    </div>
                </div>
            )}

            <style>{`
                @keyframes slideDown {
                    from { top: -50px; opacity: 0; }
                    to { top: 20px; opacity: 1; }
                }
            `}</style>

            <QRScannerModal
                isOpen={isScannerOpen}
                onClose={() => setIsScannerOpen(false)}
                onScan={handleScan}
            />

            {/* SCAN RESULT MODAL */}
            {scanResult && (
                <div className="modal-overlay">
                    <div className="modal-content" style={{ maxWidth: '450px', padding: '0', overflow: 'hidden', position: 'relative' }}>
                        <button className="action-btn" style={{ position: 'absolute', top: '15px', right: '15px', background: 'rgba(255,255,255,0.2)', color: 'white', border: 'none', borderRadius: '50%', width: '32px', height: '32px', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 10 }} onClick={() => setScanResult(null)}><X size={18} /></button>
                        <div style={{ background: 'var(--accent-color)', color: 'white', padding: '30px', textAlign: 'center' }}>
                            <div style={{ background: 'white', color: 'var(--accent-color)', width: '60px', height: '60px', borderRadius: '16px', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 15px' }}>
                                <Search size={32} />
                            </div>
                            <h3 style={{ margin: 0, fontSize: '1.5rem', fontWeight: 800 }}>Item Identified</h3>
                        </div>
                        <div style={{ padding: '30px' }}>
                            <div style={{ marginBottom: '20px', borderBottom: '1px solid #f1f5f9', paddingBottom: '15px' }}>
                                <p style={{ fontSize: '0.8rem', color: '#64748b', textTransform: 'uppercase', marginBottom: '4px' }}>Description</p>
                                <h4 style={{ fontSize: '1.2rem', fontWeight: 800, color: '#1e293b' }}>{scanResult.description}</h4>
                            </div>
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px', marginBottom: '16px' }}>
                                <div>
                                    <p style={{ fontSize: '0.8rem', color: '#64748b', textTransform: 'uppercase', marginBottom: '4px' }}>Category</p>
                                    <h5 style={{ fontWeight: 700, color: '#1e293b', margin: 0 }}>{scanResult.categoryName || '—'}</h5>
                                </div>
                                <div>
                                    <p style={{ fontSize: '0.8rem', color: '#64748b', textTransform: 'uppercase', marginBottom: '4px' }}>Model</p>
                                    <h5 style={{ fontWeight: 700, color: '#1e293b', margin: 0 }}>{scanResult.modelName || '—'}</h5>
                                </div>
                            </div>
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px', marginBottom: '16px' }}>
                                <div>
                                    <p style={{ fontSize: '0.8rem', color: '#64748b', textTransform: 'uppercase', marginBottom: '4px' }}>Unit</p>
                                    <h5 style={{ fontWeight: 700, color: '#1e293b', margin: 0 }}>{scanResult.unitName || scanResult.unitCode || '—'}</h5>
                                </div>
                                <div>
                                    <p style={{ fontSize: '0.8rem', color: '#64748b', textTransform: 'uppercase', marginBottom: '4px' }}>Price (Incl. Tax)</p>
                                    <h5 style={{ fontWeight: 800, color: '#3b82f6', margin: 0 }}>{formatNumber(getPriceWithTax(scanResult))} ETB</h5>
                                    {parseFloat(scanResult.taxAmount || 0) > 0 && (
                                        <div style={{ fontSize: '0.72rem', color: '#64748b', marginTop: '2px' }}>
                                            Base: {formatNumber(scanResult.price)} ETB + {scanResult.taxName || 'Tax'} ({formatQty(scanResult.taxAmount)}%)
                                        </div>
                                    )}
                                </div>
                            </div>
                            <div style={{ background: '#f8fafc', padding: '12px 16px', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
                                <p style={{ fontSize: '0.8rem', color: '#64748b', textTransform: 'uppercase', marginBottom: '4px' }}>Stock Available</p>
                                <h4 style={{ fontWeight: 800, color: (scanResult.qtyAvailable || 0) > 0 ? '#10b981' : '#ef4444', margin: 0 }}>
                                    {scanResult.isService ? 'SERVICE' : `${formatQty(scanResult.qtyAvailable || 0)} ${scanResult.unitName || ''}`}
                                </h4>
                            </div>
                            <div style={{ marginTop: '24px' }}>
                                <button className="btn-modern btn-primary w-100" onClick={() => setScanResult(null)}>Close Result</button>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* Adjustments View Modal */}
            {selectedAdjustment && (
                <div className="modal-overlay">
                    <div className="modal-content premium-modal animate-slide-up" style={{ maxWidth: '600px', overflow: 'hidden' }}>
                        <div className="modal-header-premium" style={{ background: '#f8fafc', padding: '20px 24px', borderBottom: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <div className="d-flex align-items-center gap-3">
                                <div className="modal-icon-box" style={{ background: 'white', border: '1px solid #e2e8f0', padding: '10px', borderRadius: '12px' }}>
                                    <Settings2 size={24} color="#1e293b" />
                                </div>
                                <div>
                                    <h2 className="modal-title m-0" style={{ fontSize: '1.2rem', fontWeight: 700, color: '#0f172a' }}>Adjustment Details</h2>
                                    <p className="m-0" style={{ fontSize: '0.85rem', color: '#64748b' }}>ID: {selectedAdjustment.id}</p>
                                </div>
                            </div>
                            <div className="d-flex align-items-center gap-2">
                                <button className="btn-modern btn-secondary d-flex align-items-center gap-2" onClick={() => {
                                    const esc = (v) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
                                    const printWindow = window.open('', '_blank');
                                    printWindow.document.write(`
                                        <html>
                                        <head>
                                            <title>Stock Adjustment - ${esc(selectedAdjustment.id)}</title>
                                            <style>
                                                body { font-family: 'Inter', Arial, sans-serif; padding: 40px; color: #1e293b; line-height: 1.6; }
                                                .header { border-bottom: 2px solid #e2e8f0; padding-bottom: 20px; margin-bottom: 30px; }
                                                .title { font-size: 24px; font-weight: bold; margin: 0; }
                                                .subtitle { color: #64748b; font-size: 14px; margin-top: 5px; }
                                                .info-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 20px; margin-bottom: 40px; }
                                                .info-box { background: #f8fafc; padding: 15px; border-radius: 8px; border: 1px solid #e2e8f0; }
                                                .label { font-size: 12px; color: #64748b; text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 5px; }
                                                .val { font-size: 16px; font-weight: 600; color: #0f172a; }
                                                .type-badge { display: inline-block; padding: 4px 12px; border-radius: 20px; font-size: 12px; font-weight: bold; }
                                                .type-inc { background: #dcfce7; color: #16a34a; }
                                                .type-dec { background: #fee2e2; color: #dc2626; }
                                            </style>
                                        </head>
                                        <body>
                                            <div class="header">
                                                <h1 class="title">Stock Adjustment</h1>
                                                <div class="subtitle">Reference: ${esc(selectedAdjustment.id)}</div>
                                            </div>
                                            <div class="info-grid">
                                                <div class="info-box">
                                                    <div class="label">Date</div>
                                                    <div class="val">${esc(new Date(selectedAdjustment.date).toLocaleString())}</div>
                                                </div>
                                                <div class="info-box">
                                                    <div class="label">Recorded By</div>
                                                    <div class="val">${esc(selectedAdjustment.userName || 'System')}</div>
                                                </div>
                                            </div>
                                            <div class="info-box" style="margin-bottom: 20px;">
                                                <div class="label">Item Description</div>
                                                <div class="val">${esc(selectedAdjustment.itemDesc)}</div>
                                            </div>
                                            <div class="info-grid">
                                                <div class="info-box">
                                                    <div class="label">Warehouse</div>
                                                    <div class="val">${esc(selectedAdjustment.warehouseName)}</div>
                                                </div>
                                                <div class="info-box">
                                                    <div class="label">Adjustment Type & Quantity</div>
                                                    <div class="val" style="display: flex; align-items: center; gap: 10px;">
                                                        <span class="type-badge ${selectedAdjustment.adjustmentType === 'Increase' ? 'type-inc' : 'type-dec'}">
                                                            ${esc((selectedAdjustment.adjustmentType || '').toUpperCase())}
                                                        </span>
                                                        <span>${esc(Number(selectedAdjustment.quantity || 0).toLocaleString())}</span>
                                                    </div>
                                                </div>
                                            </div>
                                            <div class="info-box">
                                                <div class="label">Reason</div>
                                                <div class="val" style="font-weight: normal;">${esc(selectedAdjustment.reason || 'N/A')}</div>
                                            </div>
                                        </body>
                                        </html>
                                    `);
                                    printWindow.document.close();
                                    printWindow.focus();
                                    setTimeout(() => { printWindow.print(); }, 500);
                                }} style={{ padding: '8px 16px', borderRadius: '10px' }}>
                                    <Printer size={18} /> <span className="desktop-only">Print</span>
                                </button>
                                <button className="close-btn-premium" onClick={() => setSelectedAdjustment(null)} style={{ background: 'white', border: '1px solid #e2e8f0', color: '#64748b' }}>
                                    <X size={20} />
                                </button>
                            </div>
                        </div>
                        <div className="modal-body p-4" style={{ background: 'white' }}>
                            <div className="row g-4 mb-4">
                                <div className="col-md-6">
                                    <label className="d-block mb-1 text-uppercase" style={{ fontSize: '0.7rem', fontWeight: 700, color: '#64748b', letterSpacing: '0.5px' }}>Date</label>
                                    <div style={{ fontSize: '0.95rem', fontWeight: 600, color: '#1e293b' }}>{new Date(selectedAdjustment.date).toLocaleString()}</div>
                                </div>
                                <div className="col-md-6">
                                    <label className="d-block mb-1 text-uppercase" style={{ fontSize: '0.7rem', fontWeight: 700, color: '#64748b', letterSpacing: '0.5px' }}>Recorded By</label>
                                    <div style={{ fontSize: '0.95rem', fontWeight: 600, color: '#1e293b' }}>{selectedAdjustment.userName || 'System'}</div>
                                </div>
                            </div>
                            <div className="p-3 mb-4 rounded-3" style={{ background: '#f8fafc', border: '1px solid #e2e8f0' }}>
                                <label className="d-block mb-1 text-uppercase" style={{ fontSize: '0.7rem', fontWeight: 700, color: '#64748b', letterSpacing: '0.5px' }}>Item Description</label>
                                <div style={{ fontSize: '1rem', fontWeight: 700, color: '#0f172a' }}>{selectedAdjustment.itemDesc}</div>
                            </div>
                            <div className="row g-4 mb-4">
                                <div className="col-md-6">
                                    <label className="d-block mb-1 text-uppercase" style={{ fontSize: '0.7rem', fontWeight: 700, color: '#64748b', letterSpacing: '0.5px' }}>Warehouse</label>
                                    <div style={{ fontSize: '0.95rem', fontWeight: 600, color: '#1e293b' }}>{selectedAdjustment.warehouseName}</div>
                                </div>
                                <div className="col-md-6">
                                    <label className="d-block mb-1 text-uppercase" style={{ fontSize: '0.7rem', fontWeight: 700, color: '#64748b', letterSpacing: '0.5px' }}>Type & Quantity</label>
                                    <div className="d-flex align-items-center gap-2">
                                        <span style={{
                                            background: selectedAdjustment.adjustmentType === 'Increase' ? 'rgba(16,185,129,0.15)' : 'rgba(239,68,68,0.15)',
                                            color: selectedAdjustment.adjustmentType === 'Increase' ? '#059669' : '#dc2626',
                                            padding: '4px 12px', borderRadius: '20px', fontSize: '0.75rem', fontWeight: 700
                                        }}>
                                            {(selectedAdjustment.adjustmentType || '').toUpperCase()}
                                        </span>
                                        <span style={{ fontSize: '1.1rem', fontWeight: 800, color: '#0f172a' }}>
                                            {Number(selectedAdjustment.quantity || 0).toLocaleString()}
                                        </span>
                                    </div>
                                </div>
                            </div>
                            <div className="p-3 rounded-3" style={{ background: '#f8fafc', border: '1px solid #e2e8f0' }}>
                                <label className="d-block mb-1 text-uppercase" style={{ fontSize: '0.7rem', fontWeight: 700, color: '#64748b', letterSpacing: '0.5px' }}>Reason</label>
                                <div style={{ fontSize: '0.95rem', color: '#334155', whiteSpace: 'pre-wrap' }}>{selectedAdjustment.reason || 'N/A'}</div>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default Inventory;
