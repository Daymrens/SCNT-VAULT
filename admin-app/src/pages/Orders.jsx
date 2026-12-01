import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { collection, getDocs, updateDoc, doc, deleteDoc, writeBatch } from 'firebase/firestore';
import { db } from '../firebase/firebase';
import { useAuth } from '../contexts/AuthContext';
import {
  FaSearch, FaTimes, FaChevronLeft, FaChevronRight,
  FaExclamationTriangle, FaShoppingCart, FaEye, FaSync, FaTrash
} from 'react-icons/fa';
import {
  ITEMS_PER_PAGE, inputStyle, btnPrimary, btnDanger, btnGhost, btnGhostActive,
  disabled, modalOverlay, modalBox, cardStyle, panelHeadStyle, monoStyle, numStyle,
  mutedStyle, formatDate, formatDateTime, formatPrice, STATUSES, STATUS_LABELS, STATUS_COLORS,
} from '../ui';

const TIMELINE_STEPS = ['pending', 'confirmed', 'processing', 'shipped', 'delivered'];

function getStatus(s) {
  return s || 'pending';
}

/* Small product thumbnail for order lines; falls back to a legible initial. */
function ProductThumb({ product }) {
  const [broken, setBroken] = useState(false);
  const url = product?.ImageUrl || product?.imageUrl;
  const initial = (product?.Name || product?.name || '?').trim().charAt(0).toUpperCase() || '?';
  return url && !broken ? (
    <img src={url} alt="" onError={() => setBroken(true)} style={{
      width: 32, height: 32, borderRadius: 4, objectFit: 'cover',
      border: '1px solid var(--line)', flexShrink: 0,
    }} />
  ) : (
    <div style={{
      width: 32, height: 32, borderRadius: 4, background: 'var(--brand-soft)',
      border: '1px solid var(--line)', display: 'flex', alignItems: 'center',
      justifyContent: 'center', color: 'var(--brand-ink)', fontSize: 13,
      fontWeight: 700, flexShrink: 0,
    }}>{initial}</div>
  );
}

function StatusBadge({ status }) {
  const c = STATUS_COLORS[status] || STATUS_COLORS.pending;
  return (
    <span style={{
      display: 'inline-block', padding: '4px 10px', borderRadius: 20,
      fontSize: 11, fontWeight: 700, whiteSpace: 'nowrap',
      background: c.bg, color: c.color,
    }}>
      {STATUS_LABELS[status] || status}
    </span>
  );
}

function StatusTimeline({ currentStatus }) {
  if (currentStatus === 'cancelled') {
    return (
      <div style={{ textAlign: 'center', padding: '8px 0' }}>
        <span style={{ color: 'var(--danger-ink)', fontSize: 13, fontWeight: 700 }}>
          Order Cancelled
        </span>
      </div>
    );
  }
  const currentIdx = TIMELINE_STEPS.indexOf(currentStatus);
  return (
    <div style={{ display: 'flex', alignItems: 'flex-start', gap: 6, padding: '8px 0 2px' }}>
      {TIMELINE_STEPS.map((step, i) => {
        const isCompleted = i <= currentIdx;
        const isCurrent = i === currentIdx;
        return (
          <React.Fragment key={step}>
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', flex: 1, gap: 6 }}>
              <div style={{
                width: 32, height: 32, borderRadius: '50%',
                background: isCompleted ? 'var(--brand-soft)' : 'var(--panel-2)',
                border: '2px solid ' + (isCompleted ? 'var(--brand)' : 'var(--line)'),
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontSize: 12, fontWeight: 700,
                color: isCompleted ? 'var(--brand-ink)' : 'var(--muted)',
                transition: 'all 0.3s',
              }}>
                {i + 1}
              </div>
              <span style={{
                fontSize: 10, color: isCompleted ? 'var(--text)' : 'var(--muted)',
                fontWeight: isCurrent ? 700 : 500, textAlign: 'center',
              }}>
                {STATUS_LABELS[step]}
              </span>
            </div>
            {i < TIMELINE_STEPS.length - 1 && (
              /* Circle-height flex box keeps the connector centered without a pixel offset. */
              <div style={{ display: 'flex', alignItems: 'center', flex: 0.6, height: 32 }}>
                <div style={{
                  width: '100%', height: 2,
                  background: i < currentIdx ? 'var(--brand)' : 'var(--line)',
                  transition: 'background 0.3s',
                }} />
              </div>
            )}
          </React.Fragment>
        );
      })}
    </div>
  );
}

function OrderDetail({ order, onClose, onUpdateStatus, onDelete, canDelete, deleting, updating, products }) {
  const [newStatus, setNewStatus] = useState(order.status || 'pending');
  const [confirming, setConfirming] = useState(false);

  const handleUpdate = () => {
    if (!confirming) {
      setConfirming(true);
      return;
    }
    onUpdateStatus(order.id, newStatus);
    setConfirming(false);
  };

  const items = order.items || order.Items || [];
  const total = order.total || order.Total || items.reduce((s, it) => s + (Number(it.price || it.Price || 0) * Number(it.quantity || it.Quantity || 0)), 0);

  const customerName = order.customerName || order.CustomerName || order.customer?.name || '—';
  const customerEmail = order.customerEmail || order.CustomerEmail || order.customer?.email || '—';
  const customerPhone = order.customerPhone || order.CustomerPhone || order.customer?.phone || '—';
  const customerAddress = order.customerAddress || order.CustomerAddress || order.customer?.address || '—';

  const findProduct = (it) => {
    const id = it.productId || it.ProductId || it.product?.id;
    const sku = it.sku || it.SKU || it.productSku || it.ProductSku;
    const name = it.name || it.Name || it.productName || it.ProductName;
    return products.find(p =>
      (id && p.id === id) || (sku && (p.SKU || p.sku) === sku) || (name && (p.Name || p.name) === name)
    );
  };

  const unchanged = newStatus === getStatus(order.status);
  const busy = updating || unchanged;
  const surface = { background: 'var(--panel-2)', border: '1px solid var(--line)', borderRadius: 4, padding: 12 };
  const sectionTitle = {
    color: 'var(--muted)', fontSize: 11, fontWeight: 700, textTransform: 'uppercase',
    letterSpacing: 0.5, marginBottom: 10,
  };

  return (
    <div className="admin-modal-scrim" style={modalOverlay} onClick={onClose}>
      <div className="admin-modal-panel" style={{ ...modalBox, maxWidth: 780 }} onClick={e => e.stopPropagation()}>
        <div style={{ ...panelHeadStyle, gap: 12 }}>
          <div style={{ minWidth: 0 }}>
            <h2 style={{
              ...monoStyle, fontSize: 14, fontWeight: 700, color: 'var(--text)',
              overflowWrap: 'anywhere', maxWidth: 440,
            }}>
              Order {order.orderNumber || order.OrderNumber || order.id}
            </h2>
            <p style={{ ...mutedStyle, fontSize: 12, marginTop: 2 }}>
              Placed {formatDateTime(order.createdAt || order.date || order.Date)}
            </p>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <StatusBadge status={order.status} />
            <button onClick={onClose} style={{ background: 'none', border: 'none', color: 'var(--muted)', cursor: 'pointer', fontSize: 18 }} aria-label="Close">
              <FaTimes />
            </button>
          </div>
        </div>

        <div style={{ padding: 12 }}>
          <div style={{ ...surface, marginBottom: 12 }}>
            <h3 style={{ ...sectionTitle }}>Order Progress</h3>
            <StatusTimeline currentStatus={order.status} />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 12 }}>
            <div style={surface}>
              <h3 style={sectionTitle}>Order Details</h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ ...mutedStyle, fontSize: 12 }}>Date</span>
                  <span style={{ color: 'var(--text)', fontSize: 12 }}>{formatDate(order.createdAt || order.date || order.Date)}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ ...mutedStyle, fontSize: 12 }}>Items</span>
                  <span style={{ ...numStyle, color: 'var(--text)', fontSize: 12, fontWeight: 600 }}>{items.length}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', paddingTop: 8, borderTop: '1px solid var(--line-soft)' }}>
                  <span style={{ ...mutedStyle, fontSize: 12, fontWeight: 700 }}>Total</span>
                  <span style={{ ...numStyle, color: 'var(--brand-ink)', fontSize: 16, fontWeight: 800 }}>{formatPrice(total)}</span>
                </div>
              </div>
            </div>

            <div style={surface}>
              <h3 style={sectionTitle}>Customer</h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ ...mutedStyle, fontSize: 12 }}>Name</span>
                  <span style={{ color: 'var(--text)', fontSize: 12, fontWeight: 600 }}>{customerName}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ ...mutedStyle, fontSize: 12 }}>Email</span>
                  <span style={{ color: 'var(--text)', fontSize: 12 }}>{customerEmail}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ ...mutedStyle, fontSize: 12 }}>Phone</span>
                  <span style={{ color: 'var(--text)', fontSize: 12 }}>{customerPhone}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                  <span style={{ ...mutedStyle, fontSize: 12 }}>Address</span>
                  <span style={{ color: 'var(--text)', fontSize: 12, textAlign: 'right', maxWidth: '60%' }}>{customerAddress}</span>
                </div>
              </div>
            </div>
          </div>

          {items.length > 0 && (
            <div style={{ marginBottom: 12 }}>
              <h3 style={sectionTitle}>Items</h3>
              <div style={{ ...surface, padding: 0, overflow: 'hidden' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                  <thead>
                    <tr style={{ borderBottom: '1px solid var(--line)' }}>
                      {['Product', 'Qty', 'Price', 'Subtotal'].map((h, i) => (
                        <th key={h} style={{
                          ...(i > 0 ? numStyle : {}),
                          color: 'var(--muted)', fontSize: 11, fontWeight: 700, textTransform: 'uppercase',
                          padding: '10px 12px', textAlign: i > 0 ? 'right' : 'left', letterSpacing: 0.5,
                        }}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((it, idx) => {
                      const qty = Number(it.quantity || it.Quantity || 0);
                      const price = Number(it.price || it.Price || 0);
                      return (
                        <tr key={idx} style={{ borderBottom: idx < items.length - 1 ? '1px solid var(--line-soft)' : 'none' }}>
                          <td style={{ padding: '10px 12px', fontSize: 13, color: 'var(--text)', fontWeight: 600 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                              <ProductThumb product={findProduct(it)} />
                              {it.name || it.Name || it.productName || it.ProductName || 'Item'}
                            </div>
                          </td>
                          <td style={{ ...numStyle, padding: '10px 12px', fontSize: 12, color: 'var(--muted)' }}>{qty}</td>
                          <td style={{ ...numStyle, padding: '10px 12px', fontSize: 12, color: 'var(--muted)' }}>{formatPrice(price)}</td>
                          <td style={{ ...numStyle, padding: '10px 12px', fontSize: 13, color: 'var(--text)', fontWeight: 600 }}>{formatPrice(qty * price)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <div style={surface}>
            <h3 style={sectionTitle}>Update Status</h3>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
              {STATUSES.map(s => {
                const c = STATUS_COLORS[s];
                const isActive = newStatus === s;
                return (
                  <button key={s} onClick={() => { setNewStatus(s); setConfirming(false); }} style={{
                    padding: '6px 14px', borderRadius: 20, fontSize: 12, fontWeight: 600,
                    cursor: 'pointer', border: isActive ? '2px solid ' + c.color : '1px solid var(--line)',
                    background: isActive ? c.bg : 'transparent',
                    color: isActive ? c.color : 'var(--muted)',
                    transition: 'background-color var(--dur-fast) ease, color var(--dur-fast) ease, border-color var(--dur-fast) ease',
                  }}>
                    {STATUS_LABELS[s]}
                  </button>
                );
              })}
            </div>
            <div style={{ display: 'flex', gap: 12, justifyContent: 'space-between', alignItems: 'center' }}>
              {canDelete ? (
                <button onClick={() => onDelete(order)} disabled={deleting} style={disabled(btnDanger, deleting)}>
                  <FaTrash /> {deleting ? 'Deleting…' : 'Delete order'}
                </button>
              ) : <span />}
              <div style={{ display: 'flex', gap: 12 }}>
                <button onClick={onClose} style={btnGhost}>Cancel</button>
                <button
                  onClick={handleUpdate}
                  disabled={busy}
                  style={disabled(confirming ? btnGhostActive : btnGhost, busy)}
                >
                  <FaSync />
                  {updating ? 'Updating…' : (confirming ? 'Confirm Update' : 'Update Status')}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function PageHeader({ canDelete, cancelledCount, onRefresh, onDeleteCancelled, deleting }) {
  return (
    <header className="ops-page-head">
      <div>
        <p className="ops-eyebrow">SALES</p>
        <h1>Order pipeline</h1>
        <p className="ops-subtitle">Track every order from pending through delivery.</p>
      </div>
      <div className="ops-actions">
        <button onClick={onRefresh} style={btnPrimary}><FaSync /> Refresh</button>
        {canDelete && cancelledCount > 0 && (
          <button
            onClick={onDeleteCancelled}
            disabled={deleting}
            style={disabled({ ...btnGhost, color: 'var(--danger-ink)', borderColor: 'var(--danger)' }, deleting)}
          >
            <FaTrash /> Delete cancelled ({cancelledCount})
          </button>
        )}
      </div>
    </header>
  );
}

export default function Orders() {
  const { userRole } = useAuth();
  const canDelete = userRole === 'owner';
  const [orders, setOrders] = useState([]);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [viewMode, setViewMode] = useState('table');
  const [page, setPage] = useState(1);
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [updating, setUpdating] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null); // { ids, label }

  const fetchOrders = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const snap = await getDocs(collection(db, 'orders'));
      const items = [];
      snap.forEach(d => items.push({ id: d.id, ...d.data() }));
      items.sort((a, b) => {
        const da = a.createdAt?.toDate ? a.createdAt.toDate() : new Date(a.createdAt || a.date || a.Date || 0);
        const db = b.createdAt?.toDate ? b.createdAt.toDate() : new Date(b.createdAt || b.date || b.Date || 0);
        return db - da;
      });
      setOrders(items);
    } catch (err) {
      console.error('Orders load error:', err);
      setError('Failed to load orders. Check Firestore permissions.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchOrders(); }, [fetchOrders]);

  /* Product lookup for line-item thumbnails; failure is non-fatal. */
  useEffect(() => {
    const loadProducts = async () => {
      try {
        const snap = await getDocs(collection(db, 'products'));
        const items = [];
        snap.forEach(d => items.push({ id: d.id, ...d.data() }));
        setProducts(items);
      } catch (err) {
        console.error('Products lookup for orders error:', err);
      }
    };
    loadProducts();
  }, []);

  const filtered = useMemo(() => {
    let result = orders;
    const q = search.toLowerCase();
    if (q) {
      result = result.filter(o =>
        (o.orderNumber || o.OrderNumber || '').toLowerCase().includes(q) ||
        (o.customerName || o.CustomerName || o.customer?.name || '').toLowerCase().includes(q)
      );
    }
    if (statusFilter !== 'All') {
      result = result.filter(o => (o.status || 'pending') === statusFilter);
    }
    return result;
  }, [orders, search, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / ITEMS_PER_PAGE));
  const safePage = Math.min(page, totalPages);
  const paged = filtered.slice((safePage - 1) * ITEMS_PER_PAGE, safePage * ITEMS_PER_PAGE);

  useEffect(() => { setPage(1); }, [search, statusFilter]);

  const handleUpdateStatus = async (orderId, newStatus) => {
    setUpdating(true);
    try {
      await updateDoc(doc(db, 'orders', orderId), { status: newStatus });
      setOrders(prev => prev.map(o => o.id === orderId ? { ...o, status: newStatus } : o));
      setSelectedOrder(prev => prev && prev.id === orderId ? { ...prev, status: newStatus } : prev);
    } catch (err) {
      console.error('Update order status error:', err);
      alert('Failed to update order status.');
    } finally {
      setUpdating(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget || !canDelete) return;
    setDeleting(true);
    try {
      const ids = deleteTarget.ids;
      if (ids.length === 1) {
        await deleteDoc(doc(db, 'orders', ids[0]));
      } else {
        const batch = writeBatch(db);
        ids.forEach(id => batch.delete(doc(db, 'orders', id)));
        await batch.commit();
      }
      setOrders(prev => prev.filter(o => !ids.includes(o.id)));
      setSelectedOrder(prev => prev && ids.includes(prev.id) ? null : prev);
      setDeleteTarget(null);
    } catch (err) {
      console.error('Delete order error:', err);
      alert('Failed to delete order(s). Check permissions.');
    } finally {
      setDeleting(false);
    }
  };

  const cancelledCount = orders.filter(o => (o.status || 'pending') === 'cancelled').length;

  const getOrderNumber = (o) => o.orderNumber || o.OrderNumber || o.id?.slice(0, 8) || '—';
  const getCustomerName = (o) => o.customerName || o.CustomerName || o.customer?.name || '—';
  const getOrderTotal = (o) => {
    if (o.total || o.Total) return Number(o.total || o.Total);
    const items = o.items || o.Items || [];
    return items.reduce((s, it) => s + (Number(it.price || it.Price || 0) * Number(it.quantity || it.Quantity || 0)), 0);
  };
  const getItemsCount = (o) => (o.items || o.Items || []).length;

  const toolbarProps = { canDelete, cancelledCount, onRefresh: fetchOrders, deleting };

  if (loading) {
    return (
      <section className="ops-page">
        <PageHeader {...toolbarProps} onDeleteCancelled={() => {}} />
        <div style={{ ...cardStyle, padding: 20, overflow: 'hidden' }}>
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} style={{
              display: 'flex', gap: 16, padding: '12px 0',
              borderBottom: i < 4 ? '1px solid var(--line-soft)' : 'none',
            }}>
              {['80px', '100px', '120px', '60px', '80px', '80px', '60px'].map((w, j) => (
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
        <PageHeader {...toolbarProps} onDeleteCancelled={() => {}} />
        <div style={{ ...cardStyle, padding: 32, textAlign: 'center', borderColor: 'var(--danger)' }}>
          <FaExclamationTriangle style={{ fontSize: 32, color: 'var(--danger-ink)', marginBottom: 12 }} />
          <p style={{ color: 'var(--text)', fontSize: 14, fontWeight: 600, marginBottom: 8 }}>{error}</p>
          <button onClick={fetchOrders} style={btnPrimary}>Retry</button>
        </div>
      </section>
    );
  }

  return (
    <section className="ops-page">
      <style>{`
        .order-row:hover { background: var(--brand-soft) !important; }
        .order-btn:hover { background: var(--brand-soft) !important; color: var(--brand-ink) !important; }
        .order-input:focus { border-color: var(--brand) !important; outline: none; }
      `}</style>

      <PageHeader
        {...toolbarProps}
        onDeleteCancelled={() => setDeleteTarget({
          ids: orders.filter(o => (o.status || 'pending') === 'cancelled').map(o => o.id),
          label: `Delete ${cancelledCount} cancelled order${cancelledCount !== 1 ? 's' : ''}?`,
        })}
      />

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center' }}>
        <div style={{ flex: 1, minWidth: 200, position: 'relative' }}>
          <FaSearch style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--muted)', fontSize: 13 }} />
          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search by order number, customer..."
            className="order-input"
            style={{ ...inputStyle, paddingLeft: 36 }}
          />
        </div>
        <div className="ops-tabs" role="group" aria-label="Order layout">
          {['table', 'board'].map(mode => (
            <button key={mode} type="button" className={viewMode === mode ? 'is-active' : ''} onClick={() => setViewMode(mode)}>
              {mode === 'table' ? 'Table' : 'Board'}
            </button>
          ))}
        </div>
      </div>

      {/* Status Tabs — compact segmented control with tabular counts. */}
      <div className="ops-tabs" role="group" aria-label="Filter orders by status" style={{ alignSelf: 'flex-start' }}>
        {['All', ...STATUSES].map(s => {
          const isActive = statusFilter === s;
          const label = s === 'All' ? 'All' : STATUS_LABELS[s];
          const count = s === 'All' ? orders.length : orders.filter(o => (o.status || 'pending') === s).length;
          return (
            <button key={s} type="button" className={isActive ? 'is-active' : ''} onClick={() => setStatusFilter(s)} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              {label}
              <span style={{
                ...numStyle,
                background: isActive ? 'var(--brand-soft)' : 'var(--panel-2)',
                color: isActive ? 'var(--brand-ink)' : 'var(--muted)',
                padding: '2px 7px', borderRadius: 10, fontSize: 10, fontWeight: 700,
              }}>
                {count}
              </span>
            </button>
          );
        })}
      </div>

      <p style={{ ...mutedStyle, fontSize: 12, margin: '-4px 0 0' }}>
        {filtered.length} order{filtered.length !== 1 ? 's' : ''} found
        {filtered.length > ITEMS_PER_PAGE && ` — Page ${safePage} of ${totalPages}`}
      </p>

      {viewMode === 'board' ? (
        <div className="order-board" aria-label="Orders by status">
          {STATUSES.map(status => {
            const columnOrders = filtered.filter(order => getStatus(order.status) === status);
            return (
              <section className="order-board-column" key={status}>
                <header className="order-board-heading">
                  <span><StatusBadge status={status} /></span>
                  <strong style={numStyle}>{columnOrders.length}</strong>
                </header>
                <div className="order-board-cards">
                  {columnOrders.length ? columnOrders.map(order => (
                    <button type="button" className="order-board-card" key={order.id} onClick={() => setSelectedOrder(order)}>
                      <span className="order-board-card-top">
                        <strong style={monoStyle}>{getOrderNumber(order)}</strong>
                        <span>{formatDate(order.createdAt || order.date || order.Date)}</span>
                      </span>
                      <span className="order-board-customer">{getCustomerName(order)}</span>
                      <span className="order-board-card-bottom">
                        <span style={numStyle}>{getItemsCount(order)} item{getItemsCount(order) === 1 ? '' : 's'}</span>
                        <strong>{formatPrice(getOrderTotal(order))}</strong>
                      </span>
                    </button>
                  )) : <div className="order-board-empty">No orders</div>}
                </div>
              </section>
            );
          })}
        </div>
      ) : filtered.length === 0 ? (
        <div style={{ ...cardStyle, padding: 48, textAlign: 'center' }}>
          <FaShoppingCart style={{ fontSize: 40, color: 'var(--brand)', marginBottom: 12 }} />
          <p style={{ ...mutedStyle, fontSize: 14 }}>No orders found</p>
        </div>
      ) : (
        <div style={{ ...cardStyle, overflow: 'hidden' }}>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 800 }}>
              <thead>
                <tr style={{ borderBottom: '1px solid var(--line)' }}>
                  {['Order No', 'Date', 'Customer', 'Items', 'Total', 'Status', 'Actions'].map((h, i) => (
                    <th key={h} style={{
                      ...(i === 3 || i === 4 ? numStyle : {}),
                      color: 'var(--muted)', fontSize: 11, fontWeight: 700, textTransform: 'uppercase',
                      padding: '12px', textAlign: i === 3 || i === 4 ? 'right' : 'left', whiteSpace: 'nowrap', letterSpacing: 0.5,
                    }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {paged.map(o => (
                  <tr key={o.id} className="order-row" style={{
                    borderBottom: '1px solid var(--line-soft)',
                    transition: 'background-color var(--dur-fast) ease',
                  }}>
                    <td style={{ padding: '12px' }}>
                      <span style={{ ...monoStyle, fontWeight: 600, color: 'var(--text)' }}>
                        {getOrderNumber(o)}
                      </span>
                    </td>
                    <td style={{ padding: '12px', fontSize: 12, color: 'var(--muted)' }}>
                      {formatDate(o.createdAt || o.date || o.Date)}
                    </td>
                    <td style={{ padding: '12px', fontSize: 13, color: 'var(--text)', fontWeight: 500 }}>
                      {getCustomerName(o)}
                    </td>
                    <td style={{ ...numStyle, padding: '12px', fontSize: 13, color: 'var(--muted)' }}>
                      {getItemsCount(o)}
                    </td>
                    <td style={{ ...numStyle, padding: '12px', fontSize: 13, color: 'var(--text)', fontWeight: 700 }}>
                      {formatPrice(getOrderTotal(o))}
                    </td>
                    <td style={{ padding: '12px' }}>
                      <StatusBadge status={o.status} />
                    </td>
                    <td style={{ padding: '12px' }}>
                      <button onClick={() => setSelectedOrder(o)} className="order-btn order-btn-view" style={btnGhost} title="View Details">
                        <FaEye /> View
                      </button>
                      {canDelete && (
                        <button onClick={() => setDeleteTarget({
                          ids: [o.id],
                          label: `Delete order ${getOrderNumber(o)}?`,
                        })} className="order-btn order-btn-danger" style={{ ...btnGhost, color: 'var(--danger-ink)', borderColor: 'var(--danger)', marginLeft: 6 }}
                          title="Delete order" aria-label="Delete order">
                          <FaTrash />
                        </button>
                      )}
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
                <span key={'e' + i} style={{ color: 'var(--muted)', fontSize: 13, padding: '0 4px' }}>…</span>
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

      {/* Delete confirmation */}
      {deleteTarget && (
        <div className="admin-modal-scrim" style={{ ...modalOverlay, zIndex: 1100 }} onClick={() => setDeleteTarget(null)}>
          <div className="admin-modal-panel" style={{ ...modalBox, maxWidth: 440 }} onClick={e => e.stopPropagation()}>
            <div style={{ padding: 16 }}>
              <FaExclamationTriangle style={{ fontSize: 28, color: 'var(--danger-ink)', marginBottom: 12 }} />
              <h2 style={{ color: 'var(--text)', fontSize: 16, fontWeight: 700, marginBottom: 8 }}>{deleteTarget.label}</h2>
              <p style={{ ...mutedStyle, fontSize: 13, lineHeight: 1.6, marginBottom: 20 }}>
                This permanently removes {deleteTarget.ids.length === 1 ? 'the order' : 'these orders'} from the database. This cannot be undone.
              </p>
              <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
                <button onClick={() => setDeleteTarget(null)} style={btnGhost} disabled={deleting}>Cancel</button>
                <button onClick={confirmDelete} style={disabled(btnDanger, deleting)} disabled={deleting}>
                  <FaTrash /> {deleting ? 'Deleting…' : 'Delete'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modals */}
      {selectedOrder && (
        <OrderDetail
          order={selectedOrder}
          onClose={() => setSelectedOrder(null)}
          onUpdateStatus={handleUpdateStatus}
          onDelete={(order) => setDeleteTarget({ ids: [order.id], label: `Delete order ${getOrderNumber(order)}?` })}
          canDelete={canDelete}
          deleting={deleting}
          updating={updating}
          products={products}
        />
      )}
    </section>
  );
}
