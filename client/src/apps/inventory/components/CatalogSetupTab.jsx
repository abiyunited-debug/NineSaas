import React, { useState, useMemo, useRef } from 'react';
import axios from 'axios';
import * as XLSX from 'xlsx';
import { Plus, Edit2, Trash2, Check, X, Upload, Download } from 'lucide-react';
import API_URL from '../config';
import DataTableWrapper from '../../../components/DataTableWrapper';

const API_INVENTORY = `${API_URL}/inventory`;

const LOOKUP_CONFIGS = [
    { key: 'categories', label: 'Categories', endpoint: 'categories', idField: 'id', itemCol: 'categoryId' },
    { key: 'models', label: 'Models', endpoint: 'models', idField: 'id', itemCol: 'modelId' },
    { key: 'sizes', label: 'Sizes', endpoint: 'sizes', idField: 'id', itemCol: 'sizeId' },
    { key: 'codes', label: 'Codes / SKUs', endpoint: 'codes', idField: 'id', itemCol: 'codeId' },
    { key: 'units', label: 'Units', endpoint: 'units', idField: 'unitId', itemCol: 'unitId', extraField: 'unitCode', extraLabel: 'Code' },
    { key: 'itemTypes', label: 'Item Types', endpoint: 'itemtypes', idField: 'id', itemCol: 'itemTypeId' },
    { key: 'taxes', label: 'Taxes', endpoint: 'taxes', idField: 'id', itemCol: 'taxId', extraField: 'amount', extraLabel: 'Rate (%)', extraType: 'number' }
];

const CatalogSetupTab = ({
    categories = [],
    models = [],
    sizes = [],
    codes = [],
    units = [],
    itemTypes = [],
    taxes = [],
    items = [],
    canAdd = false,
    canEdit = false,
    canDelete = false,
    onRefreshAll,
    notify
}) => {
    const [activeKey, setActiveKey] = useState('categories');
    const [newName, setNewName] = useState('');
    const [newExtra, setNewExtra] = useState('');
    const [editId, setEditId] = useState(null);
    const [editName, setEditName] = useState('');
    const [editExtra, setEditExtra] = useState('');
    const [saving, setSaving] = useState(false);
    const fileRef = useRef(null);

    const dataMap = { categories, models, sizes, codes, units, itemTypes, taxes };
    const cfg = LOOKUP_CONFIGS.find(c => c.key === activeKey) || LOOKUP_CONFIGS[0];
    const rows = dataMap[activeKey] || [];

    const usageCounts = useMemo(() => {
        const m = new Map();
        for (const it of items || []) {
            const k = it[cfg.itemCol];
            if (k !== null && k !== undefined) {
                m.set(String(k), (m.get(String(k)) || 0) + 1);
            }
        }
        return m;
    }, [items, cfg.itemCol]);

    const handleAdd = async (e) => {
        e.preventDefault();
        if (!newName.trim()) return;
        setSaving(true);
        try {
            const body = { name: newName.trim() };
            if (cfg.extraField) body[cfg.extraField] = cfg.extraType === 'number' ? (parseFloat(newExtra) || 0) : (newExtra.trim() || '');
            await axios.post(`${API_INVENTORY}/${cfg.endpoint}`, body);
            setNewName('');
            setNewExtra('');
            notify && notify(`${cfg.label} entry added`, 'success');
            onRefreshAll && onRefreshAll();
        } catch (err) {
            notify && notify(err.response?.data?.error || 'Failed to add entry', 'error');
        } finally {
            setSaving(false);
        }
    };

    const handleUpdate = async (rowId) => {
        if (!editName.trim()) return;
        setSaving(true);
        try {
            const body = { name: editName.trim() };
            if (cfg.extraField) body[cfg.extraField] = cfg.extraType === 'number' ? (parseFloat(editExtra) || 0) : (editExtra.trim() || '');
            await axios.put(`${API_INVENTORY}/${cfg.endpoint}/${rowId}`, body);
            setEditId(null);
            notify && notify(`${cfg.label} entry updated`, 'success');
            onRefreshAll && onRefreshAll();
        } catch (err) {
            notify && notify(err.response?.data?.error || 'Failed to update entry', 'error');
        } finally {
            setSaving(false);
        }
    };

    const handleDelete = async (rowId) => {
        try {
            await axios.delete(`${API_INVENTORY}/${cfg.endpoint}/${rowId}`);
            notify && notify('Entry deleted', 'success');
            onRefreshAll && onRefreshAll();
        } catch (err) {
            notify && notify(err.response?.data?.error || 'Cannot delete entry', 'error');
        }
    };

    const handleExportCsv = () => {
        const exportRows = rows.map(r => {
            const obj = { ID: r[cfg.idField], Name: r.name };
            if (cfg.extraField) obj[cfg.extraLabel] = r[cfg.extraField] ?? '';
            obj.LinkedItems = usageCounts.get(String(r[cfg.idField])) || 0;
            return obj;
        });
        const ws = XLSX.utils.json_to_sheet(exportRows);
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, cfg.label.slice(0, 28));
        XLSX.writeFile(wb, `NineInventory_${cfg.endpoint}.csv`);
    };

    const handleImport = async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        try {
            const buf = await file.arrayBuffer();
            const wb = XLSX.read(buf);
            const ws = wb.Sheets[wb.SheetNames[0]];
            const json = XLSX.utils.sheet_to_json(ws);
            const payload = json.map(r => {
                const obj = { name: r.Name || r.name || '' };
                if (cfg.extraField) obj[cfg.extraField] = r[cfg.extraLabel] ?? r[cfg.extraField] ?? (cfg.extraType === 'number' ? 0 : '');
                return obj;
            }).filter(r => r.name);
            if (!payload.length) return;
            await axios.post(`${API_INVENTORY}/${cfg.endpoint}/bulk`, payload);
            notify && notify(`Imported ${payload.length} ${cfg.label}`, 'success');
            onRefreshAll && onRefreshAll();
        } catch (err) {
            notify && notify(err.response?.data?.error || 'Import failed', 'error');
        } finally {
            e.target.value = '';
        }
    };

    return (
        <div style={{ display: 'grid', gridTemplateColumns: '230px 1fr', gap: 14, alignItems: 'start' }}>
            {/* Left Pane: 7 Master Lookup Tables */}
            <div className="erp-card" style={{ padding: 6 }}>
                {LOOKUP_CONFIGS.map(c => {
                    const count = (dataMap[c.key] || []).length;
                    const active = c.key === activeKey;
                    return (
                        <button
                            key={c.key}
                            type="button"
                            onClick={() => { setActiveKey(c.key); setEditId(null); setNewName(''); setNewExtra(''); }}
                            style={{
                                width: '100%',
                                display: 'flex',
                                justifyContent: 'space-between',
                                alignItems: 'center',
                                padding: '9px 12px',
                                border: 'none',
                                borderRadius: 6,
                                marginBottom: 2,
                                cursor: 'pointer',
                                fontSize: 13,
                                fontWeight: active ? 700 : 600,
                                background: active ? 'var(--erp-accent-tint)' : 'transparent',
                                color: active ? 'var(--erp-accent-dk)' : 'var(--erp-text)',
                                textAlign: 'left'
                            }}
                        >
                            <span>{c.label}</span>
                            <span className="tabular-nums" style={{ fontSize: 11.5, color: 'var(--erp-muted)' }}>{count}</span>
                        </button>
                    );
                })}
            </div>

            {/* Right Pane: Inline Add + DataTable */}
            <div>
                <div className="erp-filter-bar" style={{ justifyContent: 'space-between', marginBottom: 10 }}>
                    {canAdd ? (
                        <form onSubmit={handleAdd} style={{ display: 'inline-flex', gap: 6, flex: 1, flexWrap: 'wrap', alignItems: 'center' }}>
                            <input
                                type="text"
                                className="erp-input"
                                style={{ minWidth: 180, flex: '1 1 180px', maxWidth: 280 }}
                                placeholder={`New ${cfg.label} name...`}
                                value={newName}
                                onChange={e => setNewName(e.target.value)}
                                required
                            />
                            {cfg.extraField && (
                                <input
                                    type={cfg.extraType || 'text'}
                                    step="any"
                                    className="erp-input tabular-nums"
                                    style={{ width: 110 }}
                                    placeholder={cfg.extraLabel}
                                    value={newExtra}
                                    onChange={e => setNewExtra(e.target.value)}
                                />
                            )}
                            <button type="submit" className="erp-btn active" disabled={saving}>
                                <Plus size={13} /> Add
                            </button>
                        </form>
                    ) : <div />}

                    <div style={{ display: 'inline-flex', gap: 6 }}>
                        {canAdd && (
                            <>
                                <input ref={fileRef} type="file" accept=".csv,.xlsx,.xls" style={{ display: 'none' }} onChange={handleImport} />
                                <button type="button" className="erp-btn" onClick={() => fileRef.current?.click()}><Upload size={13} /> Import</button>
                            </>
                        )}
                        <button type="button" className="erp-btn" onClick={handleExportCsv}><Download size={13} /> CSV</button>
                    </div>
                </div>

                <DataTableWrapper
                    id={`inv-setup-${activeKey}-dt`}
                    dataKey={`inv-setup-${activeKey}-${rows.length}-${editId || ''}`}
                    pageLength={15}
                    order={[[0, 'asc']]}
                    exportTitle={`Catalog_Setup_${cfg.endpoint}`}
                >
                    <thead>
                        <tr>
                            <th>Name</th>
                            {cfg.extraField && <th className="text-end">{cfg.extraLabel}</th>}
                            <th className="text-end">Linked Items</th>
                            <th className="text-end">Actions</th>
                        </tr>
                    </thead>
                    <tbody className="tabular-nums">
                        {rows.map(r => {
                            const rid = r[cfg.idField];
                            const linked = usageCounts.get(String(rid)) || 0;
                            const isRowEditing = String(editId) === String(rid);
                            return (
                                <tr key={rid}>
                                    <td>
                                        {isRowEditing ? (
                                            <input type="text" className="erp-input" value={editName} onChange={e => setEditName(e.target.value)} autoFocus />
                                        ) : (
                                            <span style={{ fontWeight: 600 }}>{r.name}</span>
                                        )}
                                    </td>
                                    {cfg.extraField && (
                                        <td className="text-end">
                                            {isRowEditing ? (
                                                <input type={cfg.extraType || 'text'} step="any" className="erp-input text-end" style={{ width: 90 }} value={editExtra} onChange={e => setEditExtra(e.target.value)} />
                                            ) : (
                                                <span>{cfg.extraType === 'number' ? `${r[cfg.extraField] ?? 0}%` : (r[cfg.extraField] || '—')}</span>
                                            )}
                                        </td>
                                    )}
                                    <td className="text-end" data-order={linked} style={{ color: linked > 0 ? 'var(--erp-accent-dk)' : 'var(--erp-muted)', fontWeight: linked > 0 ? 700 : 400 }}>
                                        {linked}
                                    </td>
                                    <td className="text-end">
                                        <div style={{ display: 'inline-flex', gap: 5 }}>
                                            {isRowEditing ? (
                                                <>
                                                    <button type="button" className="erp-btn active" style={{ padding: '3px 7px' }} onClick={() => handleUpdate(rid)}><Check size={12} /></button>
                                                    <button type="button" className="erp-btn" style={{ padding: '3px 7px' }} onClick={() => setEditId(null)}><X size={12} /></button>
                                                </>
                                            ) : (
                                                <>
                                                    {canEdit && (
                                                        <button type="button" className="erp-btn" style={{ padding: '3px 7px' }} onClick={() => { setEditId(rid); setEditName(r.name || ''); setEditExtra(cfg.extraField ? String(r[cfg.extraField] ?? '') : ''); }}>
                                                            <Edit2 size={12} />
                                                        </button>
                                                    )}
                                                    {canDelete && (
                                                        <button
                                                            type="button"
                                                            className="erp-btn"
                                                            style={{ padding: '3px 7px', color: linked > 0 ? 'var(--erp-muted)' : 'var(--erp-danger)', opacity: linked > 0 ? 0.45 : 1, cursor: linked > 0 ? 'not-allowed' : 'pointer' }}
                                                            disabled={linked > 0}
                                                            title={linked > 0 ? `In use by ${linked} item(s)` : 'Delete'}
                                                            onClick={() => handleDelete(rid)}
                                                        >
                                                            <Trash2 size={12} />
                                                        </button>
                                                    )}
                                                </>
                                            )}
                                        </div>
                                    </td>
                                </tr>
                            );
                        })}
                    </tbody>
                </DataTableWrapper>
            </div>
        </div>
    );
};

export default CatalogSetupTab;
