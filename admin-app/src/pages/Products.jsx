import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { collection, getDocs, addDoc, updateDoc, deleteDoc, doc } from 'firebase/firestore';
import { db } from '../firebase/firebase';
import {
  FaPlus, FaEdit, FaTrash, FaSearch, FaDownload,
  FaTh, FaList, FaTimes, FaChevronLeft, FaChevronRight,
  FaExclamationTriangle, FaBoxOpen
} from 'react-icons/fa';
import {
  ITEMS_PER_PAGE, inputStyle, labelStyle, btnPrimary, btnDanger, btnGhost,
  btnGhostActive, disabled, modalOverlay, modalBox, cardStyle, panelHeadStyle,
  monoStyle, numStyle, mutedStyle, formatPrice, getStockStatus, STOCK_BADGES,
} from '../ui';

const EMPTY_PRODUCT = {
  Name: '',
  SKU: '',
  Category: '',
  Brand: '',
  CostPrice: '',
  SellingPrice: '',
  ResellerPrice: '',
  Price60ml: '',
  Cost60ml: '',
  StockQty: '',
  BatchNumber: '',
  ExpiryDate: '',
  Description: '',
  ImageUrl: '',
};

const SORT_OPTIONS = [
  { value: 'name-asc', label: 'Name A-Z' },
  { value: 'name-desc', label: 'Name Z-A' },
  { value: 'price-asc', label: 'Price Low-High' },
  { value: 'price-desc', label: 'Price High-Low' },
  { value: 'stock-asc', label: 'Stock Low-High' },
  { value: 'stock-desc', label: 'Stock High-Low' },
];

const STOCK_STATUSES = ['All', 'In Stock', 'Low Stock', 'Out of Stock'];

const TABLE_COLUMNS = [
  { label: 'Product' }, { label: 'SKU' }, { label: 'Category' }, { label: 'Brand' },
  { label: 'Cost', num: true }, { label: 'Price', num: true }, { label: 'Stock', num: true },
  { label: 'Status' }, { label: 'Actions' },
];

function exportCSV(products) {
  if (!products.length) return;
  const headers = ['Name', 'SKU', 'Category', 'Brand', 'CostPrice', 'SellingPrice', 'ResellerPrice', 'Price60ml', 'Cost60ml', 'StockQty', 'BatchNumber', 'ExpiryDate', 'Description', 'ImageUrl'];
  const rows = products.map(p => headers.map(h => {
    const v = String(p[h] ?? '').replace(/"/g, '""');
    return `"${v}"`;
  }).join(','));
  const csv = [headers.join(','), ...rows].join('\n');
  const blob = new Blob([csv], { type: 'text/csv' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `products_${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

/* The actual product, not an invisible placeholder. Broken URLs fall back to
   a legible initial on the brand-tinted surface. */
function ProductThumb({ product, cover = false }) {
  const [broken, setBroken] = useState(false);
  const url = product?.ImageUrl || product?.imageUrl;
  const initial = (product?.Name || product?.name || '?').trim().charAt(0).toUpperCase() || '?';
  const showImage = !!url && !broken;

  if (cover) {
    return showImage ? (
      <img src={url} alt="" onError={() => setBroken(true)} style={{
        display: 'block', width: '100%', height: 140, objectFit: 'cover',
        borderBottom: '1px solid var(--line)',
      }} />
    ) : (
      <div style={{
        height: 140, background: 'var(--brand-soft)', borderBottom: '1px solid var(--line)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        color: 'var(--brand-ink)', fontSize: 36, fontWeight: 700,
      }}>{initial}</div>
    );
  }

  return showImage ? (
    <img src={url} alt="" onError={() => setBroken(true)} style={{
      width: 36, height: 36, borderRadius: 8, objectFit: 'cover',
      border: '1px solid var(--line)', flexShrink: 0,
    }} />
  ) : (
    <div style={{
      width: 36, height: 36, borderRadius: 8, background: 'var(--brand-soft)',
      border: '1px solid var(--line)', display: 'flex', alignItems: 'center',
      justifyContent: 'center', color: 'var(--brand-ink)', fontSize: 14,
      fontWeight: 700, flexShrink: 0,
    }}>{initial}</div>
  );
}

function PageHeader() {
  return (
    <header className="ops-page-head">
      <div>
        <p className="ops-eyebrow">INVENTORY</p>
        <h1>Product catalog</h1>
        <p className="ops-subtitle">Every bottle, price and stock level in one place.</p>
      </div>
    </header>
  );
}

function ProductForm({ product, onSave, onCancel, saving }) {
  const [form, setForm] = useState(product || { ...EMPTY_PRODUCT });
  const [errors, setErrors] = useState({});

  const set = (key, val) => {
    setForm(f => ({ ...f, [key]: val }));
    if (errors[key]) setErrors(e => ({ ...e, [key]: null }));
  };

  const validate = () => {
    const errs = {};
    if (!form.Name.trim()) errs.Name = 'Name is required';
    if (!form.SKU.trim()) errs.SKU = 'SKU is required';
    const numFields = ['CostPrice', 'SellingPrice', 'ResellerPrice', 'Price60ml', 'Cost60ml', 'StockQty'];
    numFields.forEach(f => {
      if (form[f] !== '' && (isNaN(Number(form[f])) || Number(form[f]) < 0)) {
        errs[f] = 'Must be a positive number';
      }
    });
    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!validate()) return;
    const data = { ...form };
    ['CostPrice', 'SellingPrice', 'ResellerPrice', 'Price60ml', 'Cost60ml', 'StockQty'].forEach(f => {
      data[f] = data[f] === '' ? null : Number(data[f]);
    });
    onSave(data);
  };

  const Field = ({ label, key, type = 'text', required, half }) => (
    <div style={{ flex: half ? 1 : undefined, minWidth: half ? 'calc(50% - 6px)' : undefined }}>
      <label style={labelStyle}>{label}{required && <span style={{ color: 'var(--danger-ink)' }}> *</span>}</label>
      <input
        type={type}
        value={form[key] ?? ''}
        onChange={e => set(key, e.target.value)}
        style={{
          ...inputStyle,
          borderColor: errors[key] ? 'var(--danger)' : 'var(--line)',
        }}
      />
      {errors[key] && <p style={{ color: 'var(--danger-ink)', fontSize: 11, marginTop: 2 }}>{errors[key]}</p>}
    </div>
  );

  return (
    <div className="admin-modal-scrim" style={modalOverlay} onClick={onCancel}>
      <div className="admin-modal-panel" style={modalBox} onClick={e => e.stopPropagation()}>
        <div style={panelHeadStyle}>
          <h2 style={{ color: 'var(--text)', fontSize: 16, fontWeight: 700 }}>
            {product?.id ? 'Edit Product' : 'Add Product'}
          </h2>
          <button onClick={onCancel} style={{ background: 'none', border: 'none', color: 'var(--muted)', cursor: 'pointer', fontSize: 18 }} aria-label="Close">
            <FaTimes />
          </button>
        </div>
        <form onSubmit={handleSubmit} style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
            <Field label="Product Name" key="Name" required half />
            <Field label="SKU" key="SKU" required half />
          </div>
          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
            <Field label="Category" key="Category" half />
            <Field label="Brand" key="Brand" half />
          </div>
          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
            <Field label="Cost Price" key="CostPrice" type="number" half />
            <Field label="Selling Price" key="SellingPrice" type="number" half />
          </div>
          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
            <Field label="Reseller Price" key="ResellerPrice" type="number" half />
            <Field label="Price 60ml" key="Price60ml" type="number" half />
          </div>
          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
            <Field label="Cost 60ml" key="Cost60ml" type="number" half />
            <Field label="Stock Qty" key="StockQty" type="number" half />
          </div>
          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
            <Field label="Batch Number" key="BatchNumber" half />
            <Field label="Expiry Date" key="ExpiryDate" type="date" half />
          </div>
          <div>
            <label style={labelStyle}>Description</label>
            <textarea
              value={form.Description ?? ''}
              onChange={e => set('Description', e.target.value)}
              rows={3}
              style={{ ...inputStyle, resize: 'vertical' }}
            />
          </div>
          <div>
            <label style={labelStyle}>Image URL</label>
            <input
              value={form.ImageUrl ?? ''}
              onChange={e => set('ImageUrl', e.target.value)}
              style={inputStyle}
              placeholder="https://..."
            />
          </div>
          <div style={{ display: 'flex', gap: 12, justifyContent: 'flex-end', marginTop: 4, paddingTop: 12, borderTop: '1px solid var(--line-soft)' }}>
            <button type="button" onClick={onCancel} style={btnGhost}>Cancel</button>
            <button type="submit" disabled={saving} style={disabled(btnPrimary, saving)}>
              {saving ? 'Saving…' : (product?.id ? 'Save Changes' : 'Add Product')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function DeleteConfirm({ product, onConfirm, onCancel, deleting }) {
  return (
    <div className="admin-modal-scrim" style={modalOverlay} onClick={onCancel}>
      <div className="admin-modal-panel" style={{ ...modalBox, maxWidth: 400 }} onClick={e => e.stopPropagation()}>
        <div style={{ padding: 20, textAlign: 'center' }}>
          <div style={{
            width: 56, height: 56, borderRadius: 4, background: 'var(--danger-soft)',
            display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 14px',
          }}>
            <FaExclamationTriangle style={{ color: 'var(--danger-ink)', fontSize: 24 }} />
          </div>
          <h3 style={{ color: 'var(--text)', fontSize: 16, fontWeight: 700, marginBottom: 8 }}>Delete Product</h3>
          <p style={{ ...mutedStyle, fontSize: 13, marginBottom: 20 }}>
            Are you sure you want to delete <strong style={{ color: 'var(--text)' }}>{product?.Name || 'this product'}</strong>? This action cannot be undone.
          </p>
          <div style={{ display: 'flex', gap: 12, justifyContent: 'center' }}>
            <button onClick={onCancel} style={btnGhost}>Cancel</button>
            <button onClick={onConfirm} disabled={deleting} style={disabled(btnDanger, deleting)}>
              {deleting ? 'Deleting…' : 'Delete'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function Products() {
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [stockFilter, setStockFilter] = useState('All');
  const [sort, setSort] = useState('name-asc');
  const [viewMode, setViewMode] = useState('table');
  const [page, setPage] = useState(1);
  const [showForm, setShowForm] = useState(false);
  const [editProduct, setEditProduct] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const fetchProducts = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const snap = await getDocs(collection(db, 'products'));
      const items = [];
      snap.forEach(d => items.push({ id: d.id, ...d.data() }));
      setProducts(items);
    } catch (err) {
      console.error('Products load error:', err);
      setError('Failed to load products. Check Firestore permissions.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchProducts(); }, [fetchProducts]);

  const categories = useMemo(() => {
    const set = new Set(products.map(p => p.Category || p.category).filter(Boolean));
    return ['All', ...Array.from(set).sort()];
  }, [products]);

  const filtered = useMemo(() => {
    let result = products;
    const q = search.toLowerCase();
    if (q) {
      result = result.filter(p =>
        (p.Name || p.name || '').toLowerCase().includes(q) ||
        (p.SKU || p.sku || '').toLowerCase().includes(q) ||
        (p.Brand || p.brand || '').toLowerCase().includes(q)
      );
    }
    if (categoryFilter !== 'All') {
      result = result.filter(p => (p.Category || p.category) === categoryFilter);
    }
    if (stockFilter !== 'All') {
      result = result.filter(p => getStockStatus(p) === stockFilter);
    }
    const [key, dir] = sort.split('-');
    result = [...result].sort((a, b) => {
      let va, vb;
      if (key === 'name') {
        va = (a.Name || a.name || '').toLowerCase();
        vb = (b.Name || b.name || '').toLowerCase();
        return dir === 'asc' ? va.localeCompare(vb) : vb.localeCompare(va);
      }
      if (key === 'price') {
        va = Number(a.SellingPrice || a.sellingPrice || 0);
        vb = Number(b.SellingPrice || b.sellingPrice || 0);
      } else {
        va = Number(a.StockQty || a.stockQty || 0);
        vb = Number(b.StockQty || b.stockQty || 0);
      }
      return dir === 'asc' ? va - vb : vb - va;
    });
    return result;
  }, [products, search, categoryFilter, stockFilter, sort]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / ITEMS_PER_PAGE));
  const safePage = Math.min(page, totalPages);
  const paged = filtered.slice((safePage - 1) * ITEMS_PER_PAGE, safePage * ITEMS_PER_PAGE);

  useEffect(() => { setPage(1); }, [search, categoryFilter, stockFilter, sort]);

  const handleSave = async (data) => {
    setSaving(true);
    try {
      if (editProduct?.id) {
        const ref = doc(db, 'products', editProduct.id);
        await updateDoc(ref, data);
        setProducts(prev => prev.map(p => p.id === editProduct.id ? { ...p, ...data } : p));
      } else {
        const ref = await addDoc(collection(db, 'products'), data);
        setProducts(prev => [...prev, { id: ref.id, ...data }]);
      }
      setShowForm(false);
      setEditProduct(null);
    } catch (err) {
      console.error('Save product error:', err);
      alert('Failed to save product.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteDoc(doc(db, 'products', deleteTarget.id));
      setProducts(prev => prev.filter(p => p.id !== deleteTarget.id));
      setDeleteTarget(null);
    } catch (err) {
      console.error('Delete product error:', err);
      alert('Failed to delete product.');
    } finally {
      setDeleting(false);
    }
  };

  const openEdit = (p) => {
    setEditProduct(p);
    setShowForm(true);
  };

  const openAdd = () => {
    setEditProduct(null);
    setShowForm(true);
  };

  if (loading) {
    return (
      <section className="ops-page">
        <PageHeader />
        <div style={{ ...cardStyle, padding: 20, overflow: 'hidden' }}>
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} style={{
              display: 'flex', gap: 16, padding: '12px 0',
              borderBottom: i < 4 ? '1px solid var(--line-soft)' : 'none',
            }}>
              {['80px', '120px', '100px', '80px', '60px', '80px'].map((w, j) => (
                <div key={j} style={{
                  width: w, height: 14, borderRadius: 4,
                  background: 'linear-gradient(90deg, var(--line-soft) 25%, var(--panel-2) 50%, var(--line-soft) 75%)',
                  backgroundSize: '200% 100%', animation: 'shimmer 1.5s infinite',
                }} />
              ))}
            </div>
          ))}
        </div>
      </section>
    );
  }

  if (error) {
    return (
      <section className="ops-page">
        <PageHeader />
        <div style={{
          ...cardStyle, padding: 32, textAlign: 'center', borderColor: 'var(--danger)',
        }}>
          <FaExclamationTriangle style={{ fontSize: 32, color: 'var(--danger-ink)', marginBottom: 12 }} />
          <p style={{ color: 'var(--text)', fontSize: 14, fontWeight: 600, marginBottom: 8 }}>{error}</p>
          <button onClick={fetchProducts} style={btnPrimary}>Retry</button>
        </div>
      </section>
    );
  }

  return (
    <section className="ops-page">
      <style>{`
        .prod-row:hover { background: var(--brand-soft) !important; }
        .prod-action:hover { background: var(--brand-soft) !important; color: var(--brand-ink) !important; }
        .prod-input:focus, .prod-select:focus { border-color: var(--brand) !important; outline: none; }
      `}</style>

      <PageHeader />

      {/* Filters on one line; view toggles and actions on the next. */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center' }}>
        <div style={{ flex: 1, minWidth: 200, position: 'relative' }}>
          <FaSearch style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--muted)', fontSize: 13 }} />
          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search by name, SKU, brand..."
            className="prod-input"
            style={{ ...inputStyle, paddingLeft: 36 }}
          />
        </div>
        <select
          value={categoryFilter}
          onChange={e => setCategoryFilter(e.target.value)}
          className="prod-select"
          style={{ ...inputStyle, width: 'auto', minWidth: 140, cursor: 'pointer' }}
        >
          {categories.map(c => <option key={c} value={c}>{c === 'All' ? 'All Categories' : c}</option>)}
        </select>
        <select
          value={stockFilter}
          onChange={e => setStockFilter(e.target.value)}
          className="prod-select"
          style={{ ...inputStyle, width: 'auto', minWidth: 140, cursor: 'pointer' }}
        >
          {STOCK_STATUSES.map(s => <option key={s} value={s}>{s === 'All' ? 'All Stock' : s}</option>)}
        </select>
        <select
          value={sort}
          onChange={e => setSort(e.target.value)}
          className="prod-select"
          style={{ ...inputStyle, width: 'auto', minWidth: 160, cursor: 'pointer' }}
        >
          {SORT_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', justifyContent: 'space-between' }}>
        <div className="ops-tabs" role="group" aria-label="Catalog view">
          <button type="button" className={viewMode === 'table' ? 'is-active' : ''} onClick={() => setViewMode('table')} title="Table view" aria-label="Table view"><FaList /> Table</button>
          <button type="button" className={viewMode === 'grid' ? 'is-active' : ''} onClick={() => setViewMode('grid')} title="Grid view" aria-label="Grid view"><FaTh /> Grid</button>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <button onClick={() => exportCSV(filtered)} style={btnGhost} title="Export CSV"><FaDownload /> CSV</button>
          <button onClick={openAdd} style={btnPrimary} className="prod-btn"><FaPlus /> Add Product</button>
        </div>
      </div>

      {/* Results count */}
      <p style={{ ...mutedStyle, fontSize: 12, margin: '-4px 0 0' }}>
        {filtered.length} product{filtered.length !== 1 ? 's' : ''} found
        {filtered.length > ITEMS_PER_PAGE && ` — Page ${safePage} of ${totalPages}`}
      </p>

      {filtered.length === 0 ? (
        <div style={{ ...cardStyle, padding: 48, textAlign: 'center' }}>
          <FaBoxOpen style={{ fontSize: 40, color: 'var(--brand)', marginBottom: 12 }} />
          <p style={{ ...mutedStyle, fontSize: 14 }}>No products found</p>
        </div>
      ) : viewMode === 'table' ? (
        /* Table View */
        <div style={{ ...cardStyle, overflow: 'hidden' }}>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 900 }}>
              <thead>
                <tr style={{ borderBottom: '1px solid var(--line)' }}>
                  {TABLE_COLUMNS.map(c => (
                    <th key={c.label} style={{
                      ...(c.num ? numStyle : {}),
                      color: 'var(--muted)', fontSize: 11, fontWeight: 700, textTransform: 'uppercase',
                      padding: '12px', textAlign: c.num ? 'right' : 'left', whiteSpace: 'nowrap', letterSpacing: 0.5,
                    }}>{c.label}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {paged.map(p => {
                  const status = getStockStatus(p);
                  const sc = STOCK_BADGES[status] || STOCK_BADGES['In Stock'];
                  return (
                    <tr key={p.id} className="prod-row" style={{
                      borderBottom: '1px solid var(--line-soft)',
                      transition: 'background-color var(--dur-fast) ease',
                    }}>
                      <td style={{ padding: '12px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                          <ProductThumb product={p} />
                          <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--text)' }}>
                            {p.Name || p.name || '—'}
                          </span>
                        </div>
                      </td>
                      <td style={{ ...monoStyle, padding: '12px', color: 'var(--muted)' }}>
                        {p.SKU || p.sku || '—'}
                      </td>
                      <td style={{ padding: '12px', fontSize: 12, color: 'var(--muted)' }}>
                        {p.Category || p.category || '—'}
                      </td>
                      <td style={{ padding: '12px', fontSize: 12, color: 'var(--muted)' }}>
                        {p.Brand || p.brand || '—'}
                      </td>
                      <td style={{ ...numStyle, padding: '12px', fontSize: 12, color: 'var(--muted)' }}>
                        {formatPrice(p.CostPrice || p.costPrice)}
                      </td>
                      <td style={{ ...numStyle, padding: '12px', fontSize: 13, color: 'var(--text)', fontWeight: 600 }}>
                        {formatPrice(p.SellingPrice || p.sellingPrice)}
                      </td>
                      <td style={{ ...numStyle, padding: '12px', fontSize: 13, fontWeight: 700, color: sc.color }}>
                        {p.StockQty ?? p.stockQty ?? 0}
                      </td>
                      <td style={{ padding: '12px' }}>
                        <span style={{
                          display: 'inline-block', padding: '4px 10px', borderRadius: 20,
                          fontSize: 11, fontWeight: 700, whiteSpace: 'nowrap',
                          background: sc.bg, color: sc.color,
                        }}>
                          {status}
                        </span>
                      </td>
                      <td style={{ padding: '12px' }}>
                        <div style={{ display: 'flex', gap: 6 }}>
                          <button onClick={() => openEdit(p)} className="prod-btn prod-action" style={{ ...btnGhost, color: 'var(--brand-ink)' }} title="Edit" aria-label="Edit product">
                            <FaEdit />
                          </button>
                          <button onClick={() => setDeleteTarget(p)} className="prod-btn prod-action" style={{ ...btnGhost, color: 'var(--danger-ink)' }} title="Delete" aria-label="Delete product">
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
      ) : (
        /* Grid View */
        <div style={{
          display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))',
          gap: 16,
        }}>
          {paged.map(p => {
            const status = getStockStatus(p);
            const sc = STOCK_BADGES[status] || STOCK_BADGES['In Stock'];
            return (
              <div key={p.id} className="prod-card" style={{ ...cardStyle, overflow: 'hidden' }}>
                <ProductThumb product={p} cover />
                <div style={{ padding: 16 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 8 }}>
                    <h3 style={{ fontSize: 14, fontWeight: 700, color: 'var(--text)', lineHeight: 1.3 }}>
                      {p.Name || p.name || '—'}
                    </h3>
                    <span style={{
                      padding: '3px 8px', borderRadius: 12, fontSize: 10, fontWeight: 700,
                      background: sc.bg, color: sc.color, whiteSpace: 'nowrap', flexShrink: 0, marginLeft: 8,
                    }}>
                      {status}
                    </span>
                  </div>
                  <p style={{ ...monoStyle, color: 'var(--muted)', marginBottom: 4 }}>
                    {p.SKU || p.sku || '—'}
                  </p>
                  <p style={{ fontSize: 11, color: 'var(--muted)', marginBottom: 4 }}>
                    {p.Category || p.category || 'No Category'} · {p.Brand || p.brand || 'No Brand'}
                  </p>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 12, paddingTop: 12, borderTop: '1px solid var(--line-soft)' }}>
                    <span style={{ ...numStyle, fontSize: 16, fontWeight: 800, color: 'var(--brand-ink)' }}>
                      {formatPrice(p.SellingPrice || p.sellingPrice)}
                    </span>
                    <span style={{ ...numStyle, fontSize: 12, fontWeight: 700, color: sc.color }}>
                      {p.StockQty ?? p.stockQty ?? 0} in stock
                    </span>
                  </div>
                  <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
                    <button onClick={() => openEdit(p)} className="prod-btn prod-action" style={{ ...btnGhost, flex: 1, justifyContent: 'center', color: 'var(--brand-ink)' }}>
                      <FaEdit /> Edit
                    </button>
                    <button onClick={() => setDeleteTarget(p)} className="prod-btn prod-action" style={{ ...btnGhost, color: 'var(--danger-ink)' }} aria-label="Delete product">
                      <FaTrash />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 8, marginTop: 8 }}>
          <button
            onClick={() => setPage(p => Math.max(1, p - 1))}
            disabled={safePage <= 1}
            style={disabled(btnGhost, safePage <= 1)}
            aria-label="Previous page"
          >
            <FaChevronLeft />
          </button>
          {Array.from({ length: totalPages }, (_, i) => i + 1)
            .filter(n => n === 1 || n === totalPages || Math.abs(n - safePage) <= 2)
            .reduce((acc, n, i, arr) => {
              if (i > 0 && n - arr[i - 1] > 1) acc.push('...');
              acc.push(n);
              return acc;
            }, [])
            .map((n, i) => (
              n === '...' ? (
                <span key={`e${i}`} style={{ color: 'var(--muted)', fontSize: 13, padding: '0 4px' }}>…</span>
              ) : (
                <button
                  key={n}
                  onClick={() => setPage(n)}
                  style={{
                    ...btnGhost,
                    ...(n === safePage ? btnGhostActive : {}),
                    minWidth: 36, justifyContent: 'center',
                  }}
                >
                  {n}
                </button>
              )
            ))
          }
          <button
            onClick={() => setPage(p => Math.min(totalPages, p + 1))}
            disabled={safePage >= totalPages}
            style={disabled(btnGhost, safePage >= totalPages)}
            aria-label="Next page"
          >
            <FaChevronRight />
          </button>
        </div>
      )}

      {/* Modals */}
      {showForm && (
        <ProductForm
          product={editProduct}
          onSave={handleSave}
          onCancel={() => { setShowForm(false); setEditProduct(null); }}
          saving={saving}
        />
      )}
      {deleteTarget && (
        <DeleteConfirm
          product={deleteTarget}
          onConfirm={handleDelete}
          onCancel={() => setDeleteTarget(null)}
          deleting={deleting}
        />
      )}
    </section>
  );
}
