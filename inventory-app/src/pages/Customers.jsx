import React, { useState, useMemo, useEffect, useRef } from 'react';
import { useData } from '../contexts/DataContext';
import { useSettings } from '../contexts/SettingsContext';
import {
  FaPlus, FaEdit, FaTrash, FaUser, FaFilter,
  FaPhone, FaEnvelope, FaMapMarkerAlt, FaStar,
  FaShoppingBag, FaHistory, FaChevronDown, FaChevronUp,
  FaMedal, FaSearch, FaCheck, FaBars
} from 'react-icons/fa';
import Pagination from '../components/shared/Pagination';
import Modal, { CancelButton, PrimaryButton } from '../components/shared/Modal';
import ConfirmDialog from '../components/shared/ConfirmDialog';
import { useToast } from '../components/shared/Toast';
import { monoStyle, numStyle, mutedStyle, formatMoney, formatDate } from '../ui';

const EMPTY_FORM = { Name: '', Phone: '', Email: '', Address: '', LoyaltyPoints: 0 };

function toDate(v) {
  if (!v) return new Date(0);
  return v?.toDate ? v.toDate() : new Date(v);
}

const SORT_OPTIONS = [
  { value:'name',      label:'Name' },
  { value:'purchases', label:'Purchases' },
  { value:'spent',     label:'Spent' },
  { value:'loyalty',   label:'Loyalty' },
  { value:'recent',    label:'Recent' },
];

/* Semantic token pairs replace the old hardcoded palette array. */
const AVATAR_TONES = [
  { bg:'var(--accent-dim)', color:'var(--inv-accent-ink)' },
  { bg:'var(--info-bg)',    color:'var(--info)' },
  { bg:'var(--success-bg)', color:'var(--success)' },
  { bg:'var(--warning-bg)', color:'var(--warning)' },
  { bg:'var(--danger-bg)',  color:'var(--danger)' },
  { bg:'var(--line-soft)',  color:'var(--text-secondary)' },
];

const avatarTone = (name) => AVATAR_TONES[(name?.charCodeAt(0) || 0) % AVATAR_TONES.length];

export default function Customers() {
  const { customers, sales, loading, addCustomer, updateCustomer, deleteCustomer, loadSales } = useData();
  const { settings } = useSettings();
  const { showToast } = useToast();
  const [search, setSearch]             = useState('');
  const [sortBy, setSortBy]             = useState('name');
  const [viewMode, setViewMode]         = useState('grid');
  const [showModal, setShowModal]       = useState(false);
  const [editing, setEditing]           = useState(null);
  const [form, setForm]                 = useState(EMPTY_FORM);
  const [saving, setSaving]             = useState(false);
  const [deleting, setDeleting]         = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(null);
  const [viewOrders, setViewOrders]       = useState(null);
  const [copied, setCopied]               = useState('');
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

  const ordersByCustomer = useMemo(() => {
    const map = {};
    sales.forEach(s => {
      if (s.CustomerId != null) {
        const k = String(s.CustomerId);
        if (!map[k]) map[k] = [];
        map[k].push(s);
      }
    });
    Object.values(map).forEach(arr =>
      arr.sort((a, b) => toDate(b.SaleDate) - toDate(a.SaleDate))
    );
    return map;
  }, [sales]);

  const customerStats = useMemo(() => {
    const map = {};
    customers.forEach(c => {
      const orders = ordersByCustomer[c.id] || [];
      const totalSpent = orders.reduce((s, o) => s + (o.Total || 0), 0);
      const lastOrder  = orders[0] ? toDate(orders[0].SaleDate) : null;
      const prodCount = {};
      orders.forEach(o => (o.Items||[]).forEach(i => {
        const n = i.ProductName || i.PerfumeName || 'Unknown';
        prodCount[n] = (prodCount[n] || 0) + (i.Quantity || 1);
      }));
      const topProducts = Object.entries(prodCount).sort((a,b) => b[1]-a[1]).slice(0,3).map(([n]) => n);
      map[c.id] = { count: orders.length, totalSpent, lastOrder, topProducts };
    });
    return map;
  }, [customers, ordersByCustomer]);

  const totalLoyalty   = useMemo(() => customers.reduce((s, c) => s + (c.LoyaltyPoints||0), 0), [customers]);
  const totalRevenue   = useMemo(() => Object.values(customerStats).reduce((s, v) => s + v.totalSpent, 0), [customerStats]);
  const topCustomer    = useMemo(() => customers.reduce((best, c) =>
    (customerStats[c.id]?.totalSpent || 0) > (customerStats[best?.id]?.totalSpent || 0) ? c : best
  , customers[0]), [customers, customerStats]);

  const filtered = useMemo(() => {
    const q = search.toLowerCase();
    const list = customers.filter(c =>
      c.Name?.toLowerCase().includes(q) ||
      c.Email?.toLowerCase().includes(q) ||
      c.Phone?.toLowerCase().includes(q)
    );
    return [...list].sort((a, b) => {
      if (sortBy === 'purchases') return (customerStats[b.id]?.count||0) - (customerStats[a.id]?.count||0);
      if (sortBy === 'loyalty')   return (b.LoyaltyPoints||0) - (a.LoyaltyPoints||0);
      if (sortBy === 'spent')     return (customerStats[b.id]?.totalSpent||0) - (customerStats[a.id]?.totalSpent||0);
      if (sortBy === 'recent') {
        const da = customerStats[a.id]?.lastOrder || new Date(0);
        const db = customerStats[b.id]?.lastOrder || new Date(0);
        return db - da;
      }
      return (a.Name||'').localeCompare(b.Name||'');
    });
  }, [customers, search, sortBy, customerStats]);

  const paginatedCustomers = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filtered.slice(start, start + pageSize);
  }, [filtered, page, pageSize]);

  useEffect(() => { setPage(1); }, [search, sortBy]);

  const openAdd  = () => { setEditing(null); setForm(EMPTY_FORM); setShowModal(true); };
  const openEdit = (c) => {
    setEditing(c);
    setForm({ Name: c.Name||'', Phone: c.Phone||'', Email: c.Email||'', Address: c.Address||'', LoyaltyPoints: c.LoyaltyPoints||0 });
    setShowModal(true);
  };
  const closeModal = () => { setShowModal(false); setEditing(null); setForm(EMPTY_FORM); };

  const handleSave = async () => {
    if (!form.Name.trim()) return;
    setSaving(true);
    try {
      const payload = { ...form, LoyaltyPoints: Number(form.LoyaltyPoints)||0 };
      if (editing) {
        await updateCustomer(editing.id, payload);
        showToast('Customer updated', 'success');
      } else {
        await addCustomer(payload);
        showToast('Customer added', 'success');
      }
      closeModal();
    } catch (e) { console.error(e); showToast('Failed to save customer', 'error'); }
    finally { setSaving(false); }
  };

  const handleDelete = async (id) => {
    setDeleting(true);
    try {
      await deleteCustomer(id);
      showToast('Customer deleted', 'success');
    }
    catch (e) { console.error(e); showToast('Failed to delete customer', 'error'); }
    finally { setDeleting(false); setConfirmDelete(null); }
  };

  const copy = (text, key) => {
    navigator.clipboard.writeText(text).then(() => {
      setCopied(key); setTimeout(() => setCopied(''), 1500);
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
      <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fill, minmax(280px, 1fr))', gap:18 }}>
        {[1,2,3,4,5,6].map(i => <div key={i} className="skeleton" style={{ height:320, borderRadius:16 }} />)}
      </div>
    </div>
  );

  if (!customers.length) return (
    <div className="inventory-page" style={{ background:'var(--bg-card)', borderRadius:'var(--radius-lg)', padding:'64px 32px', textAlign:'center',
      border:'1px solid var(--border)' }}>
      <div style={{ width:72, height:72, borderRadius:'50%', background:'var(--accent-dim)',
        display:'flex', alignItems:'center', justifyContent:'center', margin:'0 auto 20px' }}>
        <FaUser style={{ fontSize:32, color:'var(--accent)' }} />
      </div>
      <h2 style={{ fontSize:22, fontWeight:700, color:'var(--text-primary)', marginBottom:8 }}>No customers yet</h2>
      <p style={{ ...mutedStyle, fontSize:14, lineHeight:1.5, maxWidth:360, margin:'0 auto 24px' }}>
        Add your first customer to start tracking orders, loyalty points, and purchase history.
      </p>
      <button onClick={openAdd} style={{
        display:'inline-flex', alignItems:'center', gap:8, padding:'12px 24px',
        background:'var(--accent)', color:'var(--inv-on-accent)',
        border:'none', borderRadius:'var(--radius-sm)', fontSize:14, fontWeight:700, cursor:'pointer',
        transition:'background var(--dur) var(--ease)' }}
        onMouseEnter={e => e.currentTarget.style.background='var(--accent-dark)'}
        onMouseLeave={e => e.currentTarget.style.background='var(--accent)'}>
        <FaPlus style={{ fontSize:16 }} /> Add Your First Customer
      </button>
    </div>
  );

  return (
    <div className="inventory-page">
      {/* Header */}
      <div className="inv-header">
        <div className="inv-header__main">
          <h1 className="inv-title">Customer directory</h1>
          <p className="inv-subtitle">Profiles, loyalty tiers and purchase history.</p>
          <p style={{ ...mutedStyle, fontSize:12, marginTop:4 }}>
            {filtered.length} of {customers.length} customer{customers.length !== 1 ? 's' : ''}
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
              placeholder="Search customers... (press /)" />
          </div>
          <button onClick={openAdd} className="inv-btn inv-btn--primary" style={{ fontSize:13 }}
            onMouseEnter={e => e.currentTarget.style.background='var(--accent-dark)'}
            onMouseLeave={e => e.currentTarget.style.background='var(--accent)'}>
            <FaPlus style={{ fontSize:16 }} /> Add Customer
          </button>
        </div>
      </div>

      {/* Stat Cards */}
      <div className="inv-stats">
        <div className="inv-stat">
          <div className="inv-stat__icon" style={{ background:'var(--accent-dim)', color:'var(--accent)' }}>
            <FaUser style={{ fontSize:18 }} />
          </div>
          <div>
            <div className="inv-stat__value">{customers.length}</div>
            <div className="inv-stat__label">Total Customers</div>
          </div>
        </div>
        <div className="inv-stat">
          <div className="inv-stat__icon" style={{ background:'var(--info-bg)', color:'var(--info)' }}>
            <FaShoppingBag style={{ fontSize:18 }} />
          </div>
          <div>
            <div className="inv-stat__value">{sales.filter(s => s.CustomerId != null).length}</div>
            <div className="inv-stat__label">Total Purchases</div>
          </div>
        </div>
        <div className="inv-stat">
          <div className="inv-stat__icon" style={{ background:'var(--success-bg)', color:'var(--success)' }}>
            <FaStar style={{ fontSize:18 }} />
          </div>
          <div>
            <div className="inv-stat__value" style={{ color:'var(--inv-accent-ink)', fontSize:20 }}>{formatMoney(totalRevenue)}</div>
            <div className="inv-stat__label">Customer Revenue</div>
          </div>
        </div>
        <div className="inv-stat">
          <div className="inv-stat__icon" style={{ background:'var(--warning-bg)', color:'var(--warning)' }}>
            <FaMedal style={{ fontSize:18 }} />
          </div>
          <div>
            <div className="inv-stat__value" style={{ color:'var(--warning)' }}>{totalLoyalty.toLocaleString()}</div>
            <div className="inv-stat__label">Total Loyalty Pts</div>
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

      {/* Customers: Grid or Table */}
      {filtered.length === 0 ? (
        <div style={{ background:'var(--bg-card)', borderRadius:'var(--radius-lg)', padding:'48px 20px', textAlign:'center',
          color:'var(--text-muted)', fontSize:14, border:'1px solid var(--border)' }}>
          {search ? 'No customers match your search' : 'No customers yet — add one to get started'}
        </div>
      ) : viewMode === 'grid' ? (
        /* ── Grid View ── */
        <>
        <div className="inv-grid" style={{ gridTemplateColumns:'repeat(auto-fill, minmax(280px, 1fr))' }}>
          {paginatedCustomers.map(c => {
            const tone  = avatarTone(c.Name);
            const stats  = customerStats[c.id] || { count:0, totalSpent:0, lastOrder:null, topProducts:[] };
            const isTop  = topCustomer?.id === c.id && stats.totalSpent > 0;
            return (
              <div key={c.id} style={{ background:'var(--bg-card)', border:'1px solid var(--border)',
                borderRadius:'var(--radius-lg)', display:'flex', flexDirection:'column', overflow:'hidden' }}>
                {/* Card Header */}
                <div style={{ padding:20, background:'var(--bg-secondary)' }}>
                  <div style={{ display:'flex', alignItems:'center', gap:12 }}>
                    <div style={{ width:48, height:48, borderRadius:'var(--radius-md)',
                      background:tone.bg, color:tone.color,
                      display:'flex', alignItems:'center', justifyContent:'center',
                      fontSize:20, fontWeight:700, flexShrink:0 }}>
                      {(c.Name||'C')[0].toUpperCase()}
                    </div>
                    <div style={{ minWidth:0 }}>
                      <div style={{ fontSize:16, fontWeight:700, color:'var(--text-primary)', overflowWrap:'anywhere' }}>
                        {c.Name}
                      </div>
                      <div style={{ ...monoStyle, ...mutedStyle, fontSize:12, marginTop:2 }}>
                        #{c.id.slice(0,8)}{isTop ? ' · top customer' : ''}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Contact */}
                <div style={{ padding:'16px 20px 8px', display:'flex', flexDirection:'column', gap:8 }}>
                  {c.Phone && (
                    <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', gap:8 }}>
                      <div style={{ display:'flex', alignItems:'center', gap:8, fontSize:13, color:'var(--text-secondary)' }}>
                        <FaPhone style={{ color:'var(--text-muted)', fontSize:12 }} /> {c.Phone}
                      </div>
                      <button onClick={() => copy(c.Phone, c.id+'p')} title="Copy phone number" style={{
                        background:'none', border:'none', cursor:'pointer', padding:4,
                        color: copied===c.id+'p' ? 'var(--success)' : 'var(--text-muted)', fontSize:14 }}>
                        {copied===c.id+'p' ? <FaCheck style={{ fontSize:14 }} /> : <FaBars style={{ fontSize:14 }} />}
                      </button>
                    </div>
                  )}
                  {c.Email && (
                    <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', gap:8 }}>
                      <div style={{ display:'flex', alignItems:'center', gap:8, fontSize:13, color:'var(--text-secondary)', minWidth:0 }}>
                        <FaEnvelope style={{ color:'var(--text-muted)', fontSize:12, flexShrink:0 }} />
                        <span style={{ overflowWrap:'anywhere' }}>{c.Email}</span>
                      </div>
                      <button onClick={() => copy(c.Email, c.id+'e')} title="Copy email address" style={{
                        background:'none', border:'none', cursor:'pointer', padding:4, flexShrink:0,
                        color: copied===c.id+'e' ? 'var(--success)' : 'var(--text-muted)', fontSize:14 }}>
                        {copied===c.id+'e' ? <FaCheck style={{ fontSize:14 }} /> : <FaBars style={{ fontSize:14 }} />}
                      </button>
                    </div>
                  )}
                  {c.Address && (
                    <div style={{ display:'flex', alignItems:'flex-start', gap:8, fontSize:13, color:'var(--text-secondary)' }}>
                      <FaMapMarkerAlt style={{ color:'var(--text-muted)', fontSize:12, marginTop:2, flexShrink:0 }} />
                      <span style={{ lineHeight:1.4 }}>{c.Address}</span>
                    </div>
                  )}
                  {!c.Phone && !c.Email && !c.Address && (
                    <div style={{ ...mutedStyle, fontSize:12 }}>No contact info</div>
                  )}
                </div>

                {/* Stats */}
                <div style={{ padding:'8px 20px', display:'grid', gridTemplateColumns:'repeat(3, 1fr)', gap:8 }}>
                  {[
                    { label:'Orders',  value: stats.count,              color:'var(--info)' },
                    { label:'Spent',   value: formatMoney(stats.totalSpent), color:'var(--inv-accent-ink)' },
                    { label:'Loyalty', value: c.LoyaltyPoints||0,       color:'var(--warning)' },
                  ].map(st => (
                    <div key={st.label} style={{ textAlign:'center' }}>
                      <div style={{ fontSize:10, color:'var(--text-muted)', fontWeight:700, textTransform:'uppercase', letterSpacing:'0.4px' }}>{st.label}</div>
                      <div style={{ ...numStyle, textAlign:'center', fontSize:15, fontWeight:700, color:st.color }}>{st.value}</div>
                    </div>
                  ))}
                </div>

                {/* Top products + last visit */}
                <div style={{ padding:'4px 20px 12px', flex:1 }}>
                  {stats.topProducts.length > 0 ? (
                    <>
                      <div style={{ fontSize:10, color:'var(--text-muted)', fontWeight:700, textTransform:'uppercase', letterSpacing:'0.4px' }}>Favourite Scents</div>
                      <div style={{ fontSize:12, color:'var(--text-secondary)', lineHeight:1.5, marginTop:4 }}>
                        {stats.topProducts.join(' · ')}
                      </div>
                    </>
                  ) : (
                    <div style={{ ...mutedStyle, fontSize:12 }}>No purchases yet</div>
                  )}
                  {stats.lastOrder && (
                    <div style={{ ...mutedStyle, fontSize:11, marginTop:6 }}>
                      Last visit: {formatDate(stats.lastOrder)}
                    </div>
                  )}
                </div>

                {/* Actions */}
                <div style={{ padding:'12px 16px', display:'flex', gap:8 }}>
                  <button onClick={() => setViewOrders(c)} style={{
                    flex:1, padding:'8px 0', background:'var(--info-bg)', color:'var(--info)',
                    border:'none', borderRadius:'var(--radius-sm)', fontSize:12, fontWeight:700,
                    cursor:'pointer', display:'flex', alignItems:'center', justifyContent:'center', gap:6,
                    transition:'background var(--dur) var(--ease)' }}>
                    <FaHistory style={{ fontSize:14 }} /> Orders
                  </button>
                  <button onClick={() => openEdit(c)} style={{
                    flex:1, padding:'8px 0', background:'var(--accent-dim)', color:'var(--inv-accent-ink)',
                    border:'none', borderRadius:'var(--radius-sm)', fontSize:12, fontWeight:700,
                    cursor:'pointer', display:'flex', alignItems:'center', justifyContent:'center', gap:6,
                    transition:'background var(--dur) var(--ease)' }}>
                    <FaEdit style={{ fontSize:14 }} /> Edit
                  </button>
                  <button onClick={() => setConfirmDelete(c)} style={{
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
        <div style={{ background:'var(--bg-card)', borderRadius:'var(--radius-lg)', overflow:'hidden',
          border:'1px solid var(--border)' }}>
          <div style={{ overflowX:'auto' }}>
            <table style={{ width:'100%', borderCollapse:'collapse' }}>
              <thead>
                <tr>
                  {['Customer','Phone','Email','Orders','Spent','Loyalty','Last Visit',''].map(h => (
                    <th key={h} style={{ padding:'12px 16px', textAlign: ['Orders','Spent','Loyalty'].includes(h) ? 'right' : 'left',
                      fontSize:11, fontWeight:700, color:'var(--text-muted)', textTransform:'uppercase', letterSpacing:'0.5px',
                      background:'var(--bg-secondary)', borderBottom:'1px solid var(--border)' }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {paginatedCustomers.map(c => {
                  const tone = avatarTone(c.Name);
                  const stats = customerStats[c.id] || { count:0, totalSpent:0, lastOrder:null };
                  const isTop = topCustomer?.id === c.id && stats.totalSpent > 0;
                  return (
                    <tr key={c.id}
                      onMouseEnter={e => e.currentTarget.style.background='var(--bg-card-hover)'}
                      onMouseLeave={e => e.currentTarget.style.background='transparent'}>
                      <td style={{ padding:'12px 16px', borderBottom:'1px solid var(--line-soft)' }}>
                        <div style={{ display:'flex', alignItems:'center', gap:10 }}>
                          <div style={{ width:36, height:36, borderRadius:'var(--radius-sm)',
                            background:tone.bg, color:tone.color,
                            display:'flex', alignItems:'center', justifyContent:'center',
                            fontSize:14, fontWeight:700, flexShrink:0 }}>
                            {(c.Name||'C')[0].toUpperCase()}
                          </div>
                          <div style={{ minWidth:0 }}>
                            <div style={{ fontSize:13, fontWeight:700, color:'var(--text-primary)' }}>{c.Name}</div>
                            <div style={{ ...monoStyle, ...mutedStyle, fontSize:11 }}>
                              #{c.id.slice(0,8)}{isTop ? ' · top customer' : ''}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td style={{ padding:'12px 16px', borderBottom:'1px solid var(--line-soft)', fontSize:13, color:'var(--text-secondary)' }}>
                        {c.Phone || '—'}
                      </td>
                      <td style={{ padding:'12px 16px', borderBottom:'1px solid var(--line-soft)', fontSize:13, color:'var(--text-secondary)', maxWidth:160,
                        overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>
                        {c.Email || '—'}
                      </td>
                      <td style={{ ...numStyle, padding:'12px 16px', borderBottom:'1px solid var(--line-soft)',
                        fontSize:13, fontWeight:650, color:'var(--info)' }}>
                        {stats.count}
                      </td>
                      <td style={{ ...numStyle, padding:'12px 16px', borderBottom:'1px solid var(--line-soft)',
                        fontSize:13, fontWeight:700, color:'var(--inv-accent-ink)' }}>
                        {formatMoney(stats.totalSpent)}
                      </td>
                      <td style={{ ...numStyle, padding:'12px 16px', borderBottom:'1px solid var(--line-soft)',
                        fontSize:13, fontWeight:650, color:'var(--warning)' }}>
                        {c.LoyaltyPoints||0}
                      </td>
                      <td style={{ padding:'12px 16px', borderBottom:'1px solid var(--line-soft)', fontSize:12, color:'var(--text-muted)' }}>
                        {stats.lastOrder ? formatDate(stats.lastOrder) : '—'}
                      </td>
                      <td style={{ padding:'12px 16px', borderBottom:'1px solid var(--line-soft)' }}>
                        <div style={{ display:'flex', gap:6, justifyContent:'center' }}>
                          <button onClick={() => setViewOrders(c)} title="View orders" style={{
                            padding:'6px 8px', background:'var(--info-bg)', color:'var(--info)',
                            border:'none', borderRadius:'var(--radius-sm)', cursor:'pointer', fontSize:14,
                            display:'inline-flex', alignItems:'center', justifyContent:'center' }}>
                            <FaHistory />
                          </button>
                          <button onClick={() => openEdit(c)} title="Edit customer" style={{
                            padding:'6px 8px', background:'var(--accent-dim)', color:'var(--inv-accent-ink)',
                            border:'none', borderRadius:'var(--radius-sm)', cursor:'pointer', fontSize:14,
                            display:'inline-flex', alignItems:'center', justifyContent:'center' }}>
                            <FaEdit />
                          </button>
                          <button onClick={() => setConfirmDelete(c)} title="Delete customer" style={{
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

      {/* Order History Modal */}
      {viewOrders && (() => {
        const orders     = ordersByCustomer[viewOrders.id] || [];
        const totalSpent = orders.reduce((s, o) => s + (o.Total||0), 0);
        return (
          <Modal isOpen={true} onClose={() => setViewOrders(null)}
            title={viewOrders.Name} icon={<FaHistory />} maxWidth={700}>
            <Modal.Body padding={0}>
              <div style={{ display:'grid', gridTemplateColumns:'repeat(4,1fr)', gap:8, padding:16,
                background:'var(--bg-secondary)' }}>
                {[
                  { label:'Orders',       value: orders.length,                          color:'var(--info)' },
                  { label:'Total Spent',  value: formatMoney(totalSpent),                color:'var(--inv-accent-ink)' },
                  { label:'Avg Order',    value: orders.length > 0 ? formatMoney(totalSpent/orders.length) : formatMoney(0), color:'var(--warning)' },
                  { label:'Loyalty Pts',  value: viewOrders.LoyaltyPoints||0,            color:'var(--accent)' },
                ].map(s => (
                  <div key={s.label} style={{ textAlign:'center' }}>
                    <div style={{ fontSize:10, color:'var(--text-muted)', fontWeight:700, textTransform:'uppercase', letterSpacing:'0.5px', marginBottom:4 }}>{s.label}</div>
                    <div style={{ ...numStyle, textAlign:'center', fontSize:18, fontWeight:700, color:s.color }}>{s.value}</div>
                  </div>
                ))}
              </div>
              <div style={{ padding:'16px 24px' }}>
                {orders.length === 0 ? (
                  <div style={{ textAlign:'center', color:'var(--text-muted)', padding:'40px 0', fontSize:14 }}>No orders found</div>
                ) : orders.map((order, idx) => {
                  const d = toDate(order.SaleDate);
                  const items = order.Items || [];
                  const bottleCount = items.reduce((s, i) => s + (i.Quantity||0), 0);
                  return <OrderRow key={order.id} order={order} d={d} items={items} bottleCount={bottleCount} idx={idx} />;
                })}
              </div>
            </Modal.Body>
          </Modal>
        );
      })()}

      {/* Add / Edit Modal */}
      <Modal isOpen={showModal} onClose={closeModal}
        title={editing ? 'Edit Customer' : 'Add New Customer'} icon={<FaUser />}
        maxWidth={500}>
        <Modal.Body>
          <div style={{ display:'flex', flexDirection:'column', gap:14 }}>
            {[
              { key:'Name',  label:'Full Name',    icon:<FaUser />,     type:'text',  required:true },
              { key:'Phone', label:'Phone Number', icon:<FaPhone />,    type:'tel' },
              { key:'Email', label:'Email Address',icon:<FaEnvelope />, type:'email' },
            ].map(({ key, label, icon, type, required }) => (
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
            <div style={{ display:'flex', flexDirection:'column' }}>
              <label style={labelStyle}>Loyalty Points</label>
              <div style={{ position:'relative' }}>
                <span style={{ position:'absolute', left:10, top:'50%', transform:'translateY(-50%)', color:'var(--text-muted)', fontSize:14 }}><FaStar /></span>
                <input type="number" min={0} value={form.LoyaltyPoints}
                  onChange={e => setForm(f => ({ ...f, LoyaltyPoints: e.target.value }))}
                  style={inputStyle} onFocus={focusIn} onBlur={focusOut} />
              </div>
            </div>
          </div>
        </Modal.Body>
        <Modal.Footer>
          <CancelButton onClick={closeModal} />
          <PrimaryButton loading={saving} disabled={!form.Name.trim()} onClick={handleSave}>
            {editing ? 'Save Changes' : 'Add Customer'}
          </PrimaryButton>
        </Modal.Footer>
      </Modal>

      {/* Confirm Delete */}
      <ConfirmDialog
        isOpen={!!confirmDelete}
        onClose={() => setConfirmDelete(null)}
        onConfirm={() => handleDelete(confirmDelete.id)}
        title="Delete Customer?"
        message={<span>Are you sure you want to delete <strong style={{color:'var(--accent)'}}>{confirmDelete?.Name}</strong>? This cannot be undone.</span>}
        confirmLabel="Yes, Delete" loading={deleting}
      />
    </div>
  );
}

function OrderRow({ order, d, items, bottleCount, idx }) {
  const [expanded, setExpanded] = useState(false);
  return (
    <div style={{ marginBottom:12, border:'1px solid var(--border)', borderRadius:'var(--radius-md)', overflow:'hidden' }}>
      <div onClick={() => setExpanded(e => !e)}
        style={{ display:'grid', gridTemplateColumns:'1.2fr 1fr 1fr 1fr auto',
          alignItems:'center', padding:'12px 16px', gap:8, cursor:'pointer',
          background: idx%2===0 ? 'var(--bg-card)' : 'var(--bg-secondary)' }}>
        {/* Date is self-evident from its format — no redundant label. */}
        <div style={{ fontSize:13, fontWeight:600, color:'var(--text-primary)' }}>
          {formatDate(d)}
        </div>
        <div style={{ ...mutedStyle, fontSize:13 }}>
          <FaShoppingBag style={{ fontSize:12, marginRight:6 }} />
          {bottleCount} bottle{bottleCount!==1?'s':''}
        </div>
        <div style={{ ...numStyle, fontSize:14, fontWeight:700, color:'var(--inv-accent-ink)' }}>
          {formatMoney(order.Total)}
        </div>
        <div style={{ ...mutedStyle, fontSize:13 }}>{order.PaymentMethod||'Cash'}</div>
        <div style={{ color:'var(--text-muted)', fontSize:14 }}>{expanded ? <FaChevronUp /> : <FaChevronDown />}</div>
      </div>
      {expanded && (
        <div style={{ borderTop:'1px solid var(--line-soft)', background:'var(--bg-secondary)', padding:'10px 16px' }}>
          {items.length === 0
            ? <div style={{ ...mutedStyle, fontSize:12, padding:'8px 0' }}>No item details</div>
            : <table style={{ width:'100%', borderCollapse:'collapse' }}>
                <thead>
                  <tr>{['Product','Qty','Unit Price','Subtotal'].map(h => (
                    <th key={h} style={{ padding:'6px 10px', textAlign: ['Qty','Unit Price','Subtotal'].includes(h) ? 'right' : 'left', fontSize:10,
                      fontWeight:700, color:'var(--text-muted)', textTransform:'uppercase', letterSpacing:'0.5px',
                      borderBottom:'1px solid var(--border)' }}>{h}</th>
                  ))}</tr>
                </thead>
                <tbody>
                  {items.map((item, i) => (
                    <tr key={i} style={{ borderBottom:'1px solid var(--line-soft)' }}>
                      <td style={{ padding:'7px 10px', fontSize:12, color:'var(--text-secondary)', fontWeight:500 }}>
                        {item.PerfumeName||item.ProductName||`Product #${item.PerfumeId}`}
                      </td>
                      <td style={{ ...numStyle, padding:'7px 10px', fontSize:12, color:'var(--text-secondary)' }}>{item.Quantity}</td>
                      <td style={{ ...numStyle, padding:'7px 10px', fontSize:12, color:'var(--text-secondary)' }}>{formatMoney(item.UnitPrice)}</td>
                      <td style={{ ...numStyle, padding:'7px 10px', fontSize:12, fontWeight:700, color:'var(--info)' }}>{formatMoney(item.Subtotal)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
          }
          {order.Discount > 0 && (
            <div style={{ ...numStyle, fontSize:12, color:'var(--danger)', marginTop:8 }}>
              Discount: -{formatMoney(order.Discount)}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
