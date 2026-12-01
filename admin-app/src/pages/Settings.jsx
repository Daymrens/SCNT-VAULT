import React, { useState, useEffect, useCallback } from 'react';
import {
  doc, getDoc, setDoc, collection, getDocs, updateDoc, orderBy, query,
  onSnapshot, serverTimestamp, addDoc, deleteDoc
} from 'firebase/firestore';
import { db } from '../firebase/firebase';
import { useAuth } from '../contexts/AuthContext';
import {
  FaSave, FaSyncAlt, FaDownload, FaUsers, FaCog, FaClipboardList,
  FaExclamationTriangle, FaTimes, FaCheck, FaShieldAlt, FaUserCog,
  FaArrowUp, FaArrowDown,
  FaGlobe, FaLock, FaUnlock, FaTag, FaPlus, FaTrash, FaEdit, FaImages, FaUpload, FaHandshake
} from 'react-icons/fa';
import {
  inputStyle, labelStyle, btnPrimary, btnDanger, btnGhost, btnGhostActive,
  disabled, modalOverlay, modalBox, cardStyle, panelHeadStyle,
  monoStyle, numStyle, mutedStyle, formatPrice, ROLE_STYLES,
} from '../ui';

const DEFAULT_SETTINGS = {
  storeName: 'SCNT Vault',
  costPrice: '',
  sellingPrice: '',
  resellerPrice: '',
  price60ml: '',
  cost60ml: '',
  lowStockThreshold: 5,
  testerKitPcs: '',
  testerKitPrice: '',
  paymentMethods: '',
  loyaltyTiers: {
    vipThreshold: 1000,
    goldThreshold: 500,
    silverThreshold: 200,
  },
};

/* Small layout-only helpers. Control, surface and formatting primitives come
   from ../ui so this screen stays in step with the rest of the admin. */
const loadingStyle = { color: 'var(--muted)', fontSize: 13 };
const hintStyle = { color: 'var(--muted)', fontSize: 12 };
const linkStyle = { color: 'var(--brand-ink)', fontWeight: 600, fontSize: 13, textDecoration: 'none' };
const tableStyle = { width: '100%', borderCollapse: 'collapse', fontSize: 13 };
const rowStyle = { borderBottom: '1px solid var(--line-soft)' };
const thStyle = {
  padding: '11px 14px', textAlign: 'left', color: 'var(--muted)',
  fontSize: 10, fontWeight: 700, textTransform: 'uppercase',
  letterSpacing: '0.08em', whiteSpace: 'nowrap',
};
const tdStyle = { padding: '12px 14px', color: 'var(--muted)', fontSize: 12 };
const tdStrongStyle = { ...tdStyle, color: 'var(--text)', fontWeight: 650 };
const badgeStyle = {
  display: 'inline-block', padding: '3px 10px', borderRadius: 'var(--r-pill)',
  fontSize: 11, fontWeight: 700, textTransform: 'uppercase',
};
const modalStyle = { ...modalBox, padding: 24 };
const modalTitleStyle = {
  margin: 0, color: 'var(--text)', fontFamily: 'var(--font-display)',
  fontSize: 17, fontWeight: 600, letterSpacing: '-0.015em',
};
const closeIconStyle = {
  background: 'transparent', border: 'none', color: 'var(--muted)',
  cursor: 'pointer', display: 'inline-flex', padding: 4,
};
const numericInputStyle = { ...inputStyle, ...numStyle };

function Section({ title, icon, children, aside, tone }) {
  const danger = tone === 'danger';
  return (
    <section style={{ ...cardStyle, marginBottom: 16, overflow: 'hidden' }}>
      <div style={{ ...panelHeadStyle, flexWrap: 'wrap', gap: 10 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
          <span style={{ color: danger ? 'var(--danger-ink)' : 'var(--brand-ink)', fontSize: 16, display: 'inline-flex' }}>
            {icon}
          </span>
          <h2 style={{
            margin: 0, color: danger ? 'var(--danger-ink)' : 'var(--text)',
            fontFamily: 'var(--font-display)', fontSize: 17, fontWeight: 600,
            letterSpacing: '-0.015em', lineHeight: 1.2,
          }}>{title}</h2>
        </div>
        {aside && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>{aside}</div>
        )}
      </div>
      <div style={{ padding: 16 }}>{children}</div>
    </section>
  );
}

function FieldGroup({ label, children }) {
  return (
    <div style={{ marginBottom: 16 }}>
      <label style={labelStyle}>{label}</label>
      {children}
    </div>
  );
}

function Toast({ message, type, onClose }) {
  const tone = type === 'success'
    ? { bg: 'var(--success-soft)', color: 'var(--success-ink)' }
    : type === 'error'
      ? { bg: 'var(--danger-soft)', color: 'var(--danger-ink)' }
      : { bg: 'var(--info-soft)', color: 'var(--info)' };
  return (
    <div className="admin-modal-panel" style={{
      position: 'fixed', top: 20, right: 20, zIndex: 2000,
      background: tone.bg, border: '1px solid var(--line)', borderRadius: 'var(--r-sm)',
      padding: '12px 16px', display: 'flex', alignItems: 'center', gap: 10,
      color: tone.color, fontWeight: 600, fontSize: 13, boxShadow: 'var(--sh-sm)',
    }}>
      {type === 'success'
        ? <FaCheck size={14} />
        : type === 'error'
          ? <FaExclamationTriangle size={14} />
          : <FaShieldAlt size={14} />}
      <span>{message}</span>
      <button type="button" onClick={onClose} aria-label="Dismiss message"
        style={{ ...closeIconStyle, color: 'inherit', marginLeft: 4 }}>
        <FaTimes size={14} />
      </button>
    </div>
  );
}

/* ─── Business Settings Tab ─── */
function BusinessSettings({ userRole }) {
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState(null);

  useEffect(() => {
    async function load() {
      try {
        const snap = await getDoc(doc(db, 'settings', 'business'));
        if (snap.exists()) setSettings({ ...DEFAULT_SETTINGS, ...snap.data() });
      } catch (e) { console.error(e); }
      setLoading(false);
    }
    load();
  }, []);

  const handleChange = (field, value) => setSettings(prev => ({ ...prev, [field]: value }));

  const handleLoyaltyChange = (field, value) => setSettings(prev => ({
    ...prev,
    loyaltyTiers: { ...prev.loyaltyTiers, [field]: value },
  }));

  const handleSave = async () => {
    setSaving(true);
    try {
      await setDoc(doc(db, 'settings', 'business'), settings, { merge: true });
      setToast({ message: 'Settings saved successfully', type: 'success' });
    } catch (e) {
      setToast({ message: 'Failed to save settings', type: 'error' });
    }
    setSaving(false);
    setTimeout(() => setToast(null), 3000);
  };

  const handleReset = async () => {
    if (!window.confirm('Reset all settings to defaults? This cannot be undone.')) return;
    setSaving(true);
    try {
      await setDoc(doc(db, 'settings', 'business'), DEFAULT_SETTINGS);
      setSettings(DEFAULT_SETTINGS);
      setToast({ message: 'Settings reset to defaults', type: 'success' });
    } catch (e) {
      setToast({ message: 'Failed to reset settings', type: 'error' });
    }
    setSaving(false);
    setTimeout(() => setToast(null), 3000);
  };

  const handleExport = async () => {
    try {
      const collections = ['products', 'orders', 'contacts', 'customers', 'users'];
      const exportData = { settings, exportedAt: new Date().toISOString() };
      for (const col of collections) {
        const snap = await getDocs(collection(db, col));
        exportData[col] = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      }
      const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `scnt-vault-export-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      setToast({ message: 'Data exported successfully', type: 'success' });
    } catch (e) {
      setToast({ message: 'Failed to export data', type: 'error' });
    }
    setTimeout(() => setToast(null), 3000);
  };

  if (loading) return <p style={loadingStyle}>Loading settings...</p>;

  const isOwnerOrManager = userRole === 'owner' || userRole === 'manager';

  return (
    <div>
      {toast && <Toast {...toast} onClose={() => setToast(null)} />}

      <Section title="Store Information" icon={<FaCog size={16} />}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 16 }}>
          <FieldGroup label="Store Name">
            <input style={disabled(inputStyle, !isOwnerOrManager)} value={settings.storeName}
              onChange={e => handleChange('storeName', e.target.value)}
              disabled={!isOwnerOrManager} placeholder="SCNT Vault" />
          </FieldGroup>
        </div>
      </Section>

      <Section title="Default Prices" icon={<FaCog size={16} />}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 16 }}>
          {[
            { key: 'costPrice', label: 'Cost Price (₱)' },
            { key: 'sellingPrice', label: 'Selling Price (₱)' },
            { key: 'resellerPrice', label: 'Reseller Price (₱)' },
            { key: 'price60ml', label: 'Price 60ml (₱)' },
            { key: 'cost60ml', label: 'Cost 60ml (₱)' },
          ].map(({ key, label }) => (
            <FieldGroup key={key} label={label}>
              <input style={disabled(numericInputStyle, !isOwnerOrManager)} type="number" value={settings[key]}
                onChange={e => handleChange(key, e.target.value)}
                disabled={!isOwnerOrManager} placeholder="0.00" />
            </FieldGroup>
          ))}
        </div>
      </Section>

      <Section title="Stock & Tester Kit" icon={<FaCog size={16} />}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 16 }}>
          <FieldGroup label="Low Stock Threshold">
            <input style={disabled(numericInputStyle, !isOwnerOrManager)} type="number" value={settings.lowStockThreshold}
              onChange={e => handleChange('lowStockThreshold', parseInt(e.target.value) || 0)}
              disabled={!isOwnerOrManager} />
          </FieldGroup>
          <FieldGroup label="Tester Kit Pieces">
            <input style={disabled(numericInputStyle, !isOwnerOrManager)} type="number" value={settings.testerKitPcs}
              onChange={e => handleChange('testerKitPcs', e.target.value)}
              disabled={!isOwnerOrManager} placeholder="0" />
          </FieldGroup>
          <FieldGroup label="Tester Kit Price (₱)">
            <input style={disabled(numericInputStyle, !isOwnerOrManager)} type="number" value={settings.testerKitPrice}
              onChange={e => handleChange('testerKitPrice', e.target.value)}
              disabled={!isOwnerOrManager} placeholder="0.00" />
          </FieldGroup>
        </div>
      </Section>

      <Section title="Payment Methods" icon={<FaCog size={16} />}>
        <FieldGroup label="Accepted payment methods">
          <input style={disabled(inputStyle, !isOwnerOrManager)} value={settings.paymentMethods}
            onChange={e => handleChange('paymentMethods', e.target.value)}
            disabled={!isOwnerOrManager} placeholder="Cash, Card, Bank Transfer" />
        </FieldGroup>
      </Section>

      <Section title="Loyalty Tiers" icon={<FaCog size={16} />}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 16 }}>
          {[
            { key: 'silverThreshold', label: 'Silver Threshold (spend ₱)' },
            { key: 'goldThreshold', label: 'Gold Threshold (spend ₱)' },
            { key: 'vipThreshold', label: 'VIP Threshold (spend ₱)' },
          ].map(({ key, label }) => (
            <FieldGroup key={key} label={label}>
              <input style={disabled(numericInputStyle, !isOwnerOrManager)} type="number" value={settings.loyaltyTiers[key]}
                onChange={e => handleLoyaltyChange(key, parseInt(e.target.value) || 0)}
                disabled={!isOwnerOrManager} />
            </FieldGroup>
          ))}
        </div>
      </Section>

      {isOwnerOrManager && (
        <div style={{ display: 'flex', gap: 12, marginTop: 8 }}>
          <button style={disabled(btnPrimary, saving)} onClick={handleSave} disabled={saving}>
            <FaSave size={14} /> {saving ? 'Saving…' : 'Save Settings'}
          </button>
        </div>
      )}

      <Section tone="danger" title="Danger Zone" icon={<FaExclamationTriangle size={16} />}>
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
          <button style={disabled(btnDanger, saving)} onClick={handleReset} disabled={saving}>
            <FaSyncAlt size={14} /> Reset to Defaults
          </button>
          <button style={btnGhost} onClick={handleExport}>
            <FaDownload size={14} /> Export All Data as JSON
          </button>
        </div>
      </Section>
    </div>
  );
}

/* ─── User Management Tab ─── */
function UserManagement({ currentUserUid, userRole }) {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState(null);
  const [roleModal, setRoleModal] = useState(null);

  const loadUsers = useCallback(async () => {
    try {
      const snap = await getDocs(collection(db, 'users'));
      setUsers(snap.docs.map(d => ({ uid: d.id, ...d.data() })));
    } catch (e) { console.error(e); }
    setLoading(false);
  }, []);

  useEffect(() => { loadUsers(); }, [loadUsers]);

  const handleRoleChange = async (uid, newRole) => {
    if (uid === currentUserUid) {
      setToast({ message: "You cannot change your own role", type: 'error' });
      setTimeout(() => setToast(null), 3000);
      return;
    }
    try {
      await updateDoc(doc(db, 'users', uid), { role: newRole });
      setUsers(prev => prev.map(u => u.uid === uid ? { ...u, role: newRole } : u));
      setRoleModal(null);
      setToast({ message: `Role updated to ${newRole}`, type: 'success' });
    } catch (e) {
      setToast({ message: 'Failed to update role', type: 'error' });
    }
    setTimeout(() => setToast(null), 3000);
  };

  if (loading) return <p style={loadingStyle}>Loading users...</p>;

  const isOwner = userRole === 'owner';

  return (
    <div>
      {toast && <Toast {...toast} onClose={() => setToast(null)} />}

      <Section title="Team Members" icon={<FaUsers size={16} />}
        aside={<span style={{ ...mutedStyle, ...numStyle, fontSize: 12 }}>{users.length} users</span>}>
        <div style={{ overflowX: 'auto' }}>
          <table style={tableStyle}>
            <thead>
              <tr style={rowStyle}>
                {['Name', 'Email', 'Role', 'Status', ...(isOwner ? ['Actions'] : [])].map(h => (
                  <th key={h} scope="col" style={thStyle}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {users.map(user => {
                const role = ROLE_STYLES[user.role] || ROLE_STYLES.employee;
                return (
                  <tr key={user.uid} style={rowStyle}
                    onMouseEnter={e => e.currentTarget.style.background = 'var(--panel-2)'}
                    onMouseLeave={e => e.currentTarget.style.background = 'transparent'}>
                    <td style={tdStrongStyle}>{user.name || user.displayName || '—'}</td>
                    <td style={tdStyle}>{user.email}</td>
                    <td style={tdStyle}>
                      <span style={{
                        ...badgeStyle, background: role.bg, color: role.color,
                        border: '1px solid var(--line)',
                      }}>
                        {user.role === 'owner' && <FaShieldAlt size={12} style={{ marginRight: 4, verticalAlign: -1 }} />}
                        {user.role || 'employee'}
                      </span>
                    </td>
                    <td style={tdStyle}>
                      <span style={{
                        display: 'inline-block', width: 8, height: 8, borderRadius: '50%',
                        background: user.status === 'active' ? 'var(--success)' : 'var(--danger)',
                        marginRight: 6,
                      }} />
                      <span style={{ ...mutedStyle, fontSize: 12 }}>{user.status || 'active'}</span>
                    </td>
                    {isOwner && (
                      <td style={tdStyle}>
                        <button style={disabled(btnGhost, user.role === 'owner')} onClick={() => setRoleModal(user)}
                          disabled={user.role === 'owner'}>
                          <FaUserCog size={14} /> {user.role === 'owner' ? 'Owner' : 'Change Role'}
                        </button>
                      </td>
                    )}
                  </tr>
                );
              })}
              {users.length === 0 && (
                <tr><td colSpan={5} style={{ padding: 32, textAlign: 'center', color: 'var(--muted)' }}>No users found</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </Section>

      {/* Role Picker Modal */}
      {roleModal && (
        <div className="admin-modal-scrim" style={modalOverlay} onClick={() => setRoleModal(null)}>
          <div className="admin-modal-panel" style={{ ...modalStyle, width: 380 }} onClick={e => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20, gap: 12 }}>
              <h3 style={modalTitleStyle}>Change Role</h3>
              <button type="button" onClick={() => setRoleModal(null)} aria-label="Close" style={closeIconStyle}>
                <FaTimes size={16} />
              </button>
            </div>
            <p style={{ ...mutedStyle, fontSize: 13, marginBottom: 16 }}>
              Assigning role to <strong style={{ color: 'var(--text)' }}>{roleModal.name || roleModal.email}</strong>
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {['manager', 'employee'].map(r => {
                const rs = ROLE_STYLES[r];
                const isActive = roleModal.role === r;
                return (
                  <button key={r} onClick={() => handleRoleChange(roleModal.uid, r)}
                    style={{
                      display: 'flex', alignItems: 'center', gap: 10, padding: '12px 16px',
                      borderRadius: 'var(--r-sm)',
                      border: `1px solid ${isActive ? 'var(--brand)' : 'var(--line)'}`,
                      background: isActive ? rs.bg : 'transparent', cursor: 'pointer',
                      transition: 'background-color var(--dur-fast) ease, border-color var(--dur-fast) ease',
                    }}>
                    <span style={{
                      ...badgeStyle, padding: '2px 8px', fontSize: 10,
                      background: rs.bg, color: rs.color,
                    }}>{r}</span>
                    {isActive && <FaCheck size={14} style={{ marginLeft: 'auto', color: 'var(--success-ink)' }} />}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* ─── Audit Log Tab ─── */
function AuditLog() {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('All');
  const [sortDir, setSortDir] = useState('desc');

  useEffect(() => {
    async function load() {
      try {
        const q = query(collection(db, 'auditLog'), orderBy('timestamp', 'desc'));
        const snap = await getDocs(q);
        setLogs(snap.docs.map(d => ({ id: d.id, ...d.data() })));
      } catch (e) { console.error(e); }
      setLoading(false);
    }
    load();
  }, []);

  const actionTypes = ['All', ...new Set(logs.map(l => l.action).filter(Boolean))];

  const filtered = logs
    .filter(l => filter === 'All' || l.action === filter)
    .sort((a, b) => {
      const ta = a.timestamp?.seconds || 0;
      const tb = b.timestamp?.seconds || 0;
      return sortDir === 'desc' ? tb - ta : ta - tb;
    });

  const formatTime = (ts) => {
    if (!ts?.seconds) return '—';
    return new Date(ts.seconds * 1000).toLocaleString();
  };

  if (loading) return <p style={loadingStyle}>Loading audit log...</p>;

  return (
    <Section title="Audit Log" icon={<FaClipboardList size={16} />}
      aside={
        <>
          <select value={filter} onChange={e => setFilter(e.target.value)}
            style={{ ...inputStyle, width: 'auto', padding: '6px 10px', fontSize: 12 }}>
            {actionTypes.map(a => <option key={a} value={a}>{a}</option>)}
          </select>
          <button style={btnGhost} onClick={() => setSortDir(d => d === 'desc' ? 'asc' : 'desc')}>
            {sortDir === 'desc' ? <FaArrowDown size={14} /> : <FaArrowUp size={14} />}
            {sortDir === 'desc' ? 'Newest' : 'Oldest'}
          </button>
        </>
      }>
      <div style={{ overflowX: 'auto' }}>
        <table style={tableStyle}>
          <thead>
            <tr style={rowStyle}>
              {['Action', 'Details', 'Timestamp'].map(h => (
                <th key={h} scope="col" style={thStyle}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {filtered.map(log => (
              <tr key={log.id} style={rowStyle}
                onMouseEnter={e => e.currentTarget.style.background = 'var(--panel-2)'}
                onMouseLeave={e => e.currentTarget.style.background = 'transparent'}>
                <td style={tdStyle}>
                  <span style={{
                    ...monoStyle, ...badgeStyle, fontSize: 11,
                    background: 'var(--brand-soft)', color: 'var(--brand-ink)',
                    border: '1px solid var(--line)',
                  }}>{log.action}</span>
                </td>
                <td style={{ ...tdStyle, maxWidth: 400, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {typeof log.details === 'object' ? JSON.stringify(log.details) : log.details || '—'}
                </td>
                <td style={{ ...tdStyle, ...monoStyle, whiteSpace: 'nowrap' }}>
                  {formatTime(log.timestamp)}
                </td>
              </tr>
            ))}
            {filtered.length === 0 && (
              <tr><td colSpan={3} style={{ padding: 32, textAlign: 'center', color: 'var(--muted)' }}>No audit logs found</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </Section>
  );
}

/* ─── Main Settings Page ─── */
/* ─── Website maintenance tab ─── */
const DEFAULT_MAINTENANCE = {
  enabled: false,
  message: 'The site is temporarily under maintenance. We’ll be back shortly.',
  updatedAt: null,
  updatedBy: '',
};

function WebsiteMaintenance({ userRole, currentUser }) {
  const [state, setState] = useState(DEFAULT_MAINTENANCE);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState(null);

  useEffect(() => {
    const unsubscribe = onSnapshot(doc(db, 'settings', 'landingMaintenance'), snap => {
      setState({ ...DEFAULT_MAINTENANCE, ...(snap.data() || {}) });
      setLoading(false);
    }, err => {
      console.error(err);
      setLoading(false);
      setToast({ message: 'Could not load maintenance status', type: 'error' });
    });
    return unsubscribe;
  }, []);

  const canEdit = userRole === 'owner';
  const showToast = (message, type) => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3000);
  };

  const persist = async (next, label) => {
    if (!canEdit) return;
    setSaving(true);
    try {
      await setDoc(doc(db, 'settings', 'landingMaintenance'), {
        ...next,
        updatedAt: serverTimestamp(),
        updatedBy: currentUser?.email || '',
      }, { merge: true });
      showToast(label, 'success');
    } catch (e) {
      console.error(e);
      showToast('Failed to update maintenance mode', 'error');
    }
    setSaving(false);
  };

  const toggle = () => {
    const enabling = !state.enabled;
    if (!window.confirm(enabling
      ? 'Put the landing page into maintenance mode? Visitors will see a holding screen immediately.'
      : 'Take the landing page out of maintenance mode? The site will go live again immediately.')) return;
    persist(
      { enabled: enabling, message: state.message },
      enabling ? 'Maintenance mode enabled' : 'Maintenance mode disabled'
    );
  };

  if (loading) return <p style={loadingStyle}>Loading website status…</p>;

  const enabled = state.enabled === true;
  const changedAt = state.updatedAt?.seconds
    ? new Date(state.updatedAt.seconds * 1000).toLocaleString()
    : state.updatedAt ? new Date(state.updatedAt).toLocaleString() : null;

  return (
    <div>
      {toast && <Toast {...toast} onClose={() => setToast(null)} />}
      <Section title="Landing page availability" icon={enabled ? <FaLock size={16} /> : <FaGlobe size={16} />}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', marginBottom: 16 }}>
          <span style={{
            ...badgeStyle, display: 'inline-flex', alignItems: 'center', gap: 6,
            background: enabled ? 'var(--danger-soft)' : 'var(--success-soft)',
            color: enabled ? 'var(--danger-ink)' : 'var(--success-ink)',
            border: '1px solid var(--line)',
          }}>
            {enabled ? <FaLock size={12} /> : <FaGlobe size={12} />} {enabled ? 'Maintenance mode on' : 'Website live'}
          </span>
          <a href="https://scnt-vault.web.app/" target="_blank" rel="noopener noreferrer" style={linkStyle}>
            View live site ↗
          </a>
        </div>
        <p style={{ color: 'var(--muted)', fontSize: 13, lineHeight: 1.6, marginTop: 0 }}>
          Maintenance mode shows a holding screen on the landing page. Admin and the order database stay available. Changes appear on already-open pages immediately.
        </p>
        <FieldGroup label="Maintenance message">
          <textarea style={{ ...inputStyle, minHeight: 80, resize: 'vertical' }}
            value={state.message}
            onChange={e => setState(prev => ({ ...prev, message: e.target.value }))}
            disabled={!canEdit || saving} />
        </FieldGroup>
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center' }}>
          <button style={disabled(enabled ? btnDanger : btnPrimary, !canEdit || saving)} onClick={toggle} disabled={!canEdit || saving}>
            {enabled ? <FaUnlock size={14} /> : <FaLock size={14} />}
            {saving ? 'Updating…' : enabled ? 'Disable maintenance mode' : 'Enable maintenance mode'}
          </button>
          {canEdit && (
            <button style={disabled(btnGhost, saving || state.message === DEFAULT_MAINTENANCE.message)}
              onClick={() => persist({ message: state.message }, 'Message saved')}
              disabled={saving || state.message === DEFAULT_MAINTENANCE.message}>
              <FaSave size={14} /> Save message
            </button>
          )}
        </div>
        {!canEdit && (
          <p style={{ color: 'var(--warning)', fontSize: 12, marginTop: 12 }}>Only the owner can change website availability.</p>
        )}
        {changedAt && (
          <p style={{ color: 'var(--muted)', fontSize: 11, marginTop: 12 }}>
            Last changed by <span style={monoStyle}>{state.updatedBy || 'unknown'}</span> · <span style={monoStyle}>{changedAt}</span>
          </p>
        )}
      </Section>
    </div>
  );
}

/* ─── Shop scents tags tab ─── */
const DEFAULT_TAGS = {
  'sauvage dior':        { mostPurchased: 1, hot: true },
  'velvet petals':       { mostPurchased: 2 },
  'bare vanilla':        { mostPurchased: 3 },
  'creed':               { popular: 1 },
  'lacoste black':       { popular: 2 },
  'selena gomez':        { popular: 3 },
  'happy':               { hot: true },
  'cloud v2':            { new: true },
  'seductive man guess': { new: true },
  'vanilla lumiere':     { new: true },
};

const TAG_TYPES = [
  { value: 'mostPurchased', label: 'Most Purchased', ranked: true },
  { value: 'popular',       label: 'Popular',       ranked: true },
  { value: 'hot',           label: 'Hot',           ranked: false },
  { value: 'new',           label: 'New',           ranked: false },
];

const prettyLabel = (key) => key.replace(/\b[a-z]/g, c => c.toUpperCase());

function ShopScentsTags({ userRole, currentUser }) {
  const [tags, setTags] = useState(DEFAULT_TAGS);
  const [catalog, setCatalog] = useState(Object.keys(DEFAULT_TAGS));
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState(null);
  const [editing, setEditing] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ key: '', type: 'popular', rank: 1 });
  const [deleteTarget, setDeleteTarget] = useState(null);

  const showToast = (message, type) => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3000);
  };

  useEffect(() => {
    let active = true;
    const loadCatalog = async () => {
      try {
        let res = await fetch('/glass-grain-assets/catalog-map.js');
        if (!res.ok) throw new Error('local catalog unavailable');
        const text = await res.text();
        const json = text.slice(text.indexOf('=') + 1, text.lastIndexOf(';')).trim();
        const map = JSON.parse(json);
        const keys = Object.keys(map)
          .map(path => path.split('/').pop().replace(/\.png$/i, '').toLowerCase())
          .sort();
        if (active && keys.length) setCatalog(keys);
      } catch (e) {
        // Local dev fallback — the seeded tags still cover the main products.
      }
    };
    loadCatalog();

    const unsubscribe = onSnapshot(doc(db, 'settings', 'landingTags'), snap => {
      const data = snap.data();
      if (data && data.tags && typeof data.tags === 'object') setTags(data.tags);
      setLoading(false);
    }, err => {
      console.error(err);
      setLoading(false);
      showToast('Could not load shop scents tags', 'error');
    });
    return () => { active = false; unsubscribe(); };
  }, []);

  const rows = [];
  Object.entries(tags).forEach(([key, value]) => {
    TAG_TYPES.forEach(type => {
      const rank = value?.[type.value];
      if (!rank) return;
      rows.push({ key, type: type.value, rank: rank === true ? null : rank });
    });
  });
  rows.sort((a, b) =>
    TAG_TYPES.findIndex(t => t.value === a.type) - TAG_TYPES.findIndex(t => t.value === b.type)
    || (a.rank || 0) - (b.rank || 0)
    || a.key.localeCompare(b.key));

  const persist = async (next, message) => {
    setSaving(true);
    try {
      await setDoc(doc(db, 'settings', 'landingTags'), {
        tags: next,
        updatedAt: serverTimestamp(),
        updatedBy: currentUser?.email || '',
      });
      setTags(next);
      showToast(message, 'success');
    } catch (e) {
      console.error(e);
      showToast('Failed to save tags', 'error');
    }
    setSaving(false);
  };

  const openAdd = () => {
    setEditing(null);
    setForm({ key: catalog[0] || '', type: 'popular', rank: 1 });
    setShowForm(true);
  };

  const openEdit = (row) => {
    setEditing(row);
    setForm({ key: row.key, type: row.type, rank: row.rank || 1 });
    setShowForm(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.key) return;
    const type = TAG_TYPES.find(t => t.value === form.type);
    const next = { ...tags };
    const entry = { ...(next[form.key] || {}) };
    if (editing && editing.key === form.key) delete entry[editing.type];
    if (type.ranked) {
      delete entry.mostPurchased;
      delete entry.popular;
      entry[form.type] = Number(form.rank);
    } else {
      entry[form.type] = true;
    }
    next[form.key] = entry;
    await persist(next, editing ? 'Tag updated' : 'Tag added');
    setEditing(null);
    setShowForm(false);
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    const next = { ...tags };
    const entry = { ...(next[deleteTarget.key] || {}) };
    delete entry[deleteTarget.type];
    if (Object.keys(entry).length) next[deleteTarget.key] = entry;
    else delete next[deleteTarget.key];
    await persist(next, 'Tag removed');
    setDeleteTarget(null);
  };

  const handleReset = async () => {
    if (!window.confirm('Reset shop scents tags to the seeded defaults? Your current tags will be replaced.')) return;
    await persist(DEFAULT_TAGS, 'Tags reset to defaults');
  };

  if (loading) return <p style={loadingStyle}>Loading shop scents tags…</p>;

  const canEdit = userRole === 'owner';

  return (
    <div>
      {toast && <Toast {...toast} onClose={() => setToast(null)} />}

      {!canEdit && (
        <p style={{ color: 'var(--warning)', fontSize: 12, marginBottom: 12 }}>
          Only the owner can change shop scents tags.
        </p>
      )}

      <Section title="Shop scents tags" icon={<FaTag size={16} />}>
        <p style={{ color: 'var(--muted)', fontSize: 13, lineHeight: 1.6, marginTop: 0, marginBottom: 16 }}>
          Tags appear on bottles in the “Shop scents” shelf of the landing page. Changes are live immediately — no redeploy needed.
          A bottle can carry a rank (Most Purchased or Popular) plus one of Hot / New.
        </p>

        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 16 }}>
          {canEdit && (
            <button style={disabled(btnPrimary, saving)} onClick={openAdd} disabled={saving}><FaPlus size={14} /> Add tag</button>
          )}
          {canEdit && (
            <button style={disabled(btnGhost, saving)} onClick={handleReset} disabled={saving}><FaSyncAlt size={14} /> Reset to defaults</button>
          )}
          <a href="https://scnt-vault.web.app/#vault" target="_blank" rel="noopener noreferrer"
            style={{ ...linkStyle, alignSelf: 'center' }}>
            View live shelf ↗
          </a>
        </div>

        <div style={{ overflowX: 'auto' }}>
          <table style={tableStyle}>
            <thead>
              <tr style={rowStyle}>
                {['Bottle', 'Tag', 'Rank', ...(canEdit ? ['Actions'] : [])].map(h => (
                  <th key={h} scope="col" style={thStyle}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map(row => {
                const type = TAG_TYPES.find(t => t.value === row.type);
                return (
                  <tr key={row.key + row.type} style={rowStyle}>
                    <td style={tdStrongStyle}>{prettyLabel(row.key)}</td>
                    <td style={tdStyle}>{type?.label || row.type}</td>
                    <td style={{ ...tdStyle, ...numStyle }}>{row.rank ? `#${row.rank}` : '—'}</td>
                    {canEdit && (
                      <td style={tdStyle}>
                        <div style={{ display: 'flex', gap: 6 }}>
                          <button style={disabled(btnGhost, saving)} onClick={() => openEdit(row)} disabled={saving}><FaEdit size={14} /> Edit</button>
                          <button style={disabled(btnDanger, saving)} onClick={() => setDeleteTarget(row)} disabled={saving}><FaTrash size={14} /> Delete</button>
                        </div>
                      </td>
                    )}
                  </tr>
                );
              })}
              {rows.length === 0 && (
                <tr><td colSpan={canEdit ? 4 : 3} style={{ padding: 32, textAlign: 'center', color: 'var(--muted)' }}>
                  No tags yet — add one to get started.
                </td></tr>
              )}
            </tbody>
          </table>
        </div>
      </Section>

      {showForm && (
        <div className="admin-modal-scrim" style={modalOverlay} onClick={() => { setEditing(null); setShowForm(false); }}>
          <form className="admin-modal-panel" onSubmit={handleSubmit} onClick={e => e.stopPropagation()} style={{ ...modalStyle, width: 420 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20, gap: 12 }}>
              <h3 style={modalTitleStyle}>{editing ? 'Edit tag' : 'Add tag'}</h3>
              <button type="button" onClick={() => { setEditing(null); setShowForm(false); }} aria-label="Close" style={closeIconStyle}>
                <FaTimes size={16} />
              </button>
            </div>
            <div style={{ marginBottom: 14 }}>
              <label style={labelStyle}>Bottle</label>
              <select style={inputStyle} value={form.key} onChange={e => setForm(f => ({ ...f, key: e.target.value }))}>
                {catalog.map(key => <option key={key} value={key}>{prettyLabel(key)}</option>)}
              </select>
            </div>
            <div style={{ marginBottom: 14 }}>
              <label style={labelStyle}>Tag</label>
              <select style={inputStyle} value={form.type} onChange={e => setForm(f => ({ ...f, type: e.target.value }))}>
                {TAG_TYPES.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
              </select>
            </div>
            {TAG_TYPES.find(t => t.value === form.type)?.rank && (
              <div style={{ marginBottom: 18 }}>
                <label style={labelStyle}>Rank</label>
                <select style={inputStyle} value={form.rank} onChange={e => setForm(f => ({ ...f, rank: Number(e.target.value) }))}>
                  {[1, 2, 3].map(n => <option key={n} value={n}>#{n}</option>)}
                </select>
              </div>
            )}
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              <button type="button" style={btnGhost} onClick={() => { setEditing(null); setShowForm(false); }}>Cancel</button>
              <button type="submit" style={disabled(btnPrimary, saving || !form.key)} disabled={saving || !form.key}>
                <FaSave size={14} /> {saving ? 'Saving…' : 'Save tag'}
              </button>
            </div>
          </form>
        </div>
      )}

      {deleteTarget && (
        <div className="admin-modal-scrim" style={modalOverlay} onClick={() => setDeleteTarget(null)}>
          <div className="admin-modal-panel" onClick={e => e.stopPropagation()} style={{ ...modalStyle, width: 400 }}>
            <h3 style={{ ...modalTitleStyle, marginBottom: 12 }}>Delete tag?</h3>
            <p style={{ ...mutedStyle, fontSize: 13, marginBottom: 20 }}>
              Remove <strong style={{ color: 'var(--text)' }}>
                {TAG_TYPES.find(t => t.value === deleteTarget.type)?.label}{deleteTarget.rank ? ` #${deleteTarget.rank}` : ''}
              </strong> from {prettyLabel(deleteTarget.key)}?
            </p>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              <button style={btnGhost} onClick={() => setDeleteTarget(null)}>Cancel</button>
              <button style={disabled(btnDanger, saving)} onClick={handleDelete} disabled={saving}>
                <FaTrash size={14} /> {saving ? 'Deleting…' : 'Delete tag'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* ─── Delivery / transaction photos tab ─── */
const DELIVERY_KINDS = [
  { value: 'delivery',    label: 'Delivery' },
  { value: 'packing',     label: 'Packing' },
  { value: 'transaction', label: 'Transaction' },
];

function DeliveryPhotos({ userRole, currentUser }) {
  const [slides, setSlides] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({ caption: '', kind: 'delivery', file: null });
  const [deleteTarget, setDeleteTarget] = useState(null);

  const showToast = (message, type) => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3000);
  };

  useEffect(() => {
    const unsubscribe = onSnapshot(query(collection(db, 'deliverySlides'), orderBy('order')), snap => {
      setSlides(snap.docs.map(d => ({ id: d.id, ...d.data() })));
      setLoading(false);
    }, err => {
      console.error(err);
      setLoading(false);
      showToast('Could not load delivery photos', 'error');
    });
    return unsubscribe;
  }, []);

  // Photos are compressed in-browser and stored in Firestore, so no Cloud Storage setup is needed.
  const compressImage = (file) => new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const max = 1200;
        const scale = Math.min(1, max / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.78));
      };
      img.onerror = reject;
      img.src = reader.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });

  const openAdd = () => {
    setEditing(null);
    setForm({ caption: '', kind: 'delivery', file: null });
    setShowForm(true);
  };

  const openEdit = (slide) => {
    setEditing(slide);
    setForm({ caption: slide.caption || '', kind: slide.kind || 'delivery', file: null });
    setShowForm(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const url = form.file ? await compressImage(form.file) : editing?.url;
      if (!url) throw new Error('An image is required');
      const payload = {
        caption: form.caption.trim(),
        kind: form.kind,
        url,
        order: editing ? (editing.order ?? slides.length) : slides.length,
        updatedAt: serverTimestamp(),
        updatedBy: currentUser?.email || '',
      };
      if (editing) await updateDoc(doc(db, 'deliverySlides', editing.id), payload);
      else await addDoc(collection(db, 'deliverySlides'), payload);
      showToast(editing ? 'Photo updated' : 'Photo added', 'success');
      setShowForm(false);
      setEditing(null);
    } catch (err) {
      console.error(err);
      showToast('Upload failed — please try a smaller image', 'error');
    }
    setSaving(false);
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setSaving(true);
    try {
      await deleteDoc(doc(db, 'deliverySlides', deleteTarget.id));
      setDeleteTarget(null);
      showToast('Photo removed', 'success');
    } catch (err) {
      console.error(err);
      showToast('Failed to remove photo', 'error');
    }
    setSaving(false);
  };

  const move = async (index, delta) => {
    const target = index + delta;
    if (target < 0 || target >= slides.length) return;
    setSaving(true);
    try {
      await Promise.all([
        updateDoc(doc(db, 'deliverySlides', slides[index].id), { order: target }),
        updateDoc(doc(db, 'deliverySlides', slides[target].id), { order: index }),
      ]);
      showToast('Order updated', 'success');
    } catch (err) {
      console.error(err);
      showToast('Failed to update order', 'error');
    }
    setSaving(false);
  };

  if (loading) return <p style={loadingStyle}>Loading delivery photos…</p>;

  const canEdit = userRole === 'owner';

  return (
    <div>
      {toast && <Toast {...toast} onClose={() => setToast(null)} />}

      {!canEdit && (
        <p style={{ color: 'var(--warning)', fontSize: 12, marginBottom: 12 }}>
          Only the owner can manage delivery photos.
        </p>
      )}

      <Section title="Delivery photos" icon={<FaImages size={16} />}>
        <p style={{ color: 'var(--muted)', fontSize: 13, lineHeight: 1.6, marginTop: 0, marginBottom: 16 }}>
          Photos of packed orders, deliveries, and transactions appear in a carousel after the reviews section.
          Uploaded images are public — don’t include customer names, addresses, or payment details.
        </p>

        {canEdit && (
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 16 }}>
            <button style={disabled(btnPrimary, saving)} onClick={openAdd} disabled={saving}><FaPlus size={14} /> Add photo</button>
            <a href="https://scnt-vault.web.app/#deliveries" target="_blank" rel="noopener noreferrer"
              style={{ ...linkStyle, alignSelf: 'center' }}>
              View live carousel ↗
            </a>
          </div>
        )}

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: 14 }}>
          {slides.map((slide, index) => (
            <div key={slide.id} style={{
              border: '1px solid var(--line)', borderRadius: 'var(--r-xs)',
              overflow: 'hidden', background: 'var(--panel)',
            }}>
              <img src={slide.url} alt={slide.caption || 'Delivery photo'}
                style={{ width: '100%', height: 150, objectFit: 'cover', display: 'block', background: 'var(--panel-2)' }} />
              <div style={{ padding: 10 }}>
                <div style={{
                  fontSize: 11, fontWeight: 700, color: 'var(--brand-ink)',
                  textTransform: 'uppercase', letterSpacing: '0.06em',
                }}>
                  {DELIVERY_KINDS.find(k => k.value === slide.kind)?.label || slide.kind || 'Photo'}
                </div>
                <div style={{ fontSize: 12, color: 'var(--text)', marginTop: 3, minHeight: 18 }}>{slide.caption || '—'}</div>
                {canEdit && (
                  <div style={{ display: 'flex', gap: 6, marginTop: 8, flexWrap: 'wrap' }}>
                    <button style={disabled(btnGhost, saving)} onClick={() => openEdit(slide)} disabled={saving}><FaEdit size={14} /> Edit</button>
                    <button style={disabled(btnGhost, saving)} onClick={() => move(index, -1)} title="Move earlier"
                      aria-label="Move photo earlier" disabled={saving || index === 0}><FaArrowUp size={14} /></button>
                    <button style={disabled(btnGhost, saving)} onClick={() => move(index, 1)} title="Move later"
                      aria-label="Move photo later" disabled={saving || index === slides.length - 1}><FaArrowDown size={14} /></button>
                    <button style={disabled(btnDanger, saving)} onClick={() => setDeleteTarget(slide)} disabled={saving} aria-label="Delete photo">
                      <FaTrash size={14} />
                    </button>
                  </div>
                )}
              </div>
            </div>
          ))}
          {slides.length === 0 && (
            <p style={{ color: 'var(--muted)', fontSize: 13, gridColumn: '1 / -1' }}>
              No photos yet — add one to start the carousel.
            </p>
          )}
        </div>
      </Section>

      {showForm && (
        <div className="admin-modal-scrim" style={modalOverlay} onClick={() => { setShowForm(false); setEditing(null); }}>
          <form className="admin-modal-panel" onSubmit={handleSubmit} onClick={e => e.stopPropagation()}
            style={{ ...modalStyle, width: 440 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20, gap: 12 }}>
              <h3 style={modalTitleStyle}>{editing ? 'Edit photo' : 'Add photo'}</h3>
              <button type="button" onClick={() => { setShowForm(false); setEditing(null); }} aria-label="Close" style={closeIconStyle}>
                <FaTimes size={16} />
              </button>
            </div>
            <div style={{ marginBottom: 14 }}>
              <label style={labelStyle}>Photo</label>
              <input type="file" accept="image/*" onChange={e => setForm(f => ({ ...f, file: e.target.files?.[0] || null }))}
                style={{ ...inputStyle, padding: 8 }} />
              {editing?.url && !form.file && (
                <p style={{ ...hintStyle, marginTop: 6 }}>Leave empty to keep the current image.</p>
              )}
            </div>
            <div style={{ marginBottom: 14 }}>
              <label style={labelStyle}>Type</label>
              <select style={inputStyle} value={form.kind} onChange={e => setForm(f => ({ ...f, kind: e.target.value }))}>
                {DELIVERY_KINDS.map(k => <option key={k.value} value={k.value}>{k.label}</option>)}
              </select>
            </div>
            <div style={{ marginBottom: 18 }}>
              <label style={labelStyle}>Caption</label>
              <input style={inputStyle} value={form.caption} onChange={e => setForm(f => ({ ...f, caption: e.target.value }))}
                placeholder="e.g. Packed and on the way" />
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              <button type="button" style={btnGhost} onClick={() => { setShowForm(false); setEditing(null); }}>Cancel</button>
              <button type="submit" style={disabled(btnPrimary, saving)} disabled={saving}>
                <FaUpload size={14} /> {saving ? 'Saving…' : editing ? 'Save changes' : 'Add photo'}
              </button>
            </div>
          </form>
        </div>
      )}

      {deleteTarget && (
        <div className="admin-modal-scrim" style={modalOverlay} onClick={() => setDeleteTarget(null)}>
          <div className="admin-modal-panel" onClick={e => e.stopPropagation()} style={{ ...modalStyle, width: 400 }}>
            <h3 style={{ ...modalTitleStyle, marginBottom: 12 }}>Delete this photo?</h3>
            <p style={{ ...mutedStyle, fontSize: 13, marginBottom: 20 }}>
              This removes it from the live carousel and deletes the uploaded file.
            </p>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              <button style={btnGhost} onClick={() => setDeleteTarget(null)}>Cancel</button>
              <button style={disabled(btnDanger, saving)} onClick={handleDelete} disabled={saving}>
                <FaTrash size={14} /> {saving ? 'Deleting…' : 'Delete photo'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* ─── Reseller portal settings tab ─── */
function ResellerPortalSettings({ userRole }) {
  const [price, setPrice] = useState('195');
  const [resellers, setResellers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState(null);

  const showToast = (message, type) => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3000);
  };

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const [pricingSnap, resellerSnap] = await Promise.all([
          getDoc(doc(db, 'settings', 'resellerPricing')),
          getDocs(collection(db, 'resellers')),
        ]);
        if (active) {
          if (pricingSnap.exists()) setPrice(String(pricingSnap.data().price ?? 195));
          setResellers(resellerSnap.docs.map(d => ({ id: d.id, ...d.data() })));
        }
      } catch (err) {
        console.error(err);
        if (active) showToast('Could not load reseller settings', 'error');
      }
      if (active) setLoading(false);
    };
    load();
    return () => { active = false; };
  }, []);

  const savePrice = async () => {
    setSaving(true);
    try {
      await setDoc(doc(db, 'settings', 'resellerPricing'), {
        price: Number(price) || 0,
        updatedAt: serverTimestamp(),
      });
      showToast('Reseller price saved', 'success');
    } catch (err) {
      console.error(err);
      showToast('Failed to save reseller price', 'error');
    }
    setSaving(false);
  };

  const toggleAccess = async (reseller) => {
    const next = reseller.PortalAccess !== true;
    setSaving(true);
    try {
      await updateDoc(doc(db, 'resellers', reseller.id), { PortalAccess: next });
      setResellers(prev => prev.map(r => r.id === reseller.id ? { ...r, PortalAccess: next } : r));
      showToast(next ? 'Portal access enabled' : 'Portal access disabled', 'success');
    } catch (err) {
      console.error(err);
      showToast('Failed to update portal access', 'error');
    }
    setSaving(false);
  };

  if (loading) return <p style={loadingStyle}>Loading reseller settings…</p>;

  const canEdit = userRole === 'owner' || userRole === 'manager';

  return (
    <div>
      {toast && <Toast {...toast} onClose={() => setToast(null)} />}

      <Section title="Reseller pricing" icon={<FaHandshake size={16} />}>
        <p style={{ color: 'var(--muted)', fontSize: 13, lineHeight: 1.6, marginTop: 0, marginBottom: 16 }}>
          This is the per-bottle price shown in the reseller portal. It does not affect the public storefront price.
        </p>
        <div style={{ display: 'flex', gap: 10, alignItems: 'flex-end', flexWrap: 'wrap' }}>
          <div style={{ width: 180 }}>
            <FieldGroup label="Price per bottle (₱)">
              <input style={disabled(numericInputStyle, !canEdit)} type="number" min="0" step="1" value={price}
                onChange={e => setPrice(e.target.value)} disabled={!canEdit} />
            </FieldGroup>
          </div>
          <span style={{ ...hintStyle, marginBottom: 16 }}>
            Current price <strong style={{ ...monoStyle, color: 'var(--text)' }}>{formatPrice(price)}</strong>
          </span>
          {canEdit && (
            <button style={disabled(btnPrimary, saving)} onClick={savePrice} disabled={saving}>
              <FaSave size={14} /> {saving ? 'Saving…' : 'Save price'}
            </button>
          )}
        </div>
      </Section>

      <Section title="Portal access" icon={<FaUsers size={16} />}>
        <p style={{ color: 'var(--muted)', fontSize: 13, lineHeight: 1.6, marginTop: 0, marginBottom: 16 }}>
          Only resellers with portal access can sign in at <code style={{ ...monoStyle, color: 'var(--brand-ink)' }}>/reseller</code> using the email address on their record.
          Sign-in uses a magic link sent to that email.
        </p>
        <div style={{ overflowX: 'auto' }}>
          <table style={tableStyle}>
            <thead>
              <tr style={rowStyle}>
                {['Reseller', 'Email', 'Portal access', ''].map(h => (
                  <th key={h} scope="col" style={thStyle}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {resellers.map(r => {
                const enabled = r.PortalAccess === true;
                return (
                  <tr key={r.id} style={rowStyle}>
                    <td style={tdStrongStyle}>{r.BusinessName || r.Name || '—'}</td>
                    <td style={tdStyle}>{r.Email || '—'}</td>
                    <td style={tdStyle}>
                      <span style={{
                        ...badgeStyle,
                        background: enabled ? 'var(--success-soft)' : 'var(--panel-2)',
                        color: enabled ? 'var(--success-ink)' : 'var(--muted)',
                      }}>{enabled ? 'Enabled' : 'Disabled'}</span>
                    </td>
                    <td style={{ ...tdStyle, ...numStyle }}>
                      {canEdit && (
                        <button style={disabled(enabled ? btnDanger : btnPrimary, saving)} onClick={() => toggleAccess(r)} disabled={saving}>
                          {enabled ? 'Disable' : 'Enable'}
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
              {resellers.length === 0 && (
                <tr><td colSpan={4} style={{ padding: 28, textAlign: 'center', color: 'var(--muted)' }}>No resellers found</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </Section>
    </div>
  );
}

export default function Settings() {
  const { currentUser, userRole } = useAuth();
  const [activeTab, setActiveTab] = useState('business');

  const canAccess = userRole === 'owner' || userRole === 'manager';
  const canManageUsers = userRole === 'owner';

  if (!canAccess) {
    return (
      <div style={{ textAlign: 'center', padding: 60 }}>
        <FaShieldAlt size={32} style={{ color: 'var(--line)', marginBottom: 16 }} />
        <h2 style={{
          color: 'var(--text)', fontFamily: 'var(--font-display)',
          fontSize: 22, fontWeight: 600, marginBottom: 8,
        }}>Access Denied</h2>
        <p style={{ color: 'var(--muted)', fontSize: 14 }}>Only owners and managers can access settings.</p>
      </div>
    );
  }

  const tabs = [
    { id: 'business', label: 'Business Settings', icon: <FaCog size={14} /> },
    ...(canManageUsers ? [{ id: 'users', label: 'User Management', icon: <FaUsers size={14} /> }] : []),
    { id: 'website', label: 'Website', icon: <FaGlobe size={14} /> },
    ...(canManageUsers ? [{ id: 'tags', label: 'Shop Scents Tags', icon: <FaTag size={14} /> }] : []),
    ...(canManageUsers ? [{ id: 'deliveries', label: 'Delivery Photos', icon: <FaImages size={14} /> }] : []),
    ...(canManageUsers ? [{ id: 'reseller', label: 'Reseller Portal', icon: <FaHandshake size={14} /> }] : []),
    { id: 'audit', label: 'Audit Log', icon: <FaClipboardList size={14} /> },
  ];

  return (
    <div>
      <div style={{ marginBottom: 18 }}>
        <h1 style={{
          margin: 0, color: 'var(--text)', fontFamily: 'var(--font-display)',
          fontSize: 'clamp(24px, 2.2vw, 30px)', fontWeight: 600,
          letterSpacing: '-0.02em', lineHeight: 1.2,
        }}>Workspace settings</h1>
        <p style={{ color: 'var(--muted)', fontSize: 13, marginTop: 6 }}>Prices, roles, store details and data.</p>
      </div>

      {/* Tabs — horizontal scroll keeps long labels reachable without wrapping orphan words. */}
      <div style={{
        display: 'flex', gap: 4, marginBottom: 24,
        background: 'var(--panel)', borderRadius: 'var(--r-md)',
        padding: 4, border: '1px solid var(--line)', overflowX: 'auto',
      }}>
        {tabs.map(tab => (
          <button key={tab.id} onClick={() => setActiveTab(tab.id)}
            aria-current={activeTab === tab.id ? 'page' : undefined}
            style={{
              ...(activeTab === tab.id ? btnGhostActive : btnGhost),
              flexShrink: 0, whiteSpace: 'nowrap', fontSize: 12.5,
              fontWeight: activeTab === tab.id ? 650 : 500,
            }}>
            {tab.icon} <span>{tab.label}</span>
          </button>
        ))}
      </div>

      {/* Tab Content */}
      {activeTab === 'business' && <BusinessSettings userRole={userRole} />}
      {activeTab === 'users' && canManageUsers && (
        <UserManagement currentUserUid={currentUser?.uid} userRole={userRole} />
      )}
      {activeTab === 'website' && <WebsiteMaintenance userRole={userRole} currentUser={currentUser} />}
      {activeTab === 'tags' && canManageUsers && (
        <ShopScentsTags userRole={userRole} currentUser={currentUser} />
      )}
      {activeTab === 'deliveries' && canManageUsers && (
        <DeliveryPhotos userRole={userRole} currentUser={currentUser} />
      )}
      {activeTab === 'reseller' && canManageUsers && (
        <ResellerPortalSettings userRole={userRole} />
      )}
      {activeTab === 'audit' && <AuditLog />}
    </div>
  );
}
