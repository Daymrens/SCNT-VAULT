import React from 'react';
import { Link, Navigate } from 'react-router-dom';
import { FaLock, FaSignInAlt } from 'react-icons/fa';
import { useAuth } from '../contexts/AuthContext';

function SignInRequired() {
  return (
    <div role="status" style={{
      minHeight: '100vh', display: 'flex', flexDirection: 'column',
      alignItems: 'center', justifyContent: 'center', gap: 14,
      padding: 32, textAlign: 'center',
      background: 'var(--bg-base)', color: 'var(--text-primary)',
    }}>
      <span style={{
        display: 'grid', placeItems: 'center', width: 56, height: 56,
        borderRadius: 'var(--radius-lg)', background: 'var(--accent-dim)', color: 'var(--accent)',
      }}>
        <FaLock size={24} />
      </span>
      <h1 style={{ fontFamily: 'var(--font-display)', fontSize: 28, fontWeight: 600, color: 'var(--text-primary)' }}>
        Sign in required
      </h1>
      <p style={{ margin: 0, maxWidth: 420, fontSize: 14, color: 'var(--text-muted)' }}>
        You need to be signed in to view this page. Head back to sign in to continue.
      </p>
      <Link to="/login" style={{
        display: 'inline-flex', alignItems: 'center', gap: 8, marginTop: 8,
        padding: '12px 22px', borderRadius: 'var(--radius-sm)',
        background: 'var(--accent)', color: 'var(--bg-card)',
        textDecoration: 'none', fontSize: 14, fontWeight: 700, boxShadow: 'var(--sh-sm)',
      }}>
        <FaSignInAlt size={15} />Back to sign in
      </Link>
    </div>
  );
}

export default function PrivateRoute({ children }) {
  const { currentUser } = useAuth();
  return currentUser ? children : (
    <>
      <Navigate to="/login" />
      <SignInRequired />
    </>
  );
}
