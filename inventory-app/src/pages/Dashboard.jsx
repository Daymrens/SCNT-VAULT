import React, { useState, useMemo, useEffect } from 'react';
import { useData } from '../contexts/DataContext';
import { Link } from 'react-router-dom';
import {
  BarChart, Bar, LineChart, Line, PieChart, Pie, Cell,
  XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer
} from 'recharts';
import {
  FaCashRegister, FaPlus, FaFileInvoice, FaChartBar,
  FaBoxes, FaArrowUp, FaArrowDown
} from 'react-icons/fa';
import { StatusBadge } from '../components/shared';
import { productImage, onImageError, monoStyle, numStyle, formatMoney } from '../ui';

const TOOLTIP_STYLE = {
  background: 'var(--bg-card)',
  border: '1px solid var(--border)',
  borderRadius: 8,
  fontSize: 12,
};
const TOOLTIP_LABEL = { color: 'var(--text-primary)' };
const TOOLTIP_ITEM = { color: 'var(--text-secondary)' };
const AXIS_TICK = { fontSize: 11, fill: 'var(--text-muted)' };

const RANGES = [
  { label:'Last 7 days',  days:7  },
  { label:'Last 30 days', days:30 },
  { label:'Last 90 days', days:90 },
  { label:'This year',    days:365},
  { label:'All time',     days:0  },
];

const QUICK_ACTIONS = [
  { label:'Open POS',     path:'/pos',             icon:FaCashRegister },
  { label:'Add Product',  path:'/inventory',       icon:FaPlus },
  { label:'New Order',    path:'/purchase-orders', icon:FaFileInvoice },
  { label:'View Reports', path:'/reports',         icon:FaChartBar },
];

const toDate = (v) => v?.toDate ? v.toDate() : new Date(v || 0);

export default function Dashboard() {
  const { products, sales, customers, resellers, suppliers, purchaseOrders, loading, loadSales, loadPurchaseOrders } = useData();
  const [rangeDays, setRangeDays] = useState(30);

  useEffect(() => { loadSales(); loadPurchaseOrders(); }, [loadSales, loadPurchaseOrders]);

  const cutoff = useMemo(() =>
    rangeDays === 0 ? new Date(0) : new Date(Date.now() - rangeDays * 86400000),
    [rangeDays]
  );

  const filteredSales = useMemo(() =>
    sales.filter(s => toDate(s.SaleDate) >= cutoff),
    [sales, cutoff]
  );

  const data = useMemo(() => {
    if (!products.length && !sales.length) return null;

    const productMap = {};
    products.forEach(p => { productMap[p.id] = p; });
    const customerMap = {};
    customers.forEach(c => { customerMap[c.id] = c; });
    const resellerMap = {};
    resellers.forEach(r => { resellerMap[r.id] = r; });

    let totalRevenue = 0, totalBottles = 0, totalCost = 0;
    const topMap = {}, resellerPerfMap = {}, byDate = {}, catMap = {}, customerSalesMap = {};
    const recentRaw = [];

    filteredSales.forEach(sale => {
      const total = sale.Total || 0;
      totalRevenue += total;

      if (sale.SaleDate) {
        const d = toDate(sale.SaleDate);
        const key = `${d.getMonth()+1}/${d.getDate()}`;
        if (!byDate[key]) byDate[key] = { day: key, revenue: 0, _ts: d.getTime() };
        byDate[key].revenue += total;
      }

      if (sale.CustomerId) {
        const cid = String(sale.CustomerId);
        customerSalesMap[cid] = (customerSalesMap[cid] || 0) + total;
      }

      const items = sale.Items || [];
      items.forEach(item => {
        const qty = item.Quantity || 0;
        const subtotal = item.Subtotal || 0;
        totalBottles += qty;
        const pid = String(item.PerfumeId ?? item.ProductId ?? '');
        const prod = productMap[pid];
        totalCost += (prod?.CostPrice || 0) * qty;
        if (pid) {
          if (!topMap[pid]) topMap[pid] = {
            id: pid,
            name: item.PerfumeName || item.ProductName || prod?.Name || pid,
            qty: 0,
            revenue: 0,
          };
          topMap[pid].qty += qty;
          topMap[pid].revenue += subtotal;
        }
        const cat = prod?.Category || 'Other';
        catMap[cat] = (catMap[cat] || 0) + qty;
      });

      if (sale.ResellerId != null) {
        const rkey = String(sale.ResellerId);
        const res = resellerMap[rkey];
        if (res) {
          if (!resellerPerfMap[rkey]) resellerPerfMap[rkey] = { name: res.Name, items: 0, total: 0 };
          resellerPerfMap[rkey].items += items.reduce((s, i) => s + (i.Quantity || 0), 0);
          resellerPerfMap[rkey].total += total;
        }
      }
      recentRaw.push(sale);
    });

    recentRaw.sort((a, b) => toDate(b.SaleDate) - toDate(a.SaleDate));

    const profit = totalRevenue - totalCost;

    // Monthly trend
    const now = new Date();
    const thisMonthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const lastMonthStart = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    let thisMonthRev = 0, lastMonthRev = 0;
    sales.forEach(sale => {
      const d = toDate(sale.SaleDate);
      const t = sale.Total || 0;
      if (d >= thisMonthStart) thisMonthRev += t;
      else if (d >= lastMonthStart && d < thisMonthStart) lastMonthRev += t;
    });
    const trend = lastMonthRev > 0
      ? ((thisMonthRev - lastMonthRev) / lastMonthRev * 100).toFixed(0)
      : null;

    // Top customers
    const topCustomers = Object.entries(customerSalesMap)
      .map(([id, total]) => ({ name: customerMap[id]?.Name || 'Unknown', total }))
      .sort((a, b) => b.total - a.total)
      .slice(0, 5);

    // PO summary
    const pendingPO = purchaseOrders.filter(po => po.Status === 'Pending' || po.Status === 'Ordered');
    const totalPOSpend = purchaseOrders.reduce((s, po) => s + (po.TotalAmount || 0), 0);

    // Inventory value
    const inventoryValue = products.reduce((sum, p) =>
      sum + ((p.SellingPrice || p.Price || 0) * (p.Stock || 0)), 0);

    // Upcoming delivery
    const nextDelivery = purchaseOrders
      .filter(po => po.DeliveryDate && po.Status !== 'Completed')
      .sort((a, b) => toDate(a.DeliveryDate) - toDate(b.DeliveryDate))[0] || null;

    return {
      products, customers, resellers, totalRevenue, totalBottles, totalCost, profit,
      salesCount: filteredSales.length,
      allSalesCount: sales.length,
      salesActivity: Object.values(byDate).sort((a,b) => a._ts - b._ts).slice(-10),
      topSelling: Object.values(topMap).sort((a,b) => b.qty - a.qty).slice(0, 5),
      resellerPerf: Object.values(resellerPerfMap).sort((a,b) => b.total - a.total),
      categoryData: Object.entries(catMap).map(([name,value]) => ({ name, value })).sort((a,b) => b.value - a.value).slice(0, 6),
      recentSales: recentRaw.slice(0, 8),
      customerMap,
      lowStock: products.filter(p => {
        const t = p.LowStockThreshold || 0;
        return t > 0 && (p.Stock ?? p.StockLevel ?? 0) <= t;
      }),
      trend, thisMonthRev, lastMonthRev,
      topCustomers,
      pendingPOCount: pendingPO.length,
      totalPOSpend,
      inventoryValue,
      nextDelivery,
    };
  }, [products, sales, customers, resellers, filteredSales, purchaseOrders]);

  // -- Loading skeleton -------------------------------------------------
  if (loading) return (
    <div className="inventory-page">
      <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit, minmax(150px, 1fr))', gap:12, marginBottom:24 }}>
        {[1,2,3,4,5].map(i => <div key={i} className="skeleton" style={{ height:88, borderRadius:12 }} />)}
      </div>
      <div className="skeleton" style={{ height:340, borderRadius:16, marginBottom:16 }} />
      <div className="dash-charts-2">
        <div className="skeleton" style={{ height:260, borderRadius:16 }} />
        <div className="skeleton" style={{ height:260, borderRadius:16 }} />
      </div>
    </div>
  );

  // -- Empty state ------------------------------------------------------
  if (!data) return (
    <div className="inventory-page">
      <div className="chart-card" style={{ padding:'64px 32px', textAlign:'center' }}>
        <div style={{ width:64, height:64, borderRadius:'50%', background:'var(--accent-dim)',
          display:'flex', alignItems:'center', justifyContent:'center', margin:'0 auto 20px' }}>
          <FaBoxes style={{ fontSize:32, color:'var(--accent)' }} />
        </div>
        <h2 style={{ fontSize:22, fontWeight:700, color:'var(--text-primary)', marginBottom:8 }}>Welcome to SCNT Vault</h2>
        <p style={{ color:'var(--text-secondary)', fontSize:14, lineHeight:1.5, maxWidth:360, margin:'0 auto 24px' }}>
          Start by adding your first product to see your business dashboard come alive.
        </p>
        <Link to="/inventory" className="btn btn-primary" style={{
          display:'inline-flex', alignItems:'center', gap:8, textDecoration:'none',
        }}>
          <FaPlus style={{ fontSize:16 }} /> Add your first product
        </Link>
      </div>
    </div>
  );

  const { totalRevenue, totalBottles, totalCost, profit, salesCount, allSalesCount,
          products: prods, customers: custs, resellers: res, salesActivity, topSelling,
          resellerPerf, categoryData, recentSales, customerMap, lowStock,
          trend, topCustomers, pendingPOCount, totalPOSpend, inventoryValue, nextDelivery } = data;

  const marginPct = totalRevenue > 0 ? ((profit / totalRevenue) * 100).toFixed(1) : '0.0';
  const maxBottles = topSelling[0]?.qty || 1;

  const trendColor = trend === null ? 'var(--text-muted)' : Number(trend) >= 0 ? 'var(--accent)' : 'var(--danger)';
  const trendText = trend === null
    ? 'No prior month data'
    : `${Number(trend) >= 0 ? '+' : ''}${trend}% vs last month`;
  const TrendIcon = trend === null ? null : Number(trend) >= 0 ? FaArrowUp : FaArrowDown;

  const productById = {};
  prods.forEach(p => { productById[p.id] = p; });

  const kpis = [
    { label:'Products',       value: prods.length,                       tone:'var(--text-primary)' },
    { label:'Bottles sold',   value: totalBottles,                       tone:'var(--accent)' },
    { label:'Revenue',        value: formatMoney(totalRevenue),          tone:'var(--accent-dark)' },
    { label:'Net profit',     value: formatMoney(profit),                tone:'var(--success)' },
    { label:'Inventory value',value: formatMoney(inventoryValue),        tone:'var(--text-secondary)' },
  ];

  return (
    <div className="inventory-page">
      {/* Header + date range */}
      <div style={{ display:'flex', justifyContent:'space-between', alignItems:'flex-end', gap:16, flexWrap:'wrap', marginBottom:24 }}>
        <div style={{ minWidth:0 }}>
          <h1 style={{ fontSize:28, fontWeight:700, letterSpacing:'-0.02em', color:'var(--text-primary)', lineHeight:1.15 }}>
            Store at a glance
          </h1>
          <p style={{ color:'var(--text-muted)', fontSize:13, marginTop:4 }}>Live sales, stock and order signals.</p>
        </div>
        <div className="header-tabs" role="group" aria-label="Date range">
          {RANGES.map(r => (
            <button key={r.days} onClick={() => setRangeDays(r.days)}
              className={`header-tab ${rangeDays === r.days ? 'header-tab-active' : ''}`}>
              {r.label}
            </button>
          ))}
        </div>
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

      {/* Quiet trend line */}
      {trend !== null && (
        <div style={{ display:'flex', alignItems:'center', flexWrap:'wrap', gap:8, marginBottom:20,
          fontSize:13, color:'var(--text-muted)' }}>
          <span>Monthly trend:</span>
          <span style={{ color:trendColor, display:'inline-flex', alignItems:'center', gap:4 }}>
            {TrendIcon && <TrendIcon style={{ fontSize:14 }} />}
            {trendText}
          </span>
          <span aria-hidden="true" style={{ color:'var(--border)' }}>|</span>
          <span>This month <span style={{ ...monoStyle, color:'var(--text-primary)' }}>{formatMoney(data.thisMonthRev)}</span></span>
        </div>
      )}

      {/* Primary chart — the dominant feature */}
      <Card title="Sales Activity" subtitle="Revenue across the selected period" style={{ marginBottom:16 }}>
        {salesActivity.length === 0 ? <Empty /> :
          <ResponsiveContainer width="100%" height={320}>
            <LineChart data={salesActivity}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--line-soft)" vertical={false} />
              <XAxis dataKey="day" tick={AXIS_TICK} axisLine={false} tickLine={false} />
              <YAxis tick={AXIS_TICK} axisLine={false} tickLine={false}
                tickFormatter={v => `₱${(v/1000).toFixed(0)}k`} />
              <Tooltip formatter={v => [formatMoney(v), 'Revenue']}
                contentStyle={TOOLTIP_STYLE} labelStyle={TOOLTIP_LABEL} itemStyle={TOOLTIP_ITEM} />
              <Line type="monotone" dataKey="revenue" stroke="var(--accent)" strokeWidth={2.5}
                dot={{ r:4, fill:'var(--accent)', strokeWidth:2, stroke:'var(--bg-card)' }} activeDot={{ r:6 }} />
            </LineChart>
          </ResponsiveContainer>
        }
      </Card>

      {/* Supporting charts */}
      <div className="dash-charts-2">
        <Card title="Profit Breakdown" subtitle="Revenue vs cost">
          {totalRevenue === 0 ? <Empty /> : <>
            <ResponsiveContainer width="100%" height={200}>
              <PieChart>
                <Pie data={[
                    { name:'Profit', value: Math.max(profit, 0) },
                    { name:'Cost',   value: totalCost }
                  ]}
                  cx="50%" cy="50%" innerRadius={48} outerRadius={72}
                  paddingAngle={4} dataKey="value" startAngle={90} endAngle={-270}>
                  <Cell fill="var(--accent)" />
                  <Cell fill="var(--text-muted)" />
                </Pie>
                <Tooltip formatter={v => formatMoney(v)}
                  contentStyle={TOOLTIP_STYLE} labelStyle={TOOLTIP_LABEL} itemStyle={TOOLTIP_ITEM} />
              </PieChart>
            </ResponsiveContainer>
            <div style={{ display:'flex', flexDirection:'column', gap:4, marginTop:8 }}>
              {[
                ['Revenue', formatMoney(totalRevenue), 'var(--text-secondary)'],
                ['Cost',    formatMoney(totalCost),    'var(--danger)'],
                ['Profit',  formatMoney(profit),       'var(--accent)'],
                ['Margin',  `${marginPct}%`,           'var(--info)'],
              ].map(([l, v, c]) => (
                <div key={l} style={{ display:'flex', justifyContent:'space-between', gap:12,
                  padding:'6px 10px', background:'var(--bg-secondary)', borderRadius:8 }}>
                  <span style={{ fontSize:12, color:'var(--text-muted)' }}>{l}</span>
                  <span style={{ ...monoStyle, fontSize:13, fontWeight:700, color:c }}>{v}</span>
                </div>
              ))}
            </div>
          </>}
        </Card>

        <Card title="Sales by Category" subtitle="Bottles per category">
          {categoryData.length === 0 ? <Empty /> :
            <ResponsiveContainer width="100%" height={200}>
              <BarChart data={categoryData}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--line-soft)" vertical={false} />
                <XAxis dataKey="name" tick={AXIS_TICK} axisLine={false} tickLine={false} />
                <YAxis tick={AXIS_TICK} axisLine={false} tickLine={false} />
                <Tooltip formatter={v => [`${v} bottles`, 'Sold']}
                  contentStyle={TOOLTIP_STYLE} labelStyle={TOOLTIP_LABEL} itemStyle={TOOLTIP_ITEM} />
                <Bar dataKey="value" radius={[8,8,0,0]} fill="var(--accent)" />
              </BarChart>
            </ResponsiveContainer>
          }
        </Card>
      </div>

      {/* Quick actions — small, quiet links rather than feature cards */}
      <div style={{ display:'flex', flexWrap:'wrap', gap:8, marginBottom:24 }}>
        {QUICK_ACTIONS.map(a => {
          const Icon = a.icon;
          return (
            <Link key={a.path} to={a.path} style={{ display:'inline-flex', alignItems:'center', gap:8,
              padding:'8px 12px', border:'1px solid var(--border)', borderRadius:8,
              background:'var(--bg-card)', color:'var(--text-secondary)', fontSize:13,
              fontWeight:600, textDecoration:'none', transition:'background var(--dur-fast) var(--ease)' }}
              onMouseEnter={e => { e.currentTarget.style.background = 'var(--bg-card-hover)'; }}
              onMouseLeave={e => { e.currentTarget.style.background = 'var(--bg-card)'; }}>
              <Icon style={{ fontSize:16, color:'var(--accent)' }} />
              {a.label}
            </Link>
          );
        })}
      </div>

      {/* Product performance — shows the actual products */}
      <Card title="Top Selling Products" subtitle="By bottles sold" style={{ marginBottom:16 }}>
        {topSelling.length === 0 ? <Empty /> : (
          <SimpleTable
            numericCols={[1,2]}
            cols={['Product','Bottles','Revenue']}
            rows={topSelling.map(t => [
              <ProductCell key="p" name={t.name} product={productById[t.id]} />,
              <span key="q" style={{ display:'inline-flex', alignItems:'center', justifyContent:'flex-end', gap:8 }}>
                <span aria-hidden="true" style={{ width:48, height:5, borderRadius:999,
                  background:'var(--line-soft)', overflow:'hidden' }}>
                  <span style={{ display:'block', height:'100%', borderRadius:999, background:'var(--accent)',
                    width:`${Math.max(4, Math.round(t.qty / maxBottles * 100))}%` }} />
                </span>
                <span style={{ ...numStyle, minWidth:24 }}>{t.qty}</span>
              </span>,
              <span key="r" style={{ ...numStyle, ...monoStyle, fontWeight:700, color:'var(--accent)' }}>
                {formatMoney(t.revenue)}
              </span>,
            ])}
          />
        )}
      </Card>

      {/* Bottom row */}
      <div className="dash-bottom">
        <Card title="Low Stock Alert" subtitle={`${lowStock.length} item${lowStock.length !== 1 ? 's' : ''} need restocking`}>
          {lowStock.length === 0
            ? <Empty text="All items well stocked" />
            : <SimpleTable
                numericCols={[1,2]}
                cols={['Product','Stock','Min']}
                rows={lowStock.slice(0,6).map(p => {
                  const stock = p.Stock ?? p.StockLevel ?? 0;
                  return [
                    <ProductCell key="p" name={p.Name} product={p} />,
                    <span key="s" style={{ ...numStyle, ...monoStyle, fontWeight:700,
                      color: Number(stock) === 0 ? 'var(--danger)' : 'var(--warning)' }}>{stock}</span>,
                    <span key="m" style={{ ...numStyle, ...monoStyle, color:'var(--text-muted)' }}>
                      {p.LowStockThreshold}
                    </span>,
                  ];
                })}
              />
          }
        </Card>

        <Card title="Reseller Performance" subtitle="Top resellers by revenue">
          {resellerPerf.length === 0
            ? <Empty text="No reseller sales yet" />
            : <SimpleTable
                numericCols={[1,2]}
                cols={['Reseller','Bottles','Total']}
                rows={resellerPerf.map(r => [
                  r.name,
                  <span key="b" style={numStyle}>{r.items}</span>,
                  <span key="t" style={{ ...numStyle, ...monoStyle, color:'var(--accent)', fontWeight:700 }}>
                    {formatMoney(r.total)}
                  </span>,
                ])}
              />
          }
        </Card>

        <Card title="Top Customers" subtitle="Highest spenders">
          {topCustomers.length === 0
            ? <Empty text="No customer sales yet" />
            : <SimpleTable
                numericCols={[1]}
                cols={['Customer','Total Spent']}
                rows={topCustomers.map(c => [
                  c.name,
                  <span key="t" style={{ ...numStyle, ...monoStyle, color:'var(--accent)', fontWeight:700 }}>
                    {formatMoney(c.total)}
                  </span>,
                ])}
              />
          }
        </Card>

        <Card title="Purchase Orders" subtitle="Orders & spend overview">
          <div style={{ display:'flex', flexDirection:'column' }}>
            {[
              ['Total Orders',    purchaseOrders.length, 'var(--accent)'],
              ['Pending/Ordered', pendingPOCount,        'var(--warning)'],
              ['Total Spend',     formatMoney(totalPOSpend), 'var(--info)'],
            ].map(([l, v, c]) => (
              <div key={l} style={{ display:'flex', justifyContent:'space-between', alignItems:'center',
                padding:'9px 0', borderBottom:'1px solid var(--line-soft)' }}>
                <span style={{ fontSize:13, color:'var(--text-muted)' }}>{l}</span>
                <span style={{ ...monoStyle, fontSize:14, fontWeight:700, color:c }}>{v}</span>
              </div>
            ))}
          </div>
        </Card>

        <Card title="Business Summary" subtitle="Key metrics at a glance">
          <div style={{ display:'flex', flexDirection:'column' }}>
            {[
              ['Customers',     custs.length,  'var(--accent)'],
              ['Resellers',     res.length,    'var(--info)'],
              ['Suppliers',     suppliers.length, 'var(--accent-dark)'],
              ['Total Sales',   allSalesCount, 'var(--warning)'],
              ['Total Bottles', totalBottles,  'var(--text-secondary)'],
              ['Avg Sale',      allSalesCount > 0 ? formatMoney(totalRevenue/allSalesCount) : formatMoney(0), 'var(--text-primary)'],
            ].map(([l, v, c]) => (
              <div key={l} style={{ display:'flex', justifyContent:'space-between', alignItems:'center',
                padding:'9px 0', borderBottom:'1px solid var(--line-soft)' }}>
                <span style={{ fontSize:13, color:'var(--text-muted)' }}>{l}</span>
                <span style={{ ...monoStyle, fontSize:14, fontWeight:700, color:c }}>{v}</span>
              </div>
            ))}
            {nextDelivery && (
              <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', padding:'9px 0' }}>
                <span style={{ fontSize:13, color:'var(--warning)' }}>Next Delivery</span>
                <span style={{ ...monoStyle, fontSize:13, fontWeight:700, color:'var(--warning)' }}>
                  {toDate(nextDelivery.DeliveryDate).toLocaleDateString('en-PH', { month:'short', day:'numeric' })}
                </span>
              </div>
            )}
          </div>
        </Card>
      </div>

      {/* Recent Sales */}
      <Card title="Recent Sales" subtitle="Latest transactions" link="/sales">
        {recentSales.length === 0 ? <Empty /> :
          <div style={{ overflowX:'auto' }}>
            <table className="dashboard-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Customer</th>
                  <th style={numStyle}>Items</th>
                  <th style={numStyle}>Total</th>
                  <th>Payment</th>
                </tr>
              </thead>
              <tbody>
                {recentSales.map((sale) => {
                  const d = toDate(sale.SaleDate);
                  const cust = sale.CustomerId != null
                    ? customerMap[String(sale.CustomerId)]?.Name
                    : null;
                  const itemCount = (sale.Items || []).reduce((s,i) => s + (i.Quantity||0), 0);
                  return (
                    <tr key={sale.id}>
                      <td style={td}>{d.toLocaleDateString('en-PH')}</td>
                      <td style={td}>
                        <div style={{ display:'flex', alignItems:'center', gap:8 }}>
                          <div style={{ width:28, height:28, borderRadius:'50%',
                            background:'var(--accent-dim)', color:'var(--accent-dark)',
                            display:'flex', alignItems:'center', justifyContent:'center',
                            fontSize:12, fontWeight:700, flexShrink:0 }}>
                            {(cust || 'W')[0].toUpperCase()}
                          </div>
                          <span style={{ fontSize:13, color:'var(--text-primary)' }}>{cust || 'Walk-in'}</span>
                        </div>
                      </td>
                      <td style={{ ...td, ...numStyle }}>{itemCount}</td>
                      <td style={{ ...td, ...numStyle, ...monoStyle, fontWeight:700, color:'var(--accent)' }}>
                        {formatMoney(sale.Total || 0)}
                      </td>
                      <td style={td}>
                        <StatusBadge status={sale.PaymentMethod || 'Cash'} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        }
      </Card>
    </div>
  );
}

// -- Sub-components ----------------------------------------------

function Card({ title, subtitle, link, children, style }) {
  return (
    <div className="chart-card" style={style}>
      <div style={{ display:'flex', justifyContent:'space-between', alignItems:'flex-start', gap:12, marginBottom:16 }}>
        <div style={{ minWidth:0 }}>
          <h2 style={{ fontSize:16, fontWeight:700, color:'var(--text-primary)', lineHeight:1.25, margin:0 }}>{title}</h2>
          {subtitle && <p style={{ fontSize:11, color:'var(--text-muted)', margin:'4px 0 0' }}>{subtitle}</p>}
        </div>
        {link && (
          <Link to={link} style={{ fontSize:12, fontWeight:600, color:'var(--accent)', textDecoration:'none',
            whiteSpace:'nowrap', borderBottom:'1px solid var(--accent-dim)' }}>
            View all
          </Link>
        )}
      </div>
      {children}
    </div>
  );
}

function SimpleTable({ cols, rows, numericCols = [] }) {
  return (
    <table className="dashboard-table">
      <thead>
        <tr>{cols.map((c, i) => (
          <th key={c} style={numericCols.includes(i) ? numStyle : undefined}>{c}</th>
        ))}</tr>
      </thead>
      <tbody>
        {rows.map((row, i) => (
          <tr key={i}>
            {row.map((cell, j) => (
              <td key={j} style={numericCols.includes(j) ? numStyle : undefined}>{cell}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function ProductCell({ name, product }) {
  const imagePath = product?.ImagePath || product?.Image;
  const sku = product?.BatchNumber || product?.SKU;
  return (
    <div style={{ display:'flex', alignItems:'center', gap:10, minWidth:0 }}>
      {imagePath ? (
        <img src={productImage(imagePath)} alt="" onError={onImageError}
          style={{ width:32, height:32, flex:'0 0 32px', objectFit:'contain',
            borderRadius:6, background:'var(--bg-secondary)' }} />
      ) : (
        <span aria-hidden="true" style={{ width:32, height:32, flex:'0 0 32px', borderRadius:6,
          background:'var(--accent-dim)', color:'var(--accent)', display:'grid', placeItems:'center',
          fontSize:14, fontWeight:700 }}>
          {(name || '?')[0].toUpperCase()}
        </span>
      )}
      <div style={{ minWidth:0 }}>
        <div style={{ fontSize:13, fontWeight:650, color:'var(--text-primary)',
          whiteSpace:'nowrap', overflow:'hidden', textOverflow:'ellipsis' }}>{name}</div>
        {sku && <div style={{ ...monoStyle, fontSize:11, color:'var(--text-muted)' }}>{sku}</div>}
      </div>
    </div>
  );
}

function Empty({ text = 'No data available' }) {
  return (
    <div style={{ textAlign:'center', color:'var(--text-muted)', padding:'28px 0', fontSize:13 }}>{text}</div>
  );
}

const td = { padding:'12px 14px', fontSize:13, color:'var(--text-primary)' };
