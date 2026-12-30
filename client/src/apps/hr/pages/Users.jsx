import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { Plus, Trash2, X, ShieldCheck } from 'lucide-react';
import API_URL from '../config';
import DataTableWrapper from '../../../components/DataTableWrapper';
import MultiAppAccessPicker from '../../../components/MultiAppAccessPicker';

const Users = () => {
  const [users, setUsers] = useState([]);
  const [roles, setRoles] = useState([]);
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({ firstName: '', lastName: '', username: '', password: '', roleId: 2 });
  const [appAccess, setAppAccess] = useState([]);

  const loadData = async () => {
    const [uRes, rRes] = await Promise.all([
      axios.get(`${API_URL}/users`),
      axios.get(`${API_URL}/users/roles`)
    ]);
    setUsers(uRes.data || []);
    setRoles(rRes.data || []);
  };

  useEffect(() => { loadData(); }, []);

  const openNew = () => {
    setEditing(null);
    setForm({ firstName: '', lastName: '', username: '', password: '', roleId: roles[0]?.roleId || 1 });
    setAppAccess([]);
    setShowModal(true);
  };

  const openEdit = (u) => {
    setEditing(u);
    setForm({ firstName: u.firstName, lastName: u.lastName || '', username: u.username, password: '', roleId: u.roleId || 2 });
    setAppAccess([]);
    setShowModal(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      const payload = appAccess.length > 0 ? { ...form, appAccess } : form;
      if (editing) {
        await axios.put(`${API_URL}/users/${editing.id}`, payload);
      } else {
        await axios.post(`${API_URL}/users`, payload);
      }
      setShowModal(false);
      loadData();
    } catch (err) {
      alert(err.response?.data?.message || err.response?.data?.error || 'Failed to save user');
    }
  };

  const handleDelete = async (u) => {
    if (!window.confirm(`Delete user '${u.username}'?`)) return;
    try {
      await axios.delete(`${API_URL}/users/${u.id}`);
      setShowModal(false);
      loadData();
    } catch (err) {
      alert(err.response?.data?.message || 'Delete failed');
    }
  };

  return (
    <div className="page-relative-root">
      <div className="p-4">
        <div className="d-flex justify-content-between align-items-center mb-4 no-print flex-wrap gap-3">
          <div className="d-flex align-items-center gap-3">
            <div className="hr-page-header-icon"><ShieldCheck size={26} /></div>
            <div>
              <h2 className="page-title mb-0" style={{ fontWeight: 800, fontSize: '1.4rem', letterSpacing: '-0.02em' }}>
                Users &amp; System Access
              </h2>
              <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)', margin: 0 }}>Click any row to view, edit, or remove a user account</p>
            </div>
          </div>
          <button type="button" className="btn-modern btn-primary px-4 shadow-sm" style={{ borderRadius: '10px', height: '40px' }} onClick={openNew}>
            <Plus size={16} /> Add User
          </button>
        </div>

        <DataTableWrapper id="hr-users-table" exportTitle="HR_Users" dataKey={`users-${users.length}-${users.map(u => u.id + u.username).join(',')}`}>
          <thead>
            <tr>
              <th>ID</th>
              <th>Full Name</th>
              <th>Username</th>
              <th>Role</th>
              <th>Created Date</th>
            </tr>
          </thead>
          <tbody>
            {users.map(u => (
              <tr key={u.id} className="hr-clickable-row" onClick={() => openEdit(u)} title="Click to view / edit user">
                <td><span className="hr-code-pill">#{u.id}</span></td>
                <td>
                  <div className="d-flex align-items-center gap-3">
                    <div className="hr-avatar-badge">{`${(u.firstName || 'U')[0]}${(u.lastName || '')[0] || ''}`.toUpperCase()}</div>
                    <strong>{u.firstName} {u.lastName}</strong>
                  </div>
                </td>
                <td><code>{u.username}</code></td>
                <td><span className="badge bg-info text-dark" style={{ padding: '5px 10px', borderRadius: '8px' }}>{u.role || 'Staff'}</span></td>
                <td>{u.created_at ? String(u.created_at).slice(0, 10) : '—'}</td>
              </tr>
            ))}
          </tbody>
        </DataTableWrapper>
      </div>

      {showModal && (
        <div className="modal-overlay">
          <div className="modal-content" style={{ maxWidth: 460 }}>
            <div className="modal-header">
              <h3 className="modal-title">{editing ? `View / Edit User — ${editing.username}` : 'New System User'}</h3>
              <button type="button" className="modal-close" onClick={() => setShowModal(false)}><X size={18} /></button>
            </div>
            <form onSubmit={handleSubmit}>
              <div className="row g-2 mb-3">
                <div className="col-6">
                  <label className="form-label fw-bold small">First Name *</label>
                  <input className="form-control" required value={form.firstName} onChange={e => setForm({ ...form, firstName: e.target.value })} />
                </div>
                <div className="col-6">
                  <label className="form-label fw-bold small">Last Name</label>
                  <input className="form-control" value={form.lastName} onChange={e => setForm({ ...form, lastName: e.target.value })} />
                </div>
              </div>
              <div className="mb-3">
                <label className="form-label fw-bold small">Username *</label>
                <input className="form-control" required value={form.username} onChange={e => setForm({ ...form, username: e.target.value })} />
              </div>
              <div className="mb-3">
                <label className="form-label fw-bold small">Password {editing ? '(leave blank to keep current)' : '*'}</label>
                <input type="password" className="form-control" required={!editing} value={form.password} onChange={e => setForm({ ...form, password: e.target.value })} />
              </div>
              <div className="mb-3">
                <label className="form-label fw-bold small">Role</label>
                <select className="form-select" value={form.roleId} onChange={e => setForm({ ...form, roleId: Number(e.target.value) })}>
                  {roles.map(r => <option key={r.roleId} value={r.roleId}>{r.role}</option>)}
                </select>
              </div>
              <MultiAppAccessPicker currentApp="hr" value={appAccess} onChange={setAppAccess} />
              <div className="form-actions" style={{ justifyContent: editing ? 'space-between' : 'flex-end', marginTop: 14 }}>
                {editing && (
                  <button type="button" className="btn btn-sm btn-outline-danger d-inline-flex align-items-center gap-1" onClick={() => handleDelete(editing)}>
                    <Trash2 size={14} /> Delete
                  </button>
                )}
                <div className="d-flex gap-2">
                  <button type="button" className="btn-modern btn-secondary" onClick={() => setShowModal(false)}>Cancel</button>
                  <button type="submit" className="btn-modern btn-primary">{editing ? 'Update User' : 'Save User'}</button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default Users;
