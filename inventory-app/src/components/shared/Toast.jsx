import React, { useState, useCallback, useEffect, createContext, useContext } from 'react';
import { FaCheck, FaExclamationTriangle, FaInfoCircle, FaTimes } from 'react-icons/fa';

const ToastContext = createContext(null);

/* ── Module-level toast bus for non-component callers (DataContext etc.) ── */
let _busListeners = [];
export const toastBus = {
  /** Call from anywhere (non-React) to fire a toast */
  fire(message, type = 'error') {
    _busListeners.forEach(fn => fn(message, type));
  },
  /** Used by ToastProvider to subscribe */
  subscribe(fn) {
    _busListeners.push(fn);
    return () => { _busListeners = _busListeners.filter(l => l !== fn); };
  },
};

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used within ToastProvider');
  return ctx;
}

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const showToast = useCallback((message, type = 'error') => {
    const id = Date.now() + Math.random();
    setToasts(prev => [...prev, { id, message, type }]);
  }, []);

  const removeToast = useCallback((id) => {
    setToasts(prev => prev.filter(t => t.id !== id));
  }, []);

  useEffect(() => {
    return toastBus.subscribe((message, type) => {
      showToast(message, type);
    });
  }, [showToast]);

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      <ToastContainer toasts={toasts} onRemove={removeToast} />
    </ToastContext.Provider>
  );
}

function ToastContainer({ toasts, onRemove }) {
  return (
    <div style={{ position: 'fixed', top: 80, right: 24, zIndex: 9999, display: 'flex', flexDirection: 'column', gap: 8 }}>
      {toasts.map(toast => (
        <ToastItem key={toast.id} {...toast} onDone={() => onRemove(toast.id)} />
      ))}
    </div>
  );
}

const TOAST_VARIANTS = {
  success: { bg: 'var(--success-bg)', color: 'var(--success)', border: 'var(--success)', icon: <FaCheck /> },
  error:   { bg: 'var(--danger-bg)',  color: 'var(--danger)',  border: 'var(--danger)',  icon: <FaExclamationTriangle /> },
  info:    { bg: 'var(--info-bg)',    color: 'var(--info)',    border: 'var(--info)',    icon: <FaInfoCircle /> },
  warning: { bg: 'var(--warning-bg)', color: 'var(--warning)', border: 'var(--warning)', icon: <FaExclamationTriangle /> },
};

function ToastItem({ message, type, onDone }) {
  useEffect(() => {
    const t = setTimeout(onDone, 3000);
    return () => clearTimeout(t);
  }, [onDone]);

  const variant = TOAST_VARIANTS[type] || TOAST_VARIANTS.error;
  const { bg, color, border, icon } = variant;

  return (
    <div onClick={onDone} role="status" style={{
      background: bg, color, borderLeft: `3px solid ${border}`,
      borderRadius: 'var(--radius-sm)', padding: '12px 16px',
      display: 'flex', alignItems: 'center', gap: 10,
      fontSize: 13, fontWeight: 600, boxShadow: 'var(--sh-sm)',
      cursor: 'pointer', minWidth: 200,
      animation: 'toastSlideIn 0.25s var(--ease)',
    }}>
      {icon}
      <span style={{ flex: 1 }}>{message}</span>
      <FaTimes style={{ fontSize: 12 }} />
    </div>
  );
}
