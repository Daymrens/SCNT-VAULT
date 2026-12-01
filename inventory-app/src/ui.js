/* Shared UI primitives for /inventory.
   Tokens live in index.css; these are the JS-side equivalents for values that
   cannot be expressed as a class (inline styles, product URLs, formatters). */

export const FALLBACK_IMAGE = 'https://scnt-vault.web.app/images/scnt_default.png';
const ASSET_HOST = 'https://scnt-vault.web.app/';

export const productImage = (path) => {
  if (!path) return FALLBACK_IMAGE;
  if (/^https?:\/\//i.test(path)) return path;
  return `${ASSET_HOST}${String(path).replace(/^\/+/, '')}`;
};

export const onImageError = (event) => {
  if (event.target.src !== FALLBACK_IMAGE) event.target.src = FALLBACK_IMAGE;
};

export const MONO_FONT = 'var(--inv-mono, var(--font-mono))';

export const monoStyle = {
  fontFamily: MONO_FONT,
  fontVariantNumeric: 'tabular-nums',
};

export const numStyle = {
  fontVariantNumeric: 'tabular-nums',
  textAlign: 'right',
};

export const mutedStyle = { color: 'var(--text-muted)' };

export const formatMoney = (value, decimals = 0) => {
  const n = Number(value || 0);
  return `₱${n.toLocaleString('en-PH', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}`;
};

export const formatDate = (value) => {
  if (!value) return '—';
  const d = value?.toDate ? value.toDate() : new Date(value);
  return isNaN(d) ? '—' : d.toLocaleDateString('en-PH', {
    year: 'numeric', month: 'short', day: 'numeric',
  });
};

export const formatDateTime = (value) => {
  if (!value) return '—';
  const d = value?.toDate ? value.toDate() : new Date(value);
  return isNaN(d) ? '—' : d.toLocaleDateString('en-PH', {
    year: 'numeric', month: 'short', day: 'numeric',
    hour: '2-digit', minute: '2-digit',
  });
};

export const logoUrl = `${import.meta.env.BASE_URL}scnt-logo.png`;
export const logoMarkUrl = `${import.meta.env.BASE_URL}scnt-logo-mark.png`;
