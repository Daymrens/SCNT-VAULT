import React, { useState, useMemo, useRef, useEffect } from 'react';
import { useData } from '../contexts/DataContext';
import { FaPlus, FaEdit, FaTrash, FaFlask, FaSearch } from 'react-icons/fa';
import ConfirmDialog from '../components/shared/ConfirmDialog';
import Pagination from '../components/shared/Pagination';
import Modal, { CancelButton, PrimaryButton } from '../components/shared/Modal';
import { useToast } from '../components/shared/Toast';
import { productImage, onImageError } from '../ui';

const ACCENT_INK = 'var(--inv-accent-ink, var(--accent-dark))';

const STATUSES = ['Available', 'In Use', 'Empty', 'Damaged'];

const STATUS_STYLE = {
  Available: { background:'var(--success-bg)', color:'var(--success)' },
  'In Use':  { background:'var(--info-bg)',    color:'var(--info)' },
  Empty:     { background:'var(--warning-bg)', color:'var(--warning)' },
  Damaged:   { background:'var(--danger-bg)',  color:'var(--danger)' },
};

const statusStyle = (s) => STATUS_STYLE[s] || { background:'var(--border)', color:'var(--text-secondary)' };

// Scent families reuse the semantic palette so they stay legible in both themes.
const SCENT_STYLE = {
  citrus: { background:'var(--warning-bg)', color:'var(--warning)' },
  floral: { background:'var(--accent-dim)', color:ACCENT_INK },
  fresh:  { background:'var(--success-bg)', color:'var(--success)' },
  woody:  { background:'var(--info-bg)', color:'var(--info)' },
  amber:  { background:'var(--danger-bg)', color:'var(--danger)' },
};

const SCENT_FAMILIES = [
  { name:'citrus',   keys:['citrus','bergamot','lemon','lime','grapefruit','mandarin','yuzu','orange'] },
  { name:'floral',   keys:['floral','rose','jasmine','peony','tuberose','blossom','freesia','iris','lily','sakura'] },
  { name:'fresh',    keys:['fresh','aquatic','marine','ocean','clean','ozonic','breeze','rain','aromatic','water','sport','cool'] },
  { name:'woody',    keys:['woody','wood','cedar','sandal','vetiver','patchouli','oak','salty'] },
  { name:'oriental', keys:['oriental','spicy','spice','cinnamon','incense','oud'] },
  { name:'amber',    keys:['amber'] },
  { name:'fougere',  keys:['fougere','fern','lavender'] },
  { name:'sweet',    keys:['sweet','gourmand','vanilla','caramel','musk','fruity','berry','pear','chocolate','tonka','praline','candy'] },
];

const DEFAULT_SCENT_STYLE = { background:'var(--border)', color:'var(--text-muted)' };

function scentTagStyle(scent) {
  const raw = String(scent || '').toLowerCase();
  for (const fam of SCENT_FAMILIES) {
    if (fam.keys.some(k => raw.includes(k))) {
      if (fam.name === 'oriental' || fam.name === 'sweet') return SCENT_STYLE.amber; // Oriental/Amber share the warm amber slot
      if (fam.name === 'fougere') return SCENT_STYLE.fresh;                            // Fougère sits in the fresh/green family
      return SCENT_STYLE[fam.name];
    }
  }
  return DEFAULT_SCENT_STYLE;
}

const EMPTY_FORM = { Name:'', Brand:'', Category:'', Status:'Available', Notes:'', ProductId:'' };

export default function Testers() {
  const { testers, products, loading, addTester, updateTester, deleteTester } = useData();
  const [search, setSearch]       = useState('');
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing]     = useState(null);
  const [form, setForm]           = useState(EMPTY_FORM);
  const [saving, setSaving]       = useState(false);
  const [deleting, setDeleting]   = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(null);
  const [filterStatus, setFilterStatus]   = useState('all');
  const [viewMode, setViewMode]   = useState('grid');
  const searchRef = useRef(null);
  const { showToast } = useToast();
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);

  useEffect(() => {
    const handler = (e) => {
      if (e.key === '/' && !['INPUT','SELECT','TEXTAREA'].includes(document.activeElement?.tagName)) {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  const filtered = useMemo(() => {
    const q = search.toLowerCase();
    return testers.filter(t => {
      const matchSearch =
        t.Name?.toLowerCase().includes(q) ||
        t.Brand?.toLowerCase().includes(q) ||
        t.Category?.toLowerCase().includes(q);
      const matchStatus = filterStatus === 'all' || t.Status === filterStatus;
      return matchSearch && matchStatus;
    });
  }, [testers, search, filterStatus]);

  const paginatedTesters = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filtered.slice(start, start + pageSize);
  }, [filtered, page, pageSize]);

  useEffect(() => { setPage(1); }, [search, filterStatus]);

  const statusCounts = useMemo(() => {
    const m = {};
    testers.forEach(t => { m[t.Status] = (m[t.Status] || 0) + 1; });
    return m;
  }, [testers]);

  const openAdd  = () => { setEditing(null); setForm(EMPTY_FORM); setShowModal(true); };
  const openEdit = (t) => {
    setEditing(t);
    setForm({ Name: t.Name||'', Brand: t.Brand||'', Category: t.Category||'', Status: t.Status||'Available', Notes: t.Notes||'', ProductId: t.ProductId||'' });
    setShowModal(true);
  };
  const closeModal = () => { setShowModal(false); setEditing(null); setForm(EMPTY_FORM); };

  const handleSave = async () => {
    if (!form.Name.trim()) return;
    setSaving(true);
    try {
      if (editing) {
        await updateTester(editing.id, form);
        showToast('Tester updated', 'success');
      } else {
        await addTester(form);
        showToast('Tester added', 'success');
      }
      closeModal();
    } catch (e) {
      console.error(e);
      showToast('Failed to save tester', 'error');
    }
    finally { setSaving(false); }
  };

  const handleDelete = async (id) => {
    setDeleting(true);
    try {
      await deleteTester(id);
      showToast('Tester deleted', 'success');
    } catch (e) {
      console.error(e);
      showToast('Failed to delete tester', 'error');
    }
    finally {
      setDeleting(false);
      setConfirmDelete(null);
    }
  };

  if (loading) return (
    <div className="inventory-page">
      <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit,minmax(140px,1fr))', gap:14, marginBottom:20 }}>
        {[1,2,3,4].map(i => <div key={i} className="skeleton" style={{ height:72, borderRadius:14 }} />)}
      </div>
      <div className="skeleton" style={{ height:48, borderRadius:12, marginBottom:20 }} />
      <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fill,minmax(180px,1fr))', gap:16 }}>
        {[1,2,3,4,5,6].map(i => <div key={i} className="skeleton" style={{ height:260, borderRadius:16 }} />)}
      </div>
    </div>
  );

  return (
    <div className="inventory-page">
      {/* Header */}
      <div className="inv-header">
        <div className="inv-header__main">
          <h1 className="inv-title">Tester kit tracker</h1>
          <p className="inv-subtitle">
            Requests, recipients and status.{' '}
            <strong>{testers.length} tester{testers.length !== 1 ? 's' : ''} in collection</strong>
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
          <div style={{ display:'flex', background:'var(--bg-card)', border:'1px solid var(--border)', borderRadius:'var(--radius-sm)', padding:'8px 12px', alignItems:'center', gap:8, minWidth:200 }}>
            <FaSearch size={16} style={{ color:'var(--text-muted)' }} />
            <input ref={searchRef} value={search} onChange={e => setSearch(e.target.value)}
              placeholder="Search testers... (press /)"
              style={{ border:'none', outline:'none', fontSize:13, flex:1, background:'transparent', color:'var(--text-primary)' }} />
          </div>
          <button onClick={openAdd} className="inv-btn inv-btn--primary">
            <FaPlus size={16} /> Add Tester
          </button>
        </div>
      </div>

      {/* Stat Cards - Cash Flow Style */}
      <div className="stat-cashflow-grid">
        <div className="stat-cashflow stat-cashflow-green">
          <div className="stat-cashflow-icon" style={{ background:'rgba(255,255,255,0.2)', color:'#ffffff' }}>
            <FaFlask size={20} />
          </div>
          <div className="stat-cashflow-value">{testers.length}</div>
          <div className="stat-cashflow-label">Total Testers</div>
        </div>
        <div className="stat-cashflow stat-cashflow-dark">
          <div className="stat-cashflow-icon" style={{ background:'var(--border)', color:'var(--text-primary)' }}>
            <FaFlask size={20} />
          </div>
          <div className="stat-cashflow-value">{statusCounts['Available'] || 0}</div>
          <div className="stat-cashflow-label">Available</div>
        </div>
        <div className="stat-cashflow">
          <div className="stat-cashflow-icon" style={{ background:'var(--info-bg)', color:'var(--info)' }}>
            <FaFlask size={20} />
          </div>
          <div className="stat-cashflow-value" style={{ color:'var(--info)' }}>{statusCounts['In Use'] || 0}</div>
          <div className="stat-cashflow-label">In Use</div>
        </div>
        <div className="stat-cashflow">
          <div className="stat-cashflow-icon" style={{ background:'var(--warning-bg)', color:'var(--warning)' }}>
            <FaFlask size={20} />
          </div>
          <div className="stat-cashflow-value" style={{ color:'var(--warning)' }}>{statusCounts['Empty'] || 0}</div>
          <div className="stat-cashflow-label">Empty</div>
        </div>
      </div>

      {/* Filter + View Toggle */}
      <div className="inv-filters">
        <div className="inv-segment">
          {[['all','All'], ...STATUSES.map(s => [s, s])].map(([val, label]) => (
            <button key={val} onClick={() => setFilterStatus(val)}
              className={filterStatus === val ? 'is-active' : ''}>
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Content */}
      {filtered.length === 0 ? (
        <div className="inv-empty">
          <div className="inv-empty__icon">
            <FaFlask size={24} />
          </div>
          <div style={{ fontSize:14, color:'var(--text-secondary)', fontWeight:600 }}>
            {search ? 'No testers match your search' : 'No testers yet'}
          </div>
          {!search && (
            <button onClick={openAdd} className="inv-btn inv-btn--primary" style={{ marginTop:12 }}>
              <FaPlus size={16} /> Add Tester
            </button>
          )}
        </div>
      ) : viewMode === 'grid' ? (
        /* Grid View */
        <>
        <div className="inv-grid">
          {paginatedTesters.map(t => {
            const linked = products.find(p => p.id === t.ProductId);
            const imagePath = t.ImageUrl || linked?.ImagePath;
            return (
              <div key={t.id} style={{
                background:'var(--bg-card)', border:'1px solid var(--border)', borderRadius:'var(--radius-lg)',
                overflow:'hidden', display:'flex', flexDirection:'column',
                transition:'border-color var(--dur) var(--ease)',
              }}
              onMouseEnter={e => { e.currentTarget.style.borderColor='var(--accent)'; }}
              onMouseLeave={e => { e.currentTarget.style.borderColor='var(--border)'; }}
              >
                {/* Product image (falls back to the linked product, then a flask) */}
                <div style={{
                  width:'100%', aspectRatio:'1/1',
                  background:'var(--bg-secondary)',
                  display:'flex', alignItems:'center', justifyContent:'center',
                  position:'relative',
                }}>
                  {imagePath
                    ? <img src={productImage(imagePath)} alt={t.Name || 'Tester'}
                        style={{ width:'100%', height:'100%', objectFit:'contain', padding:12, boxSizing:'border-box' }}
                        onError={onImageError} />
                    : <FaFlask size={32} style={{ color:'var(--border)' }} />
                  }
                  {/* The only status indicator — scent lives in the table view */}
                  <span style={{
                    position:'absolute', top:8, right:8,
                    padding:'3px 9px', borderRadius:'var(--radius-pill)', fontSize:11, fontWeight:700,
                    border:'1px solid var(--border)',
                    ...statusStyle(t.Status),
                  }}>{t.Status}</span>
                </div>

                {/* Info */}
                <div style={{ padding:'12px 14px', flex:1 }}>
                  <div style={{ fontSize:13, fontWeight:700, color:'var(--text-primary)', marginBottom:2,
                    display:'-webkit-box', WebkitLineClamp:2, WebkitBoxOrient:'vertical', overflow:'hidden', lineHeight:1.3 }}>
                    {t.Name}
                  </div>
                  <div style={{ fontSize:11, color:'var(--text-muted)', marginBottom:12 }}>
                    {t.Brand || '—'}
                  </div>
                  {/* Actions */}
                  <div style={{ display:'flex', gap:6 }}>
                    <button onClick={() => openEdit(t)} style={{
                      flex:1, padding:'6px 0', background:'var(--accent-dim)', color:ACCENT_INK,
                      border:'none', borderRadius:'var(--radius-sm)', fontSize:12, fontWeight:600,
                      cursor:'pointer', display:'flex', alignItems:'center', justifyContent:'center', gap:6,
                      transition:'background var(--dur) var(--ease)' }}
                      onMouseEnter={e => e.currentTarget.style.background='var(--border)'}
                      onMouseLeave={e => e.currentTarget.style.background='var(--accent-dim)'}
                    >
                      <FaEdit size={12} /> Edit
                    </button>
                    <button onClick={() => setConfirmDelete(t)} style={{
                      padding:'6px 10px', background:'var(--danger-bg)', color:'var(--danger)',
                      border:'none', borderRadius:'var(--radius-sm)', fontSize:12, cursor:'pointer',
                      display:'flex', alignItems:'center', transition:'background var(--dur) var(--ease)' }}
                      onMouseEnter={e => e.currentTarget.style.background='var(--border)'}
                      onMouseLeave={e => e.currentTarget.style.background='var(--danger-bg)'}
                    >
                      <FaTrash size={14} />
                    </button>
                  </div>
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
        /* Table View */
        <>
        <div className="inv-table-wrap">
          <table className="inv-table">
            <thead>
              <tr>
                {['Name','Brand','Scent Family','Status',''].map((h, i) => (
                  <th key={h} style={i === 4 ? { textAlign:'right' } : undefined}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {paginatedTesters.map((t) => {
                const scent = scentTagStyle(t.Category);
                return (
                  <tr key={t.id}>
                    <td style={{ fontWeight:600 }}>{t.Name}</td>
                    <td style={{ color:'var(--text-secondary)' }}>{t.Brand || '—'}</td>
                    <td>
                      <span style={{ padding:'3px 10px', borderRadius:'var(--radius-pill)', fontSize:11, fontWeight:700, ...scent }}>
                        {t.Category || 'Other'}
                      </span>
                    </td>
                    <td>
                      <span style={{ padding:'3px 10px', borderRadius:'var(--radius-pill)', fontSize:11, fontWeight:700,
                        ...statusStyle(t.Status) }}>{t.Status}</span>
                    </td>
                    <td style={{ textAlign:'right' }}>
                      <div style={{ display:'flex', gap:6, justifyContent:'flex-end' }}>
                        <button onClick={() => openEdit(t)} style={{
                          padding:'5px 10px', background:'var(--accent-dim)', color:ACCENT_INK,
                          border:'none', borderRadius:'var(--radius-sm)', fontSize:12, fontWeight:700, cursor:'pointer',
                          transition:'background var(--dur) var(--ease)' }}
                          onMouseEnter={e => e.currentTarget.style.background='var(--border)'}
                          onMouseLeave={e => e.currentTarget.style.background='var(--accent-dim)'}>
                          <FaEdit size={14} />
                        </button>
                        <button onClick={() => setConfirmDelete(t)} style={{
                          padding:'5px 10px', background:'var(--danger-bg)', color:'var(--danger)',
                          border:'none', borderRadius:'var(--radius-sm)', fontSize:12, cursor:'pointer',
                          transition:'background var(--dur) var(--ease)' }}
                          onMouseEnter={e => e.currentTarget.style.background='var(--border)'}
                          onMouseLeave={e => e.currentTarget.style.background='var(--danger-bg)'}>
                          <FaTrash size={14} />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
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

      {/* Add / Edit Modal */}
      <Modal isOpen={showModal} onClose={closeModal}
        title={editing ? 'Edit Tester' : 'Add New Tester'}
        icon={<FaFlask />} maxWidth={460}>
        <Modal.Body>
          <div style={{ display:'flex', flexDirection:'column', gap:14 }}>
            <div style={{ display:'flex', flexDirection:'column', gap:6 }}>
              <label style={lbl}>Link to Product (Optional)</label>
              <select value={form.ProductId || ''} onChange={e => {
                const pid = e.target.value;
                if (pid) {
                  const prod = products.find(p => p.id === pid);
                  if (prod) {
                    setForm(f => ({ ...f, ProductId: pid, Name: prod.Name || f.Name, Brand: prod.Brand || f.Brand, Category: prod.Category || f.Category }));
                    return;
                  }
                }
                setForm(f => ({ ...f, ProductId: pid }));
              }} style={inp}>
                <option value="">No linked product</option>
                {products.map(p => <option key={p.id} value={p.id}>{p.Name} — {p.Brand}</option>)}
              </select>
            </div>
            {[
              { key:'Name',     label:'Tester Name', required:true },
              { key:'Brand',    label:'Brand' },
              { key:'Category', label:'Category / Scent Family' },
            ].map(({ key, label, required }) => (
              <div key={key} style={{ display:'flex', flexDirection:'column', gap:6 }}>
                <label style={lbl}>{label}{required && <span style={{ color:'var(--danger)' }}> *</span>}</label>
                <input value={form[key]} onChange={e => setForm(f => ({ ...f, [key]: e.target.value }))}
                  style={inp}
                  onFocus={e => e.currentTarget.style.borderColor='var(--accent)'}
                  onBlur={e => e.currentTarget.style.borderColor='var(--border)'} />
              </div>
            ))}
            <div style={{ display:'flex', flexDirection:'column', gap:6 }}>
              <label style={lbl}>Status</label>
              <select value={form.Status} onChange={e => setForm(f => ({ ...f, Status: e.target.value }))}
                style={inp}>
                {STATUSES.map(s => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>
            <div style={{ display:'flex', flexDirection:'column', gap:6 }}>
              <label style={lbl}>Notes</label>
              <textarea value={form.Notes} onChange={e => setForm(f => ({ ...f, Notes: e.target.value }))} rows={2}
                style={{ ...inp, resize:'vertical', fontFamily:'inherit' }}
                onFocus={e => e.currentTarget.style.borderColor='var(--accent)'}
                onBlur={e => e.currentTarget.style.borderColor='var(--border)'} />
            </div>
          </div>
        </Modal.Body>
        <div style={{ padding:'16px 24px', borderTop:'1px solid var(--border)', display:'flex', justifyContent:'flex-end', gap:10 }}>
          <CancelButton onClick={closeModal} />
          <PrimaryButton onClick={handleSave} disabled={!form.Name.trim()} loading={saving}>
            {editing ? 'Save Changes' : 'Add Tester'}
          </PrimaryButton>
        </div>
      </Modal>

      {/* Confirm Delete */}
      <ConfirmDialog
        isOpen={!!confirmDelete}
        onClose={() => setConfirmDelete(null)}
        onConfirm={() => handleDelete(confirmDelete.id)}
        title="Delete Tester?"
        message={<span>Remove <strong>{confirmDelete?.Name}</strong> from your tester collection?</span>}
        confirmLabel="Yes, Delete" loading={deleting}
      />
    </div>
  );
}

const lbl = { fontSize:12, fontWeight:600, color:'var(--text-muted)', textTransform:'uppercase', letterSpacing:'0.5px' };
const inp = { padding:'9px 12px', border:'1.5px solid var(--border)', borderRadius:8, fontSize:13,
  outline:'none', width:'100%', boxSizing:'border-box', fontFamily:'inherit', transition:'border-color 0.2s',
  background:'var(--bg-input)', color:'var(--text-primary)' };