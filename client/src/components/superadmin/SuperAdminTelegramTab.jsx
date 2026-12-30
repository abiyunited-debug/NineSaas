import React, { useState, useEffect } from 'react';
import { Send, RefreshCw, Plus, AlertTriangle } from 'lucide-react';
import { formatERPDate } from '../../utils/calendarMode';

const SuperAdminTelegramTab = ({
    settings,
    canEdit = false,
    busy = false,
    detectedChats = [],
    detectWarning = '',
    calendarMode = 'GC',
    onSave,
    onTest,
    onDetectChats
}) => {
    const [form, setForm] = useState({
        telegram_bot_token: '',
        clear_bot_token: false,
        telegram_chat_id: '',
        notify_on_new_app_request: true,
        notify_on_new_user: true,
        notify_on_approve: true,
        notify_on_expiring_license: true
    });

    useEffect(() => {
        if (settings) {
            setForm({
                telegram_bot_token: '',
                clear_bot_token: false,
                telegram_chat_id: settings.telegram_chat_id || '',
                notify_on_new_app_request: settings.notify_on_new_app_request !== false,
                notify_on_new_user: settings.notify_on_new_user !== false,
                notify_on_approve: settings.notify_on_approve !== false,
                notify_on_expiring_license: settings.notify_on_expiring_license !== false
            });
        }
    }, [settings]);

    const addChatId = (idStr) => {
        const current = String(form.telegram_chat_id || '').split(/[\s,;]+/).map(s => s.trim()).filter(Boolean);
        if (!current.includes(idStr)) current.push(idStr);
        setForm(f => ({ ...f, telegram_chat_id: current.join(', ') }));
    };

    return (
        <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr', gap: 18 }}>
            <form onSubmit={(e) => { e.preventDefault(); onSave(form); }} className="erp-card" style={{ padding: 18 }}>
                <div style={{ fontSize: 14, fontWeight: 800, marginBottom: 12, display: 'flex', alignItems: 'center', gap: 7 }}>
                    <Send size={16} style={{ color: 'var(--erp-accent-dk)' }} /> Platform Telegram Alert Settings
                </div>

                {/* Masked Token Status */}
                <div style={{ padding: '10px 12px', borderRadius: 8, background: 'var(--erp-card-alt)', border: '1px solid var(--erp-border)', marginBottom: 12, fontSize: 12.5 }}>
                    <div style={{ fontSize: 11, color: 'var(--erp-muted)' }}>Stored Bot Token</div>
                    <div className="tabular-nums" style={{ fontWeight: 700, marginTop: 2 }}>
                        {settings?.has_bot_token ? `Stored: ${settings.telegram_bot_token_masked}` : 'No bot token stored'}
                        {settings?.bot_username ? ` (@${settings.bot_username})` : ''}
                    </div>
                    {settings?.last_tested_at && (
                        <div style={{ fontSize: 11, color: 'var(--erp-muted)', marginTop: 2 }}>
                            Last test alert: {formatERPDate(settings.last_tested_at, calendarMode)}
                        </div>
                    )}
                </div>

                <div className="mb-3">
                    <label className="erp-field-label">Replace Bot Token (Write-Only — Leave blank to preserve)</label>
                    <input
                        type="password"
                        className="erp-input w-100"
                        disabled={form.clear_bot_token}
                        value={form.telegram_bot_token}
                        onChange={e => setForm(f => ({ ...f, telegram_bot_token: e.target.value }))}
                        placeholder={settings?.has_bot_token ? 'Leave blank to keep stored token' : 'Paste BotFather token'}
                    />
                    {settings?.has_bot_token && (
                        <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, marginTop: 6, fontSize: 12, color: 'var(--erp-danger)', cursor: 'pointer' }}>
                            <input type="checkbox" checked={form.clear_bot_token} onChange={e => setForm(f => ({ ...f, clear_bot_token: e.target.checked, telegram_bot_token: '' }))} />
                            <span>Clear stored token on save</span>
                        </label>
                    )}
                </div>

                <div className="mb-3">
                    <label className="erp-field-label">Admin Chat IDs (Comma-separated)</label>
                    <input
                        className="erp-input w-100 tabular-nums"
                        value={form.telegram_chat_id}
                        onChange={e => setForm(f => ({ ...f, telegram_chat_id: e.target.value }))}
                        placeholder="e.g. 123456789, -1009876543210"
                    />
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 7, fontSize: 12.5, marginBottom: 16 }}>
                    <label style={{ display: 'flex', alignItems: 'center', gap: 7, cursor: 'pointer' }}>
                        <input type="checkbox" checked={form.notify_on_new_app_request} onChange={e => setForm(f => ({ ...f, notify_on_new_app_request: e.target.checked }))} />
                        <span>Notify on new workspace registrations / requests</span>
                    </label>
                    <label style={{ display: 'flex', alignItems: 'center', gap: 7, cursor: 'pointer' }}>
                        <input type="checkbox" checked={form.notify_on_approve} onChange={e => setForm(f => ({ ...f, notify_on_approve: e.target.checked }))} />
                        <span>Notify on workspace approvals &amp; provisioning</span>
                    </label>
                    <label style={{ display: 'flex', alignItems: 'center', gap: 7, cursor: 'pointer' }}>
                        <input type="checkbox" checked={form.notify_on_new_user} onChange={e => setForm(f => ({ ...f, notify_on_new_user: e.target.checked }))} />
                        <span>Notify when new SuperAdmin portal users are created</span>
                    </label>
                    <label style={{ display: 'flex', alignItems: 'center', gap: 7, cursor: 'pointer' }}>
                        <input type="checkbox" checked={form.notify_on_expiring_license} onChange={e => setForm(f => ({ ...f, notify_on_expiring_license: e.target.checked }))} />
                        <span>Notify on expiring tenant licenses</span>
                    </label>
                </div>

                {canEdit && (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                        <button type="submit" className="erp-btn active" disabled={busy}>Save Settings</button>
                        <button type="button" className="erp-btn" disabled={busy} onClick={() => onTest(form)}>Send Test Alert</button>
                    </div>
                )}
            </form>

            {/* Detect Recent Chats Panel */}
            <div className="erp-card" style={{ padding: 18 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                    <div style={{ fontSize: 14, fontWeight: 800 }}>Detect Recent Chats</div>
                    {canEdit && (
                        <button type="button" className="erp-btn" disabled={busy} onClick={() => onDetectChats(form.telegram_bot_token, false)}>
                            <RefreshCw size={13} /> Detect Chats
                        </button>
                    )}
                </div>

                {detectWarning && (
                    <div style={{ padding: '10px 12px', borderRadius: 6, marginBottom: 12, background: 'rgba(217,119,6,0.12)', border: '1px solid rgba(217,119,6,0.4)', fontSize: 12 }}>
                        <div style={{ display: 'flex', gap: 6, alignItems: 'flex-start', color: '#d97706', fontWeight: 600 }}>
                            <AlertTriangle size={14} style={{ flexShrink: 0, marginTop: 2 }} />
                            <span>{detectWarning}</span>
                        </div>
                    </div>
                )}

                {detectedChats.length === 0 ? (
                    <div style={{ fontSize: 12.5, color: 'var(--erp-muted)' }}>
                        Send <code>/start</code> to your bot from Telegram, then click <strong>Detect Chats</strong> to list recent Chat IDs safely without disturbing active webhooks.
                    </div>
                ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                        {detectedChats.map(c => (
                            <div key={c.chatId} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 10px', borderRadius: 6, border: '1px solid var(--erp-border)', background: 'var(--erp-card-alt)' }}>
                                <div>
                                    <div style={{ fontWeight: 700, fontSize: 12.5 }}>{c.label} <span style={{ fontWeight: 400, color: 'var(--erp-muted)' }}>({c.type})</span></div>
                                    <div className="tabular-nums" style={{ fontSize: 11.5, color: 'var(--erp-muted)' }}>ID: {c.chatId} · {c.lastMessage}</div>
                                </div>
                                <button type="button" className="erp-btn" style={{ padding: '4px 9px', fontSize: 11.5 }} onClick={() => addChatId(c.chatId)}>
                                    <Plus size={12} /> Add ID
                                </button>
                            </div>
                        ))}
                    </div>
                )}
            </div>
        </div>
    );
};

export default SuperAdminTelegramTab;
