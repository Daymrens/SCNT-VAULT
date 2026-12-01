import React, { useState, useMemo, useEffect, useRef } from 'react';
import { useData } from '../contexts/DataContext';
import {
  FaPlus, FaEdit, FaTrash, FaTruck, FaFilter,
  FaPhone, FaEnvelope, FaMapMarkerAlt, FaUser,
  FaEye, FaCheck, FaSearch, FaCopy, FaWallet
} from 'react-icons/fa';
import Pagination from '../components/shared/Pagination';
import Modal, { CancelButton, PrimaryButton } from '../components/shared/Modal';
import ConfirmDialog from '../components/shared/ConfirmDialog';
import { useToast } from '../components/shared/Toast';
import { productImage, onImageError, numStyle, mutedStyle, formatMoney } from '../ui';

const EMPTY_FORM = { Name: '', ContactPerson: '', Phone: '', Email: '', Address: '' };

const SORT_OPTIONS = [
  { value:'name-asc',  label:'Name A→Z' },
  { value:'name-desc', label:'Name Z→A' },
  { value:'spend-desc', label:'Spend ↓' },
  { value:'po-desc',    label:'POs ↓' },
  { value:'products-desc', label:'Products ↓' },
];

function sortSuppliers(arr, sortBy, poBySupplier, productsBySupplier) {
  const sorted = [...arr];
  switch (sortBy) {
    case 'name-asc':       return sorted.sort((a,b) => (a.Name||'').localeCompare(b.Name||''));
    case 'name-desc':      return sorted.sort((a,b) => (b.Name||'').localeCompare(a.Name||''));
    case 'spend-desc':     return sorted.sort((a,b) => ((poBySupplier[b.id]?.total)||0) - ((poBySupplier[a.id]?.total)||0));
    case 'po-desc':        return sorted.sort((a,b) => ((poBySupplier[b.id]?.count)||0) - ((poBySupplier[a.id]?.count)||0));
    case 'products-desc':  return sorted.sort((a,b) => ((productsBySupplier[b.id]?.length)||0) - ((productsBySupplier[a.id]?.length)||0));
    default:               return sorted;
  }
}

/* Semantic token pairs replace the old hardcoded palette array. */
const AVATAR_TONES = [
  { bg:'var(--info-bg)',    color:'var(--info)' },
  { bg:'var(--accent-dim)', color:'var(--inv-accent-ink)' },
  { bg:'var(--warning-bg)', color:'var(--warning)' },
  { bg:'var(--success-bg)', color:'var(--success)' },
  { bg:'var(--danger-bg)',  color:'var(--danger)' },
  { bg:'var(--line-soft)',  color:'var(--text-secondary)' },
];

const avatarTone = (name) => AVATAR_TONES[(name?.charCodeAt(0) || 0) % AVATAR_TONES.length];

export default function Suppliers() {
  const { suppliers, products, purchaseOrders, loading, addSupplier, updateSupplier, deleteSupplier, loadPurchaseOrders } = useData();
  const { showToast } = useToast();
  useEffect(() => { loadPurchaseOrders(); }, [loadPurchaseOrders]);
  const [search, setSearch]             = useState('');
  const [sortBy, setSortBy]             = useState('name-asc');
  const [viewMode, setViewMode]         = useState('grid');
  const [showModal, setShowModal]       = useState(false);
  const [editing, setEditing]           = useState(null);
  const [form, setForm]                 = useState(EMPTY_FORM);
  const [saving, setSaving]             = useState(false);
  const [deleting, setDeleting]         = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(null);
  const [viewSupplier, setViewSupplier]   = useState(null);
  const [copied, setCopied]             = useState('');
  const searchRef = useRef(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);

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

  const productsBySupplier = useMemo(() => {
    const map = {};
    products.forEach(p => {
      const sid = p.SupplierId != null ? String(p.SupplierId) : null;
      if (!sid) return;
      if (!map[sid]) map[sid] = [];
      map[sid].push(p);
    });
    return map;
  }, [products]);

  const poBySupplier = useMemo(() => {
    const map = {};
    (purchaseOrders || []).forEach(po => {
      const sid = po.SupplierId != null ? String(po.SupplierId) : null;
      if (!sid) return;
      if (!map[sid]) map[sid] = { count: 0, total: 0, orders: [] };
      map[sid].count++;
      map[sid].total += po.TotalAmount || po.Total || 0;
      map[sid].orders.push(po);
    });
    return map;
  }, [purchaseOrders]);

  const totalSpend = useMemo(() =>
    Object.values(poBySupplier).reduce((s, v) => s + v.total, 0), [poBySupplier]);

  const filtered = useMemo(() => {
    const q = search.toLowerCase();
    let list = suppliers.filter(s =>
      s.Name?.toLowerCase().includes(q) ||
      s.ContactPerson?.toLowerCase().includes(q) ||
      s.Email?.toLowerCase().includes(q) ||
      s.Phone?.toLowerCase().includes(q)
    );
    return sortSuppliers(list, sortBy, poBySupplier, productsBySupplier);
  }, [suppliers, search, sortBy, poBySupplier, productsBySupplier]);

  const paginatedSuppliers = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filtered.slice(start, start + pageSize);
  }, [filtered, page, pageSize]);

  useEffect(() => { setPage(1); }, [search, sortBy]);

  const openAdd  = () => { setEditing(null); setForm(EMPTY_FORM); setShowModal(true); };
  const openEdit = (s) => {
    setEditing(s);
    setForm({ Name: s.Name||'', ContactPerson: s.ContactPerson||'',
      Phone: s.Phone||'', Email: s.Email||'', Address: s.Address||'' });
    setShowModal(true);
  };
  const closeModal = () => { setShowModal(false); setEditing(null); setForm(EMPTY_FORM); };

  const handleSave = async () => {
    if (!form.Name.trim()) return;
    setSaving(true);
    try {
      if (editing) {
        await updateSupplier(editing.id, form);
        showToast('Supplier updated', 'success');
      } else {
        await addSupplier(form);
        showToast('Supplier added', 'success');
      }
      closeModal();
    } catch (e) { console.error(e); showToast('Failed to save supplier', 'error'); }
    finally { setSaving(false); }
  };

  const handleDelete = async (id) => {
    setDeleting(true);
    try {
      await deleteSupplier(id);
      showToast('Supplier deleted', 'success');
    }
    catch (e) { console.error(e); showToast('Failed to delete supplier', 'error'); }
    finally { setDeleting(false); setConfirmDelete(null); }
  };

  const copyToClipboard = (text, key) => {
    navigator.clipboard.writeText(text).then(() => {
      setCopied(key);
      setTimeout(() => setCopied(''), 1500);
    });
  };

  const inputStyle = {
    width:'100%', padding:'9px 10px 9px 32px', border:'1.5px solid var(--border)',
    borderRadius:'var(--radius-sm)', fontSize:13, outline:'none', boxSizing:'border-box',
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
      <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fill, minmax(300px, 1fr))', gap:20 }}>
        {[1,2,3,4,5,6].map(i => <div key={i} className="skeleton" style={{ height:280, borderRadius:16 }} />)}
      </div>
    </div>
  );

  if (!suppliers.length) return (
    <div className="inventory-page" style={{ background:'var(--bg-card)', border:'1px solid var(--border)',
      borderRadius:'var(--radius-lg)', padding:'64px 32px', textAlign:'center' }}>
      <div style={{ width:72, height:72, borderRadius:'50%', background:'var(--accent-dim)',
        display:'flex', alignItems:'center', justifyContent:'center', margin:'0 auto 20px' }}>
        <FaTruck style={{ fontSize:32, color:'var(--accent)' }} />
      </div>
      <h2 style={{ fontSize:22, fontWeight:700, color:'var(--text-primary)', marginBottom:8 }}>No suppliers yet</h2>
      <p style={{ ...mutedStyle, fontSize:14, lineHeight:1.5, maxWidth:360, margin:'0 auto 24px' }}>
        Add your first supplier to start tracking products, purchase orders, and spending.
      </p>
      <button onClick={openAdd} style={{
        display:'inline-flex', alignItems:'center', gap:8, padding:'12px 24px',
        background:'var(--accent)', color:'var(--inv-on-accent)',
        border:'none', borderRadius:'var(--radius-sm)', fontSize:14, fontWeight:700, cursor:'pointer',
        transition:'background var(--dur) var(--ease)' }}
        onMouseEnter={e => e.currentTarget.style.background='var(--accent-dark)'}
        onMouseLeave={e => e.currentTarget.style.background='var(--accent)'}>
        <FaPlus style={{ fontSize:16 }} /> Add Your First Supplier
      </button>
    </div>
  );

  return (
    <div className="inventory-page">
      {/* Header */}
      <div className="inv-header">
        <div className="inv-header__main">
          <h1 className="inv-title">Supplier directory</h1>
          <p className="inv-subtitle">Vendors, purchase orders and spend.</p>
          <p style={{ ...mutedStyle, fontSize:12, marginTop:4 }}>
            {filtered.length} of {suppliers.length} supplier{suppliers.length !== 1 ? 's' : ''}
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
              placeholder="Search suppliers... (press /)" />
          </div>
          <button onClick={openAdd} className="inv-btn inv-btn--primary" style={{ fontSize:13 }}
            onMouseEnter={e => e.currentTarget.style.background='var(--accent-dark)'}
            onMouseLeave={e => e.currentTarget.style.background='var(--accent)'}>
            <FaPlus style={{ fontSize:16 }} /> Add Supplier
          </button>
        </div>
      </div>

      {/* Stat Cards */}
      <div className="inv-stats">
        <div className="inv-stat">
          <div className="inv-stat__icon" style={{ background:'var(--accent-dim)', color:'var(--accent)' }}>
            <FaTruck style={{ fontSize:18 }} />
          </div>
          <div>
            <div className="inv-stat__value">{suppliers.length}</div>
            <div className="inv-stat__label">Total Suppliers</div>
          </div>
        </div>
        <div className="inv-stat">
          <div className="inv-stat__icon" style={{ background:'var(--bg-secondary)', color:'var(--text-secondary)' }}>
            <FaEye style={{ fontSize:18 }} />
          </div>
          <div>
            <div className="inv-stat__value">{products.length}</div>
            <div className="inv-stat__label">Products Supplied</div>
          </div>
        </div>
        <div className="inv-stat">
          <div className="inv-stat__icon" style={{ background:'var(--info-bg)', color:'var(--info)' }}>
            <FaUser style={{ fontSize:18 }} />
          </div>
          <div>
            <div className="inv-stat__value">{(purchaseOrders||[]).length}</div>
            <div className="inv-stat__label">Purchase Orders</div>
          </div>
        </div>
        <div className="inv-stat">
          <div className="inv-stat__icon" style={{ background:'var(--warning-bg)', color:'var(--warning)' }}>
            <FaWallet style={{ fontSize:18 }} />
          </div>
          <div>
            <div className="inv-stat__value" style={{ color:'var(--warning)', fontSize:20 }}>{formatMoney(totalSpend)}</div>
            <div className="inv-stat__label">Total Spend</div>
          </div>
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

      {/* Suppliers: Grid or Table */}
      {filtered.length === 0 ? (
        <div style={{ background:'var(--bg-card)', border:'1px solid var(--border)', borderRadius:'var(--radius-lg)', padding:'48px 20px', textAlign:'center',
          color:'var(--text-muted)', fontSize:14 }}>
          {search ? 'No suppliers match your search' : 'No suppliers yet — add one to get started'}
        </div>
      ) : viewMode === 'grid' ? (
        /* ── Grid View ── */
        <>
        <div className="inv-grid" style={{ gridTemplateColumns:'repeat(auto-fill, minmax(300px, 1fr))' }}>
          {paginatedSuppliers.map(s => {
            const tone    = avatarTone(s.Name);
            const prodList = productsBySupplier[s.id] || [];
            const poStats  = poBySupplier[s.id] || { count: 0, total: 0 };
            return (
              <div key={s.id} style={{ background:'var(--bg-card)', border:'1px solid var(--border)',
                borderRadius:'var(--radius-lg)', display:'flex', flexDirection:'column', overflow:'hidden' }}>
                {/* Card Header */}
                <div style={{ padding:20, background:'var(--bg-secondary)' }}>
                  <div style={{ display:'flex', alignItems:'center', gap:12 }}>
                    <div style={{ width:52, height:52, borderRadius:'var(--radius-md)',
                      background:tone.bg, color:tone.color,
                      display:'flex', alignItems:'center', justifyContent:'center',
                      fontSize:20, fontWeight:700, flexShrink:0 }}>
                      {(s.Name || 'S')[0].toUpperCase()}
                    </div>
                    <div style={{ flex:1, minWidth:0 }}>
                      <div style={{ fontSize:16, fontWeight:700, color:'var(--text-primary)', lineHeight:1.35, overflowWrap:'anywhere' }}>
                        {s.Name}
                      </div>
                      {s.ContactPerson && (
                        <div style={{ fontSize:12, color:'var(--text-muted)', marginTop:4, display:'flex', alignItems:'center', gap:6 }}>
                          <FaUser style={{ fontSize:12 }} /> {s.ContactPerson}
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* Contact Info */}
                <div style={{ padding:'16px 20px 8px', display:'flex', flexDirection:'column', gap:8 }}>
                  {s.Phone && (
                    <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', gap:8 }}>
                      <div style={{ display:'flex', alignItems:'center', gap:8, fontSize:13, color:'var(--text-secondary)' }}>
                        <FaPhone style={{ color:'var(--text-muted)', fontSize:12 }} /> {s.Phone}
                      </div>
                      <button onClick={() => copyToClipboard(s.Phone, s.id+'phone')} title="Copy phone number" style={{
                        background:'none', border:'none', cursor:'pointer', padding:4,
                        color: copied === s.id+'phone' ? 'var(--success)' : 'var(--text-muted)', fontSize:14 }}>
                        {copied === s.id+'phone' ? <FaCheck style={{ fontSize:14 }} /> : <FaCopy style={{ fontSize:14 }} />}
                      </button>
                    </div>
                  )}
                  {s.Email && (
                    <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', gap:8 }}>
                      <div style={{ display:'flex', alignItems:'center', gap:8, fontSize:13, color:'var(--text-secondary)', minWidth:0 }}>
                        <FaEnvelope style={{ color:'var(--text-muted)', fontSize:12, flexShrink:0 }} />
                        <span style={{ overflowWrap:'anywhere' }}>{s.Email}</span>
                      </div>
                      <button onClick={() => copyToClipboard(s.Email, s.id+'email')} title="Copy email address" style={{
                        background:'none', border:'none', cursor:'pointer', padding:4, flexShrink:0,
                        color: copied === s.id+'email' ? 'var(--success)' : 'var(--text-muted)', fontSize:14 }}>
                        {copied === s.id+'email' ? <FaCheck style={{ fontSize:14 }} /> : <FaCopy style={{ fontSize:14 }} />}
                      </button>
                    </div>
                  )}
                  {s.Address && (
                    <div style={{ display:'flex', alignItems:'flex-start', gap:8, fontSize:13, color:'var(--text-secondary)' }}>
                      <FaMapMarkerAlt style={{ color:'var(--text-muted)', fontSize:12, marginTop:2, flexShrink:0 }} />
                      <span style={{ lineHeight:1.4 }}>{s.Address}</span>
                    </div>
                  )}
                  {!s.Phone && !s.Email && !s.Address && (
                    <div style={{ ...mutedStyle, fontSize:12 }}>No contact info</div>
                  )}
                </div>

                {/* Stats Row — product names stay in the detail view, not decorative chips here */}
                <div style={{ padding:'8px 20px 12px', display:'grid', gridTemplateColumns:'repeat(3, 1fr)', gap:8 }}>
                  {[
                    { label:'Products',  value: prodList.length,            color:'var(--info)' },
                    { label:'PO Count',  value: poStats.count,              color:'var(--info)' },
                    { label:'Spend',     value: formatMoney(poStats.total), color:'var(--warning)' },
                  ].map(st => (
                    <div key={st.label} style={{ textAlign:'center' }}>
                      <div style={{ fontSize:10, color:'var(--text-muted)', fontWeight:700, textTransform:'uppercase', letterSpacing:'0.4px', marginBottom:2 }}>{st.label}</div>
                      <div style={{ ...numStyle, textAlign:'center', fontSize:15, fontWeight:700, color:st.color }}>{st.value}</div>
                    </div>
                  ))}
                </div>

                {/* Actions */}
                <div style={{ padding:'12px 16px', display:'flex', gap:8, marginTop:'auto' }}>
                  <button onClick={() => setViewSupplier(s)} style={{
                    flex:1, padding:'8px 0', background:'var(--info-bg)', color:'var(--info)',
                    border:'none', borderRadius:'var(--radius-sm)', fontSize:12, fontWeight:700,
                    cursor:'pointer', display:'flex', alignItems:'center', justifyContent:'center', gap:6,
                    transition:'background var(--dur) var(--ease)' }}>
                    <FaEye style={{ fontSize:14 }} /> View Products
                  </button>
                  <button onClick={() => openEdit(s)} style={{
                    flex:1, padding:'8px 0', background:'var(--accent-dim)', color:'var(--inv-accent-ink)',
                    border:'none', borderRadius:'var(--radius-sm)', fontSize:12, fontWeight:700,
                    cursor:'pointer', display:'flex', alignItems:'center', justifyContent:'center', gap:6,
                    transition:'background var(--dur) var(--ease)' }}>
                    <FaEdit style={{ fontSize:14 }} /> Edit
                  </button>
                  <button onClick={() => setConfirmDelete(s)} style={{
                    padding:'8px 12px', background:'var(--danger-bg)', color:'var(--danger)',
                    border:'none', borderRadius:'var(--radius-sm)', fontSize:12, cursor:'pointer',
                    display:'flex', alignItems:'center', justifyContent:'center',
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
        <div style={{ background:'var(--bg-card)', border:'1px solid var(--border)', borderRadius:'var(--radius-lg)', overflow:'hidden' }}>
          <div style={{ overflowX:'auto' }}>
            <table style={{ width:'100%', borderCollapse:'collapse' }}>
              <thead>
                <tr>
                  {['Supplier','Phone','Email','Products','POs','Spend',''].map(h => (
                    <th key={h} style={{ padding:'12px 16px', textAlign: ['Spend','Products','POs'].includes(h) ? 'right' : 'left',
                      fontSize:11, fontWeight:700, color:'var(--text-muted)', textTransform:'uppercase', letterSpacing:'0.5px',
                      background:'var(--bg-secondary)', borderBottom:'1px solid var(--border)' }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {paginatedSuppliers.map(s => {
                  const tone    = avatarTone(s.Name);
                  const prodList = productsBySupplier[s.id] || [];
                  const poStats  = poBySupplier[s.id] || { count: 0, total: 0 };
                  return (
                    <tr key={s.id}
                      onMouseEnter={e => e.currentTarget.style.background='var(--bg-card-hover)'}
                      onMouseLeave={e => e.currentTarget.style.background='transparent'}>
                      <td style={{ padding:'12px 16px', borderBottom:'1px solid var(--line-soft)' }}>
                        <div style={{ display:'flex', alignItems:'center', gap:10 }}>
                          <div style={{ width:36, height:36, borderRadius:'var(--radius-sm)',
                            background:tone.bg, color:tone.color,
                            display:'flex', alignItems:'center', justifyContent:'center',
                            fontSize:14, fontWeight:700, flexShrink:0 }}>
                            {(s.Name||'S')[0].toUpperCase()}
                          </div>
                          <div style={{ minWidth:0 }}>
                            <div style={{ fontSize:13, fontWeight:700, color:'var(--text-primary)' }}>{s.Name}</div>
                            {s.ContactPerson && <div style={{ fontSize:11, color:'var(--text-muted)' }}>{s.ContactPerson}</div>}
                          </div>
                        </div>
                      </td>
                      <td style={{ padding:'12px 16px', borderBottom:'1px solid var(--line-soft)', fontSize:13, color:'var(--text-secondary)' }}>
                        {s.Phone || '—'}
                      </td>
                      <td style={{ padding:'12px 16px', borderBottom:'1px solid var(--line-soft)', fontSize:13, color:'var(--text-secondary)', maxWidth:160,
                        overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>
                        {s.Email || '—'}
                      </td>
                      <td style={{ ...numStyle, padding:'12px 16px', borderBottom:'1px solid var(--line-soft)',
                        fontSize:13, fontWeight:650, color:'var(--info)' }}>
                        {prodList.length}
                      </td>
                      <td style={{ ...numStyle, padding:'12px 16px', borderBottom:'1px solid var(--line-soft)',
                        fontSize:13, fontWeight:650, color:'var(--info)' }}>
                        {poStats.count}
                      </td>
                      <td style={{ ...numStyle, padding:'12px 16px', borderBottom:'1px solid var(--line-soft)',
                        fontSize:13, fontWeight:700, color:'var(--warning)' }}>
                        {formatMoney(poStats.total)}
                      </td>
                      <td style={{ padding:'12px 16px', borderBottom:'1px solid var(--line-soft)' }}>
                        <div style={{ display:'flex', gap:6, justifyContent:'center' }}>
                          <button onClick={() => setViewSupplier(s)} title="View products" style={{
                            padding:'6px 8px', background:'var(--info-bg)', color:'var(--info)',
                            border:'none', borderRadius:'var(--radius-sm)', cursor:'pointer', fontSize:14,
                            display:'inline-flex', alignItems:'center', justifyContent:'center' }}>
                            <FaEye />
                          </button>
                          <button onClick={() => openEdit(s)} title="Edit supplier" style={{
                            padding:'6px 8px', background:'var(--accent-dim)', color:'var(--inv-accent-ink)',
                            border:'none', borderRadius:'var(--radius-sm)', cursor:'pointer', fontSize:14,
                            display:'inline-flex', alignItems:'center', justifyContent:'center' }}>
                            <FaEdit />
                          </button>
                          <button onClick={() => setConfirmDelete(s)} title="Delete supplier" style={{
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

      {/* View Products Modal */}
      {viewSupplier && (() => {
        const prodList = productsBySupplier[viewSupplier.id] || [];
        const poStats  = poBySupplier[viewSupplier.id] || { count: 0, total: 0, orders: [] };
        const totalStock = prodList.reduce((s, p) => s + (p.Stock||0), 0);
        return (
          <Modal isOpen={true} onClose={() => setViewSupplier(null)}
            title={viewSupplier.Name} icon={<FaEye />} maxWidth={700}>
            <Modal.Body padding={0}>
              <div style={{ display:'grid', gridTemplateColumns:'repeat(4,1fr)', gap:8, padding:16,
                background:'var(--bg-secondary)' }}>
                {[
                  { label:'Products',    value: prodList.length,              color:'var(--info)' },
                  { label:'Total Stock', value: totalStock,                   color:'var(--inv-accent-ink)' },
                  { label:'PO Orders',   value: poStats.count,                color:'var(--info)' },
                  { label:'Total Spend', value: formatMoney(poStats.total),   color:'var(--warning)' },
                ].map(st => (
                  <div key={st.label} style={{ textAlign:'center' }}>
                    <div style={{ fontSize:10, color:'var(--text-muted)', fontWeight:700, textTransform:'uppercase', letterSpacing:'0.5px', marginBottom:4 }}>{st.label}</div>
                    <div style={{ ...numStyle, textAlign:'center', fontSize:18, fontWeight:700, color:st.color }}>{st.value}</div>
                  </div>
                ))}
              </div>
              <div style={{ padding:'16px 24px', display:'flex', flexDirection:'column', gap:12 }}>
                {prodList.length === 0 ? (
                  <div style={{ textAlign:'center', color:'var(--text-muted)', padding:'40px 0', fontSize:14 }}>
                    No products linked to this supplier
                  </div>
                ) : prodList.map(p => {
                  const isLow = (p.Stock||0) <= (p.LowStockThreshold||10);
                  return (
                    <div key={p.id} style={{ display:'flex', alignItems:'center', gap:14 }}>
                      <div style={{ width:52, height:52, borderRadius:'var(--radius-md)', background:'var(--bg-secondary)',
                        display:'flex', alignItems:'center', justifyContent:'center', flexShrink:0 }}>
                        <img src={productImage(p.ImagePath || p.Image)} alt={p.Name}
                          style={{ maxWidth:44, maxHeight:44, objectFit:'contain' }}
                          onError={onImageError} />
                      </div>
                      <div style={{ flex:1, minWidth:0 }}>
                        <div style={{ fontSize:13, fontWeight:700, color:'var(--text-primary)', lineHeight:1.4, overflowWrap:'anywhere' }}>
                          {p.Name}
                        </div>
                        <div style={{ fontSize:11, color:'var(--text-muted)', marginTop:2 }}>{p.Brand} · {p.Category}</div>
                      </div>
                      <div style={{ textAlign:'right', flexShrink:0 }}>
                        <div style={{ ...numStyle, fontSize:13, fontWeight:700, color:'var(--inv-accent-ink)' }}>
                          {formatMoney(p.SellingPrice||p.Price)}
                        </div>
                        <div style={{ fontSize:11, marginTop:2, fontWeight:600,
                          color: isLow ? 'var(--danger)' : 'var(--text-muted)' }}>
                          {p.Stock||0} in stock
                        </div>
                      </div>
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
        title={editing ? 'Edit Supplier' : 'Add New Supplier'} icon={<FaTruck />}
        maxWidth={520}>
        <Modal.Body>
          <div style={{ display:'flex', flexDirection:'column', gap:14 }}>
            {[
              { key:'Name',          label:'Supplier Name',  icon:<FaTruck />,       required:true },
              { key:'ContactPerson', label:'Contact Person', icon:<FaUser /> },
              { key:'Phone',         label:'Phone Number',   icon:<FaPhone />,       type:'tel' },
              { key:'Email',         label:'Email Address',  icon:<FaEnvelope />,    type:'email' },
            ].map(({ key, label, icon, type='text', required }) => (
              <div key={key} style={{ display:'flex', flexDirection:'column' }}>
                <label style={labelStyle}>
                  {label}{required && <span style={{ color:'var(--danger)' }}> *</span>}
                </label>
                <div style={{ position:'relative' }}>
                  <span style={{ position:'absolute', left:10, top:'50%', transform:'translateY(-50%)', color:'var(--text-muted)', fontSize:14 }}>{icon}</span>
                  <input type={type} value={form[key]}
                    onChange={e => setForm(f => ({ ...f, [key]: e.target.value }))}
                    style={inputStyle} onFocus={focusIn} onBlur={focusOut} />
                </div>
              </div>
            ))}
            <div style={{ display:'flex', flexDirection:'column' }}>
              <label style={labelStyle}>Address</label>
              <div style={{ position:'relative' }}>
                <span style={{ position:'absolute', left:10, top:10, color:'var(--text-muted)', fontSize:14 }}><FaMapMarkerAlt /></span>
                <textarea value={form.Address} onChange={e => setForm(f => ({ ...f, Address: e.target.value }))} rows={2}
                  style={{ ...inputStyle, paddingTop:10, paddingBottom:10, resize:'vertical' }}
                  onFocus={focusIn} onBlur={focusOut} />
              </div>
            </div>
          </div>
        </Modal.Body>
        <Modal.Footer>
          <CancelButton onClick={closeModal} />
          <PrimaryButton loading={saving} disabled={!form.Name.trim()} onClick={handleSave}>
            {editing ? 'Save Changes' : 'Add Supplier'}
          </PrimaryButton>
        </Modal.Footer>
      </Modal>

      {/* Confirm Delete */}
      <ConfirmDialog
        isOpen={!!confirmDelete}
        onClose={() => setConfirmDelete(null)}
        onConfirm={() => handleDelete(confirmDelete.id)}
        title="Delete Supplier?"
        message={<span>Are you sure you want to delete <strong>{confirmDelete?.Name}</strong>? This cannot be undone.</span>}
        confirmLabel="Yes, Delete" loading={deleting}
      />
    </div>
  );
}
