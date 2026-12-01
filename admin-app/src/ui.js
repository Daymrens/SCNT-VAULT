/* Shared UI primitives for the admin screens.
   One place for controls, surfaces, formatting and status color — the same
   tokens as the landing page, exposed as inline styles where needed. */

export const ITEMS_PER_PAGE = 25;

export const inputStyle = {
  width: '100%',
  padding: '10px 12px',
  borderRadius: 8,
  border: '1px solid var(--line)',
  background: 'var(--panel)',
  color: 'var(--text)',
  fontSize: 13,
  outline: 'none',
  transition: 'border-color var(--dur-fast) ease, box-shadow var(--dur-fast) ease',
};

export const labelStyle = {
  display: 'block',
  fontSize: 11,
  fontWeight: 700,
  color: 'var(--muted)',
  marginBottom: 5,
  textTransform: 'uppercase',
  letterSpacing: 0.1,
};

const buttonBase = {
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 7,
  borderRadius: 8,
  padding: '9px 16px',
  fontSize: 12.5,
  fontWeight: 650,
  cursor: 'pointer',
  transition: 'color var(--dur-fast) ease, background-color var(--dur-fast) ease, border-color var(--dur-fast) ease',
};

export const btnPrimary = {
  ...buttonBase,
  background: 'var(--brand)',
  color: 'var(--on-brand)',
  border: '1px solid var(--brand)',
};

export const btnDanger = {
  ...buttonBase,
  background: 'var(--danger-soft)',
  color: 'var(--danger-ink)',
  border: '1px solid var(--danger)',
};

export const btnGhost = {
  ...buttonBase,
  background: 'transparent',
  color: 'var(--muted)',
  border: '1px solid var(--line)',
  padding: '8px 12px',
};

export const btnGhostActive = {
  ...btnGhost,
  background: 'var(--brand-soft)',
  color: 'var(--brand-ink)',
  border: '1px solid var(--brand)',
};

/* Busy controls keep readable text instead of fading to ~1.5:1 contrast. */
export const btnDisabled = {
  cursor: 'not-allowed',
  background: 'var(--panel-2)',
  color: 'var(--muted)',
  borderColor: 'var(--line)',
};

export const disabled = (style, busy) => (busy ? { ...style, ...btnDisabled } : style);

export const modalOverlay = {
  position: 'fixed',
  inset: 0,
  background: 'rgba(26, 26, 26, 0.45)',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  zIndex: 1000,
};

/* Nested radius = outer radius - padding (16 - 20 -> 0 at full bleed). */
export const modalBox = {
  background: 'var(--panel)',
  border: '1px solid var(--line)',
  borderRadius: 16,
  width: '90%',
  maxWidth: 640,
  maxHeight: '85vh',
  overflow: 'auto',
  boxShadow: 'var(--sh-lg)',
};

export const cardStyle = {
  background: 'var(--panel)',
  border: '1px solid var(--line)',
  borderRadius: 12,
};

export const panelHeadStyle = {
  padding: '14px 20px',
  borderBottom: '1px solid var(--line-soft)',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: 12,
};

export const monoStyle = {
  fontFamily: 'var(--font-mono)',
  fontVariantNumeric: 'tabular-nums',
  fontSize: '0.92em',
  letterSpacing: 0,
};

export const numStyle = {
  fontVariantNumeric: 'tabular-nums',
  textAlign: 'right',
};

export const mutedStyle = { color: 'var(--muted)' };

export const toDate = (v) => {
  if (!v) return null;
  const d = v?.toDate ? v.toDate() : new Date(v);
  return isNaN(d) ? null : d;
};

export const formatDate = (v) => {
  const d = toDate(v);
  return d ? d.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' }) : '\u2014';
};

export const formatDateTime = (v) => {
  const d = toDate(v);
  return d ? d.toLocaleDateString('en-US', {
    year: 'numeric', month: 'short', day: 'numeric',
    hour: '2-digit', minute: '2-digit',
  }) : '\u2014';
};

/* One currency for the whole admin: the public store prices in Philippine pesos. */
export const formatPrice = (v, decimals = 2) => {
  const n = Number(v);
  return Number.isNaN(n) ? '\u2014' : `₱${n.toFixed(decimals)}`;
};

export const STATUSES = ['pending', 'confirmed', 'processing', 'shipped', 'delivered', 'cancelled'];

export const STATUS_LABELS = {
  pending: 'Pending',
  confirmed: 'Confirmed',
  processing: 'Processing',
  shipped: 'Shipped',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
};

/* Text colors meet AA on their soft backgrounds; no pure-blue/teal accents. */
export const STATUS_COLORS = {
  pending: { bg: 'var(--warning-soft)', color: 'var(--warning)' },
  confirmed: { bg: 'var(--info-soft)', color: 'var(--info)' },
  processing: { bg: 'var(--panel-2)', color: 'var(--muted)' },
  shipped: { bg: 'var(--info-soft)', color: 'var(--info)' },
  delivered: { bg: 'var(--success-soft)', color: 'var(--success-ink)' },
  cancelled: { bg: 'var(--danger-soft)', color: 'var(--danger-ink)' },
};

export const getStockStatus = (p) => {
  const qty = p.StockQty ?? p.stockQty ?? 0;
  const threshold = p.LowStockThreshold ?? p.lowStockThreshold ?? 10;
  if (qty === 0) return 'Out of Stock';
  if (qty <= threshold) return 'Low Stock';
  return 'In Stock';
};

export const STOCK_BADGES = {
  'In Stock': { bg: 'var(--success-soft)', color: 'var(--success-ink)' },
  'Low Stock': { bg: 'var(--warning-soft)', color: 'var(--warning)' },
  'Out of Stock': { bg: 'var(--danger-soft)', color: 'var(--danger-ink)' },
};

export const ROLE_STYLES = {
  owner: { bg: 'var(--warning-soft)', color: 'var(--warning)' },
  manager: { bg: 'var(--info-soft)', color: 'var(--info)' },
  employee: { bg: 'var(--panel-2)', color: 'var(--muted)' },
};

export const truncate = (value, max) => {
  const str = String(value ?? '');
  return str.length > max ? `${str.slice(0, max - 1)}…` : str;
};
