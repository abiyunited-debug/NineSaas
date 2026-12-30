import React, { useState, useRef } from 'react';
import axios from 'axios';
import * as XLSX from 'xlsx';
import { X, Upload, Download } from 'lucide-react';
import API_URL from '../config';

const API_PARTNERS = `${API_URL}/partners`;

const PartnerImportModal = ({
    isOpen,
    kind = 'customer', // 'customer' | 'vendor'
    onClose,
    onSuccess,
    notify
}) => {
    const isCustomer = kind === 'customer';
    const [rows, setRows] = useState([]);
    const [fileName, setFileName] = useState('');
    const [uploading, setUploading] = useState(false);
    const [errors, setErrors] = useState([]);
    const fileRef = useRef(null);

    if (!isOpen) return null;

    const handleDownloadTemplate = () => {
        const sample = isCustomer
            ? [{ Type: 'Company', 'Customer Name': 'Abyssinia Trading PLC', 'Contact Name': 'Abebe Kebede', 'Contact Position': 'Manager', TIN: '0012345678', 'Phone 1': '+251 911-22-33-44', 'Phone 2': '', Address: 'Addis Ababa', 'Sales Rep': '', 'Telegram ID': '' }]
            : [{ Type: 'Company', 'Vendor Name': 'Ethio Supplies PLC', 'Contact Name': 'Dawit T.', 'Contact Position': 'Sales', TIN: '0098765432', 'Vendor Type': 'Wholesaler', 'Phone 1': '0911223344', 'Phone 2': '', Address: 'Addis Ababa' }];
        const ws = XLSX.utils.json_to_sheet(sample);
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, isCustomer ? 'Customers' : 'Vendors');
        XLSX.writeFile(wb, `NineInventory_${isCustomer ? 'Customers' : 'Vendors'}_Template.xlsx`);
    };

    const handleFileChange = async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        setErrors([]);
        setFileName(file.name);
        try {
            const buf = await file.arrayBuffer();
            const wb = XLSX.read(buf);
            const ws = wb.Sheets[wb.SheetNames[0]];
            const json = XLSX.utils.sheet_to_json(ws);
            setRows(json || []);
        } catch (err) {
            setErrors(['Failed to read spreadsheet file. Please upload a valid .xlsx or .csv file.']);
            setRows([]);
        }
    };

    const handleImport = async () => {
        if (rows.length === 0) return;
        setUploading(true);
        setErrors([]);
        try {
            const endpoint = isCustomer ? `${API_PARTNERS}/customers/import` : `${API_PARTNERS}/vendors/import`;
            const body = isCustomer ? { customers: rows } : { vendors: rows };
            const res = await axios.post(endpoint, body);
            notify && notify(res.data?.message || 'Import completed', 'success');
            if (res.data?.errors?.length > 0) {
                setErrors(res.data.errors);
                onSuccess && onSuccess();
            } else {
                onSuccess && onSuccess();
                onClose();
            }
        } catch (err) {
            const data = err.response?.data;
            if (Array.isArray(data?.errors) && data.errors.length > 0) {
                setErrors(data.errors);
            } else {
                setErrors([data?.message || 'Import failed']);
            }
        } finally {
            setUploading(false);
        }
    };

    return (
        <div className="modal-overlay" style={{ zIndex: 1240 }}>
            <div
                style={{
                    width: '95vw',
                    maxWidth: 640,
                    maxHeight: '88vh',
                    background: 'var(--erp-card)',
                    color: 'var(--erp-text)',
                    border: '1px solid var(--erp-border)',
                    borderRadius: 10,
                    display: 'flex',
                    flexDirection: 'column',
                    overflow: 'hidden'
                }}
            >
                <div style={{ padding: '14px 20px', background: '#1a3a3f', color: '#fff', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: '#fff' }}>
                        Bulk Import {isCustomer ? 'Customers' : 'Vendors'} (Excel / CSV)
                    </h3>
                    <button type="button" onClick={onClose} style={{ background: 'transparent', border: 'none', color: '#fff', cursor: 'pointer' }}><X size={18} /></button>
                </div>

                <div style={{ padding: '16px 20px', overflowY: 'auto', flex: 1 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginBottom: 14, flexWrap: 'wrap' }}>
                        <div>
                            <input ref={fileRef} type="file" accept=".xlsx,.xls,.csv" style={{ display: 'none' }} onChange={handleFileChange} />
                            <button type="button" className="erp-btn active" onClick={() => fileRef.current?.click()}>
                                <Upload size={13} /> Choose Spreadsheet
                            </button>
                            {fileName && <span style={{ marginLeft: 10, fontSize: 12, color: 'var(--erp-muted)' }}>{fileName} ({rows.length} rows)</span>}
                        </div>
                        <button type="button" className="erp-btn" onClick={handleDownloadTemplate}>
                            <Download size={13} /> Download Template
                        </button>
                    </div>

                    {rows.length > 0 && (
                        <div style={{ border: '1px solid var(--erp-border)', borderRadius: 6, maxHeight: 220, overflow: 'auto', marginBottom: 12 }}>
                            <table className="table table-sm mb-0" style={{ fontSize: 11.5, color: 'var(--erp-text)' }}>
                                <thead style={{ background: 'var(--erp-card-alt)', borderBottom: '1px solid var(--erp-border)' }}>
                                    <tr>
                                        {Object.keys(rows[0]).slice(0, 6).map(k => <th key={k}>{k}</th>)}
                                    </tr>
                                </thead>
                                <tbody>
                                    {rows.slice(0, 15).map((r, i) => (
                                        <tr key={i}>
                                            {Object.keys(rows[0]).slice(0, 6).map(k => <td key={k}>{String(r[k] ?? '')}</td>)}
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}

                    {errors.length > 0 && (
                        <div style={{ padding: '10px 12px', borderRadius: 6, background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.3)', fontSize: 12, color: 'var(--erp-danger)', maxHeight: 160, overflowY: 'auto' }}>
                            <div style={{ fontWeight: 700, marginBottom: 4 }}>Skipped / Validation Notes ({errors.length}):</div>
                            {errors.map((err, i) => <div key={i}>• {err}</div>)}
                        </div>
                    )}
                </div>

                <div style={{ padding: '12px 20px', background: 'var(--erp-card-alt)', borderTop: '1px solid var(--erp-border)', display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                    <button type="button" className="erp-btn" onClick={onClose}>Close</button>
                    <button type="button" className="erp-btn active" disabled={uploading || rows.length === 0} onClick={handleImport}>
                        {uploading ? 'Importing...' : `Import ${rows.length} Row(s)`}
                    </button>
                </div>
            </div>
        </div>
    );
};

export default PartnerImportModal;
