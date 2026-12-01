import React, { useState, useMemo, useEffect } from 'react';
import { useData } from '../contexts/DataContext';
import {
  BarChart, Bar, LineChart, Line, PieChart, Pie, Cell,
  XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend
} from 'recharts';
import { FaDownload, FaCalendarAlt, FaChartBar, FaBoxes, FaUsers, FaHandshake, FaExclamationTriangle, FaClock } from 'react-icons/fa';
import { toCsv } from '../utils/csv';
import { collection, query, where, getDocs, orderBy, Timestamp } from 'firebase/firestore';
import { db } from '../firebase/firebase';
import { monoStyle, numStyle, formatMoney } from '../ui';

const CHART_COLORS = [
  'var(--accent)', 'var(--accent-dark)', 'var(--info)',
  'var(--warning)', 'var(--success)', 'var(--text-muted)',
];

const RANGES = [
  { label:'Last 7 days',  days:7  },
  { label:'Last 30 days', days:30 },
  { label:'Last 90 days', days:90 },
  { label:'This year',    days:365},
  { label:'All time',     days:0  },
];

const tooltipStyle = {
  borderRadius: 8,
  border: '1px solid var(--border)',
  background: 'var(--bg-card)',
  fontSize: 12,
  color: 'var(--text-primary)',
};

export default function Reports() {
  const { sales, products, customers, resellers, suppliers, purchaseOrders, loading, loadSales, loadPurchaseOrders } = useData();
  const [rangeDays, setRangeDays] = useState(30);
  const [activeTab, setActiveTab] = useState('sales');
  const [stockMovements, setStockMovements] = useState([]);
  const [loadingMovements, setLoadingMovements] = useState(false);

  useEffect(() => { loadSales(); loadPurchaseOrders(); }, [loadSales, loadPurchaseOrders]);

  useEffect(() => {
    if (activeTab === 'stock-movements' && stockMovements.length === 0 && !loadingMovements) {
      setLoadingMovements(true);
      const loadMovements = async () => {
        try {
          const q = query(collection(db, 'stockMovements'), orderBy('Date', 'desc'));
          const snapshot = await getDocs(q);
          const movements = snapshot.docs.map(d => ({ id: d.id, ...d.data() }));
          setStockMovements(movements);
        } catch (error) {
          console.error('Error loading stock movements:', error);
        } finally {
          setLoadingMovements(false);
        }
      };
      loadMovements();
    }
  }, [activeTab, stockMovements.length, loadingMovements]);

  const now = new Date();
  const cutoff = rangeDays === 0 ? new Date(0) : new Date(now - rangeDays * 86400000);

  const toDate = (v) => v?.toDate ? v.toDate() : new Date(v || 0);

  const filteredSales = useMemo(() =>
    sales.filter(s => toDate(s.SaleDate) >= cutoff),
    [sales, rangeDays, cutoff]
  );

  // -- Core metrics ----------------------------------------------
  const metrics = useMemo(() => {
    let revenue = 0, cost = 0, bottles = 0;
    const productMap = {};
    products.forEach(p => { productMap[p.id] = p; });

    const byDate = {}, byProduct = {}, byCategory = {}, byCustomer = {}, byReseller = {};

    filteredSales.forEach(sale => {
      revenue += sale.Total || 0;
      const d = toDate(sale.SaleDate);
      const dk = `${d.getMonth()+1}/${d.getDate()}`;
      if (!byDate[dk]) byDate[dk] = { day: dk, revenue: 0, _ts: d.getTime() };
      byDate[dk].revenue += sale.Total || 0;

      (sale.Items || []).forEach(item => {
        const qty = item.Quantity || 0;
        bottles += qty;
        const prod = productMap[String(item.PerfumeId ?? item.ProductId ?? '')];
        cost += (prod?.CostPrice || 0) * qty;

        const pid = String(item.PerfumeId ?? item.ProductId ?? '');
        const name = item.PerfumeName || item.ProductName || prod?.Name || pid;
        if (!byProduct[pid]) byProduct[pid] = { name, qty: 0, revenue: 0 };
        byProduct[pid].qty += qty;
        byProduct[pid].revenue += item.Subtotal || 0;

        const cat = prod?.Category || 'Other';
        if (!byCategory[cat]) byCategory[cat] = { name: cat, qty: 0, revenue: 0 };
        byCategory[cat].qty += qty;
        byCategory[cat].revenue += item.Subtotal || 0;
      });

      if (sale.CustomerId != null) {
        const k = String(sale.CustomerId);
        if (!byCustomer[k]) byCustomer[k] = { id: k, count: 0, total: 0 };
        byCustomer[k].count++;
        byCustomer[k].total += sale.Total || 0;
      }
      if (sale.ResellerId != null) {
        const k = String(sale.ResellerId);
        if (!byReseller[k]) byReseller[k] = { id: k, count: 0, total: 0 };
        byReseller[k].count++;
        byReseller[k].total += sale.Total || 0;
      }
    });

    return {
      revenue, cost, profit: revenue - cost, bottles,
      salesCount: filteredSales.length,
      marginPct: revenue > 0 ? ((revenue - cost) / revenue * 100).toFixed(1) : '0.0',
      salesByDate: Object.values(byDate).sort((a,b) => a._ts - b._ts),
      topProducts: Object.values(byProduct).sort((a,b) => b.qty - a.qty).slice(0,10),
      topCategories: Object.values(byCategory).sort((a,b) => b.qty - a.qty),
      topCustomers: Object.values(byCustomer).sort((a,b) => b.total - a.total).slice(0,10),
      topResellers: Object.values(byReseller).sort((a,b) => b.total - a.total),
    };
  }, [filteredSales, products]);

  // -- PO spend --------------------------------------------------
  const poSpend = useMemo(() =>
    purchaseOrders.filter(po => toDate(po.OrderDate) >= cutoff)
      .reduce((s, po) => s + (po.TotalAmount || 0), 0),
    [purchaseOrders, rangeDays, cutoff]
  );

  // -- Customer map ----------------------------------------------
  const customerMap = useMemo(() => {
    const m = {}; customers.forEach(c => { m[c.id] = c; }); return m;
  }, [customers]);

  const resellerMap = useMemo(() => {
    const m = {}; resellers.forEach(r => { m[r.id] = r; }); return m;
  }, [resellers]);

  // -- Dead Stock Report (products with zero sales in last 90 days AND stock > 0) --
  const deadStock = useMemo(() => {
    const ninetyDaysAgo = new Date(now - 90 * 86400000);
    const soldProducts = new Set();

    sales.forEach(sale => {
      const saleDate = toDate(sale.SaleDate);
      if (saleDate >= ninetyDaysAgo) {
        (sale.Items || []).forEach(item => {
          const pid = String(item.PerfumeId ?? item.ProductId ?? '');
          if (pid) soldProducts.add(pid);
        });
      }
    });

    return products.filter(p => p.Stock > 0 && !soldProducts.has(p.id)).map(p => {
      const lastSale = sales
        .filter(s => (s.Items || []).some(item => String(item.PerfumeId ?? item.ProductId ?? '') === p.id))
        .sort((a, b) => toDate(b.SaleDate) - toDate(a.SaleDate))[0];
      const lastSoldDate = lastSale ? toDate(lastSale.SaleDate) : null;
      const daysSinceLastSale = lastSoldDate ? Math.floor((now - lastSoldDate) / 86400000) : 'Never';
      return { ...p, lastSoldDate, daysSinceLastSale };
    });
  }, [products, sales, now]);

  // -- Slow Mover Report (products with sales velocity < 1 unit/week in last 30 days) --
  const slowMovers = useMemo(() => {
    const thirtyDaysAgo = new Date(now - 30 * 86400000);
    const salesByProduct = {};

    sales.forEach(sale => {
      const saleDate = toDate(sale.SaleDate);
      if (saleDate >= thirtyDaysAgo) {
        (sale.Items || []).forEach(item => {
          const pid = String(item.PerfumeId ?? item.ProductId ?? '');
          if (pid) {
            salesByProduct[pid] = (salesByProduct[pid] || 0) + (item.Quantity || 0);
          }
        });
      }
    });

    return products
      .filter(p => {
        const totalSold = salesByProduct[p.id] || 0;
        const weeklyVelocity = totalSold / 4; // 30 days -> 4 weeks
        return weeklyVelocity < 1 && p.Stock > 0;
      })
      .map(p => {
        const totalSold = salesByProduct[p.id] || 0;
        const weeklyVelocity = (totalSold / 4).toFixed(2);
        let suggestedAction = 'restock';
        if (p.Stock > 20) suggestedAction = 'liquidate';
        else if (p.Stock > 10) suggestedAction = 'discontinue';
        return { ...p, weeklyVelocity, suggestedAction };
      });
  }, [products, sales, now]);

  // -- CSV export ------------------------------------------------
  const exportCSV = () => {
    const rows = [['Date','Customer/Reseller','Items','Total','Payment']];
    filteredSales.forEach(s => {
      const d = toDate(s.SaleDate).toLocaleDateString('en-PH');
      const who = s.CustomerId != null
        ? (customerMap[String(s.CustomerId)]?.Name || 'Walk-in')
        : (resellerMap[String(s.ResellerId)]?.Name || 'Reseller');
      const items = (s.Items||[]).reduce((t,i) => t+(i.Quantity||0), 0);
      rows.push([d, who, items, s.Total||0, s.PaymentMethod||'Cash']);
    });
    const csv = toCsv(rows);
    const blob = new Blob([csv], { type:'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url;
    a.download = `scnt-sales-report-${new Date().toISOString().slice(0,10)}.csv`;
    a.click(); URL.revokeObjectURL(url);
  };

  const exportStockMovementsCSV = () => {
    const rows = [['Date','Product','SKU','Type','Qty','Reference','Notes']];
    stockMovements.forEach(m => {
      const d = m.Date?.toDate ? m.Date.toDate().toLocaleDateString('en-PH') : new Date(m.Date || 0).toLocaleDateString('en-PH');
      rows.push([d, m.ProductName, m.SKU, m.Type, m.Quantity, m.Reference, m.Notes]);
    });
    const csv = toCsv(rows);
    const blob = new Blob([csv], { type:'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url;
    a.download = `scnt-stock-movements-${new Date().toISOString().slice(0,10)}.csv`;
    a.click(); URL.revokeObjectURL(url);
  };

  const exportDeadStockCSV = () => {
    const rows = [['Product','SKU','Current Stock','Last Sold Date','Days Since Last Sale']];
    deadStock.forEach(p => {
      rows.push([p.Name, p.BatchNumber || p.id, p.Stock,
        p.lastSoldDate ? p.lastSoldDate.toLocaleDateString('en-PH') : 'Never',
        p.daysSinceLastSale]);
    });
    const csv = toCsv(rows);
    const blob = new Blob([csv], { type:'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url;
    a.download = `scnt-dead-stock-${new Date().toISOString().slice(0,10)}.csv`;
    a.click(); URL.revokeObjectURL(url);
  };

  const exportSlowMoversCSV = () => {
    const rows = [['Product','SKU','Current Stock','Weekly Velocity','Suggested Action']];
    slowMovers.forEach(p => {
      rows.push([p.Name, p.BatchNumber || p.id, p.Stock, p.weeklyVelocity, p.suggestedAction]);
    });
    const csv = toCsv(rows);
    const blob = new Blob([csv], { type:'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url;
    a.download = `scnt-slow-movers-${new Date().toISOString().slice(0,10)}.csv`;
    a.click(); URL.revokeObjectURL(url);
  };

  if (loading) return (
    <div className="inventory-page" style={{ display:'flex', flexDirection:'column', justifyContent:'center', alignItems:'center', gap:14, minHeight:'60vh' }}>
      <div className="spinner" />
      <span style={{ color:'var(--text-muted)', fontSize:13 }}>Loading reports...</span>
    </div>
  );

  const tabs = [
    { id:'sales',     label:'Sales',     icon:<FaChartBar style={{ fontSize:14 }} /> },
    { id:'products',  label:'Products',  icon:<FaBoxes style={{ fontSize:14 }} /> },
    { id:'customers', label:'Customers', icon:<FaUsers style={{ fontSize:14 }} /> },
    { id:'resellers', label:'Resellers', icon:<FaHandshake style={{ fontSize:14 }} /> },
    { id:'stock-movements', label:'Stock Movements', icon:<FaBoxes style={{ fontSize:14 }} /> },
    { id:'dead-stock', label:'Dead Stock', icon:<FaExclamationTriangle style={{ fontSize:14 }} /> },
    { id:'slow-movers', label:'Slow Movers', icon:<FaClock style={{ fontSize:14 }} /> },
  ];

  const kpis = [
    { label:'Revenue',     value: formatMoney(metrics.revenue), tone:'var(--accent)' },
    { label:'Cost',        value: formatMoney(metrics.cost),    tone:'var(--danger)' },
    { label:'Profit',      value: formatMoney(metrics.profit),  tone:'var(--accent-dark)' },
    { label:'Bottles Sold',value: metrics.bottles,              tone:'var(--text-primary)' },
  ];

  return (
    <div className="inventory-page">
      {/* Header */}
      <div style={{ display:'flex', justifyContent:'space-between', alignItems:'flex-end', gap:16, flexWrap:'wrap', marginBottom:16 }}>
        <div style={{ minWidth:0 }}>
          <h1 style={{ fontSize:28, fontWeight:700, letterSpacing:'-0.02em', color:'var(--text-primary)', lineHeight:1.15 }}>
            Inventory reports
          </h1>
          <p style={{ fontSize:13, color:'var(--text-muted)', marginTop:4 }}>
            Sales velocity, dead stock and supplier spend.
          </p>
        </div>
        <div style={{ display:'flex', gap:10, alignItems:'center', flexWrap:'wrap' }}>
          <div style={{ display:'flex', alignItems:'center', gap:4, background:'var(--bg-card)',
            borderRadius:8, border:'1px solid var(--border)', padding:'3px 4px' }}>
            <FaCalendarAlt style={{ fontSize:14, color:'var(--text-muted)', marginLeft:6 }} />
            {RANGES.map(r => (
              <button key={r.days} onClick={() => setRangeDays(r.days)} style={{
                padding:'7px 12px', border:'none', borderRadius:6, fontSize:12, fontWeight:600, cursor:'pointer',
                background: rangeDays === r.days ? 'var(--accent)' : 'transparent',
                color: rangeDays === r.days ? 'var(--inv-on-accent)' : 'var(--text-muted)',
                transition:'background var(--dur-fast) var(--ease), color var(--dur-fast) var(--ease)',
                whiteSpace:'nowrap' }}>
                {r.label}
              </button>
            ))}
          </div>
          <button onClick={exportCSV} className="btn btn-primary" style={{ borderRadius:8, fontSize:13 }}>
            <FaDownload style={{ fontSize:14 }} /> Export CSV
          </button>
        </div>
      </div>

      {/* Report tabs — compact, single row */}
      <div className="header-tabs" role="tablist" style={{ marginBottom:16, overflowX:'auto', maxWidth:'100%' }}>
        {tabs.map(t => (
          <button key={t.id} onClick={() => setActiveTab(t.id)}
            className={`header-tab ${activeTab === t.id ? 'header-tab-active' : ''}`}
            style={{ display:'inline-flex', alignItems:'center', gap:7, whiteSpace:'nowrap', fontSize:12 }}>
            {t.icon} {t.label}
          </button>
        ))}
      </div>

      {/* Compact KPI row */}
      <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit, minmax(150px, 1fr))', gap:12, marginBottom:12 }}>
        {kpis.map(k => (
          <div key={k.label} style={{ padding:'12px 14px', background:'var(--bg-card)',
            border:'1px solid var(--border)', borderRadius:12 }}>
            <div style={{ fontSize:11, fontWeight:700, letterSpacing:'0.05em', textTransform:'uppercase',
              color:'var(--text-muted)' }}>{k.label}</div>
            <div style={{ ...monoStyle, fontSize:20, fontWeight:750, color:k.tone, marginTop:4 }}>{k.value}</div>
          </div>
        ))}
      </div>

      {/* Quiet context line */}
      <div style={{ display:'flex', alignItems:'center', flexWrap:'wrap', gap:8, marginBottom:20,
        fontSize:13, color:'var(--text-muted)' }}>
        <span>Margin:</span>
        <span style={{ ...monoStyle, fontWeight:700, color:'var(--accent)' }}>{metrics.marginPct}%</span>
        <span aria-hidden="true" style={{ color:'var(--border)' }}>|</span>
        <span>PO Spend: <span style={{ ...monoStyle, fontWeight:700, color:'var(--danger)' }}>{formatMoney(poSpend)}</span></span>
      </div>

      {/* -- SALES TAB -- */}
      {activeTab === 'sales' && (
        <div style={{ display:'flex', flexDirection:'column', gap:16 }}>
          {/* Revenue trend — dominant feature */}
          <div className="chart-card">
            <h2 style={{ fontSize:16, fontWeight:700, color:'var(--text-primary)', margin:0 }}>Revenue Trend</h2>
            <p style={{ fontSize:11, color:'var(--text-muted)', margin:'4px 0 16px' }}>
              {metrics.salesCount} transactions in period
            </p>
            {metrics.salesByDate.length === 0 ? <Empty /> :
              <ResponsiveContainer width="100%" height={320}>
                <LineChart data={metrics.salesByDate}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--line-soft)" vertical={false} />
                  <XAxis dataKey="day" tick={{ fontSize:11, fill:'var(--text-muted)' }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize:11, fill:'var(--text-muted)' }} axisLine={false} tickLine={false}
                    tickFormatter={v => `₱${(v/1000).toFixed(0)}k`} />
                  <Tooltip formatter={v => [formatMoney(v), 'Revenue']} contentStyle={tooltipStyle} />
                  <Line type="monotone" dataKey="revenue" stroke="var(--accent)" strokeWidth={2.5}
                    dot={{ r:3, fill:'var(--accent)', strokeWidth:2, stroke:'var(--bg-card)' }} activeDot={{ r:6 }} />
                </LineChart>
              </ResponsiveContainer>
            }
          </div>

          {/* Profit breakdown */}
          <div className="chart-grid">
            <div className="chart-card">
              <h2 style={{ fontSize:16, fontWeight:700, color:'var(--text-primary)', margin:0 }}>Profit vs Cost</h2>
              <p style={{ fontSize:11, color:'var(--text-muted)', margin:'4px 0 16px' }}>Revenue breakdown</p>
              {metrics.revenue === 0 ? <Empty /> :
                <ResponsiveContainer width="100%" height={220}>
                  <PieChart>
                    <Pie data={[
                        { name:'Profit', value: Math.max(metrics.profit, 0) },
                        { name:'Cost',   value: metrics.cost }
                      ]}
                      cx="50%" cy="50%" innerRadius={55} outerRadius={80}
                      paddingAngle={4} dataKey="value" startAngle={90} endAngle={-270}>
                      <Cell fill="var(--accent)" />
                      <Cell fill="var(--text-muted)" />
                    </Pie>
                    <Tooltip formatter={v => formatMoney(v)} contentStyle={tooltipStyle} />
                    <Legend />
                  </PieChart>
                </ResponsiveContainer>
              }
            </div>
            <div className="chart-card">
              <h2 style={{ fontSize:16, fontWeight:700, color:'var(--text-primary)', margin:0 }}>PO Spend vs Revenue</h2>
              <p style={{ fontSize:11, color:'var(--text-muted)', margin:'4px 0 16px' }}>Procurement vs sales</p>
              {metrics.revenue === 0 ? <Empty /> :
                <ResponsiveContainer width="100%" height={220}>
                  <BarChart data={[
                    { name:'Revenue', value: metrics.revenue },
                    { name:'PO Spend', value: poSpend },
                    { name:'Profit',  value: Math.max(metrics.profit, 0) },
                  ]}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--line-soft)" vertical={false} />
                    <XAxis dataKey="name" tick={{ fontSize:11, fill:'var(--text-muted)' }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fontSize:11, fill:'var(--text-muted)' }} axisLine={false} tickLine={false}
                      tickFormatter={v => `₱${(v/1000).toFixed(0)}k`} />
                    <Tooltip formatter={v => formatMoney(v)} contentStyle={tooltipStyle} />
                    <Bar dataKey="value" radius={[8,8,0,0]}>
                      <Cell fill="var(--accent)" />
                      <Cell fill="var(--danger)" />
                      <Cell fill="var(--info)" />
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              }
            </div>
          </div>
        </div>
      )}

      {/* -- PRODUCTS TAB -- */}
      {activeTab === 'products' && (
        <div style={{ display:'flex', flexDirection:'column', gap:16 }}>
          <div className="chart-grid">
            <div className="chart-card">
              <h2 style={{ fontSize:16, fontWeight:700, color:'var(--text-primary)', margin:0 }}>Top 10 Products by Bottles Sold</h2>
              {metrics.topProducts.length === 0 ? <Empty /> :
                <ResponsiveContainer width="100%" height={300}>
                  <BarChart data={metrics.topProducts} layout="vertical" margin={{ left:8, right:16 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--line-soft)" horizontal={false} />
                    <XAxis type="number" tick={{ fontSize:11, fill:'var(--text-muted)' }} axisLine={false} tickLine={false} />
                    <YAxis type="category" dataKey="name" width={130} tick={{ fontSize:10, fill:'var(--text-muted)' }} axisLine={false} tickLine={false} />
                    <Tooltip formatter={v => [`${v} bottles`, 'Sold']} contentStyle={tooltipStyle} />
                    <Bar dataKey="qty" radius={[0,8,8,0]}>
                      {metrics.topProducts.map((_, i) => <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />)}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              }
            </div>
            <div className="chart-card">
              <h2 style={{ fontSize:16, fontWeight:700, color:'var(--text-primary)', margin:0 }}>Sales by Category</h2>
              {metrics.topCategories.length === 0 ? <Empty /> :
                <ResponsiveContainer width="100%" height={300}>
                  <PieChart>
                    <Pie data={metrics.topCategories} dataKey="qty" nameKey="name"
                      cx="50%" cy="50%" outerRadius={100} paddingAngle={3}>
                      {metrics.topCategories.map((_, i) => <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />)}
                    </Pie>
                    <Tooltip formatter={(v, n) => [`${v} bottles`, n]} contentStyle={tooltipStyle} />
                    <Legend iconType="circle" iconSize={10} wrapperStyle={{ fontSize:11, color:'var(--text-secondary)' }} />
                  </PieChart>
                </ResponsiveContainer>
              }
            </div>
          </div>
          {/* Product table */}
          <div className="chart-card">
            <h2 style={{ fontSize:16, fontWeight:700, color:'var(--text-primary)', margin:0 }}>Product Revenue Breakdown</h2>
            <div style={{ height:8 }} />
            <SimpleTable
              numericCols={[1,2,3]}
              cols={['Product','Bottles Sold','Revenue','Avg/Bottle']}
              rows={metrics.topProducts.map(p => [
                p.name,
                <Pill key="q" bg="var(--accent-dim)" color="var(--accent)">{p.qty}</Pill>,
                <span key="r" style={{ ...monoStyle, fontWeight:700, color:'var(--accent)' }}>{formatMoney(p.revenue)}</span>,
                <span key="a" style={monoStyle}>{formatMoney(p.qty > 0 ? (p.revenue/p.qty) : 0)}</span>,
              ])}
            />
          </div>
        </div>
      )}

      {/* -- CUSTOMERS TAB -- */}
      {activeTab === 'customers' && (
        <div style={{ display:'flex', flexDirection:'column', gap:16 }}>
          <div className="chart-grid">
            <div className="chart-card">
              <h2 style={{ fontSize:16, fontWeight:700, color:'var(--text-primary)', margin:0 }}>Top Customers by Spend</h2>
              {metrics.topCustomers.length === 0 ? <Empty /> :
                <ResponsiveContainer width="100%" height={280}>
                  <BarChart data={metrics.topCustomers.map(c => ({
                    name: customerMap[c.id]?.Name || 'Walk-in',
                    total: c.total
                  }))} layout="vertical" margin={{ left:8, right:16 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--line-soft)" horizontal={false} />
                    <XAxis type="number" tick={{ fontSize:11, fill:'var(--text-muted)' }} axisLine={false} tickLine={false}
                      tickFormatter={v => `₱${(v/1000).toFixed(0)}k`} />
                    <YAxis type="category" dataKey="name" width={110} tick={{ fontSize:10, fill:'var(--text-muted)' }} axisLine={false} tickLine={false} />
                    <Tooltip formatter={v => [formatMoney(v), 'Spent']} contentStyle={tooltipStyle} />
                    <Bar dataKey="total" radius={[0,8,8,0]}>
                      {metrics.topCustomers.map((_, i) => <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />)}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              }
            </div>
            <div className="chart-card">
              <h2 style={{ fontSize:16, fontWeight:700, color:'var(--text-primary)', margin:0 }}>Customer Stats</h2>
              <div style={{ display:'flex', flexDirection:'column', marginTop:12 }}>
                {[
                  ['Total Customers',    customers.length,                                                'var(--text-primary)'],
                  ['Active in Period',   metrics.topCustomers.length,                                    'var(--accent)'],
                  ['Total Transactions', metrics.salesCount,                                             'var(--warning)'],
                  ['Avg per Customer',   metrics.topCustomers.length > 0
                    ? formatMoney(metrics.revenue / metrics.topCustomers.length) : formatMoney(0),      'var(--info)'],
                  ['Repeat Customers',   metrics.topCustomers.filter(c => c.count > 1).length,           'var(--success)'],
                ].map(([l, v, c]) => (
                  <div key={l} style={{ display:'flex', justifyContent:'space-between', alignItems:'center',
                    padding:'10px 0', borderBottom:'1px solid var(--line-soft)' }}>
                    <span style={{ fontSize:13, color:'var(--text-muted)' }}>{l}</span>
                    <span style={{ ...monoStyle, fontSize:15, fontWeight:700, color:c }}>{v}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
          <div className="chart-card">
            <h2 style={{ fontSize:16, fontWeight:700, color:'var(--text-primary)', margin:0 }}>Top Customers Table</h2>
            <div style={{ height:8 }} />
            <SimpleTable
              numericCols={[1,2,3]}
              cols={['Customer','Purchases','Total Spent','Avg Order']}
              rows={metrics.topCustomers.map(c => [
                customerMap[c.id]?.Name || 'Walk-in',
                <Pill key="p" bg="var(--accent-dim)" color="var(--accent)">{c.count}</Pill>,
                <span key="t" style={{ ...monoStyle, fontWeight:700, color:'var(--accent)' }}>{formatMoney(c.total)}</span>,
                <span key="a" style={monoStyle}>{formatMoney(c.total / c.count)}</span>,
              ])}
            />
          </div>
        </div>
      )}

      {/* -- RESELLERS TAB -- */}
      {activeTab === 'resellers' && (
        <div style={{ display:'flex', flexDirection:'column', gap:16 }}>
          <div className="chart-grid">
            <div className="chart-card">
              <h2 style={{ fontSize:16, fontWeight:700, color:'var(--text-primary)', margin:0 }}>Reseller Revenue</h2>
              {metrics.topResellers.length === 0 ? <Empty text="No reseller sales in this period" /> :
                <ResponsiveContainer width="100%" height={280}>
                  <BarChart data={metrics.topResellers.map(r => ({
                    name: resellerMap[r.id]?.Name || 'Unknown',
                    total: r.total
                  }))}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--line-soft)" vertical={false} />
                    <XAxis dataKey="name" tick={{ fontSize:10, fill:'var(--text-muted)' }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fontSize:11, fill:'var(--text-muted)' }} axisLine={false} tickLine={false}
                      tickFormatter={v => `₱${(v/1000).toFixed(0)}k`} />
                    <Tooltip formatter={v => [formatMoney(v), 'Revenue']} contentStyle={tooltipStyle} />
                    <Bar dataKey="total" radius={[8,8,0,0]}>
                      {metrics.topResellers.map((_, i) => <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />)}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              }
            </div>
            <div className="chart-card">
              <h2 style={{ fontSize:16, fontWeight:700, color:'var(--text-primary)', margin:0 }}>Reseller Stats</h2>
              <div style={{ display:'flex', flexDirection:'column', marginTop:12 }}>
                {[
                  ['Total Resellers',    resellers.length,                                                'var(--text-primary)'],
                  ['Active in Period',   metrics.topResellers.length,                                    'var(--accent)'],
                  ['Reseller Revenue',   formatMoney(metrics.topResellers.reduce((s,r)=>s+r.total,0)),   'var(--warning)'],
                  ['Reseller Orders',    metrics.topResellers.reduce((s,r)=>s+r.count,0),               'var(--text-secondary)'],
                ].map(([l, v, c]) => (
                  <div key={l} style={{ display:'flex', justifyContent:'space-between', alignItems:'center',
                    padding:'10px 0', borderBottom:'1px solid var(--line-soft)' }}>
                    <span style={{ fontSize:13, color:'var(--text-muted)' }}>{l}</span>
                    <span style={{ ...monoStyle, fontSize:15, fontWeight:700, color:c }}>{v}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
          <div className="chart-card">
            <h2 style={{ fontSize:16, fontWeight:700, color:'var(--text-primary)', margin:0 }}>Reseller Performance Table</h2>
            <div style={{ height:8 }} />
            <SimpleTable
              numericCols={[1,2,3,4]}
              cols={['Reseller','Orders','Revenue','Avg Order','Discount']}
              rows={metrics.topResellers.map(r => {
                const res = resellerMap[r.id];
                return [
                  res?.Name || 'Unknown',
                  <Pill key="o" bg="var(--info-bg)" color="var(--info)">{r.count}</Pill>,
                  <span key="t" style={{ ...monoStyle, fontWeight:700, color:'var(--accent)' }}>{formatMoney(r.total)}</span>,
                  <span key="a" style={monoStyle}>{formatMoney(r.total / r.count)}</span>,
                  res?.DiscountRate ? <span key="d" style={monoStyle}>{res.DiscountRate}%</span> : 'None',
                ];
              })}
            />
          </div>
        </div>
      )}

      {/* -- STOCK MOVEMENTS TAB -- */}
      {activeTab === 'stock-movements' && (
        <div style={{ display:'flex', flexDirection:'column', gap:16 }}>
          <div className="chart-card">
            <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', gap:12, marginBottom:16, flexWrap:'wrap' }}>
              <h2 style={{ fontSize:16, fontWeight:700, color:'var(--text-primary)', margin:0 }}>Stock Movements</h2>
              <button onClick={exportStockMovementsCSV} className="btn btn-primary" style={{ borderRadius:8, fontSize:13 }}>
                <FaDownload style={{ fontSize:14 }} /> Export CSV
              </button>
            </div>
            {loadingMovements ? (
              <div style={{ display:'flex', flexDirection:'column', gap:8 }}>
                {[1,2,3,4,5].map(i => <div key={i} className="skeleton" style={{ height:40, borderRadius:8 }} />)}
              </div>
            ) : stockMovements.length === 0 ? (
              <Empty text="No stock movements recorded yet" />
            ) : (
              <SimpleTable
                numericCols={[4]}
                cols={['Date','Product','SKU','Type','Qty','Reference','Notes']}
                rows={stockMovements.map(m => {
                  const d = m.Date?.toDate ? m.Date.toDate().toLocaleDateString('en-PH') : new Date(m.Date || 0).toLocaleDateString('en-PH');
                  return [
                    d,
                    m.ProductName,
                    <span key="sku" style={monoStyle}>{m.SKU}</span>,
                    <Pill key="t" bg={m.Type === 'in' ? 'var(--success-bg)' : 'var(--danger-bg)'}
                          color={m.Type === 'in' ? 'var(--success)' : 'var(--danger)'}>{m.Type}</Pill>,
                    <span key="q" style={{ ...numStyle, ...monoStyle }}>{m.Quantity}</span>,
                    m.Reference,
                    m.Notes
                  ];
                })}
              />
            )}
          </div>
        </div>
      )}

      {/* -- DEAD STOCK TAB -- */}
      {activeTab === 'dead-stock' && (
        <div style={{ display:'flex', flexDirection:'column', gap:16 }}>
          <div className="chart-card">
            <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', gap:12, marginBottom:16, flexWrap:'wrap' }}>
              <h2 style={{ fontSize:16, fontWeight:700, color:'var(--text-primary)', margin:0 }}>
                Dead Stock <span style={{ fontFamily:'var(--font-body)', fontSize:12, fontWeight:400, color:'var(--text-muted)' }}>
                  (no sales in 90 days, stock above zero)
                </span>
              </h2>
              <button onClick={exportDeadStockCSV} className="btn btn-primary" style={{ borderRadius:8, fontSize:13 }}>
                <FaDownload style={{ fontSize:14 }} /> Export CSV
              </button>
            </div>
            {deadStock.length === 0 ? (
              <Empty text="No dead stock found" />
            ) : (
              <SimpleTable
                numericCols={[2,4]}
                cols={['Product','SKU','Current Stock','Last Sold Date','Days Since Last Sale']}
                rows={deadStock.map(p => [
                  p.Name,
                  <span key="sku" style={monoStyle}>{p.BatchNumber || p.id}</span>,
                  <Pill key="s" bg="var(--warning-bg)" color="var(--warning)">{p.Stock}</Pill>,
                  p.lastSoldDate ? p.lastSoldDate.toLocaleDateString('en-PH') : 'Never',
                  <Pill key="d" bg="var(--danger-bg)" color="var(--danger)">{p.daysSinceLastSale}</Pill>
                ])}
              />
            )}
          </div>
        </div>
      )}

      {/* -- SLOW MOVERS TAB -- */}
      {activeTab === 'slow-movers' && (
        <div style={{ display:'flex', flexDirection:'column', gap:16 }}>
          <div className="chart-card">
            <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', gap:12, marginBottom:16, flexWrap:'wrap' }}>
              <h2 style={{ fontSize:16, fontWeight:700, color:'var(--text-primary)', margin:0 }}>
                Slow Movers <span style={{ fontFamily:'var(--font-body)', fontSize:12, fontWeight:400, color:'var(--text-muted)' }}>
                  (velocity below 1 unit per week)
                </span>
              </h2>
              <button onClick={exportSlowMoversCSV} className="btn btn-primary" style={{ borderRadius:8, fontSize:13 }}>
                <FaDownload style={{ fontSize:14 }} /> Export CSV
              </button>
            </div>
            {slowMovers.length === 0 ? (
              <Empty text="No slow movers found" />
            ) : (
              <SimpleTable
                numericCols={[2,3,4]}
                cols={['Product','SKU','Current Stock','Weekly Velocity','Suggested Action']}
                rows={slowMovers.map(p => [
                  p.Name,
                  <span key="sku" style={monoStyle}>{p.BatchNumber || p.id}</span>,
                  <Pill key="s" bg="var(--info-bg)" color="var(--info)">{p.Stock}</Pill>,
                  <span key="v" style={{ ...numStyle, ...monoStyle }}>{p.weeklyVelocity}</span>,
                  <Pill key="a" bg={p.suggestedAction === 'restock' ? 'var(--success-bg)' :
                         p.suggestedAction === 'liquidate' ? 'var(--warning-bg)' : 'var(--danger-bg)'}
                        color={p.suggestedAction === 'restock' ? 'var(--success)' :
                               p.suggestedAction === 'liquidate' ? 'var(--warning)' : 'var(--danger)'}>
                    {p.suggestedAction}
                  </Pill>
                ])}
              />
            )}
          </div>
        </div>
      )}
    </div>
  );
}

// -- Shared components ------------------------------------------

function SimpleTable({ cols, rows, numericCols = [] }) {
  return (
    <div style={{ overflowX:'auto' }}>
      <table className="dashboard-table" style={{ width:'100%', borderCollapse:'collapse' }}>
        <thead>
          <tr>{cols.map((c, i) => (
            <th key={c} style={numericCols.includes(i) ? numStyle : undefined}>{c}</th>
          ))}</tr>
        </thead>
        <tbody>
          {rows.length === 0
            ? <tr><td colSpan={cols.length} style={{ padding:'24px', textAlign:'center', color:'var(--text-muted)', fontSize:13 }}>No data</td></tr>
            : rows.map((row, i) => (
              <tr key={i}>
                {row.map((cell, j) => (
                  <td key={j} style={numericCols.includes(j) ? numStyle : undefined}>{cell}</td>
                ))}
              </tr>
            ))
          }
        </tbody>
      </table>
    </div>
  );
}

function Pill({ bg, color, children }) {
  return (
    <span style={{ display:'inline-block', padding:'3px 10px', borderRadius:'var(--radius-pill)',
      fontSize:12, fontWeight:600, background:bg, color }}>{children}</span>
  );
}

function Empty({ text = 'No data for this period' }) {
  return (
    <div style={{ textAlign:'center', color:'var(--text-muted)', padding:'32px 0', fontSize:13 }}>{text}</div>
  );
}
