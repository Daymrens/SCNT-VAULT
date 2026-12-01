import React, { useState, useMemo, useRef, useEffect } from 'react';
import { useData } from '../contexts/DataContext';
import {
  FaEye, FaTrash, FaFileExport, FaFilePdf,
  FaShoppingCart,
  FaMoneyBillWave, FaUser, FaHandshake, FaWalking,
  FaCreditCard, FaMobileAlt, FaFlask
} from 'react-icons/fa';
import ConfirmDialog from '../components/shared/ConfirmDialog';
import SearchBar from '../components/shared/SearchBar';
import Pagination from '../components/shared/Pagination';
import Modal from '../components/shared/Modal';
import { useToast } from '../components/shared/Toast';
import { toCsv } from '../utils/csv';
import { aggregateSalesByScent, getScentSales } from '../utils/salesByScent';
import { generateInvoice } from '../utils/invoice';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell } from 'recharts';
import { productImage, onImageError, formatMoney, numStyle } from '../ui';

const ACCENT_INK = 'var(--inv-accent-ink, var(--accent-dark))';

const TABS = [
  { key:'all',      label:'All Sales',  icon:<FaShoppingCart /> },
  { key:'retail',   label:'Retail',     icon:<FaUser /> },
  { key:'reseller', label:'Reseller',   icon:<FaHandshake /> },
  { key:'walkin',   label:'Walk-in',    icon:<FaWalking /> },
  { key:'scent',    label:'By Scent',   icon:<FaFlask /> },
];

const DATE_RANGES = [
  { key:'7',   label:'7 days' },
  { key:'30',  label:'30 days' },
  { key:'90',  label:'90 days' },
  { key:'all', label:'All time' },
];

function toDate(v) {
  if (!v) return new Date(0);
  return v?.toDate ? v.toDate() : new Date(v);
}

const typeStyle = (type) => ({
  retail:   { bg:'var(--info-bg)',    color:'var(--info)',    label:'Retail' },
  reseller: { bg:'var(--warning-bg)', color:'var(--warning)', label:'Reseller' },
  walkin:   { bg:'var(--bg-secondary)', color:'var(--text-secondary)', label:'Walk-in' },
}[type] || { bg:'var(--bg-secondary)', color:'var(--text-secondary)', label:'Unknown' });

const paymentIcon = (method) => {
  if (!method) return <FaMoneyBillWave size={14} />;
  const m = method.toLowerCase();
  if (m.includes('gcash') || m.includes('maya') || m.includes('mobile')) return <FaMobileAlt size={14} />;
  if (m.includes('card') || m.includes('credit') || m.includes('debit')) return <FaCreditCard size={14} />;
  return <FaMoneyBillWave size={14} />;
};

export default function Sales() {
  const { sales, customers, resellers, products, deleteSale, applyStockDeltaOnce, loading, loadSales } = useData();
  const [tab, setTab]           = useState('all');
  const [range, setRange]       = useState('30');
  const [search, setSearch]     = useState('');
  const [viewSale, setViewSale] = useState(null);
  const [viewScent, setViewScent] = useState(null);
  const [downloadingId, setDownloadingId] = useState(null);
  const [confirmDel, setConfirmDel] = useState(null);
  const [deleting, setDeleting]   = useState(false);
  const searchRef = useRef(null);
  const { showToast } = useToast();
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);

  useEffect(() => { loadSales(); }, [loadSales]);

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

  const customerName = (sale) => {
    if (sale.ResellerId) return resellers.find(r => r.id === String(sale.ResellerId))?.Name || 'Unknown Reseller';
    if (sale.CustomerId) return customers.find(c => c.id === String(sale.CustomerId))?.Name || 'Unknown Customer';
    return 'Walk-in';
  };

  const saleType = (sale) => {
    if (sale.ResellerId) return 'reseller';
    if (sale.CustomerId) return 'retail';
    return 'walkin';
  };

  const filtered = useMemo(() => {
    const now = new Date();
    const cutoff = range === 'all' ? new Date(0) : new Date(now - Number(range) * 86400000);
    const q = search.toLowerCase();
    return sales
      .filter(s => {
        const d = toDate(s.SaleDate);
        if (d < cutoff) return false;
        if (tab !== 'all' && tab !== 'scent' && saleType(s) !== tab) return false;
        if (q && tab !== 'scent' && !customerName(s).toLowerCase().includes(q)) return false;
        return true;
      })
      .sort((a, b) => toDate(b.SaleDate) - toDate(a.SaleDate));
  }, [sales, tab, range, search, customers, resellers]);

  const paginatedSales = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filtered.slice(start, start + pageSize);
  }, [filtered, page, pageSize]);

  // Per-bottle / per-scent aggregation (By Scent tab)
  const scentStats = useMemo(() => {
    const rows = aggregateSalesByScent(filtered, products);
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter(r =>
      [r.name, r.brand, r.category].some(v => String(v || '').toLowerCase().includes(q))
    );
  }, [filtered, products, search]);

  const paginatedScents = useMemo(() => {
    const start = (page - 1) * pageSize;
    return scentStats.slice(start, start + pageSize);
  }, [scentStats, page, pageSize]);

  const scentRevenue = useMemo(
    () => scentStats.reduce((sum, r) => sum + r.revenue, 0),
    [scentStats]
  );

  useEffect(() => { setPage(1); }, [search, tab, range]);

  const stats = useMemo(() => {
    const revenue  = filtered.reduce((s, x) => s + (x.Total||0), 0);
    const discount = filtered.reduce((s, x) => s + (x.Discount||0), 0);
    const bottles  = filtered.reduce((s, x) => s + (x.Items?.reduce((a,i) => a+(i.Quantity||0),0)||0), 0);
    const byType   = { retail:0, reseller:0, walkin:0 };
    filtered.forEach(s => { byType[saleType(s)] = (byType[saleType(s)]||0) + (s.Total||0); });
    const byPayment = {};
    filtered.forEach(s => {
      const m = s.PaymentMethod || 'Cash';
      byPayment[m] = (byPayment[m]||0) + 1;
    });
    return {
      count: filtered.length, revenue, discount,
      avg: filtered.length ? revenue/filtered.length : 0,
      avgBottle: bottles ? revenue/bottles : 0,
      bottles, byType, byPayment,
    };
  }, [filtered]);

  const chartData = useMemo(() => {
    const useWeeks = range === 'all' || Number(range) > 30;
    if (useWeeks) {
      const map = {};
      filtered.forEach(s => {
        const d = toDate(s.SaleDate);
        const day = d.getDay();
        const diff = (day === 0 ? -6 : 1) - day;
        const mon = new Date(d); mon.setDate(d.getDate() + diff);
        const key = mon.toLocaleDateString('en-PH', { month:'short', day:'numeric' });
        map[key] = (map[key]||0) + (s.Total||0);
      });
      return Object.entries(map)
        .map(([date, revenue]) => ({ date, revenue }))
        .sort((a, b) => new Date(a.date) - new Date(b.date));
    }
    const days = Number(range);
    const map = {};
    for (let i = days-1; i >= 0; i--) {
      const d = new Date(); d.setDate(d.getDate()-i);
      const key = d.toLocaleDateString('en-PH', { month:'short', day:'numeric' });
      map[key] = 0;
    }
    filtered.forEach(s => {
      const d = toDate(s.SaleDate);
      const key = d.toLocaleDateString('en-PH', { month:'short', day:'numeric' });
      if (key in map) map[key] += s.Total||0;
    });
    return Object.entries(map).map(([date, revenue]) => ({ date, revenue }));
  }, [filtered, range]);

  const handleDelete = async () => {
    setDeleting(true);
    try {
      const productMap = Object.fromEntries(products.map(p => [p.id, p]));
      const quantities = new Map();
      for (const item of (confirmDel.Items||[])) {
        const pid = String(item.PerfumeId ?? item.ProductId ?? '');
        const qty = Number(item.Quantity)||0;
        if (!pid || qty <= 0) continue;
        const prod = productMap[pid];
        if (prod) quantities.set(prod.id, (quantities.get(prod.id) || 0) + qty);
      }
      for (const [productId, qty] of quantities) {
        await applyStockDeltaOnce(productId, qty, `sale_${confirmDel.id}_void`, 'Sale Void');
      }
      await deleteSale(confirmDel.id);
      showToast('Sale deleted - stock restored', 'success');
    } catch (e) {
      console.error(e);
      showToast('Failed to delete sale', 'error');
    }
    finally {
      setDeleting(false);
      setConfirmDel(null);
    }
  };

  const handleExport = () => {
    const today = new Date().toISOString().split('T')[0];
    let rows, filename;

    if (tab === 'scent') {
      rows = [['Scent','Brand','Category','Bottles Sold','Revenue','Avg/Bottle']];
      scentStats.forEach(r => rows.push([
        r.name, r.brand, r.category, r.qty, r.revenue, Math.round(r.avgPerBottle),
      ]));
      filename = `sales-by-scent-${today}.csv`;
    } else {
      rows = [['Date','Customer','Type','Items','Subtotal','Discount','Total','Payment']];
      filtered.forEach(s => {
        const d = toDate(s.SaleDate).toLocaleDateString('en-PH');
        rows.push([d, customerName(s), saleType(s), s.Items?.length||0,
          s.Subtotal||0, s.Discount||0, s.Total||0, s.PaymentMethod||'Cash']);
      });
      filename = `sales-${today}.csv`;
    }

    const csv = toCsv(rows);
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type:'text/csv' }));
    a.download = filename;
    a.click();
  };

  const handleDownloadInvoice = async (sale) => {
    setDownloadingId(sale.id);
    try {
      const reseller = sale.ResellerId ? resellers.find(r => r.id === String(sale.ResellerId)) : null;
      const customer = sale.CustomerId ? customers.find(c => c.id === String(sale.CustomerId)) : null;
      await generateInvoice({
        ...sale,
        CustomerType: saleType(sale),
        CustomerName: sale.CustomerName || customerName(sale),
        CustomerPhone: sale.CustomerPhone || reseller?.Phone || customer?.Phone || '',
        CustomerAddress: sale.CustomerAddress || reseller?.Address || customer?.Address || '',
        CustomerNotes: sale.CustomerNotes || reseller?.Notes || customer?.Notes || '',
      }, { orderId: sale.orderId || undefined, orderNumber: sale.orderNumber || undefined });
      showToast('Invoice downloaded', 'success');
    } catch (e) {
      console.error(e);
      showToast('Failed to download invoice', 'error');
    } finally {
      setDownloadingId(null);
    }
  };

  if (loading) return (
    <div className="inventory-page">
      <div className="stat-cashflow-grid">
        {[1,2,3,4].map(i => <div key={i} className="skeleton" style={{ height:72, borderRadius:14 }} />)}
      </div>
      <div className="skeleton" style={{ height:240, borderRadius:16, marginBottom:20 }} />
      <div className="skeleton" style={{ height:360, borderRadius:16 }} />
    </div>
  );

  return (
    <div className="inventory-page">
      {/* Header */}
      <div className="inv-header">
        <div className="inv-header__main">
          <h1 className="inv-title">Sales ledger</h1>
          <p className="inv-subtitle">
            Every transaction, refund and payout.{' '}
            <strong>{sales.length} total transaction{sales.length!==1?'s':''}</strong>
          </p>
        </div>
        <div className="inv-actions">
          <button onClick={handleExport} className="inv-btn inv-btn--ghost">
            <FaFileExport size={16} /> Export CSV
          </button>
        </div>
      </div>

      {/* Stats - Cash Flow Style */}
      <div className="stat-cashflow-grid">
        <div className="stat-cashflow stat-cashflow-green">
          <div className="stat-cashflow-icon" style={{ background:'rgba(255,255,255,0.2)', color:'#ffffff' }}>
            <FaMoneyBillWave />
          </div>
          <div className="stat-cashflow-value">{formatMoney(stats.revenue)}</div>
          <div className="stat-cashflow-label">Revenue</div>
        </div>
        <div className="stat-cashflow stat-cashflow-dark">
          <div className="stat-cashflow-icon" style={{ background:'var(--border)', color:'var(--text-primary)' }}>
            <FaShoppingCart />
          </div>
          <div className="stat-cashflow-value">{tab === 'scent' ? scentStats.length : stats.count}</div>
          <div className="stat-cashflow-label">{tab === 'scent' ? 'Scents Sold' : 'Total Sales'}</div>
        </div>
        <div className="stat-cashflow">
          <div className="stat-cashflow-icon" style={{ background:'var(--accent-dim)', color:'var(--accent)' }}>
            <FaUser />
          </div>
          <div className="stat-cashflow-value">
            {formatMoney(Math.round(tab === 'scent' ? stats.avgBottle : stats.avg))}
          </div>
          <div className="stat-cashflow-label">{tab === 'scent' ? 'Avg per Bottle' : 'Avg per Sale'}</div>
        </div>
        <div className="stat-cashflow">
          <div className="stat-cashflow-icon" style={{ background:'var(--info-bg)', color:'var(--info)' }}>
            <FaHandshake />
          </div>
          <div className="stat-cashflow-value">{stats.bottles}</div>
          <div className="stat-cashflow-label">Bottles Sold</div>
        </div>
      </div>

      {/* Chart + Breakdown row */}
      <div className="chart-grid">
        {/* Revenue chart */}
        <div className="chart-card">
          <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:14 }}>
            <h3 style={{ margin:0 }}>Revenue Trend</h3>
            <div style={{ fontSize:11, color:'var(--text-muted)' }}>
              {range === 'all' || Number(range) > 30 ? 'Weekly' : 'Daily'}
            </div>
          </div>
          <ResponsiveContainer width="100%" height={180}>
            <BarChart data={chartData} barSize={chartData.length <= 7 ? 32 : chartData.length <= 30 ? 14 : 20}
              margin={{ top:4, right:8, left:0, bottom:0 }}>
              <XAxis dataKey="date" tick={{ fontSize:10, fill:'var(--chart-text)' }}
                tickLine={false} axisLine={false}
                interval={chartData.length <= 7 ? 0 : chartData.length <= 14 ? 1 : Math.floor(chartData.length/8)} />
              <YAxis
                tick={{ fontSize:10, fill:'var(--chart-text)' }}
                tickLine={false} axisLine={false}
                tickFormatter={v => v >= 1000 ? `₱${(v/1000).toFixed(0)}k` : `₱${v}`}
                width={48}
              />
              <Tooltip
                formatter={(v) => [formatMoney(v), 'Revenue']}
                contentStyle={{ borderRadius:12, border:'1px solid var(--border)', background:'var(--chart-tooltip-bg)', color:'var(--chart-tooltip-text)', boxShadow:'var(--sh-sm)', fontSize:12 }}
                cursor={{ fill:'var(--accent-dim)' }}
              />
              <Bar dataKey="revenue" radius={[5,5,0,0]} minPointSize={3}>
                {chartData.map((entry, i) => (
                  <Cell key={i} fill={entry.revenue > 0 ? 'var(--accent)' : 'var(--bg-secondary)'} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>

        {/* Breakdown */}
        <div className="chart-card" style={{ display:'flex', flexDirection:'column', gap:10 }}>
          <h3 style={{ margin:'0 0 4px 0' }}>Breakdown</h3>
          {[
            { label:'Retail',   value: stats.byType.retail,   color:'var(--info)' },
            { label:'Reseller', value: stats.byType.reseller, color:'var(--warning)' },
            { label:'Walk-in',  value: stats.byType.walkin,   color:'var(--text-muted)' },
          ].map(b => {
            const pct = stats.revenue > 0 ? (b.value/stats.revenue)*100 : 0;
            return (
              <div key={b.label}>
                <div style={{ display:'flex', justifyContent:'space-between', fontSize:11, marginBottom:4 }}>
                  <span style={{ color:'var(--text-muted)', fontWeight:600 }}>{b.label}</span>
                  <span style={{ ...numStyle, color:b.color, fontWeight:700 }}>{formatMoney(b.value)}</span>
                </div>
                <div style={{ height:6, borderRadius:3, background:'var(--bg-secondary)', overflow:'hidden' }}>
                  <div style={{ height:'100%', width:`${pct}%`, background:b.color, borderRadius:3, transition:'width 0.5s' }} />
                </div>
              </div>
            );
          })}
          <div style={{ borderTop:'1px solid var(--border)', paddingTop:10, marginTop:4 }}>
            <div style={{ fontSize:11, fontWeight:700, color:'var(--text-muted)', marginBottom:6 }}>Payment Methods</div>
            <div style={{ display:'flex', flexWrap:'wrap', gap:5 }}>
              {Object.entries(stats.byPayment).map(([method, count]) => (
                <span key={method} style={{ display:'inline-flex', alignItems:'center', gap:4,
                  padding:'3px 9px', borderRadius:20, fontSize:10, fontWeight:600,
                  background:'var(--bg-secondary)', color:'var(--text-secondary)', border:'1px solid var(--border)' }}>
                  {paymentIcon(method)} {method} ({count})
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Tabs + Date Range */}
      <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:14, flexWrap:'wrap', gap:10 }}>
        <div className="header-tabs">
          {TABS.map(t => (
            <button key={t.key} onClick={() => setTab(t.key)} className={`header-tab ${tab===t.key ? 'header-tab-active' : ''}`}>
              {t.icon} {t.label}
            </button>
          ))}
        </div>
        <div className="header-tabs">
          {DATE_RANGES.map(r => (
            <button key={r.key} onClick={() => setRange(r.key)} className={`header-tab ${range===r.key ? 'header-tab-active' : ''}`}>
              {r.label}
            </button>
          ))}
        </div>
      </div>

      {/* Search */}
      <SearchBar value={search} onChange={setSearch}
        placeholder={tab === 'scent' ? 'Search by scent, brand or category...' : 'Search by customer or reseller name...'}
        inputRef={searchRef} />

      {/* Sales Table / By Scent Table */}
      {tab === 'scent' ? (
        scentStats.length === 0 ? (
          <div style={{ background:'var(--bg-card)', borderRadius:12, padding:'48px 20px', textAlign:'center',
            color:'var(--text-muted)', fontSize:14, border:'1px solid var(--border)' }}>
            {search ? 'No scents match your search' : 'No scents sold in this period'}
          </div>
        ) : (
          <>
          <div style={{ background:'var(--bg-card)', borderRadius:12, overflow:'hidden',
            border:'1px solid var(--border)' }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Scent</th>
                  <th>Brand</th>
                  <th style={numStyle}>Bottles Sold</th>
                  <th style={numStyle}>Revenue</th>
                  <th style={numStyle}>Avg/Bottle</th>
                  <th style={{ minWidth:140 }}>Revenue Share</th>
                  <th aria-label="View sales" />
                </tr>
              </thead>
              <tbody>
                {paginatedScents.map(s => {
                  const pct = scentRevenue > 0 ? (s.revenue / scentRevenue) * 100 : 0;
                  return (
                    <tr key={s.id}
                      role="button" tabIndex={0}
                      title={`View all sales of ${s.name}`}
                      aria-label={`View all sales of ${s.name}`}
                      onClick={() => setViewScent(s)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setViewScent(s);
                        }
                      }}
                      style={{ cursor:'pointer' }}>
                      <td>
                        <div style={{ display:'flex', alignItems:'center', gap:10 }}>
                          <img src={productImage(s.imagePath)} alt={s.name}
                            style={{ width:36, height:36, objectFit:'contain', borderRadius:8,
                              background:'var(--bg-secondary)', padding:3, flexShrink:0 }}
                            onError={onImageError} />
                          <div style={{ minWidth:0 }}>
                            <div style={{ fontWeight:600, color:'var(--text-primary)' }}>{s.name}</div>
                            {s.category && <div style={{ fontSize:11, color:'var(--text-muted)' }}>{s.category}</div>}
                          </div>
                        </div>
                      </td>
                      <td style={{ fontSize:12, color:'var(--text-secondary)' }}>{s.brand || '—'}</td>
                      <td style={numStyle}>{s.qty}</td>
                      <td style={{ ...numStyle, fontWeight:700, color:ACCENT_INK }}>{formatMoney(s.revenue)}</td>
                      <td style={numStyle}>{formatMoney(Math.round(s.avgPerBottle))}</td>
                      <td>
                        <div style={{ display:'flex', alignItems:'center', gap:8 }}>
                          <div style={{ flex:1, height:6, borderRadius:3, background:'var(--bg-secondary)', overflow:'hidden' }}>
                            <div style={{ height:'100%', width:`${pct}%`, background:'var(--accent)', borderRadius:3 }} />
                          </div>
                          <span style={{ ...numStyle, fontSize:11, color:'var(--text-muted)', width:36 }}>{pct.toFixed(1)}%</span>
                        </div>
                      </td>
                      <td style={{ ...numStyle, color:'var(--accent)' }}>
                        <FaEye size={14} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <Pagination
            totalItems={scentStats.length}
            currentPage={page}
            pageSize={pageSize}
            onPageChange={setPage}
            onPageSizeChange={(size) => { setPageSize(size); setPage(1); }}
          />
          </>
        )
      ) : filtered.length === 0 ? (
        <div style={{ background:'var(--bg-card)', borderRadius:12, padding:'48px 20px', textAlign:'center',
          color:'var(--text-muted)', fontSize:14, border:'1px solid var(--border)' }}>
          {search ? 'No sales match your search' : 'No sales in this period'}
        </div>
      ) : (
        <>
        <div style={{ background:'var(--bg-card)', borderRadius:12, overflow:'hidden',
          border:'1px solid var(--border)' }}>
          <table className="data-table">
            <thead>
              <tr>
                {[
                  { label:'Date' }, { label:'Customer' }, { label:'Type' },
                  { label:'Items', numeric:true },
                  { label:'Subtotal', numeric:true }, { label:'Discount', numeric:true }, { label:'Total', numeric:true },
                  { label:'Payment' }, { label:'' },
                ].map((h, i) => (
                  <th key={i} style={h.numeric ? numStyle : undefined}>{h.label}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {paginatedSales.map((sale, idx) => {
                const d    = toDate(sale.SaleDate);
                const ts   = typeStyle(saleType(sale));
                const bottles = (sale.Items||[]).reduce((s,i) => s+(i.Quantity||0), 0);
                return (
                  <tr key={sale.id}
                    role="button" tabIndex={0}
                    title="View sale details"
                    onClick={() => setViewSale(sale)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setViewSale(sale);
                      }
                    }}
                    style={{ cursor:'pointer' }}>
                    <td style={{ whiteSpace:'nowrap' }}>
                      {d.toLocaleDateString('en-PH', { month:'short', day:'numeric', year:'numeric' })}
                    </td>
                    <td style={{ fontWeight:600 }}>
                      {customerName(sale)}
                    </td>
                    <td>
                      <span style={{ padding:'3px 10px', borderRadius:20, fontSize:11, fontWeight:700,
                        background:ts.bg, color:ts.color }}>{ts.label}</span>
                    </td>
                    <td style={numStyle}>
                      {bottles} bottle{bottles!==1?'s':''}
                    </td>
                    <td style={numStyle}>
                      {formatMoney(sale.Subtotal)}
                    </td>
                    <td style={{ ...numStyle, color:'var(--danger)' }}>
                      {sale.Discount > 0 ? `-${formatMoney(sale.Discount)}` : '—'}
                    </td>
                    <td style={{ ...numStyle, fontWeight:700, color:ACCENT_INK }}>
                      {formatMoney(sale.Total)}
                    </td>
                    <td>
                      <span style={{ display:'inline-flex', alignItems:'center', gap:5,
                        padding:'3px 10px', borderRadius:20, fontSize:11, fontWeight:600,
                        background:'var(--bg-secondary)', color:'var(--text-secondary)' }}>
                        {paymentIcon(sale.PaymentMethod)} {sale.PaymentMethod||'Cash'}
                      </span>
                    </td>
                    <td>
                      <div className="action-buttons" onClick={(e) => e.stopPropagation()}
                        onKeyDown={(e) => e.stopPropagation()}>
                        <button className="btn-icon btn-info" title="View sale details"
                          onClick={() => setViewSale(sale)}>
                          <FaEye />
                        </button>
                        <button className="btn-icon btn-info" title="Download invoice"
                          disabled={downloadingId === sale.id}
                          onClick={() => handleDownloadInvoice(sale)}>
                          <FaFilePdf />
                        </button>
                        <button className="btn-icon btn-delete" title="Delete sale"
                          onClick={() => setConfirmDel(sale)}>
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
        <Pagination
          totalItems={filtered.length}
          currentPage={page}
          pageSize={pageSize}
          onPageChange={setPage}
          onPageSizeChange={(size) => { setPageSize(size); setPage(1); }}
        />
        </>
      )}

      {/* Scent Sales Panel */}
      <Modal isOpen={!!viewScent} onClose={() => setViewScent(null)}
        title={`${viewScent?.name || 'Scent'} — Sales`} icon={<FaFlask />} maxWidth={820}>
        {viewScent && (() => {
          const entries = getScentSales(filtered, products, viewScent)
            .slice()
            .sort((a, b) => toDate(b.sale.SaleDate) - toDate(a.sale.SaleDate));
          const bottles = entries.reduce((s, e) => s + e.qty, 0);
          const revenue = entries.reduce((s, e) => s + e.revenue, 0);
          const saleCount = new Set(entries.map(e => e.sale.id)).size;
          return (
            <Modal.Body padding={0}>
              <div className="detail-grid" style={{ borderBottom:'1px solid var(--border)' }}>
                {[
                  { label:'Bottles Sold', value:bottles,                              color:ACCENT_INK },
                  { label:'Revenue',      value:formatMoney(revenue),                color:ACCENT_INK },
                  { label:'Transactions', value:saleCount,                          color:'var(--text-primary)' },
                  { label:'Avg/Bottle',   value:formatMoney(bottles ? revenue/bottles : 0), color:'var(--text-secondary)' },
                ].map(s => (
                  <div key={s.label} className="detail-item" style={{ padding:'12px 16px', textAlign:'center', borderRight:'1px solid var(--border)' }}>
                    <div className="detail-label">{s.label}</div>
                    <div className="detail-value" style={{ color:s.color }}>{s.value}</div>
                  </div>
                ))}
              </div>
              <div style={{ padding:'16px 24px' }}>
                <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', flexWrap:'wrap', gap:6, marginBottom:10 }}>
                  <h3 style={{ margin:0, fontSize:15, color:'var(--text-primary)' }}>Sales with this scent</h3>
                  <span style={{ fontSize:11, color:'var(--text-muted)' }}>
                    {range === 'all' ? 'All time' : `Last ${range} days`} · click a sale for details
                  </span>
                </div>
                {entries.length === 0 ? (
                  <div style={{ textAlign:'center', padding:'32px 0', color:'var(--text-muted)', fontSize:13 }}>
                    No sales found for this scent in the selected period
                  </div>
                ) : (
                  <div style={{ borderRadius:10, overflow:'hidden', border:'1px solid var(--border)' }}>
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th>Date</th>
                          <th>Customer</th>
                          <th>Type</th>
                          <th style={numStyle}>Qty</th>
                          <th style={numStyle}>Unit Price</th>
                          <th style={numStyle}>Subtotal</th>
                          <th>Payment</th>
                          <th aria-label="Details" />
                        </tr>
                      </thead>
                      <tbody>
                        {entries.map((e, i) => {
                          const ts = typeStyle(saleType(e.sale));
                          return (
                            <tr key={`${e.sale.id}-${i}`}>
                              <td style={{ whiteSpace:'nowrap' }}>
                                {toDate(e.sale.SaleDate).toLocaleDateString('en-PH', { month:'short', day:'numeric', year:'numeric' })}
                              </td>
                              <td style={{ fontWeight:600 }}>{customerName(e.sale)}</td>
                              <td>
                                <span style={{ padding:'3px 10px', borderRadius:20, fontSize:11, fontWeight:700,
                                  background:ts.bg, color:ts.color }}>{ts.label}</span>
                              </td>
                              <td style={numStyle}>{e.qty}</td>
                              <td style={numStyle}>{formatMoney(e.unitPrice)}</td>
                              <td style={{ ...numStyle, fontWeight:700, color:ACCENT_INK }}>{formatMoney(e.revenue)}</td>
                              <td style={{ fontSize:12, color:'var(--text-secondary)' }}>{e.sale.PaymentMethod||'Cash'}</td>
                              <td style={numStyle}>
                                <button className="btn-icon btn-info" title="View sale details"
                                  onClick={() => { setViewScent(null); setViewSale(e.sale); }}>
                                  <FaEye />
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </Modal.Body>
          );
        })()}
      </Modal>

      {/* View Sale Modal */}
      <Modal isOpen={!!viewSale} onClose={() => setViewSale(null)} title="Sale Details" icon={<FaEye />} maxWidth={640}>
        {viewSale && (() => {
          const ts      = typeStyle(saleType(viewSale));
          const d       = toDate(viewSale.SaleDate);
          const items   = viewSale.Items || [];
          const bottles = items.reduce((s,i) => s+(i.Quantity||0), 0);
          return (
            <Modal.Body padding={0}>
              {/* Meta row */}
              <div className="detail-grid" style={{ borderBottom:'1px solid var(--border)' }}>
                {[
                  { label:'Customer',  value: customerName(viewSale),                    color:'var(--text-primary)' },
                  { label:'Type',      value: ts.label,                                  color: ts.color },
                  { label:'Bottles',   value: `${bottles} bottle${bottles!==1?'s':''}`,  color:ACCENT_INK },
                  { label:'Payment',   value: viewSale.PaymentMethod||'Cash',             color:'var(--text-secondary)' },
                ].map(s => (
                  <div key={s.label} className="detail-item" style={{ padding:'12px 16px', textAlign:'center', borderRight:'1px solid var(--border)' }}>
                    <div className="detail-label">{s.label}</div>
                    <div className="detail-value" style={{ color:s.color }}>{s.value}</div>
                  </div>
                ))}
              </div>
              {/* Items */}
              <div style={{ padding:'16px 24px' }}>
                {items.length === 0
                  ? <div style={{ textAlign:'center', color:'var(--text-muted)', padding:'32px 0' }}>No item details</div>
                  : items.map((item, i) => {
                    const pid = String(item.PerfumeId ?? item.ProductId ?? '');
                    const prod = products.find(p => p.id === pid);
                    return (
                      <div key={i} style={{ display:'flex', alignItems:'center', gap:14,
                        padding:'10px 0', borderBottom:'1px solid var(--line-soft)' }}>
                        <img src={productImage(prod?.ImagePath)} alt={item.PerfumeName||item.ProductName||'Product'}
                          style={{ width:48, height:48, objectFit:'contain', borderRadius:12, background:'var(--bg-secondary)', padding:4, flexShrink:0 }}
                          onError={onImageError} />
                        <div style={{ flex:1, minWidth:0 }}>
                          <div style={{ fontSize:13, fontWeight:700, color:'var(--text-primary)' }}>
                            {item.PerfumeName||item.ProductName||`Product #${pid}`}
                          </div>
                          <div style={{ fontSize:11, color:'var(--text-muted)', marginTop:2 }}>
                            {formatMoney(item.UnitPrice)} × {item.Quantity}
                          </div>
                        </div>
                        <div style={{ ...numStyle, fontSize:14, fontWeight:700, color:'var(--text-primary)' }}>
                          {formatMoney(item.Subtotal)}
                        </div>
                      </div>
                    );
                  })
                }
              </div>
              {/* Totals footer */}
              <div className="payment-summary" style={{ display:'flex', flexDirection:'column', gap:6 }}>
                {[
                  { label:'Subtotal', value:formatMoney(viewSale.Subtotal), color:'var(--text-secondary)' },
                  { label:'Discount', value:viewSale.Discount > 0 ? `-${formatMoney(viewSale.Discount)}` : '—', color:'var(--danger)' },
                  { label:'Total',    value:formatMoney(viewSale.Total),    color:ACCENT_INK, bold:true },
                ].map(r => (
                  <div key={r.label} className={`summary-row ${r.bold ? 'total' : ''}`} style={{ color:r.color }}>
                    <span>{r.label}</span><span>{r.value}</span>
                  </div>
                ))}
              </div>
              <div style={{ padding:'0 24px 20px', display:'flex', justifyContent:'flex-end' }}>
                <button className="inv-btn inv-btn--primary"
                  disabled={downloadingId === viewSale.id}
                  onClick={() => handleDownloadInvoice(viewSale)}>
                  <FaFilePdf /> {downloadingId === viewSale.id ? 'Preparing…' : 'Download Invoice'}
                </button>
              </div>
            </Modal.Body>
          );
        })()}
      </Modal>

      {/* Confirm Delete Modal */}
      <ConfirmDialog
        isOpen={!!confirmDel}
        onClose={() => setConfirmDel(null)}
        onConfirm={handleDelete}
        title="Delete Sale?"
        message="This will restore stock for all items in this sale. This cannot be undone."
        confirmLabel="Yes, Delete"
        loading={deleting}
      />
    </div>
  );
}
