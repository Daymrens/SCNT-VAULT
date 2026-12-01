import React, { useState, useMemo, useEffect, useRef } from 'react';
import { useData } from '../contexts/DataContext';
import {
  FaPlus, FaEdit, FaTrash, FaHandshake, FaFilter,
  FaPhone, FaEnvelope, FaMapMarkerAlt, FaPercent,
  FaToggleOn, FaToggleOff, FaEye, FaSearch
} from 'react-icons/fa';
import Pagination from '../components/shared/Pagination';
import Modal, { CancelButton, PrimaryButton } from '../components/shared/Modal';
import ConfirmDialog from '../components/shared/ConfirmDialog';
import { useToast } from '../components/shared/Toast';
import { monoStyle, numStyle, mutedStyle, formatMoney, formatDate } from '../ui';

const EMPTY_FORM = {
  Name: '', ContactPerson: '', Phone: '', Email: '',
  Address: '', DiscountRate: 0, IsActive: true
};

function toDate(v) {
  if (!v) return new Date(0);
  return v?.toDate ? v.toDate() : new Date(v);
}

const SORT_OPTIONS = [
  { value:'name-asc',      label:'Name A→Z' },
  { value:'name-desc',     label:'Name Z→A' },
  { value:'discount-desc', label:'Discount ↓' },
  { value:'discount-asc',  label:'Discount ↑' },
  { value:'recent',        label:'Newest' },
  { value:'oldest',        label:'Oldest' },
];

function sortResellers(arr, sortBy, stats) {
  const sorted = [...arr];
  switch (sortBy) {
    case 'name-asc':      return sorted.sort((a,b) => (a.Name||'').localeCompare(b.Name||''));
    case 'name-desc':     return sorted.sort((a,b) => (b.Name||'').localeCompare(a.Name||''));
    case 'discount-desc': return sorted.sort((a,b) => (b.DiscountRate||0) - (a.DiscountRate||0));
    case 'discount-asc':  return sorted.sort((a,b) => (a.DiscountRate||0) - (b.DiscountRate||0));
    case 'recent':        return sorted.sort((a,b) => {
      const da = a.CreatedAt?.toDate ? a.CreatedAt.toDate() : new Date(a.CreatedAt || 0);
      const db = b.CreatedAt?.toDate ? b.CreatedAt.toDate() : new Date(b.CreatedAt || 0);
      return db - da;
    });
    case 'oldest':        return sorted.sort((a,b) => {
      const da = a.CreatedAt?.toDate ? a.CreatedAt.toDate() : new Date(a.CreatedAt || 0);
      const db = b.CreatedAt?.toDate ? b.CreatedAt.toDate() : new Date(b.CreatedAt || 0);
      return da - db;
    });
    default:              return sorted;
  }
}

const FILTER_OPTIONS = [
  { value:'all',      label:'All' },
  { value:'active',   label:'Active' },
  { value:'inactive', label:'Inactive' },
];

/* Semantic token pairs replace the old hardcoded palette array. */
const AVATAR_TONES = [
  { bg:'var(--accent-dim)', color:'var(--inv-accent-ink)' },
  { bg:'var(--success-bg)', color:'var(--success)' },
  { bg:'var(--warning-bg)', color:'var(--warning)' },
  { bg:'var(--info-bg)',    color:'var(--info)' },
  { bg:'var(--danger-bg)',  color:'var(--danger)' },
  { bg:'var(--line-soft)',  color:'var(--text-secondary)' },
];

const avatarTone = (name) => AVATAR_TONES[(name?.charCodeAt(0) || 0) % AVATAR_TONES.length];

export default function Resellers() {
  const { resellers, sales, loading, addReseller, updateReseller, deleteReseller, loadSales } = useData();
  const { showToast } = useToast();
  const [search, setSearch]             = useState('');
  const [sortBy, setSortBy]             = useState('name-asc');
  const [filterActive, setFilterActive] = useState('all');
  const [viewMode, setViewMode]         = useState('grid');
  const [showModal, setShowModal]       = useState(false);
  const [editing, setEditing]           = useState(null);
  const [form, setForm]                 = useState(EMPTY_FORM);
  const [saving, setSaving]             = useState(false);
  const [deleting, setDeleting]         = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(null);
  const [viewSales, setViewSales]       = useState(null);
  const searchRef = useRef(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);

  useEffect(() => { loadSales(); }, [loadSales]);

  useEffect(() => {
    const handler = (e) => {
      if (e.key === '/' && !['INPUT','TEXTAREA','SELECT'].includes(document.activeElement?.tagName)) {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, []);

  const resellerStats = useMemo(() => {
    const map = {};
    sales.forEach(s => {
      if (s.ResellerId != null) {
        const k = String(s.ResellerId);
        if (!map[k]) map[k] = { count: 0, total: 0, sales: [] };
        map[k].count += 1;
        map[k].total += s.Total || 0;
        map[k].sales.push(s);
      }
    });
    Object.values(map).forEach(v =>
      v.sales.sort((a, b) => toDate(b.SaleDate) - toDate(a.SaleDate))
    );
    return map;
  }, [sales]);

  const filtered = useMemo(() => {
    const q = search.toLowerCase();
    const list = resellers.filter(r => {
      const matchSearch =
        r.Name?.toLowerCase().includes(q) ||
        r.ContactPerson?.toLowerCase().includes(q) ||
        r.Email?.toLowerCase().includes(q) ||
        r.Phone?.toLowerCase().includes(q);
      const matchActive =
        filterActive === 'all' ||
        (filterActive === 'active'   &&  r.IsActive) ||
        (filterActive === 'inactive' && !r.IsActive);
      return matchSearch && matchActive;
    });
    return sortResellers(list, sortBy, resellerStats);
  }, [resellers, search, filterActive, sortBy, resellerStats]);

  const paginatedResellers = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filtered.slice(start, start + pageSize);
  }, [filtered, page, pageSize]);

  useEffect(() => { setPage(1); }, [search, filterActive, sortBy]);

  const activeCount  = resellers.filter(r => r.IsActive).length;
  const totalRevenue = Object.values(resellerStats).reduce((s, r) => s + r.total, 0);

  const openAdd  = () => { setEditing(null); setForm(EMPTY_FORM); setShowModal(true); };
  const openEdit = (r) => {
    setEditing(r);
    setForm({
      Name: r.Name || '', ContactPerson: r.ContactPerson || '',
      Phone: r.Phone || '', Email: r.Email || '',
      Address: r.Address || '', DiscountRate: r.DiscountRate || 0,
      IsActive: r.IsActive !== false,
    });
    setShowModal(true);
  };
  const closeModal = () => { setShowModal(false); setEditing(null); setForm(EMPTY_FORM); };

  const handleSave = async () => {
    if (!form.Name.trim()) return;
    setSaving(true);
    try {
      const payload = { ...form, DiscountRate: Number(form.DiscountRate) || 0 };
      if (editing) {
        await updateReseller(editing.id, payload);
        showToast('Reseller updated', 'success');
      } else {
        await addReseller(payload);
        showToast('Reseller added', 'success');
      }
      closeModal();
    } catch (e) { console.error(e); showToast('Failed to save reseller', 'error'); }
    finally { setSaving(false); }
  };

  const handleDelete = async (id) => {
    setDeleting(true);
    try {
      await deleteReseller(id);
      showToast('Reseller deleted', 'success');
    }
    catch (e) { console.error(e); showToast('Failed to delete reseller', 'error'); }
    finally { setDeleting(false); setConfirmDelete(null); }
  };

  const inputStyle = {
    padding:'9px 12px', border:'1.5px solid var(--border)', borderRadius:'var(--radius-sm)',
    fontSize:13, outline:'none', boxSizing:'border-box',
    background:'var(--bg-input)', color:'var(--text-primary)',
    transition:'border-color var(--dur) var(--ease)',
  };
  const labelStyle = {
    display:'block', fontSize:12, fontWeight:700, color:'var(--text-muted)',
    textTransform:'uppercase', letterSpacing:'0.5px', marginBottom:6,
  };
  const focusIn  = e => { e.currentTarget.style.borderColor = 'var(--accent)'; };
  const focusOut = e => { e.currentTarget.style.borderColor = 'var(--border)'; };

  if (loading) return (
    <div className="inventory-page">
      <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit, minmax(180px, 1fr))', gap:16, marginBottom:24 }}>
        {[1,2,3,4].map(i => <div key={i} className="skeleton" style={{ height:100, borderRadius:16 }} />)}
      </div>
      <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fill, minmax(320px, 1fr))', gap:20 }}>
        {[1,2,3,4,5,6].map(i => <div key={i} className="skeleton" style={{ height:280, borderRadius:16 }} />)}
      </div>
    </div>
  );

  if (!resellers.length) return (
    <div className="inventory-page" style={{ background:'var(--bg-card)', borderRadius:'var(--radius-lg)', padding:'64px 32px', textAlign:'center',
      border:'1px solid var(--border)' }}>
      <div style={{ width:72, height:72, borderRadius:'50%', background:'var(--accent-dim)',
        display:'flex', alignItems:'center', justifyContent:'center', margin:'0 auto 20px' }}>
        <FaHandshake style={{ fontSize:32, color:'var(--accent)' }} />
      </div>
      <h2 style={{ fontSize:22, fontWeight:700, color:'var(--text-primary)', marginBottom:8 }}>No resellers yet</h2>
      <p style={{ ...mutedStyle, fontSize:14, lineHeight:1.5, maxWidth:360, margin:'0 auto 24px' }}>
        Add your first reseller to start tracking sales, discounts, and performance.
      </p>
      <button onClick={openAdd} style={{
        display:'inline-flex', alignItems:'center', gap:8, padding:'12px 24px',
        background:'var(--accent)', color:'var(--inv-on-accent)',
        border:'none', borderRadius:'var(--radius-sm)', fontSize:14, fontWeight:700, cursor:'pointer',
        transition:'background var(--dur) var(--ease)' }}
        onMouseEnter={e => e.currentTarget.style.background='var(--accent-dark)'}
        onMouseLeave={e => e.currentTarget.style.background='var(--accent)'}>
        <FaPlus style={{ fontSize:16 }} /> Add Your First Reseller
      </button>
    </div>
  );

  return (
    <div className="inventory-page">
      {/* Header */}
      <div className="inv-header">
        <div className="inv-header__main">
          <h1 className="inv-title">Reseller accounts</h1>
          <p className="inv-subtitle">Partner pricing and sales performance.</p>
          <p style={{ ...mutedStyle, fontSize:12, marginTop:4 }}>
            {filtered.length} of {resellers.length} reseller{resellers.length !== 1 ? 's' : ''} · {activeCount} active
          </p>
        </div>
        <div className="inv-toolbar">
          <div className="header-tabs">
            {['Grid', 'Table'].map((tab, i) => (
              <button key={tab}
                className={`header-tab ${(i === 0 && viewMode === 'grid') || (i === 1 && viewMode === 'table') ? 'header-tab-active' : ''}`}
                onClick={() => { if (i === 0) setViewMode('grid'); if (i === 1) setViewMode('table'); }}>
                {tab}
              </button>
            ))}
          </div>
          <div className="inv-search">
            <FaSearch style={{ fontSize:14 }} />
            <input ref={searchRef} value={search} onChange={e => setSearch(e.target.value)}
              placeholder="Search resellers... (press /)" />
          </div>
          <button onClick={openAdd} className="inv-btn inv-btn--primary" style={{ fontSize:13 }}
            onMouseEnter={e => e.currentTarget.style.background='var(--accent-dark)'}
            onMouseLeave={e => e.currentTarget.style.background='var(--accent)'}>
            <FaPlus style={{ fontSize:16 }} /> Add Reseller
          </button>
        </div>
      </div>

      {/* Stat Cards */}
      <div className="inv-stats">
        <div className="inv-stat">
          <div className="inv-stat__icon" style={{ background:'var(--accent-dim)', color:'var(--accent)' }}>
            <FaHandshake style={{ fontSize:18 }} />
          </div>
          <div>
            <div className="inv-stat__value">{resellers.length}</div>
            <div className="inv-stat__label">Total Resellers</div>
          </div>
        </div>
        <div className="inv-stat">
          <div className="inv-stat__icon" style={{ background:'var(--success-bg)', color:'var(--success)' }}>
            <FaToggleOn style={{ fontSize:18 }} />
          </div>
          <div>
            <div className="inv-stat__value">{activeCount}</div>
            <div className="inv-stat__label">Active</div>
          </div>
        </div>
        <div className="inv-stat">
          <div className="inv-stat__icon" style={{ background:'var(--danger-bg)', color:'var(--danger)' }}>
            <FaToggleOff style={{ fontSize:18 }} />
          </div>
          <div>
            <div className="inv-stat__value" style={{ color:'var(--danger)' }}>{resellers.length - activeCount}</div>
            <div className="inv-stat__label">Inactive</div>
          </div>
        </div>
        <div className="inv-stat">
          <div className="inv-stat__icon" style={{ background:'var(--warning-bg)', color:'var(--warning)' }}>
            <FaPercent style={{ fontSize:18 }} />
          </div>
          <div>
            <div className="inv-stat__value" style={{ color:'var(--warning)', fontSize:20 }}>{formatMoney(totalRevenue)}</div>
            <div className="inv-stat__label">Reseller Revenue</div>
          </div>
        </div>
      </div>

      {/* Active/Inactive filter — real status, kept as plain labels */}
      <div className="inv-sortbar">
        <FaFilter style={{ fontSize:14 }} />
        <div className="inv-segment">
          {FILTER_OPTIONS.map(o => (
            <button key={o.value} className={filterActive === o.value ? 'is-active' : ''}
              onClick={() => setFilterActive(o.value)}>
              {o.label}
            </button>
          ))}
        </div>
      </div>

      {/* Sort pills */}
      <div className="inv-sortbar">
        <FaFilter style={{ fontSize:14 }} />
        <div className="inv-segment">
          {SORT_OPTIONS.map(o => (
            <button key={o.value} className={sortBy === o.value ? 'is-active' : ''}
              onClick={() => setSortBy(o.value)}>
              {o.label}
            </button>
          ))}
        </div>
      </div>

      {/* Resellers: Grid or Table */}
      {filtered.length === 0 ? (
        <div style={{ background:'var(--bg-card)', borderRadius:'var(--radius-lg)', padding:'48px 20px', textAlign:'center',
          color:'var(--text-muted)', fontSize:14, border:'1px solid var(--border)' }}>
          {search || filterActive !== 'all'
            ? 'No resellers match your filters'
            : 'No resellers yet — add one to get started'}
        </div>
      ) : viewMode === 'grid' ? (
        /* ── Grid View ── */
        <>
        <div className="inv-grid" style={{ gridTemplateColumns:'repeat(auto-fill, minmax(320px, 1fr))' }}>
          {paginatedResellers.map(r => {
            const tone = avatarTone(r.Name);
            const stats = resellerStats[r.id] || { count: 0, total: 0, sales: [] };
            const isActive = r.IsActive !== false;
            return (
              <div key={r.id} style={{ background:'var(--bg-card)', borderRadius:'var(--radius-lg)',
                border:'1px solid var(--border)', display:'flex', flexDirection:'column', overflow:'hidden' }}>
                {/* Card Header */}
                <div style={{ padding:20, background:'var(--bg-secondary)' }}>
                  <div style={{ display:'flex', justifyContent:'space-between', alignItems:'flex-start', gap:12 }}>
                    <div style={{ display:'flex', alignItems:'center', gap:12, minWidth:0 }}>
                      <div style={{ width:48, height:48, borderRadius:'var(--radius-md)',
                        background:tone.bg, color:tone.color,
                        display:'flex', alignItems:'center', justifyContent:'center',
                        fontSize:20, fontWeight:700, flexShrink:0 }}>
                        {(r.Name || 'R')[0].toUpperCase()}
                      </div>
                      <div style={{ minWidth:0 }}>
                        <div style={{ fontSize:16, fontWeight:700, color:'var(--text-primary)', lineHeight:1.35, overflowWrap:'anywhere' }}>{r.Name}</div>
                        {r.ContactPerson && (
                          <div style={{ fontSize:12, color:'var(--text-muted)', marginTop:4 }}>{r.ContactPerson}</div>
                        )}
                      </div>
                    </div>
                    <span style={{ ...mutedStyle, fontSize:12, whiteSpace:'nowrap' }}>
                      {isActive ? 'Active' : 'Inactive'}
                    </span>
                  </div>
                </div>

                {/* Contact Info */}
                <div style={{ padding:'16px 20px 8px', display:'flex', flexDirection:'column', gap:8 }}>
                  {r.Phone && (
                    <div style={{ display:'flex', alignItems:'center', gap:8, fontSize:13, color:'var(--text-secondary)' }}>
                      <FaPhone style={{ color:'var(--text-muted)', fontSize:12, flexShrink:0 }} /> {r.Phone}
                    </div>
                  )}
                  {r.Email && (
                    <div style={{ display:'flex', alignItems:'center', gap:8, fontSize:13, color:'var(--text-secondary)', minWidth:0 }}>
                      <FaEnvelope style={{ color:'var(--text-muted)', fontSize:12, flexShrink:0 }} />
                      <span style={{ overflowWrap:'anywhere' }}>{r.Email}</span>
                    </div>
                  )}
                  {r.Address && (
                    <div style={{ display:'flex', alignItems:'flex-start', gap:8, fontSize:13, color:'var(--text-secondary)' }}>
                      <FaMapMarkerAlt style={{ color:'var(--text-muted)', fontSize:12, marginTop:2, flexShrink:0 }} />
                      <span style={{ lineHeight:1.4 }}>{r.Address}</span>
                    </div>
                  )}
                  {!r.Phone && !r.Email && !r.Address && (
                    <div style={{ ...mutedStyle, fontSize:12 }}>No contact info</div>
                  )}
                </div>

                {/* Stats Row */}
                <div style={{ padding:'8px 20px 12px', display:'grid', gridTemplateColumns:'repeat(3, 1fr)', gap:8 }}>
                  {[
                    { label:'Sales',    value: stats.count,                    color:'var(--info)' },
                    { label:'Revenue',  value: formatMoney(stats.total),      color:'var(--inv-accent-ink)' },
                    { label:'Discount', value: `${r.DiscountRate || 0}%`,      color:'var(--warning)' },
                  ].map(s => (
                    <div key={s.label} style={{ textAlign:'center' }}>
                      <div style={{ fontSize:10, color:'var(--text-muted)', fontWeight:700, textTransform:'uppercase', letterSpacing:'0.4px', marginBottom:2 }}>{s.label}</div>
                      <div style={{ ...numStyle, textAlign:'center', fontSize:15, fontWeight:700, color:s.color }}>{s.value}</div>
                    </div>
                  ))}
                </div>

                {/* Actions */}
                <div style={{ padding:'12px 16px', display:'flex', gap:8, marginTop:'auto' }}>
                  <button onClick={() => setViewSales(r)} style={{
                    flex:1, padding:'8px 0', background:'var(--info-bg)', color:'var(--info)',
                    border:'none', borderRadius:'var(--radius-sm)', fontSize:12, fontWeight:700,
                    cursor:'pointer', display:'flex', alignItems:'center', justifyContent:'center', gap:6,
                    transition:'background var(--dur) var(--ease)' }}>
                    <FaEye style={{ fontSize:14 }} /> View Sales
                  </button>
                  <button onClick={() => openEdit(r)} style={{
                    flex:1, padding:'8px 0', background:'var(--accent-dim)', color:'var(--inv-accent-ink)',
                    border:'none', borderRadius:'var(--radius-sm)', fontSize:12, fontWeight:700,
                    cursor:'pointer', display:'flex', alignItems:'center', justifyContent:'center', gap:6,
                    transition:'background var(--dur) var(--ease)' }}>
                    <FaEdit style={{ fontSize:14 }} /> Edit
                  </button>
                  <button onClick={() => setConfirmDelete(r)} style={{
                    padding:'8px 12px', background:'var(--danger-bg)', color:'var(--danger)',
                    border:'none', borderRadius:'var(--radius-sm)', fontSize:12, fontWeight:700,
                    cursor:'pointer', display:'flex', alignItems:'center', justifyContent:'center',
                    transition:'background var(--dur) var(--ease)' }}>
                    <FaTrash style={{ fontSize:14 }} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
        <Pagination
          totalItems={filtered.length}
          currentPage={page}
          pageSize={pageSize}
          onPageChange={setPage}
          onPageSizeChange={(size) => { setPageSize(size); setPage(1); }}
        />
        </>
      ) : (
        /* ── Table View ── */
        <>
        <div style={{ background:'var(--bg-card)', borderRadius:'var(--radius-lg)', overflow:'hidden',
          border:'1px solid var(--border)' }}>
          <div style={{ overflowX:'auto' }}>
            <table style={{ width:'100%', borderCollapse:'collapse' }}>
              <thead>
                <tr>
                  {['Reseller','Contact','Phone','Email','Discount','Sales','Revenue',''].map(h => (
                    <th key={h} style={{ padding:'12px 16px', textAlign: ['Sales','Revenue','Discount'].includes(h) ? 'right' : 'left',
                      fontSize:11, fontWeight:700, color:'var(--text-muted)', textTransform:'uppercase', letterSpacing:'0.5px',
                      background:'var(--bg-secondary)', borderBottom:'1px solid var(--border)' }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {paginatedResellers.map(r => {
                  const tone = avatarTone(r.Name);
                  const stats = resellerStats[r.id] || { count: 0, total: 0, sales: [] };
                  const isActive = r.IsActive !== false;
                  return (
                    <tr key={r.id}
                      onMouseEnter={e => e.currentTarget.style.background='var(--bg-card-hover)'}
                      onMouseLeave={e => e.currentTarget.style.background='transparent'}>
                      <td style={{ padding:'12px 16px', borderBottom:'1px solid var(--line-soft)' }}>
                        <div style={{ display:'flex', alignItems:'center', gap:10 }}>
                          <div style={{ width:36, height:36, borderRadius:'var(--radius-sm)',
                            background:tone.bg, color:tone.color,
                            display:'flex', alignItems:'center', justifyContent:'center',
                            fontSize:14, fontWeight:700, flexShrink:0 }}>
                            {(r.Name||'R')[0].toUpperCase()}
                          </div>
                          <div style={{ minWidth:0 }}>
                            <div style={{ fontSize:13, fontWeight:700, color:'var(--text-primary)' }}>{r.Name}</div>
                            <span style={{ ...mutedStyle, fontSize:11 }}>{isActive ? 'Active' : 'Inactive'}</span>
                          </div>
                        </div>
                      </td>
                      <td style={{ padding:'12px 16px', borderBottom:'1px solid var(--line-soft)', fontSize:13, color:'var(--text-secondary)' }}>
                        {r.ContactPerson || '—'}
                      </td>
                      <td style={{ padding:'12px 16px', borderBottom:'1px solid var(--line-soft)', fontSize:13, color:'var(--text-secondary)' }}>
                        {r.Phone || '—'}
                      </td>
                      <td style={{ padding:'12px 16px', borderBottom:'1px solid var(--line-soft)', fontSize:13, color:'var(--text-secondary)', maxWidth:160,
                        overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>
                        {r.Email || '—'}
                      </td>
                      <td style={{ ...numStyle, padding:'12px 16px', borderBottom:'1px solid var(--line-soft)',
                        fontSize:13, fontWeight:650, color:'var(--warning)' }}>
                        {r.DiscountRate || 0}%
                      </td>
                      <td style={{ ...numStyle, padding:'12px 16px', borderBottom:'1px solid var(--line-soft)',
                        fontSize:13, fontWeight:650, color:'var(--info)' }}>
                        {stats.count}
                      </td>
                      <td style={{ ...numStyle, padding:'12px 16px', borderBottom:'1px solid var(--line-soft)',
                        fontSize:13, fontWeight:700, color:'var(--inv-accent-ink)' }}>
                        {formatMoney(stats.total)}
                      </td>
                      <td style={{ padding:'12px 16px', borderBottom:'1px solid var(--line-soft)' }}>
                        <div style={{ display:'flex', gap:6, justifyContent:'center' }}>
                          <button onClick={() => setViewSales(r)} title="View sales" style={{
                            padding:'6px 8px', background:'var(--info-bg)', color:'var(--info)',
                            border:'none', borderRadius:'var(--radius-sm)', cursor:'pointer', fontSize:14,
                            display:'inline-flex', alignItems:'center', justifyContent:'center' }}>
                            <FaEye />
                          </button>
                          <button onClick={() => openEdit(r)} title="Edit reseller" style={{
                            padding:'6px 8px', background:'var(--accent-dim)', color:'var(--inv-accent-ink)',
                            border:'none', borderRadius:'var(--radius-sm)', cursor:'pointer', fontSize:14,
                            display:'inline-flex', alignItems:'center', justifyContent:'center' }}>
                            <FaEdit />
                          </button>
                          <button onClick={() => setConfirmDelete(r)} title="Delete reseller" style={{
                            padding:'6px 8px', background:'var(--danger-bg)', color:'var(--danger)',
                            border:'none', borderRadius:'var(--radius-sm)', cursor:'pointer', fontSize:14,
                            display:'inline-flex', alignItems:'center', justifyContent:'center' }}>
                            <FaTrash />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
        <Pagination
          totalItems={filtered.length}
          currentPage={page}
          pageSize={pageSize}
          onPageChange={setPage}
          onPageSizeChange={(size) => { setPageSize(size); setPage(1); }}
        />
        </>
      )}

      {/* View Sales Modal */}
      {viewSales && (() => {
        const stats = resellerStats[viewSales.id] || { count: 0, total: 0, sales: [] };
        return (
          <Modal isOpen={true} onClose={() => setViewSales(null)}
            title={viewSales.Name} icon={<FaEye />} maxWidth={720}>
            <Modal.Body padding={0}>
              <div style={{ display:'grid', gridTemplateColumns:'repeat(3,1fr)', gap:8, padding:16,
                background:'var(--bg-secondary)' }}>
                {[
                  { label:'Total Sales',   value: stats.count,                                          color:'var(--info)' },
                  { label:'Total Revenue', value: formatMoney(stats.total),                             color:'var(--inv-accent-ink)' },
                  { label:'Avg Sale',      value: stats.count > 0 ? formatMoney(stats.total/stats.count) : formatMoney(0), color:'var(--warning)' },
                ].map(s => (
                  <div key={s.label} style={{ textAlign:'center' }}>
                    <div style={{ fontSize:11, color:'var(--text-muted)', fontWeight:700, textTransform:'uppercase', letterSpacing:'0.5px', marginBottom:4 }}>{s.label}</div>
                    <div style={{ ...numStyle, textAlign:'center', fontSize:20, fontWeight:700, color:s.color }}>{s.value}</div>
                  </div>
                ))}
              </div>
              <div style={{ padding:'16px 24px', display:'flex', flexDirection:'column', gap:12 }}>
                {stats.sales.length === 0 ? (
                  <div style={{ textAlign:'center', color:'var(--text-muted)', padding:'40px 0', fontSize:14 }}>
                    No sales recorded for this reseller
                  </div>
                ) : stats.sales.map((sale, idx) => {
                  const d = toDate(sale.SaleDate);
                  const items = sale.Items || [];
                  const bottleCount = items.reduce((s, i) => s + (i.Quantity || 0), 0);
                  return (
                    <div key={sale.id} style={{ padding:'12px 16px', background: idx % 2 === 0 ? 'var(--bg-card)' : 'var(--bg-secondary)',
                      border:'1px solid var(--border)', borderRadius:'var(--radius-md)' }}>
                      <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', gap:12 }}>
                        <div style={{ display:'flex', alignItems:'center', gap:12, minWidth:0 }}>
                          <div style={{ width:36, height:36, borderRadius:'var(--radius-sm)', background:'var(--accent-dim)',
                            color:'var(--inv-accent-ink)',
                            display:'flex', alignItems:'center', justifyContent:'center',
                            fontSize:12, fontWeight:700, flexShrink:0, ...monoStyle }}>
                            #{idx + 1}
                          </div>
                          <div style={{ minWidth:0 }}>
                            <div style={{ fontSize:13, fontWeight:700, color:'var(--text-primary)' }}>
                              {formatDate(d)}
                            </div>
                            <div style={{ fontSize:11, color:'var(--text-muted)', marginTop:2 }}>
                              {bottleCount} bottle{bottleCount !== 1 ? 's' : ''} · {sale.PaymentMethod || 'Cash'}
                            </div>
                          </div>
                        </div>
                        <div style={{ textAlign:'right', flexShrink:0 }}>
                          <div style={{ ...numStyle, fontSize:15, fontWeight:700, color:'var(--inv-accent-ink)' }}>
                            {formatMoney(sale.Total)}
                          </div>
                          {sale.Discount > 0 && (
                            <div style={{ ...numStyle, fontSize:11, color:'var(--warning)', marginTop:2 }}>
                              -{formatMoney(sale.Discount)} disc
                            </div>
                          )}
                        </div>
                      </div>
                      {items.length > 0 && (
                        <div style={{ marginTop:8, paddingTop:8, borderTop:'1px solid var(--line-soft)' }}>
                          {items.map((item, i) => (
                            <div key={i} style={{ display:'flex', justifyContent:'space-between', gap:8,
                              fontSize:12, color:'var(--text-secondary)', padding:'3px 0' }}>
                              <span>{item.ProductName || item.Name || 'Item'} · {item.Quantity || 1}</span>
                              <span style={{ ...numStyle, fontWeight:600, color:'var(--text-primary)' }}>
                                {formatMoney((item.Price || 0) * (item.Quantity || 1))}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </Modal.Body>
          </Modal>
        );
      })()}

      {/* Add / Edit Modal */}
      <Modal isOpen={showModal} onClose={closeModal}
        title={editing ? 'Edit Reseller' : 'Add New Reseller'} icon={<FaHandshake />}
        maxWidth={540}>
        <Modal.Body>
          <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:14 }}>
            <div style={{ gridColumn:'1/-1', display:'flex', flexDirection:'column' }}>
              <label style={labelStyle}>
                Business Name <span style={{ color:'var(--danger)' }}>*</span>
              </label>
              <input value={form.Name} onChange={e => setForm(f => ({ ...f, Name: e.target.value }))}
                style={inputStyle} onFocus={focusIn} onBlur={focusOut} />
            </div>
            {[
              { key:'ContactPerson', label:'Contact Person' },
              { key:'Phone',         label:'Phone' },
              { key:'Email',         label:'Email' },
            ].map(({ key, label }) => (
              <div key={key} style={{ display:'flex', flexDirection:'column' }}>
                <label style={labelStyle}>{label}</label>
                <input value={form[key]} onChange={e => setForm(f => ({ ...f, [key]: e.target.value }))}
                  style={inputStyle} onFocus={focusIn} onBlur={focusOut} />
              </div>
            ))}
            <div style={{ display:'flex', flexDirection:'column' }}>
              <label style={labelStyle}>Discount Rate (%)</label>
              <input type="number" min={0} max={100} value={form.DiscountRate}
                onChange={e => setForm(f => ({ ...f, DiscountRate: e.target.value }))}
                style={inputStyle} onFocus={focusIn} onBlur={focusOut} />
            </div>
            <div style={{ gridColumn:'1/-1', display:'flex', flexDirection:'column' }}>
              <label style={labelStyle}>Address</label>
              <textarea value={form.Address} onChange={e => setForm(f => ({ ...f, Address: e.target.value }))} rows={2}
                style={{ ...inputStyle, resize:'vertical' }}
                onFocus={focusIn} onBlur={focusOut} />
            </div>
            <div style={{ gridColumn:'1/-1', display:'flex', alignItems:'center', justifyContent:'space-between',
              padding:'12px 16px', background:'var(--bg-secondary)', borderRadius:'var(--radius-md)', border:'1px solid var(--border)' }}>
              <div>
                <div style={{ fontSize:13, fontWeight:600, color:'var(--text-primary)' }}>Active Status</div>
                <div style={{ fontSize:11, color:'var(--text-muted)', marginTop:2 }}>Inactive resellers won't appear in POS</div>
              </div>
              <button onClick={() => setForm(f => ({ ...f, IsActive: !f.IsActive }))} title="Toggle active status" style={{
                background:'none', border:'none', cursor:'pointer', fontSize:24,
                color: form.IsActive ? 'var(--accent)' : 'var(--text-muted)',
                transition:'color var(--dur) var(--ease)' }}>
                {form.IsActive ? <FaToggleOn /> : <FaToggleOff />}
              </button>
            </div>
          </div>
        </Modal.Body>
        <Modal.Footer>
          <CancelButton onClick={closeModal} />
          <PrimaryButton loading={saving} disabled={!form.Name.trim()} onClick={handleSave}>
            {editing ? 'Save Changes' : 'Add Reseller'}
          </PrimaryButton>
        </Modal.Footer>
      </Modal>

      {/* Confirm Delete */}
      <ConfirmDialog
        isOpen={!!confirmDelete}
        onClose={() => setConfirmDelete(null)}
        onConfirm={() => handleDelete(confirmDelete.id)}
        title="Delete Reseller?"
        message={<span>Are you sure you want to delete <strong style={{color:'var(--accent)'}}>{confirmDelete?.Name}</strong>? This cannot be undone.</span>}
        confirmLabel="Yes, Delete" loading={deleting}
      />
    </div>
  );
}
