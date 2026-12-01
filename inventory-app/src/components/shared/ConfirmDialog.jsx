import React from 'react';
import { FaExclamationTriangle } from 'react-icons/fa';
import Modal, { CancelButton, DangerButton } from './Modal';

export default function ConfirmDialog({
  isOpen, onClose, onConfirm,
  title = 'Are you sure?', message, confirmLabel = 'Yes, Delete', loading,
}) {
  if (!isOpen) return null;

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="" maxWidth={420}>
      <div style={{ padding: 24, textAlign: 'center' }}>
        <div style={{
          width: 52, height: 52, borderRadius: 'var(--radius-md)',
          background: 'var(--danger-bg)', color: 'var(--danger)',
          display: 'grid', placeItems: 'center', margin: '0 auto 16px',
        }}>
          <FaExclamationTriangle style={{ fontSize: 22 }} />
        </div>
        <div style={{
          fontFamily: 'var(--font-display)', fontSize: 19, fontWeight: 600,
          color: 'var(--text-primary)', marginBottom: 8,
        }}>{title}</div>
        <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 24, lineHeight: 1.6 }}>{message}</div>
        <div style={{ display: 'flex', gap: 10, justifyContent: 'center' }}>
          <CancelButton onClick={onClose} />
          <DangerButton onClick={onConfirm} loading={loading}>{confirmLabel}</DangerButton>
        </div>
      </div>
    </Modal>
  );
}
