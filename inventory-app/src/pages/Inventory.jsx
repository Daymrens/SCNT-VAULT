import React, { useState, useMemo, useEffect, useRef } from 'react';
import { useData } from '../contexts/DataContext';
import { useSettings } from '../contexts/SettingsContext';
import { useToast } from '../components/shared/Toast';
import {
  FaPlus, FaEdit, FaTrash, FaExclamationTriangle, FaBoxes,
  FaHashtag, FaTh, FaList, FaSort, FaSearch, FaArrowUp,
  FaFlask, FaFileImport, FaUpload, FaBarcode
} from 'react-icons/fa';
import Pagination from '../components/shared/Pagination';
import BarcodeScanner from '../components/shared/BarcodeScanner';
import Modal, { CancelButton, PrimaryButton } from '../components/shared/Modal';
import ConfirmDialog from '../components/shared/ConfirmDialog';
import StatusBadge from '../components/shared/StatusBadge';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import Papa from 'papaparse';
import { productImage, onImageError } from '../ui';

const BASE_FORM = {
  Name:'', Brand:'', Category:'', Size:'85ml', Gender:'Unisex',
  BatchNumber:'', ExpirationDate:'', SupplierId:'',
  Stock:0, Image:''
};

const SORT_OPTIONS = [
  { value:'name-asc',    label:'Name A→Z' },
  { value:'name-desc',   label:'Name Z→A' },
  { value:'price-asc',   label:'Price Low→High' },
  { value:'price-desc',  label:'Price High→Low' },
  { value:'stock-asc',   label:'Stock Low→High' },
  { value:'stock-desc',  label:'Stock High→Low' },
];

function sortProducts(arr, sortBy) {
  const sorted = [...arr];
  switch (sortBy) {
    case 'name-asc':    return sorted.sort((a,b) => (a.Name||'').localeCompare(b.Name||''));
    case 'name-desc':   return sorted.sort((a,b) => (b.Name||'').localeCompare(a.Name||''));
    case 'price-asc':   return sorted.sort((a,b) => (a.SellingPrice||a.Price||0) - (b.SellingPrice||b.Price||0));
    case 'price-desc':  return sorted.sort((a,b) => (b.SellingPrice||b.Price||0) - (a.SellingPrice||a.Price||0));
    case 'stock-asc':   return sorted.sort((a,b) => (a.Stock||0) - (b.Stock||0));
    case 'stock-desc':  return sorted.sort((a,b) => (b.Stock||0) - (a.Stock||0));
    default:            return sorted;
  }
}

function getStockStatus(p) {
  const stock = p.Stock || 0;
  if (stock <= 0) return 'out of stock';
  if (stock <= (p.LowStockThreshold||10)) return 'low stock';
  return 'in stock';
}

function stockLabel(p) {
  const stock = p.Stock || 0;
  if (stock <= 0) return 'Out of stock';
  if (stock <= (p.LowStockThreshold||10)) return `${stock} left`;
  return `${stock} in stock`;
}

const statusClass = (p) => `inv-status inv-status--${getStockStatus(p).replace(/\s+/g, '-')}`;

const ChartTooltip = ({ active, payload, label }) =>
  (active && payload && payload.length) ? (
    <div className="inv-chart-tip">
      <div className="inv-chart-tip__label">{label}</div>
      <div className="inv-chart-tip__value">{payload[0].value} units</div>
    </div>
  ) : null;

export default function Inventory() {
  const { products, suppliers, sales, loading, addProduct, updateProduct, deleteProduct, addTester, loadSales, addBulkProducts, applyStockAdjustments } = useData();
  const { settings } = useSettings();
  const { showToast } = useToast();
  const EMPTY_FORM = {
    ...BASE_FORM,
    CostPrice: settings.defaultPrices?.CostPrice ?? 145,
    SellingPrice: settings.defaultPrices?.SellingPrice ?? 220,
    ResellerPrice: settings.defaultPrices?.ResellerPrice ?? 150,
    Price60ml: settings.defaultPrices?.Price60ml ?? 175,
    Cost60ml: settings.defaultPrices?.Cost60ml ?? 125,
    LowStockThreshold: settings.lowStockThreshold ?? 10,
  };

  const [search, setSearch]           = useState('');
  const [sortBy, setSortBy]           = useState('name-asc');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [brandFilter, setBrandFilter]       = useState('All');
  const [viewMode, setViewMode]       = useState('grid');
  const [showModal, setShowModal]     = useState(false);
  const [editing, setEditing]         = useState(null);
  const [form, setForm]               = useState(EMPTY_FORM);
  const [saving, setSaving]           = useState(false);
  const [deleting, setDeleting]       = useState(false);
  const [creatingTester, setCreatingTester] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(null);
  const [viewBottles, setViewBottles]     = useState(null);
  const searchRef = useRef(null);
  const [importType, setImportType] = useState(null); // 'products' or 'adjustments'
  const [importData, setImportData] = useState([]);
  const [importErrors, setImportErrors] = useState([]);
  const [importing, setImporting] = useState(false);
  const [showImportModal, setShowImportModal] = useState(false);
  const fileInputRef = useRef(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [showScanner, setShowScanner] = useState(false);
  const [scannerTarget, setScannerTarget] = useState(null);

  useEffect(() => { loadSales(); }, [loadSales]);

  // Keyboard shortcut: / to focus search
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

  // Total bottles sold per product
  const soldCountMap = useMemo(() => {
    const map = {};
    const sorted = [...sales].sort((a, b) => {
      const da = a.SaleDate?.toDate ? a.SaleDate.toDate() : new Date(a.SaleDate || 0);
      const db = b.SaleDate?.toDate ? b.SaleDate.toDate() : new Date(b.SaleDate || 0);
      return da - db;
    });
    sorted.forEach(sale => {
      (sale.Items || []).forEach(item => {
        const pid = String(item.PerfumeId ?? item.ProductId ?? '');
        if (!pid) return;
        map[pid] = (map[pid] || 0) + (item.Quantity || 0);
      });
    });
    return map;
  }, [sales]);

  const getBottleNumbers = (product) => {
    const pid   = product.id;
    const sold  = soldCountMap[pid] || 0;
    const stock = product.Stock || 0;
    const nums  = [];
    for (let i = 1; i <= stock; i++) nums.push(sold + i);
    return { sold, nums };
  };

  // Derive filter options
  const categories = useMemo(() => {
    const set = new Set(products.map(p => p.Category).filter(Boolean));
    return ['All', ...Array.from(set).sort()];
  }, [products]);

  const brands = useMemo(() => {
    const set = new Set(products.map(p => p.Brand).filter(Boolean));
    return ['All', ...Array.from(set).sort()];
  }, [products]);

  // Filter + sort
  const filtered = useMemo(() => {
    let list = products;
    const q = search.toLowerCase();
    if (q) {
      list = list.filter(p =>
        p.Name?.toLowerCase().includes(q) ||
        p.Brand?.toLowerCase().includes(q) ||
        p.Category?.toLowerCase().includes(q) ||
        p.BatchNumber?.toLowerCase().includes(q)
      );
    }
    if (categoryFilter !== 'All') list = list.filter(p => p.Category === categoryFilter);
    if (brandFilter !== 'All')    list = list.filter(p => p.Brand === brandFilter);
    return sortProducts(list, sortBy);
  }, [products, search, categoryFilter, brandFilter, sortBy]);

  const totalStockValue  = useMemo(() => products.reduce((s, p) => s + (p.Stock||0)*(p.CostPrice||0), 0), [products]);
  const potentialRevenue = useMemo(() => products.reduce((s, p) => s + (p.Stock||0)*(p.SellingPrice||p.Price||0), 0), [products]);
  const lowStockCount    = useMemo(() => products.filter(p => (p.Stock||0) <= (p.LowStockThreshold||10) && (p.Stock||0) > 0).length, [products]);

  const paginatedProducts = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filtered.slice(start, start + pageSize);
  }, [filtered, page, pageSize]);

  useEffect(() => { setPage(1); }, [search, categoryFilter, brandFilter, sortBy]);

  const openScanner = (target) => { setScannerTarget(target); setShowScanner(true); };

  const handleBarcodeScan = (code) => {
    const found = products.find(p =>
      p.BatchNumber?.toLowerCase() === code.toLowerCase() ||
      p.SKU?.toLowerCase() === code.toLowerCase() ||
      p.id?.toLowerCase() === code.toLowerCase()
    );
    if (found) {
      if (scannerTarget === 'search') {
        setSearch(found.BatchNumber || found.Name);
        showToast(`Found: ${found.Name}`, 'success');
      } else {
        openEdit(found);
        showToast(`Opened: ${found.Name}`, 'success');
      }
    } else {
      showToast(`No product found for barcode: ${code}`, 'error');
    }
  };

  const categoryData = useMemo(() => {
    const catMap = {};
    products.forEach(p => {
      const cat = p.Category || 'Other';
      catMap[cat] = (catMap[cat] || 0) + (p.Stock || 0);
    });
    return Object.entries(catMap).map(([name, value]) => ({ name, value }));
  }, [products]);

  const lowStockProducts = useMemo(
    () => products.filter(p => (p.Stock||0) <= (p.LowStockThreshold||10) && (p.Stock||0) > 0),
    [products]
  );

  const getEmptyForm = () => ({
    ...BASE_FORM,
    CostPrice: settings.defaultPrices.CostPrice,
    SellingPrice: settings.defaultPrices.SellingPrice,
    ResellerPrice: settings.defaultPrices.ResellerPrice,
    Price60ml: settings.defaultPrices.Price60ml,
    Cost60ml: settings.defaultPrices.Cost60ml,
    LowStockThreshold: settings.lowStockThreshold,
  });
  const openAdd  = () => { setEditing(null); setForm(getEmptyForm()); setShowModal(true); };
  const openEdit = (p) => {
    setEditing(p);
    setForm({
      Name: p.Name||'', Brand: p.Brand||'', Category: p.Category||'',
      Size: p.Size||'', Gender: p.Gender||'Unisex',
      BatchNumber: p.BatchNumber||'', ExpirationDate: p.ExpirationDate||'',
      SupplierId: p.SupplierId||'',
      CostPrice: p.CostPrice||0, SellingPrice: p.SellingPrice||p.Price||0,
      ResellerPrice: p.ResellerPrice||150, Price60ml: p.Price60ml||175, Cost60ml: p.Cost60ml||125,
      Stock: p.Stock||0, LowStockThreshold: p.LowStockThreshold||10, Image: p.Image||''
    });
    setShowModal(true);
  };
  const closeModal = () => { setShowModal(false); setEditing(null); };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editing) await updateProduct(editing.id, form);
      else await addProduct(form);
      closeModal();
    } catch (err) { console.error(err); showToast('Failed to save product', 'error'); }
    finally { setSaving(false); }
  };

  const handleDelete = async (id) => {
    setDeleting(true);
    try { await deleteProduct(id); }
    catch (e) { console.error(e); }
    finally { setDeleting(false); setConfirmDelete(null); }
  };

  const handleFileSelect = (e) => {
    const file = e.target.files[0];
    if (!file) return;

    Papa.parse(file, {
      header: true,
      skipEmptyLines: true,
      complete: (results) => {
        const { data, errors } = results;
        if (errors.length > 0) {
          showToast('CSV parsing errors: ' + errors.map(e => e.message).join(', '), 'error');
          return;
        }

        const validatedData = [];
        const validationErrors = [];

        data.forEach((row, index) => {
          if (importType === 'products') {
            if (!row.Name || !row.SKU) {
              validationErrors.push({ row: index + 1, error: 'Name and SKU are required' });
              return;
            }
            validatedData.push({
              Name: row.Name,
              Brand: row.Brand || '',
              Category: row.Category || '',
              CostPrice: parseFloat(row.CostPrice) || 0,
              SellingPrice: parseFloat(row.SellingPrice) || 0,
              ResellerPrice: parseFloat(row.ResellerPrice) || 0,
              Price60ml: parseFloat(row.Price60ml) || 0,
              Cost60ml: parseFloat(row.Cost60ml) || 0,
              Stock: parseInt(row.StockQty) || 0,
              BatchNumber: row.BatchNumber || '',
              ExpirationDate: row.ExpiryDate || '',
            });
          } else {
            if (!row.SKU || !row.Adjustment) {
              validationErrors.push({ row: index + 1, error: 'SKU and Adjustment are required' });
              return;
            }
            validatedData.push({
              SKU: row.SKU,
              Adjustment: parseInt(row.Adjustment) || 0,
              Notes: row.Notes || '',
            });
          }
        });

        setImportData(validatedData);
        setImportErrors(validationErrors);
        setShowImportModal(true);
      },
      error: (error) => {
        showToast('Error reading CSV file: ' + error.message, 'error');
      }
    });

    e.target.value = '';
  };

  const handleImportConfirm = async () => {
    setImporting(true);
    try {
      let result;
      if (importType === 'products') {
        result = await addBulkProducts(importData);
      } else {
        result = await applyStockAdjustments(importData);
      }

      if (result.errors.length > 0) {
        showToast(`Imported ${result.success} items, ${result.errors.length} errors`, 'info');
      } else {
        showToast(`Successfully imported ${result.success} items`, 'success');
      }

      setShowImportModal(false);
      setImportData([]);
      setImportErrors([]);
    } catch (error) {
      showToast('Import failed: ' + error.message, 'error');
    } finally {
      setImporting(false);
    }
  };

  const handleAutoCreateTester = async (product) => {
    setCreatingTester(product.id);
    try {
      await addTester({
        Name: product.Name,
        Brand: product.Brand || '',
        Category: product.Category || '',
        ProductId: product.id,
        CostPrice: product.CostPrice || 0,
        Status: 'Available',
        Notes: `Auto-created from product: ${product.Name}`,
      });
      showToast(`Tester created for ${product.Name}`, 'success');
    } catch (e) {
      console.error(e);
      showToast('Failed to create tester', 'error');
    } finally {
      setCreatingTester(null);
    }
  };

  // ── Loading state (19) ───────────────────────────────────
  if (loading) return (
    <div className="inventory-page" aria-busy="true">
      <div className="inv-stats">
        {[1,2,3,4].map(i => <div key={i} className="inv-skeleton inv-skeleton--stat" />)}
      </div>
      <div className="inv-panels">
        {[1,2].map(i => <div key={i} className="inv-skeleton inv-skeleton--panel" />)}
      </div>
      <div className="inv-grid">
        {[1,2,3,4,5,6].map(i => <div key={i} className="inv-skeleton inv-skeleton--card" />)}
      </div>
    </div>
  );

  // ── Empty state ──────────────────────────────────────────
  if (!products.length) return (
    <div className="inventory-page">
      <div className="inv-empty">
        <div className="inv-empty__icon"><FaBoxes aria-hidden="true" /></div>
        <h2 className="inv-empty__title">Your inventory is empty</h2>
        <p className="inv-empty__text">
          Add your first product to start tracking stock, sales, and bottle numbers.
        </p>
        <button className="inv-btn inv-btn--primary" onClick={openAdd}>
          <FaPlus className="inv-icon" aria-hidden="true" /> Add your first product
        </button>
      </div>
    </div>
  );

  return (
    <div className="inventory-page">
      {/* Header */}
      <header className="inv-header">
        <div className="inv-header__main">
          <h1 className="inv-title">Product inventory</h1>
          <p className="inv-subtitle">
            Showing <strong className="inv-mono">{filtered.length}</strong> of{' '}
            <span className="inv-mono">{products.length}</span> products
          </p>
        </div>
        <div className="inv-toolbar">
          <label className="inv-search">
            <FaSearch className="inv-icon" aria-hidden="true" />
            <input ref={searchRef} value={search} onChange={e => setSearch(e.target.value)}
              placeholder="Search products, brands, batches"
              aria-label="Search inventory"
              style={{ caretColor:'var(--accent)' }} />
            <kbd className="inv-kbd">/</kbd>
          </label>
          <div className="inv-actions">
            <button className="inv-btn inv-btn--ghost" onClick={() => openScanner('search')}>
              <FaBarcode className="inv-icon" aria-hidden="true" /> Scan
            </button>
            <input type="file" ref={fileInputRef} accept=".csv" onChange={handleFileSelect} style={{ display:'none' }} />
            <button className="inv-btn inv-btn--ghost" onClick={() => { setImportType('products'); fileInputRef.current?.click(); }}>
              <FaFileImport className="inv-icon" aria-hidden="true" /> Import CSV
            </button>
            <button className="inv-btn inv-btn--ghost" onClick={() => { setImportType('adjustments'); fileInputRef.current?.click(); }}>
              <FaUpload className="inv-icon" aria-hidden="true" /> Import adjustments
            </button>
            <button className="inv-btn inv-btn--primary" onClick={openAdd}>
              <FaPlus className="inv-icon" aria-hidden="true" /> Add product
            </button>
          </div>
        </div>
      </header>

      {/* Summary stats */}
      <section className="inv-stats" aria-label="Inventory summary">
        <div className="inv-stat">
          <span className="inv-stat__icon inv-stat__icon--accent"><FaBoxes aria-hidden="true" /></span>
          <div>
            <div className="inv-stat__value">₱{totalStockValue.toLocaleString('en-PH')}</div>
            <div className="inv-stat__label">Stock value</div>
          </div>
        </div>
        <div className="inv-stat">
          <span className="inv-stat__icon"><FaTh aria-hidden="true" /></span>
          <div>
            <div className="inv-stat__value">{products.length}</div>
            <div className="inv-stat__label">Total items</div>
          </div>
        </div>
        <div className="inv-stat">
          <span className="inv-stat__icon inv-stat__icon--warning"><FaExclamationTriangle aria-hidden="true" /></span>
          <div>
            <div className="inv-stat__value inv-stat__value--warning">{lowStockCount}</div>
            <div className="inv-stat__label">Low stock</div>
          </div>
        </div>
        <div className="inv-stat">
          <span className="inv-stat__icon inv-stat__icon--accent"><FaArrowUp aria-hidden="true" /></span>
          <div>
            <div className="inv-stat__value inv-stat__value--accent">₱{potentialRevenue.toLocaleString('en-PH')}</div>
            <div className="inv-stat__label">Revenue potential</div>
          </div>
        </div>
      </section>

      {/* Charts / alerts */}
      <section className="inv-panels">
        <div className="inv-panel">
          <h2 className="inv-panel__title">Units in stock by category</h2>
          <ResponsiveContainer width="100%" height={200}>
            <BarChart data={categoryData}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--bg-secondary)" />
              <XAxis dataKey="name" tick={{ fontSize:11, fill:'var(--text-secondary)' }} stroke="var(--border)" />
              <YAxis tick={{ fontSize:11, fill:'var(--text-secondary)' }} stroke="var(--border)" />
              <Tooltip content={<ChartTooltip />} cursor={{ fill:'var(--bg-secondary)' }} />
              <Bar dataKey="value" fill="var(--accent)" radius={[4,4,0,0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
        <div className="inv-panel">
          <h2 className="inv-panel__title">Products running low</h2>
          {lowStockProducts.slice(0,5).map(p => (
            <div key={p.id} className="inv-alert-row">
              <div>
                <div className="inv-alert-name">{p.Name}</div>
                <div className="inv-alert-meta">{p.Brand}</div>
              </div>
              <StatusBadge status="low stock" label={`${p.Stock} left`} />
            </div>
          ))}
          {lowStockProducts.length === 0 && (
            <div className="inv-alert-empty">Nothing to restock right now</div>
          )}
        </div>
      </section>

      {/* Filters */}
      <div className="inv-filters">
        <select className="inv-select" value={categoryFilter} onChange={e => setCategoryFilter(e.target.value)} aria-label="Filter by category">
          {categories.map(c => <option key={c} value={c}>{c === 'All' ? 'All categories' : c}</option>)}
        </select>
        <select className="inv-select" value={brandFilter} onChange={e => setBrandFilter(e.target.value)} aria-label="Filter by brand">
          {brands.map(b => <option key={b} value={b}>{b === 'All' ? 'All brands' : b}</option>)}
        </select>
        <div className="inv-viewtoggle" role="group" aria-label="View mode">
          <button className={viewMode === 'grid' ? 'is-active' : ''} aria-pressed={viewMode === 'grid'} onClick={() => setViewMode('grid')} title="Grid view" aria-label="Grid view"><FaTh aria-hidden="true" /></button>
          <button className={viewMode === 'table' ? 'is-active' : ''} aria-pressed={viewMode === 'table'} onClick={() => setViewMode('table')} title="Table view" aria-label="Table view"><FaList aria-hidden="true" /></button>
        </div>
      </div>

      {/* Sort */}
      <div className="inv-sortbar">
        <FaSort className="inv-icon" aria-hidden="true" />
        <div className="inv-segment" role="group" aria-label="Sort products">
          {SORT_OPTIONS.map(o => (
            <button key={o.value}
              className={sortBy === o.value ? 'is-active' : ''}
              aria-pressed={sortBy === o.value}
              onClick={() => setSortBy(o.value)}>
              {o.label}
            </button>
          ))}
        </div>
      </div>

      {/* Products */}
      {filtered.length === 0 ? (
        <div className="inv-empty">
          <p className="inv-empty__title" style={{ fontSize:16 }}>
            {search || categoryFilter !== 'All' || brandFilter !== 'All'
              ? 'No products match those filters'
              : 'No products yet'}
          </p>
        </div>
      ) : viewMode === 'grid' ? (
        <>
          <div className="inv-grid">
            {paginatedProducts.map(p => {
              const isLow = (p.Stock||0) <= (p.LowStockThreshold||10) && (p.Stock||0) > 0;
              const { nums } = getBottleNumbers(p);
              const sold = soldCountMap[p.id] || 0;
              const nextBottle = sold + 1;
              const lastBottle = sold + (p.Stock || 0);
              const imgSrc = productImage(p.ImagePath || p.Image);
              return (
                <article key={p.id} className={'inv-product' + (isLow ? ' is-low' : '')}>
                  <div className="inv-product__media">
                    <img className="inv-product__img" src={imgSrc} alt={p.Name} loading="lazy" onError={onImageError} />
                    <span className={statusClass(p)}>
                      <span className="inv-dot" /> {stockLabel(p)}
                    </span>
                  </div>
                  <div className="inv-product__body">
                    <h2 className="inv-product__name" title={p.Name}>{p.Name}</h2>
                    <p className="inv-product__meta">
                      {p.Brand}{p.Category ? ` · ${p.Category}` : ''}{p.Gender ? ` · ${p.Gender}` : ''}
                    </p>
                    <div className="inv-product__pricing">
                      <span className="inv-price">₱{(p.SellingPrice||p.Price||0).toLocaleString()}</span>
                      <span className="inv-cost" title="Unit cost">₱{(p.CostPrice||0).toLocaleString()}</span>
                    </div>
                    {(p.Stock||0) > 0 && (
                      <button className="inv-bottlelink" onClick={() => setViewBottles(p)} title="View bottle numbers" aria-label={`View bottle numbers for ${p.Name}`}>
                        <FaHashtag className="inv-icon" aria-hidden="true" style={{ width:12, height:12 }} />
                        <span className="inv-mono">
                          {nums.length === 1
                            ? `#${String(nextBottle).padStart(4,'0')}`
                            : `#${String(nextBottle).padStart(4,'0')} – #${String(lastBottle).padStart(4,'0')}`}
                        </span>
                      </button>
                    )}
                    {p.BatchNumber && <div className="inv-product__code inv-mono" title="Batch number">{p.BatchNumber}</div>}
                  </div>
                  <div className="inv-product__actions">
                    <button className="inv-iconbtn" onClick={() => handleAutoCreateTester(p)} title="Create tester"
                      aria-label="Create tester" aria-busy={creatingTester === p.id}
                      disabled={creatingTester === p.id}
                      style={{ opacity: creatingTester === p.id ? 0.6 : 1 }}>
                      <FaFlask aria-hidden="true" />
                    </button>
                    <button className="inv-iconbtn inv-iconbtn--wide" onClick={() => openEdit(p)} title="Edit product"><FaEdit aria-hidden="true" /> Edit</button>
                    <button className="inv-iconbtn inv-iconbtn--danger" onClick={() => setConfirmDelete(p)} title="Delete product" aria-label="Delete product"><FaTrash aria-hidden="true" /></button>
                  </div>
                </article>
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
        <>
          <div className="inv-table-wrap">
            <table className="inv-table">
              <thead>
                <tr>
                  <th>Product</th>
                  <th>Brand</th>
                  <th>Category</th>
                  <th>Gender</th>
                  <th className="num">Price</th>
                  <th className="num">Stock</th>
                  <th className="act">Actions</th>
                </tr>
              </thead>
              <tbody>
                {paginatedProducts.map(p => {
                  const isLow = (p.Stock||0) <= (p.LowStockThreshold||10) && (p.Stock||0) > 0;
                  const imgSrc = productImage(p.ImagePath || p.Image);
                  return (
                    <tr key={p.id} className={isLow ? 'is-low' : undefined}>
                      <td>
                        <div className="inv-table__product">
                          <img className="inv-table__thumb" src={imgSrc} alt="" onError={onImageError} />
                          <span>{p.Name}</span>
                        </div>
                      </td>
                      <td>{p.Brand}</td>
                      <td>{p.Category}</td>
                      <td className="inv-table__gender">{p.Gender || 'Unisex'}</td>
                      <td className="num price">₱{(p.SellingPrice||p.Price||0).toLocaleString()}</td>
                      <td className="num"><StatusBadge status={getStockStatus(p)} label={stockLabel(p)} /></td>
                      <td className="act">
                        <div style={{ display:'flex', gap:6, justifyContent:'center' }}>
                          <button className="inv-iconbtn" onClick={() => handleAutoCreateTester(p)} title="Create tester"
                            aria-label="Create tester" aria-busy={creatingTester === p.id}
                            disabled={creatingTester === p.id}
                            style={{ opacity: creatingTester === p.id ? 0.6 : 1 }}>
                            <FaFlask aria-hidden="true" />
                          </button>
                          <button className="inv-iconbtn" onClick={() => openEdit(p)} title="Edit product" aria-label="Edit product"><FaEdit aria-hidden="true" /></button>
                          <button className="inv-iconbtn inv-iconbtn--danger" onClick={() => setConfirmDelete(p)} title="Delete product" aria-label="Delete product"><FaTrash aria-hidden="true" /></button>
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

      {/* Bottle Numbers Modal */}
      {viewBottles && (() => {
        const { sold, nums } = getBottleNumbers(viewBottles);
        return (
          <Modal isOpen={true} onClose={() => setViewBottles(null)}
            title={viewBottles.Name} icon={<FaHashtag aria-hidden="true" />}
            maxWidth={560}>
            <Modal.Body padding={0}>
              <div className="inv-bottle-stats">
                {[
                  { label:'Total produced', value: sold + (viewBottles.Stock||0) },
                  { label:'Sold',           value: sold,   color:'var(--danger)' },
                  { label:'In stock',       value: viewBottles.Stock || 0, color:'var(--accent)' },
                ].map(s => (
                  <div key={s.label} className="inv-bottle-stat">
                    <div className="inv-bottle-stat__label">{s.label}</div>
                    <div className="inv-bottle-stat__value" style={s.color ? { color:s.color } : undefined}>{s.value}</div>
                  </div>
                ))}
              </div>
              <div className="inv-bottle-body">
                {sold > 0 && (
                  <div className="inv-bottle-group">
                    <div className="inv-bottle-group__title">Sold bottles</div>
                    <div className="inv-bottle-nums">
                      {Array.from({ length: sold }, (_, i) => (
                        <span key={i} className="inv-bottle-num inv-bottle-num--sold">
                          #{String(i + 1).padStart(4, '0')}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
                {nums.length > 0 && (
                  <div className="inv-bottle-group">
                    <div className="inv-bottle-group__title">In stock</div>
                    <div className="inv-bottle-nums">
                      {nums.map(n => (
                        <span key={n} className="inv-bottle-num inv-bottle-num--stock">
                          #{String(n).padStart(4, '0')}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
                {sold === 0 && nums.length === 0 && (
                  <div className="inv-alert-empty">No bottles to display</div>
                )}
              </div>
            </Modal.Body>
          </Modal>
        );
      })()}

      {/* Add / Edit Modal */}
      <Modal isOpen={showModal} onClose={closeModal}
        title={editing ? 'Edit product' : 'Add product'} icon={<FaBoxes aria-hidden="true" />}
        maxWidth={640}>
        <form onSubmit={handleSave}>
          <Modal.Body>
            <div className="inv-formgrid">
              {[
                { key:'Name',     label:'Product name', required:true, col:2 },
                { key:'Brand',    label:'Brand',        required:true },
                { key:'Category', label:'Category',     placeholder:'e.g. Floral, Woody' },
                { key:'Size',     label:'Size',         placeholder:'e.g. 85ml, 60ml' },
                { key:'BatchNumber', label:'Batch number' },
                { key:'ExpirationDate', label:'Expiration date', type:'date' },
                { key:'CostPrice',    label:'Cost price (₱)',    type:'number', step:'0.01', required:true },
                { key:'SellingPrice', label:'Selling price (₱)', type:'number', step:'0.01', required:true },
                { key:'ResellerPrice',label:'Reseller price (₱)',type:'number', step:'0.01' },
                { key:'Price60ml',    label:'60ml price (₱)',    type:'number', step:'0.01' },
                { key:'Stock',        label:'Stock level',       type:'number', required:true },
                { key:'LowStockThreshold', label:'Low stock threshold', type:'number' },
              ].map(({ key, label, required, col, type='text', step, placeholder }) => (
                <div key={key} className={'inv-field' + (col === 2 ? ' inv-field--full' : '')}>
                  <label className="inv-label" htmlFor={`field-${key}`}>
                    {label}{required && <span style={{ color:'var(--danger)' }}> *</span>}
                  </label>
                  <input id={`field-${key}`} className="inv-input" type={type} step={step} required={required} placeholder={placeholder}
                    value={form[key]}
                    onChange={e => setForm(f => ({ ...f, [key]: type === 'number' ? (step ? parseFloat(e.target.value)||0 : parseInt(e.target.value)||0) : e.target.value }))} />
                </div>
              ))}
              <div className="inv-field">
                <label className="inv-label" htmlFor="field-gender">Gender</label>
                <select id="field-gender" className="inv-input" value={form.Gender} onChange={e => setForm(f => ({ ...f, Gender: e.target.value }))}>
                  <option>Men</option><option>Women</option><option>Unisex</option>
                </select>
              </div>
              <div className="inv-field">
                <label className="inv-label" htmlFor="field-supplier">Supplier</label>
                <select id="field-supplier" className="inv-input" value={form.SupplierId} onChange={e => setForm(f => ({ ...f, SupplierId: e.target.value }))}>
                  <option value="">Select supplier…</option>
                  {suppliers.map(s => <option key={s.id} value={s.id}>{s.Name}</option>)}
                </select>
              </div>
              <div className="inv-field inv-field--full">
                <label className="inv-label" htmlFor="field-image">Image path</label>
                <input id="field-image" className="inv-input" value={form.Image} onChange={e => setForm(f => ({ ...f, Image: e.target.value }))}
                  placeholder="/images/PERFUME BOTTLES/Product Name.png" />
              </div>
            </div>
          </Modal.Body>
          <Modal.Footer>
            <CancelButton onClick={closeModal} />
            <PrimaryButton loading={saving} onClick={() => {}}>
              {editing ? 'Save changes' : 'Add product'}
            </PrimaryButton>
          </Modal.Footer>
        </form>
      </Modal>

      {/* Confirm Delete */}
      <ConfirmDialog
        isOpen={!!confirmDelete}
        onClose={() => setConfirmDelete(null)}
        onConfirm={() => handleDelete(confirmDelete.id)}
        title="Delete product?"
        message={<span>Are you sure you want to delete <strong>{confirmDelete?.Name}</strong>? This cannot be undone.</span>}
        confirmLabel="Yes, delete" loading={deleting}
      />

      {/* Barcode Scanner */}
      <BarcodeScanner
        isOpen={showScanner}
        onClose={() => setShowScanner(false)}
        onScan={handleBarcodeScan}
      />

      {/* Import Modal */}
      <Modal isOpen={showImportModal} onClose={() => setShowImportModal(false)}
        title={importType === 'products' ? 'Import products' : 'Import stock adjustments'}
        icon={<FaFileImport aria-hidden="true" />}
        maxWidth={600}>
        <Modal.Body>
          <div>
            <p className="inv-import-note">
              {importType === 'products'
                ? `Ready to import ${importData.length} products. ${importErrors.length} validation errors found.`
                : `Ready to apply ${importData.length} stock adjustments. ${importErrors.length} validation errors found.`
              }
            </p>
            {importErrors.length > 0 && (
              <div className="inv-import-errors">
                <div className="inv-import-errors__title">Validation errors</div>
                {importErrors.map((err, i) => (
                  <div key={i} className="inv-import-errors__row">Row {err.row}: {err.error}</div>
                ))}
              </div>
            )}
            <div className="inv-import-scroll">
              <table className="inv-import-table">
                <thead>
                  <tr>
                    {importType === 'products' ? (
                      <>
                        <th>Name</th>
                        <th>Batch</th>
                        <th className="num">Price</th>
                        <th className="num">Stock</th>
                      </>
                    ) : (
                      <>
                        <th>SKU</th>
                        <th className="num">Adjustment</th>
                        <th>Notes</th>
                      </>
                    )}
                  </tr>
                </thead>
                <tbody>
                  {importData.slice(0, 10).map((row, i) => (
                    <tr key={i}>
                      {importType === 'products' ? (
                        <>
                          <td>{row.Name}</td>
                          <td className="code">{row.BatchNumber}</td>
                          <td className="num code">₱{row.SellingPrice}</td>
                          <td className="num code">{row.Stock}</td>
                        </>
                      ) : (
                        <>
                          <td>{row.SKU}</td>
                          <td className="num code" style={{ color: row.Adjustment > 0 ? 'var(--accent)' : 'var(--danger)' }}>
                            {row.Adjustment > 0 ? '+' : ''}{row.Adjustment}
                          </td>
                          <td>{row.Notes}</td>
                        </>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
              {importData.length > 10 && (
                <div className="inv-import-more">…and {importData.length - 10} more rows</div>
              )}
            </div>
          </div>
        </Modal.Body>
        <Modal.Footer>
          <CancelButton onClick={() => setShowImportModal(false)} />
          <PrimaryButton loading={importing} onClick={handleImportConfirm}>
            {importType === 'products' ? 'Import products' : 'Apply adjustments'}
          </PrimaryButton>
        </Modal.Footer>
      </Modal>
    </div>
  );
}
