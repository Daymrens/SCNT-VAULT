import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FaExclamationTriangle } from 'react-icons/fa';
import { useAuth } from '../contexts/AuthContext';
import { inputStyle, labelStyle, btnPrimary, disabled } from '../ui';

const styles = {
  wrapper: {
    display: 'flex',
    minHeight: '100vh',
    width: '100%',
    background: 'var(--canvas)',
  },
  leftPanel: {
    flex: '0 1 38%',
    maxWidth: 440,
    background: 'var(--panel)',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    padding: '48px 32px',
    borderRight: '1px solid var(--line)',
  },
  brandContent: {
    textAlign: 'center',
  },
  brandLogo: {
    display: 'block',
    width: 172,
    height: 96,
    objectFit: 'contain',
    borderRadius: 'var(--r-sm)',
    margin: '0 auto 20px',
  },
  brandSubtitle: {
    fontSize: 11,
    color: 'var(--muted)',
    letterSpacing: 2,
    textTransform: 'uppercase',
    fontWeight: 700,
  },
  brandTagline: {
    fontSize: 13,
    color: 'var(--muted)',
    lineHeight: 1.6,
    maxWidth: 260,
    margin: '24px auto 0',
  },
  rightPanel: {
    flex: '1 1 62%',
    background: 'var(--canvas)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    padding: '40px 24px',
  },
  formCard: {
    width: '100%',
    maxWidth: 420,
    background: 'var(--panel)',
    borderRadius: 'var(--r-lg)',
    padding: '36px 32px',
    border: '1px solid var(--line)',
  },
  formTitle: {
    fontFamily: 'var(--font-display)',
    fontSize: 24,
    fontWeight: 600,
    color: 'var(--text)',
    marginBottom: 6,
  },
  formSubtitle: {
    fontSize: 13.5,
    color: 'var(--muted)',
    marginBottom: 28,
  },
  inputGroup: {
    marginBottom: 18,
  },
  submitButton: {
    ...btnPrimary,
    width: '100%',
    padding: '11px 20px',
    borderRadius: 'var(--r-sm)',
    fontFamily: 'inherit',
    marginTop: 6,
  },
  error: {
    background: 'var(--danger-soft)',
    color: 'var(--danger-ink)',
    padding: '11px 14px',
    borderRadius: 'var(--r-sm)',
    fontSize: 13,
    fontWeight: 600,
    marginBottom: 18,
    display: 'flex',
    alignItems: 'center',
    gap: 10,
    border: '1px solid var(--danger)',
  },
  footer: {
    marginTop: 28,
    textAlign: 'center',
    fontSize: 11.5,
    color: 'var(--muted)',
  },
};

/* Layout only — the spinner animation itself comes from the global .spinner class,
   which already respects prefers-reduced-motion. */
const responsive = `
  @media (max-width: 900px) {
    .admin-login-wrapper { flex-direction: column !important; }
    .admin-login-left { display: none !important; }
    .admin-login-right { flex: 1 1 100% !important; padding: 24px 16px !important; }
    .admin-login-card { padding: 28px 22px !important; }
  }
`;

const focusOn = (e) => {
  e.target.style.borderColor = 'var(--brand)';
  e.target.style.boxShadow = '0 0 0 3px rgba(139,115,85,.16)';
};
const focusOff = (e) => {
  e.target.style.borderColor = 'var(--line)';
  e.target.style.boxShadow = 'none';
};

export default function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [resetSent, setResetSent] = useState(false);
  const { signIn, resetPassword } = useAuth();
  const navigate = useNavigate();

  async function handleForgotPassword(e) {
    e.preventDefault();
    if (!email) {
      setError('Enter your email first');
      return;
    }
    try {
      await resetPassword(email);
      setResetSent(true);
    } catch (err) {
      setError('Failed to send reset email');
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    try {
      setError('');
      setLoading(true);
      await signIn(email, password);
      navigate('/');
    } catch (err) {
      setError('Failed to sign in. Check your credentials.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <style>{responsive}</style>
      <div style={styles.wrapper} className="admin-login-wrapper">
        <div style={styles.leftPanel} className="admin-login-left">
          <div style={styles.brandContent}>
            <img src={`${import.meta.env.BASE_URL}scnt-logo.png`} alt="SCNT Vault" style={styles.brandLogo} />
            <div style={styles.brandSubtitle}>Admin Panel</div>
            <div style={styles.brandTagline}>
              Manage your business — products, orders, customers, and settings.
            </div>
          </div>
        </div>

        <div style={styles.rightPanel} className="admin-login-right">
          <div style={styles.formCard} className="admin-login-card">
            <div style={styles.formTitle}>Sign in to SCNT Vault</div>
            <div style={styles.formSubtitle}>Use your staff account to manage orders and inventory.</div>

            {error && (
              <div style={styles.error}>
                <FaExclamationTriangle style={{ fontSize: 16, flexShrink: 0 }} />
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit}>
              <div style={styles.inputGroup}>
                <label style={labelStyle}>Email</label>
                <input
                  type="email"
                  style={inputStyle}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  placeholder="your@email.com"
                  autoFocus
                  onFocus={focusOn}
                  onBlur={focusOff}
                />
              </div>

              <div style={styles.inputGroup}>
                <label style={labelStyle}>Password</label>
                <input
                  type="password"
                  style={inputStyle}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  placeholder="Enter password"
                  onFocus={focusOn}
                  onBlur={focusOff}
                />
              </div>

              <div style={{ textAlign: 'right', marginTop: -10, marginBottom: 18 }}>
                <button
                  type="button"
                  onClick={handleForgotPassword}
                  style={{
                    background: 'none',
                    border: 'none',
                    cursor: resetSent ? 'default' : 'pointer',
                    fontSize: 12,
                    fontWeight: 600,
                    color: resetSent ? 'var(--brand-ink)' : 'var(--muted)',
                  }}
                  onMouseEnter={(e) => { if (!resetSent) e.currentTarget.style.textDecoration = 'underline'; }}
                  onMouseLeave={(e) => { e.currentTarget.style.textDecoration = 'none'; }}
                  disabled={resetSent}
                >
                  {resetSent ? 'Reset email sent ✓' : 'Forgot password?'}
                </button>
              </div>

              <button
                type="submit"
                style={disabled(styles.submitButton, loading)}
                disabled={loading}
                onMouseEnter={(e) => { if (!loading) e.currentTarget.style.background = 'var(--brand-dark)'; }}
                onMouseLeave={(e) => { if (!loading) e.currentTarget.style.background = 'var(--brand)'; }}
              >
                {loading ? (
                  <>
                    <span
                      className="spinner"
                      style={{
                        width: 16, height: 16,
                        borderColor: 'rgba(255,255,255,0.35)',
                        borderTopColor: 'var(--panel)',
                      }}
                    />
                    Signing in...
                  </>
                ) : (
                  'Sign in'
                )}
              </button>
            </form>

            <div style={styles.footer}>
              SCNT Vault Admin &copy; {new Date().getFullYear()}
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
