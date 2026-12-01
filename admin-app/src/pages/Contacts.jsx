import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { collection, getDocs, updateDoc, doc } from 'firebase/firestore';
import { db } from '../firebase/firebase';
import {
  FaSearch, FaTimes, FaChevronLeft, FaChevronRight,
  FaExclamationTriangle, FaEnvelope, FaEye, FaCheck, FaReply,
} from 'react-icons/fa';
import {
  ITEMS_PER_PAGE, inputStyle, btnPrimary, btnGhost, btnGhostActive, disabled,
  modalOverlay, modalBox, cardStyle, panelHeadStyle, labelStyle, numStyle,
  formatDate, formatDateTime,
} from '../ui';

/* Message-queue states are page-specific; the shared STATUS_* values are order states. */
const CONTACT_STATUS_OPTIONS = ['All', 'unread', 'read', 'replied'];
const CONTACT_STATUS_LABELS = { unread: 'Unread', read: 'Read', replied: 'Replied' };
const CONTACT_STATUS_COLORS = {
  unread: { bg: 'var(--danger-soft)', color: 'var(--danger-ink)', dot: 'var(--danger)' },
  read: { bg: 'var(--panel-2)', color: 'var(--muted)', dot: 'var(--muted)' },
  replied: { bg: 'var(--success-soft)', color: 'var(--success-ink)', dot: 'var(--success)' },
};

const clampStyle = {
  display: '-webkit-box',
  WebkitBoxOrient: 'vertical',
  WebkitLineClamp: 2,
  overflow: 'hidden',
};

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
        <p className="ops-eyebrow">INBOX</p>
        <h1>Customer messages</h1>
        <p className="ops-subtitle">Inquiries, replies and follow-ups in one queue.</p>
      </div>
    </header>
  );
}

function InfoRow({ label, value }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 16 }}>
      <span style={{ color: 'var(--muted)', fontSize: 12, flexShrink: 0 }}>{label}</span>
      <span style={{
        color: 'var(--text)', fontSize: 12, textAlign: 'right',
        fontVariantNumeric: 'tabular-nums',
      }}>{value}</span>
    </div>
  );
}

function StatusBadge({ status }) {
  const s = status || 'unread';
  const c = CONTACT_STATUS_COLORS[s] || CONTACT_STATUS_COLORS.unread;
  return (
    <span style={{
      display: 'inline-flex', alignItems: 'center', gap: 6,
      padding: '4px 10px', borderRadius: 'var(--r-pill)',
      fontSize: 11, fontWeight: 700, whiteSpace: 'nowrap',
      background: c.bg, color: c.color,
    }}>
      <span style={{
        width: 7, height: 7, borderRadius: '50%',
        background: c.dot, flexShrink: 0,
      }} />
      {CONTACT_STATUS_LABELS[s] || s}
    </span>
  );
}

function ContactDetail({ contact, onClose, onMarkRead, onMarkReplied, updating }) {
  const status = contact.status || 'unread';
  const canRead = status !== 'read';
  const canReply = status !== 'replied';
  const name = contact.name || contact.Name || '\u2014';
  const email = contact.email || contact.Email || '';
  const subject = contact.subject || contact.Subject || 'Contact Message';

  return (
    <div className="admin-modal-scrim" style={modalOverlay} onClick={onClose}>
      <div className="admin-modal-panel" style={{ ...modalBox, maxWidth: 640 }} onClick={e => e.stopPropagation()}>
        <div style={panelHeadStyle}>
          <div style={{ minWidth: 0 }}>
            <h2 style={{ color: 'var(--text)', fontSize: 16, fontWeight: 600, lineHeight: 1.35 }} title={subject}>
              {subject}
            </h2>
            <p style={{ color: 'var(--muted)', fontSize: 12, marginTop: 3 }}>
              From {name}{email && <span> · {email}</span>}
            </p>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexShrink: 0 }}>
            <StatusBadge status={status} />
            <button type="button" onClick={onClose} aria-label="Close details" style={{
              background: 'none', border: 'none', color: 'var(--muted)',
              cursor: 'pointer', fontSize: 18, display: 'inline-flex', padding: 2,
            }}>
              <FaTimes />
            </button>
          </div>
        </div>

        <div style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 16 }}>
          <section style={surfaceStyle}>
            <h3 style={labelStyle}>Contact Information</h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
              <InfoRow label="Phone" value={contact.phone || contact.Phone || '\u2014'} />
              <InfoRow label="Date" value={formatDateTime(contact.createdAt || contact.date || contact.Date)} />
            </div>
          </section>

          <section style={surfaceStyle}>
            <h3 style={labelStyle}>Message</h3>
            <p style={{ color: 'var(--text)', fontSize: 13, lineHeight: 1.65, whiteSpace: 'pre-wrap' }}>
              {contact.message || contact.Message || '\u2014'}
            </p>
          </section>

          <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', flexWrap: 'wrap' }}>
            <button type="button" onClick={onClose} style={btnGhost}>Close</button>
            {canRead && (
              <button
                type="button"
                onClick={() => onMarkRead(contact.id)}
                disabled={updating}
                style={disabled(btnPrimary, updating)}
              >
                <FaCheck /> {updating ? 'Updating…' : 'Mark as Read'}
              </button>
            )}
            {canReply && (
              <button
                type="button"
                onClick={() => onMarkReplied(contact.id)}
                disabled={updating}
                style={disabled(canRead ? btnGhost : btnPrimary, updating)}
              >
                <FaReply /> {updating ? 'Updating…' : 'Mark as Replied'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default function Contacts() {
  const [contacts, setContacts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [page, setPage] = useState(1);
  const [selectedContact, setSelectedContact] = useState(null);
  const [updating, setUpdating] = useState(false);

  const fetchContacts = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const snap = await getDocs(collection(db, 'contacts'));
      const items = [];
      snap.forEach(d => items.push({ id: d.id, ...d.data() }));
      items.sort((a, b) => {
        const da = a.createdAt?.toDate ? a.createdAt.toDate() : new Date(a.createdAt || a.date || a.Date || 0);
        const db = b.createdAt?.toDate ? b.createdAt.toDate() : new Date(b.createdAt || b.date || b.Date || 0);
        return db - da;
      });
      setContacts(items);
    } catch (err) {
      console.error('Contacts load error:', err);
      setError('Failed to load contacts. Check Firestore permissions.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchContacts(); }, [fetchContacts]);

  const filtered = useMemo(() => {
    let result = contacts;
    const q = search.toLowerCase();
    if (q) {
      result = result.filter(c =>
        (c.name || c.Name || '').toLowerCase().includes(q) ||
        (c.email || c.Email || '').toLowerCase().includes(q) ||
        (c.subject || c.Subject || '').toLowerCase().includes(q)
      );
    }
    if (statusFilter !== 'All') {
      result = result.filter(c => (c.status || 'unread') === statusFilter);
    }
    return result;
  }, [contacts, search, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / ITEMS_PER_PAGE));
  const safePage = Math.min(page, totalPages);
  const paged = filtered.slice((safePage - 1) * ITEMS_PER_PAGE, safePage * ITEMS_PER_PAGE);

  useEffect(() => { setPage(1); }, [search, statusFilter]);

  const handleMarkRead = async (id) => {
    setUpdating(true);
    try {
      await updateDoc(doc(db, 'contacts', id), { status: 'read' });
      setContacts(prev => prev.map(c => c.id === id ? { ...c, status: 'read' } : c));
      setSelectedContact(prev => prev && prev.id === id ? { ...prev, status: 'read' } : prev);
    } catch (err) {
      console.error('Mark read error:', err);
      alert('Failed to update contact.');
    } finally {
      setUpdating(false);
    }
  };

  const handleMarkReplied = async (id) => {
    setUpdating(true);
    try {
      await updateDoc(doc(db, 'contacts', id), { status: 'replied' });
      setContacts(prev => prev.map(c => c.id === id ? { ...c, status: 'replied' } : c));
      setSelectedContact(prev => prev && prev.id === id ? { ...prev, status: 'replied' } : prev);
    } catch (err) {
      console.error('Mark replied error:', err);
      alert('Failed to update contact.');
    } finally {
      setUpdating(false);
    }
  };

  const columns = [
    { label: 'Name' },
    { label: 'Email' },
    { label: 'Subject' },
    { label: 'Message' },
    { label: 'Status' },
    { label: 'Date', numeric: true },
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
                {['120px', '140px', '100px', '180px', '60px', '80px', '60px'].map((w, j) => (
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
          <button type="button" onClick={fetchContacts} style={btnPrimary}>Retry</button>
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
            placeholder="Search by name, email, subject..."
            style={{ ...inputStyle, paddingLeft: 36 }}
          />
        </div>
      </div>

      {/* Status tabs */}
      <div style={{ display: 'flex', gap: 6, marginBottom: 16, flexWrap: 'wrap' }}>
        {CONTACT_STATUS_OPTIONS.map(s => {
          const isActive = statusFilter === s;
          const label = s === 'All' ? 'All' : CONTACT_STATUS_LABELS[s];
          const count = s === 'All' ? contacts.length : contacts.filter(c => (c.status || 'unread') === s).length;
          return (
            <button
              key={s}
              type="button"
              onClick={() => setStatusFilter(s)}
              style={{ ...btnGhost, ...(isActive ? btnGhostActive : {}), gap: 6 }}
            >
              {label}
              <span style={{
                padding: '2px 7px', borderRadius: 'var(--r-pill)',
                fontSize: 10, fontWeight: 700, fontVariantNumeric: 'tabular-nums',
                background: isActive ? 'var(--brand)' : 'var(--panel-2)',
                color: isActive ? 'var(--on-brand)' : 'var(--muted)',
              }}>
                {count}
              </span>
            </button>
          );
        })}
      </div>

      <p style={{ color: 'var(--muted)', fontSize: 12, marginBottom: 12 }}>
        {filtered.length} contact{filtered.length !== 1 ? 's' : ''} found
        {filtered.length > ITEMS_PER_PAGE && ` \u2014 Page ${safePage} of ${totalPages}`}
      </p>

      {filtered.length === 0 ? (
        <div style={{ ...cardStyle, padding: 48, textAlign: 'center' }}>
          <FaEnvelope style={{ fontSize: 40, color: 'var(--brand)', marginBottom: 12 }} />
          <p style={{ color: 'var(--muted)', fontSize: 14 }}>No contacts found</p>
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
                {paged.map(c => {
                  const subject = c.subject || c.Subject || '\u2014';
                  const message = c.message || c.Message || '\u2014';
                  return (
                    <tr key={c.id} style={{ borderBottom: '1px solid var(--line-soft)' }}>
                      <td style={{ padding: '12px', fontSize: 13, fontWeight: 600, color: 'var(--text)' }}>
                        {c.name || c.Name || '\u2014'}
                      </td>
                      <td style={cellStyle}>{c.email || c.Email || '\u2014'}</td>
                      <td style={{ ...cellStyle, ...clampStyle, color: 'var(--text)', fontWeight: 500 }} title={subject}>
                        {subject}
                      </td>
                      <td style={{ ...cellStyle, ...clampStyle, maxWidth: 200 }} title={message}>
                        {message}
                      </td>
                      <td style={cellStyle}>
                        <StatusBadge status={c.status || 'unread'} />
                      </td>
                      <td style={{ ...cellStyle, ...numStyle, whiteSpace: 'nowrap' }}>
                        {formatDate(c.createdAt || c.date || c.Date)}
                      </td>
                      <td style={cellStyle}>
                        <button
                          type="button"
                          onClick={() => setSelectedContact(c)}
                          style={{ ...btnGhost, padding: '5px 10px' }}
                          title="View details"
                        >
                          <FaEye /> View
                        </button>
                      </td>
                    </tr>
                  );
                })}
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
      {selectedContact && (
        <ContactDetail
          contact={selectedContact}
          onClose={() => setSelectedContact(null)}
          onMarkRead={handleMarkRead}
          onMarkReplied={handleMarkReplied}
          updating={updating}
        />
      )}
    </>
  );
}
