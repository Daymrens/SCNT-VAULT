import React from 'react';

export default function StatCard({ label, value, color, icon, sub }) {
  const isChange = !!sub && /^[+-]/.test(sub);
  const subColor = isChange
    ? (sub.startsWith('-') ? 'var(--danger)' : 'var(--success)')
    : 'var(--text-muted)';
  const accent = color || 'var(--accent-dark)';
  return (
    <div style={{
      background: 'var(--bg-card)',
      border: '1px solid var(--border)',
      borderLeft: `4px solid ${accent}`,
      borderRadius: 'var(--radius-md)',
      padding: '16px 20px',
    }}>
      <div style={{
        fontSize: 11, fontWeight: 700,
        color: 'var(--text-muted)',
        textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 8,
      }}>{label}</div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        {icon && <span style={{ fontSize: 16, color: accent }}>{icon}</span>}
        <div style={{
          fontFamily: 'var(--font-display)',
          fontSize: 26, fontWeight: 600, lineHeight: 1.1,
          fontVariantNumeric: 'tabular-nums',
          color: 'var(--text-primary)',
        }}>{value}</div>
      </div>
      {sub && <div style={{ fontSize: 11, marginTop: 6, color: subColor }}>{sub}</div>}
    </div>
  );
}
