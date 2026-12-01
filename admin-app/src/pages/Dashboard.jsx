import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  collection, query, where, getDocs
} from 'firebase/firestore';
import { db } from '../firebase/firebase';
import {
  FaBoxes, FaShoppingCart, FaClock, FaEnvelope,
  FaExclamationTriangle, FaEye, FaArrowRight
} from 'react-icons/fa';
import {
  cardStyle, panelHeadStyle, monoStyle, numStyle, mutedStyle, btnDanger,
  formatPrice, formatDate, STATUS_LABELS, STATUS_COLORS,
} from '../ui';

/* Status colors come from the shared token palette — no bespoke hex here. */
const STATUS = Object.fromEntries(
  Object.keys(STATUS_LABELS).map((key) => [
    key,
    { label: STATUS_LABELS[key], ...STATUS_COLORS[key], bar: STATUS_COLORS[key].color },
  ])
);

const statusStyle = (s) => STATUS[s] || {
  bg: 'var(--panel-2)', color: 'var(--muted)', bar: 'var(--muted)',
};

/* Plain text actions: no badges competing with the page's primary actions. */
const linkStyle = {
  color: 'var(--brand-ink)',
  fontSize: 12.5,
  fontWeight: 600,
  textDecoration: 'none',
  display: 'inline-flex',
  alignItems: 'center',
  gap: 6,
};
const linkHover = {
  onMouseEnter: (e) => { e.currentTarget.style.textDecoration = 'underline'; },
  onMouseLeave: (e) => { e.currentTarget.style.textDecoration = 'none'; },
};

const panelTitle = {
  fontFamily: 'var(--font-display)',
  color: 'var(--text)',
  fontSize: 15,
  fontWeight: 600,
};

/* Shared head, tightened for use inside an already-padded card. */
const cardHead = { ...panelHeadStyle, padding: '0 0 12px' };

const th = {
  color: 'var(--muted)', fontSize: 11, fontWeight: 700, textTransform: 'uppercase',
  letterSpacing: '.4px', padding: '10px 12px', textAlign: 'left', whiteSpace: 'nowrap',
};

function PageHeading() {
  return (
    <div className="ops-page-head" style={{
      display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between',
      gap: 16, flexWrap: 'wrap', marginBottom: 20,
    }}>
      <div>
        <p className="ops-eyebrow">OVERVIEW</p>
        <h1>Store at a glance</h1>
        <p className="ops-subtitle">Live orders, stock levels and revenue signals.</p>
      </div>
    </div>
  );
}

/* Product thumbnail with a quiet initial fallback when the image is missing or broken. */
function ProductThumb({ product }) {
  const [broken, setBroken] = useState(false);
  const src = product.ImageUrl || product.imageUrl;
  const initial = (product.name || product.Name || '?').charAt(0).toUpperCase();
  if (src && !broken) {
    return (
      <img src={src} alt="" onError={() => setBroken(true)} style={{
        width: 32, height: 32, borderRadius: 6, objectFit: 'cover',
        border: '1px solid var(--line)', flexShrink: 0,
      }} />
    );
  }
  return (
    <span style={{
      width: 32, height: 32, borderRadius: 6, background: 'var(--panel-2)',
      border: '1px solid var(--line)', display: 'grid', placeItems: 'center',
      color: 'var(--muted)', fontSize: 14, fontWeight: 700, flexShrink: 0,
    }}>
      {initial}
    </span>
  );
}

function SkeletonBlock({ width, height, style = {} }) {
  return (
    <div style={{
      width, height, borderRadius: 6,
      background: 'linear-gradient(90deg, var(--panel-2) 25%, var(--line-soft) 50%, var(--panel-2) 75%)',
      backgroundSize: '200% 100%',
      animation: 'shimmer 1.5s infinite',
      ...style,
    }} />
  );
}

function SkeletonCard() {
  return (
    <div style={{
      ...cardStyle, padding: 18, display: 'flex', flexDirection: 'column', gap: 12,
    }}>
      <SkeletonBlock width="40%" height={12} />
      <SkeletonBlock width="60%" height={26} />
    </div>
  );
}

function SkeletonTable({ rows = 5 }) {
  return (
    <div style={{ ...cardStyle, padding: 18, overflow: 'hidden' }}>
      <SkeletonBlock width="120px" height={18} style={{ marginBottom: 16 }} />
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} style={{
          display: 'flex', gap: 16, padding: '12px 0',
          borderBottom: i < rows - 1 ? '1px solid var(--line-soft)' : 'none',
        }}>
          <SkeletonBlock width="80px" height={14} />
          <SkeletonBlock width="100px" height={14} />
          <SkeletonBlock width="120px" height={14} />
          <SkeletonBlock width="60px" height={14} />
          <SkeletonBlock width="80px" height={14} />
        </div>
      ))}
    </div>
  );
}

function SkeletonChart() {
  return (
    <div style={{ ...cardStyle, padding: 18 }}>
      <SkeletonBlock width="140px" height={18} style={{ marginBottom: 20 }} />
      <SkeletonBlock width="100%" height={240} />
    </div>
  );
}

function ErrorState({ message, onRetry }) {
  return (
    <div style={{ ...cardStyle, borderColor: 'var(--danger)', padding: 30, textAlign: 'center' }}>
      <FaExclamationTriangle style={{ fontSize: 32, color: 'var(--danger)', marginBottom: 12 }} />
      <p style={{ color: 'var(--text)', fontSize: 14, fontWeight: 600, marginBottom: 8 }}>
        {message || 'Something went wrong'}
      </p>
      {onRetry && (
        <button onClick={onRetry} style={btnDanger}>Retry</button>
      )}
    </div>
  );
}

/* Small helper: a smooth line path through the given points */
function smoothPath(pts) {
  if (pts.length === 0) return '';
  if (pts.length === 1) return `M${pts[0][0]},${pts[0][1]}`;
  let d = `M${pts[0][0].toFixed(1)},${pts[0][1].toFixed(1)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] || pts[i];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[i + 2] || p2;
    const t = 0.16;
    const c1x = p1[0] + (p2[0] - p0[0]) * t;
    const c1y = p1[1] + (p2[1] - p0[1]) * t;
    const c2x = p2[0] - (p3[0] - p1[0]) * t;
    const c2y = p2[1] - (p3[1] - p1[1]) * t;
    d += ` C${c1x.toFixed(1)},${c1y.toFixed(1)} ${c2x.toFixed(1)},${c2y.toFixed(1)} ${p2[0].toFixed(1)},${p2[1].toFixed(1)}`;
  }
  return d;
}

/* Lightweight line chart drawn as plain SVG — no chart library, no downloads */
function LineChart({ labels, values }) {
  const [hover, setHover] = useState(null);
  const W = 660, H = 260;
  const P = { t: 18, r: 18, b: 30, l: 38 };
  const iw = W - P.l - P.r;
  const ih = H - P.t - P.b;
  const n = values.length;

  if (n === 0) {
    return (
      <div style={{ height: 260, display: 'grid', placeItems: 'center', color: 'var(--muted)', fontSize: 13 }}>
        No order data yet
      </div>
    );
  }

  const max = Math.max(...values, 1);
  const x = i => P.l + (n <= 1 ? iw / 2 : iw * i / (n - 1));
  const y = v => P.t + ih - ih * (v / max);
  const pts = values.map((v, i) => [x(i), y(v)]);
  const line = smoothPath(pts);
  const area = `${line} L${pts[n - 1][0].toFixed(1)},${(P.t + ih).toFixed(1)} L${pts[0][0].toFixed(1)},${(P.t + ih).toFixed(1)} Z`;

  // y gridlines + labels
  const rows = [];
  for (let g = 0; g <= 4; g++) {
    const val = Math.round(max * g / 4);
    const yy = y(val);
    rows.push(
      <g key={g}>
        <line x1={P.l} y1={yy} x2={W - P.r} y2={yy}
          stroke={g === 0 ? 'var(--line)' : 'var(--line-soft)'} strokeWidth="1" />
        <text x={P.l - 8} y={yy + 3.5} textAnchor="end" fontSize="10" fill="var(--muted)">{val}</text>
      </g>
    );
  }

  // x labels — show at most 6, evenly spaced
  const maxLabels = 6;
  const stepL = Math.max(1, Math.ceil(n / maxLabels));
  const xLabels = labels.map((lb, i) => (
    i % stepL === 0 || i === n - 1
      ? <text key={i} x={x(i)} y={H - 10} textAnchor="middle" fontSize="10" fill="var(--muted)">{lb}</text>
      : null
  ));

  const hv = hover != null ? values[hover] : null;
  const step = n > 1 ? iw / (n - 1) : iw;

  return (
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" style={{ width: '100%', height: 260, display: 'block' }}>
      <defs>
        <linearGradient id="dashArea" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" style={{ stopColor: 'var(--brand)', stopOpacity: 0.16 }} />
          <stop offset="1" style={{ stopColor: 'var(--brand)', stopOpacity: 0 }} />
        </linearGradient>
      </defs>

      {rows}
      {xLabels}

      <path d={area} fill="url(#dashArea)" />
      <path d={line} fill="none" stroke="var(--brand)" strokeWidth="2"
        strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />

      {hover != null && (
        <line x1={x(hover)} y1={P.t} x2={x(hover)} y2={P.t + ih}
          stroke="var(--line)" strokeWidth="1" strokeDasharray="3 3" vectorEffect="non-scaling-stroke" />
      )}
      {pts.map((p, i) => (
        <circle key={i} cx={p[0]} cy={p[1]}
          r={hover === i ? 4.5 : (i === values.indexOf(max) ? 3.5 : 0)}
          fill={hover === i || i === values.indexOf(max) ? 'var(--brand)' : 'transparent'}
          stroke="var(--panel)" strokeWidth="2" vectorEffect="non-scaling-stroke" />
      ))}

      {/* hover zones */}
      {values.map((v, i) => (
        <rect key={`h${i}`} x={Math.max(0, x(i) - step / 2)} y={P.t}
          width={step} height={ih + P.b - 4} fill="transparent"
          onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}
          style={{ cursor: 'pointer' }} />
      ))}

      {hover != null && (() => {
        const px = x(hover);
        const bw = 74, bh = 34;
        const bx = Math.min(Math.max(px - bw / 2, P.l), W - P.r - bw);
        const by = Math.max(2, y(hv) - bh - 10);
        return (
          <g pointerEvents="none">
            <rect x={bx} y={by} width={bw} height={bh} rx="6" fill="var(--text)" />
            <text x={bx + bw / 2} y={by + 14} textAnchor="middle" fontSize="9.5" fill="var(--line-soft)">{labels[hover]}</text>
            <text x={bx + bw / 2} y={by + 27} textAnchor="middle" fontSize="11.5" fontWeight="700" fill="var(--panel)">
              {hv} {hv === 1 ? 'order' : 'orders'}
            </text>
          </g>
        );
      })()}
    </svg>
  );
}

/* Orders-by-status as slim bars */
function StatusBars({ data }) {
  const entries = Object.keys(data).map(k => ({ key: k, count: data[k] }));
  entries.sort((a, b) => b.count - a.count);
  const max = Math.max(...entries.map(e => e.count), 1);

  if (entries.length === 0) {
    return <div style={{ padding: 24, textAlign: 'center', color: 'var(--muted)', fontSize: 13 }}>No order data</div>;
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 13, padding: '4px 2px' }}>
      {entries.map(({ key, count }) => {
        const s = statusStyle(key);
        return (
          <div key={key} style={{ display: 'grid', gridTemplateColumns: '84px 1fr 30px', alignItems: 'center', gap: 12 }}>
            <span style={{ fontSize: 12.5, color: 'var(--muted)' }}>{s.label || key}</span>
            <span style={{ height: 8, borderRadius: 20, background: 'var(--line-soft)', overflow: 'hidden' }}>
              <span style={{
                display: 'block', height: '100%', borderRadius: 20,
                width: `${Math.round(count / max * 100)}%`, background: s.bar,
                transition: 'width var(--dur) ease',
              }} />
            </span>
            <span style={{ ...numStyle, fontSize: 12.5, fontWeight: 700 }}>{count}</span>
          </div>
        );
      })}
    </div>
  );
}

export default function Dashboard() {
  const [stats, setStats] = useState({ products: 0, orders: 0, pending: 0, messages: 0 });
  const [ordersByDay, setOrdersByDay] = useState({ labels: [], data: [] });
  const [ordersByStatus, setOrdersByStatus] = useState({});
  const [recentOrders, setRecentOrders] = useState([]);
  const [lowStock, setLowStock] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const loadDashboard = async () => {
    setLoading(true);
    setError(null);
    try {
      const [productsSnap, ordersSnap, pendingSnap, messagesSnap] = await Promise.all([
        getDocs(collection(db, 'products')),
        getDocs(collection(db, 'orders')),
        getDocs(query(collection(db, 'orders'), where('status', '==', 'pending'))),
        getDocs(query(collection(db, 'contacts'), where('status', '==', 'unread'))),
      ]);

      setStats({
        products: productsSnap.size,
        orders: ordersSnap.size,
        pending: pendingSnap.size,
        messages: messagesSnap.size,
      });

      // Keep a continuous 30-day series so quiet days remain visible in the chart.
      const now = new Date();
      const dayCounts = new Map();
      for (let offset = 29; offset >= 0; offset--) {
        const day = new Date(now);
        day.setHours(0, 0, 0, 0);
        day.setDate(day.getDate() - offset);
        dayCounts.set(day.toISOString().slice(0, 10), 0);
      }
      const statusCounts = {};
      const recent = [];

      ordersSnap.forEach(doc => {
        const d = doc.data();

        const ts = d.createdAt?.toDate?.() || d.createdAt;
        if (ts instanceof Date) {
          const date = new Date(ts);
          date.setHours(0, 0, 0, 0);
          const key = date.toISOString().slice(0, 10);
          if (dayCounts.has(key)) dayCounts.set(key, dayCounts.get(key) + 1);
        }

        const status = d.status || 'pending';
        statusCounts[status] = (statusCounts[status] || 0) + 1;

        recent.push({ id: doc.id, ...d, _createdAt: ts });
      });

      recent.sort((a, b) => {
        const ta = a._createdAt instanceof Date ? a._createdAt.getTime() : 0;
        const tb = b._createdAt instanceof Date ? b._createdAt.getTime() : 0;
        return tb - ta;
      });
      setRecentOrders(recent.slice(0, 10));

      const sortedDays = [...dayCounts.entries()];
      setOrdersByDay({
        labels: sortedDays.map(([key]) => new Date(`${key}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })),
        data: sortedDays.map(([, count]) => count),
      });

      setOrdersByStatus(statusCounts);

      const lowStockItems = [];
      productsSnap.forEach(doc => {
        const d = doc.data();
        const stock = d.StockQty ?? d.stockQty ?? 0;
        const threshold = d.LowStockThreshold ?? d.lowStockThreshold ?? 10;
        if (stock <= threshold) {
          lowStockItems.push({ id: doc.id, ...d });
        }
      });
      setLowStock(lowStockItems.slice(0, 10));

    } catch (err) {
      console.error('Dashboard load error:', err);
      setError('Failed to load dashboard data. Check Firestore permissions.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadDashboard(); }, []);

  if (loading) {
    return (
      <>
        <PageHeading />
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 14, marginBottom: 20 }}>
          {Array.from({ length: 4 }).map((_, i) => <SkeletonCard key={i} />)}
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 2fr) minmax(260px, 1fr)', gap: 14, marginBottom: 20 }}>
          <SkeletonChart />
          <SkeletonChart />
        </div>
        <SkeletonTable />
      </>
    );
  }

  if (error) {
    return (
      <>
        <PageHeading />
        <ErrorState message={error} onRetry={loadDashboard} />
      </>
    );
  }

  const statCards = [
    { label: 'Total products', value: stats.products, note: 'In your catalog', icon: <FaBoxes />, color: 'var(--brand-ink)', bg: 'var(--brand-soft)' },
    { label: 'Website orders', value: stats.orders, note: 'All time', icon: <FaShoppingCart />, color: 'var(--info)', bg: 'var(--info-soft)' },
    { label: 'Pending orders', value: stats.pending, note: 'Awaiting action', icon: <FaClock />, color: 'var(--warning)', bg: 'var(--warning-soft)' },
    { label: 'New messages', value: stats.messages, note: 'Unread contacts', icon: <FaEnvelope />, color: 'var(--muted)', bg: 'var(--panel-2)' },
  ];

  return (
    <>
      <PageHeading />

      {/* Stats Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 14, marginBottom: 20 }}>
        {statCards.map(card => (
          <div key={card.label} style={{ ...cardStyle, padding: 18, display: 'flex', alignItems: 'center', gap: 14 }}>
            <div style={{
              width: 44, height: 44, borderRadius: 'var(--r-md)', background: card.bg, flexShrink: 0,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              color: card.color, fontSize: 18,
            }}>
              {card.icon}
            </div>
            <div>
              <p style={{ ...mutedStyle, fontSize: 12, fontWeight: 500, marginBottom: 5 }}>{card.label}</p>
              <p style={{ ...numStyle, color: 'var(--text)', fontSize: 23, fontWeight: 700, letterSpacing: '-.5px', lineHeight: 1 }}>{card.value}</p>
              <p style={{ ...mutedStyle, fontSize: 11, marginTop: 6 }}>{card.note}</p>
            </div>
          </div>
        ))}
      </div>

      {/* Charts — the order trend is the dominant panel */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14, marginBottom: 20 }}>
        <div style={{ ...cardStyle, padding: 18, flex: '2 1 520px', minWidth: 320, minHeight: 320 }}>
          <div style={cardHead}>
            <h3 style={panelTitle}>Orders over time</h3>
            <span style={{ ...numStyle, fontSize: 12, color: 'var(--muted)' }}>
              Total {ordersByDay.data.reduce((a, b) => a + b, 0)}
            </span>
          </div>
          <LineChart labels={ordersByDay.labels} values={ordersByDay.data} />
        </div>

        <div style={{ ...cardStyle, padding: 18, flex: '1 1 260px', minWidth: 240 }}>
          <div style={cardHead}>
            <h3 style={panelTitle}>Orders by status</h3>
          </div>
          <StatusBars data={ordersByStatus} />
        </div>
      </div>

      {/* Recent Orders Table */}
      <div style={{ ...cardStyle, padding: 18, marginBottom: 20, overflowX: 'auto' }}>
        <div style={cardHead}>
          <h3 style={panelTitle}>Recent orders</h3>
          <Link to="/orders" style={linkStyle} {...linkHover}>
            View all <FaArrowRight style={{ fontSize: 12 }} />
          </Link>
        </div>

        {recentOrders.length === 0 ? (
          <p style={{ color: 'var(--muted)', fontSize: 13, textAlign: 'center', padding: 24 }}>No orders yet</p>
        ) : (
          <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 700 }}>
            <thead>
              <tr style={{ borderBottom: '1px solid var(--line)' }}>
                {['Order No', 'Date', 'Customer', 'Items', 'Total', 'Status', 'Actions'].map(h => (
                  <th key={h} style={th}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {recentOrders.map(order => {
                const status = order.status || 'pending';
                const sc = statusStyle(status);
                const date = formatDate(order._createdAt);
                const items = order.items?.length || order.itemCount || 0;
                const total = order.total != null
                  ? formatPrice(order.total)
                  : order.grandTotal != null
                    ? formatPrice(order.grandTotal)
                    : '—';
                const orderNo = order.orderNo || order.orderNumber || order.id?.slice(0, 8) || '—';
                const customer = order.customerName || order.customer?.name || order.email || '—';

                return (
                  <tr key={order.id} style={{ borderBottom: '1px solid var(--line-soft)' }}>
                    <td style={{ ...monoStyle, padding: '12px', fontSize: 13, color: 'var(--text)', fontWeight: 600 }}>{orderNo}</td>
                    <td style={{ padding: '12px', fontSize: 12, color: 'var(--muted)' }}>{date}</td>
                    <td style={{ padding: '12px', fontSize: 13, color: 'var(--text)' }}>{customer}</td>
                    <td style={{ ...numStyle, padding: '12px', fontSize: 13, color: 'var(--muted)' }}>{items}</td>
                    <td style={{ ...numStyle, padding: '12px', fontSize: 13, color: 'var(--text)', fontWeight: 600 }}>{total}</td>
                    <td style={{ padding: '12px' }}>
                      <span style={{
                        display: 'inline-block', padding: '3px 10px', borderRadius: 20,
                        fontSize: 11, fontWeight: 700,
                        background: sc.bg, color: sc.color,
                      }}>
                        {sc.label}
                      </span>
                    </td>
                    <td style={{ padding: '12px' }}>
                      <Link to={`/orders?id=${order.id}`} style={{ ...linkStyle, fontSize: 12 }} {...linkHover}>
                        <FaEye style={{ fontSize: 12 }} /> View
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {/* Low Stock Alerts */}
      {lowStock.length > 0 && (
        <div style={{ ...cardStyle, padding: 18, marginBottom: 20 }}>
          <div style={cardHead}>
            <h3 style={{ ...panelTitle, color: 'var(--warning)', display: 'flex', alignItems: 'center', gap: 8 }}>
              <FaExclamationTriangle style={{ fontSize: 16 }} /> Low stock alerts
            </h3>
            <Link to="/products" style={linkStyle} {...linkHover}>
              Manage products <FaArrowRight style={{ fontSize: 12 }} />
            </Link>
          </div>

          <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 500 }}>
            <thead>
              <tr style={{ borderBottom: '1px solid var(--line)' }}>
                {['Product', 'SKU', 'Stock', 'Category'].map(h => (
                  <th key={h} style={th}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {lowStock.map(p => {
                const stock = p.StockQty ?? p.stockQty ?? 0;
                return (
                  <tr key={p.id} style={{ borderBottom: '1px solid var(--line-soft)' }}>
                    <td style={{ padding: '12px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <ProductThumb product={p} />
                        <span style={{ fontSize: 13, color: 'var(--text)', fontWeight: 600 }}>
                          {p.name || p.Name || '—'}
                        </span>
                      </div>
                    </td>
                    <td style={{ ...monoStyle, padding: '12px', fontSize: 12, color: 'var(--muted)' }}>
                      {p.sku || p.SKU || '—'}
                    </td>
                    <td style={{
                      ...numStyle, padding: '12px', fontSize: 13, fontWeight: 700,
                      color: stock === 0 ? 'var(--danger)' : 'var(--warning)',
                    }}>
                      {stock}
                    </td>
                    <td style={{ padding: '12px', fontSize: 12, color: 'var(--muted)' }}>
                      {p.category || p.Category || '—'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
