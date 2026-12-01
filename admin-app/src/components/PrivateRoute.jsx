import React from 'react';
import { Navigate, Link } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { FaLock } from 'react-icons/fa';

const ALLOWED_ROLES = ['owner', 'manager'];

export default function PrivateRoute({ children }) {
  const { currentUser, userRole } = useAuth();

  if (!currentUser) {
    return <Navigate to="/login" replace />;
  }

  if (userRole && !ALLOWED_ROLES.includes(userRole)) {
    return (
      <div style={{
        minHeight: '100vh',
        background: 'var(--canvas)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        color: 'var(--text)',
        textAlign: 'center',
        padding: 24,
      }}>
        <div style={{ maxWidth: 420 }}>
          <div style={{
            width: 56, height: 56, margin: '0 auto 20px',
            borderRadius: 'var(--r-md)', background: 'var(--brand-soft)',
            color: 'var(--brand-ink)', display: 'grid', placeItems: 'center', fontSize: 24,
          }}>
            <FaLock />
          </div>
          <h1 style={{ fontFamily: 'var(--font-display)', fontWeight: 600, fontSize: 26, letterSpacing: '-0.02em', marginBottom: 10 }}>
            Access denied
          </h1>
          <p style={{ color: 'var(--muted)', fontSize: 14, lineHeight: 1.7 }}>
            Your account doesn't have permission to open the admin workspace.
            Contact an administrator if you need access.
          </p>
          <Link to="/login" style={{
            display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
            marginTop: 24, padding: '10px 18px', minHeight: 40,
            borderRadius: 'var(--r-sm)', background: 'var(--brand)', color: 'var(--on-brand)',
            fontSize: 13, fontWeight: 650, textDecoration: 'none',
          }}>
            Back to sign in
          </Link>
        </div>
      </div>
    );
  }

  return children;
}
