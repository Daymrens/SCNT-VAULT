import React, { useEffect } from 'react';
import { FaTimes } from 'react-icons/fa';

export default function Modal({ isOpen, onClose, title, icon, children, maxWidth = 600 }) {
  useEffect(() => {
    if (!isOpen) return;
    const handler = (e) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', handler);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', handler);
      document.body.style.overflow = '';
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div style={{
      position: 'fixed', inset: 0, background: 'rgba(26,26,26,0.45)',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      zIndex: 1000, padding: 16, boxSizing: 'border-box',
    }}
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="shared-modal-panel" style={{
        background: 'var(--bg-card)', borderRadius: 'var(--radius-lg)',
        width: '100%', maxWidth, minHeight: 0,
        display: 'flex', flexDirection: 'column', color: 'var(--text-primary)',
        border: '1px solid var(--border)', boxShadow: 'var(--sh-md)', overflow: 'hidden',
      }}>
        <div style={{
          padding: '16px 20px', background: 'var(--bg-secondary)',
          borderBottom: '1px solid var(--line-soft)',
          display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexShrink: 0,
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            {icon && <span style={{ color: 'var(--accent-ink, var(--accent-dark))', fontSize: 16 }}>{icon}</span>}
            <span style={{
              fontFamily: 'var(--font-display)', color: 'var(--text-primary)',
              fontWeight: 600, fontSize: 18,
            }}>{title}</span>
          </div>
          <button onClick={onClose} aria-label="Close" style={{
            background: 'var(--bg-card)', border: '1px solid var(--border)',
            borderRadius: 'var(--radius-sm)', color: 'var(--muted, var(--text-secondary))',
            cursor: 'pointer', width: 32, height: 32,
            display: 'grid', placeItems: 'center', fontSize: 14,
          }}>
            <FaTimes />
          </button>
        </div>
        <div style={{ overflowY: 'auto', flex: '1 1 auto', minHeight: 0, color: 'var(--text-primary)' }}>
          {children}
        </div>
      </div>
    </div>
  );
}

Modal.Body = function ModalBody({ children, padding = 20 }) {
  return <div style={{ padding }}>{children}</div>;
};

Modal.Footer = function ModalFooter({ children, borderTop = true }) {
  return (
    <div style={{
      padding: '16px 20px', borderTop: borderTop ? '1px solid var(--line-soft)' : 'none',
      display: 'flex', justifyContent: 'flex-end', gap: 10, flexShrink: 0,
    }}>
      {children}
    </div>
  );
};

const buttonBase = {
  padding: '9px 18px',
  borderRadius: 'var(--radius-sm)',
  fontSize: 13,
  fontWeight: 650,
  fontFamily: 'var(--font-body)',
  transition: 'background var(--dur-fast) ease, border-color var(--dur-fast) ease',
};

export function CancelButton({ onClick, label = 'Cancel' }) {
  return (
    <button onClick={onClick} style={{
      ...buttonBase,
      background: 'var(--bg-card)', color: 'var(--text-secondary)',
      border: '1px solid var(--border)', cursor: 'pointer',
    }}>
      {label}
    </button>
  );
}

export function PrimaryButton({ onClick, disabled, loading, children, fullWidth }) {
  const busy = disabled || loading;
  return (
    <button onClick={onClick} disabled={busy} style={{
      ...buttonBase,
      background: busy ? 'var(--bg-secondary)' : 'var(--accent)',
      color: busy ? 'var(--text-primary)' : '#ffffff',
      border: busy ? '1px solid var(--border)' : '1px solid var(--accent)',
      cursor: busy ? 'not-allowed' : 'pointer',
      width: fullWidth ? '100%' : undefined,
    }}>
      {loading ? 'Saving…' : children}
    </button>
  );
}

export function DangerButton({ onClick, disabled, loading, children }) {
  const busy = disabled || loading;
  return (
    <button onClick={onClick} disabled={busy} style={{
      ...buttonBase,
      background: busy ? 'var(--bg-secondary)' : 'var(--danger)',
      color: busy ? 'var(--text-primary)' : '#ffffff',
      border: busy ? '1px solid var(--border)' : '1px solid var(--danger)',
      cursor: busy ? 'not-allowed' : 'pointer',
    }}>
      {loading ? 'Deleting…' : children}
    </button>
  );
}
