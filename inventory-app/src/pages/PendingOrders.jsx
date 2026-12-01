import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { collection, onSnapshot, query } from 'firebase/firestore';
import {
  FaClipboardList, FaExclamationCircle, FaBoxOpen,
  FaCheck, FaUndo, FaRegCalendarAlt
} from 'react-icons/fa';
import { db } from '../firebase/firebase';
import { monoStyle, numStyle, mutedStyle, formatMoney, formatDate, formatDateTime } from '../ui';

const number = o => o.OrderNumber || o.orderNumber || o.id;
const customer = o => o.customerName || o.CustomerName || o.customer?.name || o.fullName || 'Customer';
const items = o => o.items || o.order_items || o.Items || [];
const status = o => String(o.status || o.Status || 'pending').toLowerCase();
const orderDate = o => o.createdAt || o.orderDate || o.CreatedAt;
const date = o => {
  const value = orderDate(o);
  return value?.toDate ? value.toDate() : new Date(value || 0);
};

const cardStyle = {
  padding: 20,
  borderRadius: 'var(--radius-md)',
  border: '1px solid var(--border)',
  background: 'var(--bg-card)',
  boxShadow: 'var(--sh-sm)',
};

export default function PendingOrders() {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  useEffect(() => onSnapshot(query(collection(db, 'orders')), snapshot => {
    setOrders(snapshot.docs.map(d => ({ ...d.data(), id: d.id }))
      .sort((a, b) => date(b) - date(a)));
    setLoading(false);
    setError('');
  }, () => {
    setLoading(false);
    setError('Unable to load pending orders. Check your connection and access permissions.');
  }), []);

  const filtered = useMemo(() => orders.filter(o =>
    (statusFilter === 'all' || status(o) === statusFilter)
      && `${number(o)} ${customer(o)} ${o.phone || o.customerPhone || o.CustomerPhone || o.customer?.phone || ''}`
        .toLowerCase().includes(search.trim().toLowerCase())), [orders, search, statusFilter]);

  return (
    <div>
      <header style={{ marginBottom: 24 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <FaClipboardList size={20} style={{ color: 'var(--accent)' }} />
          <h1 style={{
            fontFamily: 'var(--font-display)', fontSize: 30, fontWeight: 600,
            letterSpacing: '-0.02em', color: 'var(--text-primary)',
          }}>Pending website orders</h1>
        </div>
        <p style={{ ...mutedStyle, marginTop: 8, fontSize: 14 }}>
          Orders waiting to be fulfilled in the point of sale.
        </p>
        <p style={{ ...mutedStyle, marginTop: 4, fontSize: 13 }}>
          <span style={monoStyle}>{orders.length}</span> website orders. Open an unfulfilled order in POS or load any past order as a reorder.
        </p>
      </header>

      <div style={{ display: 'flex', gap: 10, marginBottom: 20, flexWrap: 'wrap' }}>
        <input aria-label="Search website orders" placeholder="Search order number, customer or phone..."
          value={search} onChange={e => setSearch(e.target.value)}
          style={{ flex: '1 1 280px', boxSizing: 'border-box', padding: 12, borderRadius: 'var(--radius-sm)',
            border: '1px solid var(--border)', background: 'var(--bg-input)', color: 'var(--text-primary)' }} />
        <select aria-label="Filter website orders by status" value={statusFilter}
          onChange={e => setStatusFilter(e.target.value)}
          style={{ padding: '10px 12px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border)',
            background: 'var(--bg-input)', color: 'var(--text-primary)' }}>
          <option value="all">All statuses</option>
          <option value="pending">Pending</option>
          <option value="confirmed">Confirmed</option>
          <option value="processing">Processing</option>
          <option value="shipped">Shipped</option>
          <option value="delivered">Delivered</option>
          <option value="cancelled">Cancelled</option>
        </select>
      </div>

      {error ? (
        <div role="alert" style={{
          display: 'flex', alignItems: 'center', gap: 10, padding: '14px 16px',
          borderRadius: 'var(--radius-md)', border: '1px solid var(--danger)',
          background: 'var(--danger-bg)', color: 'var(--danger)', fontSize: 13,
        }}>
          <FaExclamationCircle size={16} />
          <span>{error}</span>
        </div>
      ) : loading ? (
        <div role="status" style={{
          ...cardStyle,
          display: 'flex', flexDirection: 'column', alignItems: 'center',
          justifyContent: 'center', gap: 12, padding: '64px 16px',
        }}>
          <div className="spinner" />
          <span style={mutedStyle}>Loading orders…</span>
        </div>
      ) : filtered.length === 0 ? (
        <div style={{
          ...cardStyle,
          display: 'flex', flexDirection: 'column', alignItems: 'center',
          justifyContent: 'center', gap: 10, padding: '48px 16px',
        }}>
          <FaBoxOpen size={28} style={{ color: 'var(--accent)' }} />
          <p style={mutedStyle}>{search || statusFilter !== 'all' ? 'No matching orders.' : 'No website orders found.'}</p>
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 320px), 1fr))', gap: 16 }}>
          {filtered.map(order => {
            const rawDate = orderDate(order);
            const total = order.total ?? order.Total ?? items(order).reduce(
              (sum, i) => sum + Number(i.price || i.Price || 0) * Number(i.quantity || i.Quantity || i.qty || 1), 0);
            return (
              <article key={order.id} style={cardStyle}>
                <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 }}>
                  <div style={{ ...monoStyle, fontSize: 13, fontWeight: 700, color: 'var(--text-primary)', overflowWrap: 'anywhere' }}>
                    {number(order)}
                  </div>
                  <span style={{
                    padding: '4px 10px', borderRadius: 'var(--radius-pill)',
                    background: 'var(--accent-dim)', color: 'var(--accent)',
                    fontSize: 11, fontWeight: 700, letterSpacing: '0.04em', textTransform: 'capitalize',
                    whiteSpace: 'nowrap',
                  }}>{status(order)}</span>
                </div>
                <p style={{ marginTop: 12, marginBottom: 4, color: 'var(--text-primary)' }}>{customer(order)}</p>
                <div style={{ ...mutedStyle, fontSize: 13 }}>
                  {order.phone || order.customerPhone || order.CustomerPhone || order.customer?.phone || 'No phone provided'}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 8, ...mutedStyle, fontSize: 13 }}>
                  <FaRegCalendarAlt size={13} />
                  <span style={{ ...monoStyle }} title={formatDateTime(rawDate)}>{formatDate(rawDate)}</span>
                </div>
                <div style={{ fontSize: 13, margin: '12px 0' }}>
                  {items(order).map((item, i) => (
                    <div key={i} style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                      <span>{item.name || item.Name || item.perfumeName || item.ProductName || 'Item'}</span>
                      <span style={{ ...monoStyle, ...numStyle, color: 'var(--text-secondary)' }}>
                        {item.quantity || item.Quantity || item.qty || 1}
                      </span>
                    </div>
                  ))}
                </div>
                <div style={{ ...numStyle, ...monoStyle, fontSize: 16, fontWeight: 700,
                  color: 'var(--text-primary)', marginBottom: 16 }}>
                  {formatMoney(total, 2)}
                </div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  {order.posReady === true && order.posHandled !== true && order.fulfilled !== true && !['cancelled', 'delivered', 'shipped'].includes(status(order)) &&
                    <Link to={`/pos?posOrder=${encodeURIComponent(order.id)}`} style={{
                      display: 'inline-flex', alignItems: 'center', gap: 6,
                      padding: '10px 16px', borderRadius: 'var(--radius-sm)',
                      background: 'var(--accent)', color: 'var(--bg-card)',
                      textDecoration: 'none', fontWeight: 700, fontSize: 13,
                    }}><FaCheck size={13} />Complete in POS</Link>}
                  <Link to={`/pos?reorderOrder=${encodeURIComponent(order.id)}`} style={{
                    display: 'inline-flex', alignItems: 'center', gap: 6,
                    padding: '10px 16px', borderRadius: 'var(--radius-sm)',
                    border: '1px solid var(--border)', background: 'var(--bg-card)',
                    color: 'var(--text-primary)', textDecoration: 'none', fontWeight: 700, fontSize: 13,
                  }}><FaUndo size={13} />Reorder in POS</Link>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
