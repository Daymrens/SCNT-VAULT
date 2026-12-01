import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { collection, getDocs } from 'firebase/firestore';
import { db } from '../firebase/firebase';
import {
  FaSearch, FaTimes, FaChevronLeft, FaChevronRight,
  FaExclamationTriangle, FaUsers, FaEye,
} from 'react-icons/fa';
import {
  ITEMS_PER_PAGE, inputStyle, btnPrimary, btnGhost, btnGhostActive, disabled,
  modalOverlay, modalBox, cardStyle, panelHeadStyle, labelStyle, monoStyle, numStyle,
  formatDate, formatPrice, STATUS_LABELS, STATUS_COLORS,
} from '../ui';

const surfaceStyle = {
  background: 'var(--panel-2)',
  border: '1px solid var(--line)',
  borderRadius: 'var(--r-md)',
  padding: 16,
};

const cellStyle = { padding: '12px', fontSize: 12, color: 'var(--muted)' };
const headCellStyle = {
  padding: '12px',
  borderBottom: '1px solid var(--line)',
  color: 'var(--muted)',
  fontSize: 10,
  fontWeight: 700,
  letterSpacing: 0.5,
  textAlign: 'left',
  textTransform: 'uppercase',
  whiteSpace: 'nowrap',
};

const skeletonBar = {
  borderRadius: 'var(--r-xs)',
  background: 'linear-gradient(90deg, var(--line-soft) 25%, var(--panel-2) 50%, var(--line-soft) 75%)',
  backgroundSize: '200% 100%',
  animation: 'shimmer 1.5s infinite',
};

function PageHeading() {
  return (
    <header className="ops-page-head">
      <div>
        <p className="ops-eyebrow">CUSTOMERS</p>
        <h1>Customer records</h1>
        <p className="ops-subtitle">Profiles, order history and lifetime spend.</p>
      </div>
    </header>
  );
}

function InfoRow({ label, value, numeric, strong }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 16 }}>
      <span style={{ color: 'var(--muted)', fontSize: 12, flexShrink: 0 }}>{label}</span>
      <span style={{
        color: strong ? 'var(--brand-ink)' : 'var(--text)',
        fontSize: strong ? 14 : 12,
        fontWeight: strong ? 700 : 500,
        textAlign: 'right',
        ...(numeric ? numStyle : {}),
      }}>{value}</span>
    </div>
  );
}

function StatusBadge({ status }) {
  const s = status || 'pending';
  const c = STATUS_COLORS[s] || STATUS_COLORS.pending;
  return (
    <span style={{
      display: 'inline-flex', alignItems: 'center', gap: 6,
      padding: '4px 10px', borderRadius: 'var(--r-pill)',
      fontSize: 11, fontWeight: 700, whiteSpace: 'nowrap',
      background: c.bg, color: c.color,
    }}>
      <span style={{
        width: 7, height: 7, borderRadius: '50%',
        background: c.color, flexShrink: 0,
      }} />
      {STATUS_LABELS[s] || s}
    </span>
  );
}

function getOrderTotal(o) {
  if (o.total || o.Total) return Number(o.total || o.Total);
  const items = o.items || o.Items || [];
  return items.reduce((s, it) => s + (Number(it.price || it.Price || 0) * Number(it.quantity || it.Quantity || 0)), 0);
}

function getCustomerName(o) {
  return o.customerName || o.CustomerName || o.customer?.name || '';
}

function getCustomerEmail(o) {
  return o.customerEmail || o.CustomerEmail || o.customer?.email || '';
}

function getCustomerPhone(o) {
  return o.customerPhone || o.CustomerPhone || o.customer?.phone || '';
}

function groupCustomers(orders) {
  const map = {};
  orders.forEach(o => {
    const name = getCustomerName(o);
    const email = getCustomerEmail(o);
    const key = (email || name || '').toLowerCase();
    if (!key) return;
    if (!map[key]) {
      map[key] = {
        key,
        name: name || '\u2014',
        email: email || '\u2014',
        phone: getCustomerPhone(o),
        orders: [],
        totalSpent: 0,
        lastOrder: null,
      };
    }
    const total = getOrderTotal(o);
    map[key].orders.push(o);
    map[key].totalSpent += total;
    const orderDate = o.createdAt?.toDate ? o.createdAt.toDate() : new Date(o.createdAt || o.date || o.Date || 0);
    if (!isNaN(orderDate) && (!map[key].lastOrder || orderDate > map[key].lastOrder)) {
      map[key].lastOrder = orderDate;
    }
    if (getCustomerPhone(o) && !map[key].phone) {
      map[key].phone = getCustomerPhone(o);
    }
  });
  return Object.values(map).sort((a, b) => b.totalSpent - a.totalSpent);
}

function CustomerDetail({ customer, onClose }) {
  const orders = customer.orders.sort((a, b) => {
    const da = a.createdAt?.toDate ? a.createdAt.toDate() : new Date(a.createdAt || a.date || a.Date || 0);
    const db = b.createdAt?.toDate ? b.createdAt.toDate() : new Date(b.createdAt || b.date || b.Date || 0);
    return db - da;
  });

  const historyColumns = [
    { label: 'Order No' },
    { label: 'Date' },
    { label: 'Total', numeric: true },
    { label: 'Status' },
  ];

  return (
    <div className="admin-modal-scrim" style={modalOverlay} onClick={onClose}>
      <div className="admin-modal-panel" style={{ ...modalBox, maxWidth: 780 }} onClick={e => e.stopPropagation()}>
        <div style={panelHeadStyle}>
          <div style={{ minWidth: 0 }}>
            <h2 style={{ color: 'var(--text)', fontSize: 16, fontWeight: 600 }}>{customer.name}</h2>
            <p style={{ color: 'var(--muted)', fontSize: 12, marginTop: 3 }}>{customer.email}</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close details" style={{
            background: 'none', border: 'none', color: 'var(--muted)',
            cursor: 'pointer', fontSize: 18, display: 'inline-flex', padding: 2,
          }}>
            <FaTimes />
          </button>
        </div>

        <div style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 18 }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
            <section style={surfaceStyle}>
              <h3 style={{ ...labelStyle, marginBottom: 12 }}>Contact details</h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
                <InfoRow label="Phone" value={customer.phone || '\u2014'} />
              </div>
            </section>

            <section style={surfaceStyle}>
              <h3 style={{ ...labelStyle, marginBottom: 12 }}>Purchase Summary</h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
                <InfoRow label="Total Orders" value={customer.orders.length} numeric />
                <InfoRow label="Total Spent" value={formatPrice(customer.totalSpent)} numeric strong />
                <InfoRow label="Last Order" value={formatDate(customer.lastOrder)} numeric />
              </div>
            </section>
          </div>

          {/* Order History */}
          <section>
            <h3 style={{ ...labelStyle, marginBottom: 12 }}>Order History</h3>
            <div style={{
              background: 'var(--panel-2)', border: '1px solid var(--line)',
              borderRadius: 'var(--r-md)', overflow: 'hidden',
            }}>
              <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead>
                  <tr>
                    {historyColumns.map(col => (
                      <th key={col.label} style={{
                        ...headCellStyle,
                        ...(col.numeric ? numStyle : {}),
                        textAlign: col.numeric ? 'right' : 'left',
                        padding: '10px 14px',
                      }}>{col.label}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {orders.map((o, idx) => {
                    const status = o.status || 'pending';
                    return (
                      <tr key={o.id || idx} style={{
                        borderBottom: idx < orders.length - 1 ? '1px solid var(--line-soft)' : 'none',
                      }}>
                        <td style={{ ...cellStyle, ...monoStyle, color: 'var(--text)', fontWeight: 600, padding: '10px 14px' }}>
                          {o.orderNumber || o.OrderNumber || o.id?.slice(0, 8) || '\u2014'}
                        </td>
                        <td style={{ ...cellStyle, padding: '10px 14px' }}>
                          {formatDate(o.createdAt || o.date || o.Date)}
                        </td>
                        <td style={{ ...cellStyle, ...numStyle, color: 'var(--text)', fontWeight: 700, padding: '10px 14px' }}>
                          {formatPrice(getOrderTotal(o))}
                        </td>
                        <td style={{ ...cellStyle, padding: '10px 14px' }}>
                          <StatusBadge status={status} />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button type="button" onClick={onClose} style={btnGhost}>Close</button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function Customers() {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [selectedCustomer, setSelectedCustomer] = useState(null);

  const fetchOrders = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const snap = await getDocs(collection(db, 'orders'));
      const items = [];
      snap.forEach(d => items.push({ id: d.id, ...d.data() }));
      setOrders(items);
    } catch (err) {
      console.error('Orders load error (for customers):', err);
      setError('Failed to load customer data. Check Firestore permissions.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchOrders(); }, [fetchOrders]);

  const customers = useMemo(() => groupCustomers(orders), [orders]);

  const filtered = useMemo(() => {
    const q = search.toLowerCase();
    if (!q) return customers;
    return customers.filter(c =>
      c.name.toLowerCase().includes(q) ||
      c.email.toLowerCase().includes(q)
    );
  }, [customers, search]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / ITEMS_PER_PAGE));
  const safePage = Math.min(page, totalPages);
  const paged = filtered.slice((safePage - 1) * ITEMS_PER_PAGE, safePage * ITEMS_PER_PAGE);

  useEffect(() => { setPage(1); }, [search]);

  const columns = [
    { label: 'Name' },
    { label: 'Email' },
    { label: 'Phone' },
    { label: 'Orders', numeric: true },
    { label: 'Total Spent', numeric: true },
    { label: 'Last Order' },
    { label: 'Actions' },
  ];

  if (loading) {
    return (
      <>
        <PageHeading />
        <div style={cardStyle}>
          <div style={{ padding: '14px 20px', borderBottom: '1px solid var(--line-soft)' }}>
            <div style={{ ...skeletonBar, width: 160, height: 16 }} />
          </div>
          <div style={{ padding: 20 }}>
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} style={{
                display: 'flex', gap: 16, padding: '12px 0',
                borderBottom: i < 4 ? '1px solid var(--line-soft)' : 'none',
              }}>
                {['120px', '140px', '80px', '60px', '100px', '80px', '60px'].map((w, j) => (
                  <div key={j} style={{ ...skeletonBar, width: w, height: 14, flexShrink: 0 }} />
                ))}
              </div>
            ))}
          </div>
        </div>
      </>
    );
  }

  if (error) {
    return (
      <>
        <PageHeading />
        <div style={{ ...cardStyle, borderColor: 'var(--danger)', padding: 40, textAlign: 'center' }}>
          <FaExclamationTriangle style={{ fontSize: 32, color: 'var(--danger)', marginBottom: 12 }} />
          <p style={{ color: 'var(--text)', fontSize: 14, fontWeight: 600, marginBottom: 16 }}>{error}</p>
          <button type="button" onClick={fetchOrders} style={btnPrimary}>Retry</button>
        </div>
      </>
    );
  }

  const prevDisabled = safePage <= 1;
  const nextDisabled = safePage >= totalPages;

  return (
    <>
      <PageHeading />

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, marginBottom: 16, alignItems: 'center' }}>
        <div style={{ flex: 1, minWidth: 200, position: 'relative' }}>
          <FaSearch style={{
            position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)',
            color: 'var(--muted)', fontSize: 13,
          }} />
          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search by name, email..."
            style={{ ...inputStyle, paddingLeft: 36 }}
          />
        </div>
      </div>

      <p style={{ color: 'var(--muted)', fontSize: 12, marginBottom: 12 }}>
        {filtered.length} customer{filtered.length !== 1 ? 's' : ''} found
        {filtered.length > ITEMS_PER_PAGE && ` \u2014 Page ${safePage} of ${totalPages}`}
      </p>

      {filtered.length === 0 ? (
        <div style={{ ...cardStyle, padding: 48, textAlign: 'center' }}>
          <FaUsers style={{ fontSize: 40, color: 'var(--brand)', marginBottom: 12 }} />
          <p style={{ color: 'var(--muted)', fontSize: 14 }}>No customers found</p>
        </div>
      ) : (
        <div style={{ ...cardStyle, overflow: 'hidden', marginBottom: 20 }}>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 900 }}>
              <thead>
                <tr>
                  {columns.map(col => (
                    <th key={col.label} style={{
                      ...headCellStyle,
                      ...(col.numeric ? numStyle : {}),
                      textAlign: col.numeric ? 'right' : 'left',
                    }}>{col.label}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {paged.map(c => (
                  <tr key={c.key} style={{ borderBottom: '1px solid var(--line-soft)' }}>
                    <td style={{ padding: '12px', fontSize: 13, fontWeight: 600, color: 'var(--text)' }}>
                      {c.name}
                    </td>
                    <td style={cellStyle}>{c.email}</td>
                    <td style={cellStyle}>{c.phone || '\u2014'}</td>
                    <td style={{ ...cellStyle, ...numStyle, color: 'var(--text)', fontWeight: 700 }}>
                      {c.orders.length}
                    </td>
                    <td style={{
                      ...cellStyle, ...numStyle,
                      color: 'var(--brand-ink)', fontWeight: 700,
                    }}>
                      {formatPrice(c.totalSpent)}
                    </td>
                    <td style={{ ...cellStyle, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
                      {formatDate(c.lastOrder)}
                    </td>
                    <td style={cellStyle}>
                      <button
                        type="button"
                        onClick={() => setSelectedCustomer(c)}
                        style={{ ...btnGhost, padding: '5px 10px' }}
                        title="View details"
                      >
                        <FaEye /> View
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 8, marginTop: 8 }}>
          <button
            type="button"
            onClick={() => setPage(p => Math.max(1, p - 1))}
            disabled={prevDisabled}
            style={disabled(btnGhost, prevDisabled)}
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
                <span key={'e' + i} style={{
                  color: 'var(--muted)', fontSize: 13, padding: '0 4px',
                  fontVariantNumeric: 'tabular-nums',
                }}>{'\u2026'}</span>
              ) : (
                <button
                  key={n}
                  type="button"
                  onClick={() => setPage(n)}
                  style={{
                    ...btnGhost,
                    ...(n === safePage ? btnGhostActive : {}),
                    minWidth: 36, justifyContent: 'center',
                  }}
                  aria-current={n === safePage ? 'page' : undefined}
                >
                  {n}
                </button>
              )
            ))
          }
          <button
            type="button"
            onClick={() => setPage(p => Math.min(totalPages, p + 1))}
            disabled={nextDisabled}
            style={disabled(btnGhost, nextDisabled)}
            aria-label="Next page"
          >
            <FaChevronRight />
          </button>
        </div>
      )}

      {/* Modal */}
      {selectedCustomer && (
        <CustomerDetail
          customer={selectedCustomer}
          onClose={() => setSelectedCustomer(null)}
        />
      )}
    </>
  );
}
