import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { FaLock, FaEnvelope, FaExclamationTriangle } from 'react-icons/fa';
import { useToast } from '../components/shared/Toast';
import { logoUrl } from '../ui';

const styles = {
  wrapper: {
    display: 'flex',
    minHeight: '100vh',
    width: '100%',
    background: 'var(--bg-base)',
  },
  leftPanel: {
    flex: '0 1 38%',
    maxWidth: 440,
    background: 'var(--bg-secondary)',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    padding: '48px 32px',
    borderRight: '1px solid var(--border)',
  },
  brandContent: {
    textAlign: 'center',
  },
  brandLogo: {
    display: 'block',
    width: 168,
    height: 94,
    objectFit: 'contain',
    borderRadius: 'var(--radius-sm)',
    margin: '0 auto 24px',
  },
  brandLabel: {
    fontSize: 10,
    fontWeight: 700,
    color: 'var(--accent-ink, var(--accent-dark))',
    letterSpacing: 0.14,
    textTransform: 'uppercase',
    marginBottom: 16,
  },
  brandTagline: {
    fontSize: 13,
    color: 'var(--text-muted)',
    lineHeight: 1.7,
    maxWidth: 280,
    margin: '0 auto',
  },
  rightPanel: {
    flex: '1 1 62%',
    background: 'var(--bg-base)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    padding: '40px 24px',
  },
  formCard: {
    width: '100%',
    maxWidth: 420,
    background: 'var(--bg-card)',
    borderRadius: 'var(--radius-lg)',
    padding: '36px 32px',
    border: '1px solid var(--border)',
  },
  formTitle: {
    fontFamily: 'var(--font-display)',
    fontSize: 25,
    fontWeight: 600,
    color: 'var(--text-primary)',
    marginBottom: 6,
  },
  formSubtitle: {
    fontSize: 13,
    color: 'var(--text-muted)',
    marginBottom: 28,
  },
  inputGroup: {
    marginBottom: 18,
  },
  inputLabel: {
    display: 'block',
    fontSize: 11,
    fontWeight: 700,
    color: 'var(--text-muted)',
    textTransform: 'uppercase',
    letterSpacing: 0.08,
    marginBottom: 7,
  },
  inputWrapper: {
    position: 'relative',
    display: 'flex',
    alignItems: 'center',
  },
  inputIcon: {
    position: 'absolute',
    left: 13,
    color: 'var(--text-muted)',
    fontSize: 15,
    pointerEvents: 'none',
  },
  input: {
    width: '100%',
    padding: '12px 14px 12px 42px',
    border: '1px solid var(--border)',
    borderRadius: 'var(--radius-sm)',
    fontSize: 14,
    fontFamily: 'var(--font-body)',
    color: 'var(--text-primary)',
    background: 'var(--bg-input)',
    transition: 'border-color var(--dur-fast) ease, box-shadow var(--dur-fast) ease',
    outline: 'none',
  },
  submitButton: {
    width: '100%',
    padding: '13px 20px',
    background: 'var(--accent)',
    color: '#ffffff',
    border: '1px solid var(--accent)',
    borderRadius: 'var(--radius-sm)',
    fontSize: 14,
    fontWeight: 650,
    fontFamily: 'var(--font-body)',
    cursor: 'pointer',
    transition: 'background var(--dur-fast) ease',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 8,
  },
  busyButton: {
    cursor: 'not-allowed',
    background: 'var(--bg-secondary)',
    color: 'var(--text-muted)',
    borderColor: 'var(--border)',
  },
  error: {
    background: 'var(--danger-bg)',
    color: 'var(--danger)',
    padding: '11px 14px',
    borderRadius: 'var(--radius-sm)',
    fontSize: 13,
    fontWeight: 600,
    marginBottom: 20,
    display: 'flex',
    alignItems: 'center',
    gap: 10,
    border: '1px solid var(--danger)',
  },
  footer: {
    marginTop: 28,
    textAlign: 'center',
    fontSize: 12,
    color: 'var(--text-muted)',
  },
};

const responsive = `
  @media (max-width: 900px) {
    .login-wrapper { flex-direction: column !important; }
    .login-left { display: none !important; }
    .login-right { flex: 1 1 100% !important; padding: 24px 16px !important; }
    .login-card { padding: 28px 22px !important; }
  }
`;

export default function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [resetSent, setResetSent] = useState(false);
  const { signIn, resetPassword } = useAuth();
  const navigate = useNavigate();
  const { showToast } = useToast();

  async function handleForgotPassword(e) {
    e.preventDefault();
    if (!email) {
      showToast('Enter your email first', 'error');
      return;
    }
    setResetting(true);
    try {
      await resetPassword(email);
      setResetSent(true);
      showToast('Password reset email sent — check your inbox', 'success');
    } catch (err) {
      showToast('Failed to send reset email', 'error');
    } finally {
      setResetting(false);
    }
  }

  function getPasswordStrength(pw) {
    let score = 0;
    if (pw.length >= 8) score++;
    if (pw.length >= 12) score++;
    if (/[A-Z]/.test(pw)) score++;
    if (/[0-9]/.test(pw)) score++;
    if (/[^A-Za-z0-9]/.test(pw)) score++;
    if (score <= 1) return { label: 'Weak', color: 'var(--danger)', width: '20%' };
    if (score <= 2) return { label: 'Fair', color: 'var(--warning)', width: '40%' };
    if (score <= 3) return { label: 'Good', color: 'var(--info)', width: '60%' };
    if (score <= 4) return { label: 'Strong', color: 'var(--success)', width: '80%' };
    return { label: 'Very strong', color: 'var(--success)', width: '100%' };
  }

  async function handleSubmit(e) {
    e.preventDefault();
    try {
      setError('');
      setLoading(true);
      await signIn(email, password);
      navigate('/');
    } catch (err) {
      if (err.message && err.message.includes('Too many')) {
        setError(err.message);
      } else {
        setError('Failed to sign in. Check your credentials.');
      }
    } finally {
      setLoading(false);
    }
  }

  const focusOn = (e) => {
    e.target.style.borderColor = 'var(--accent)';
    e.target.style.boxShadow = '0 0 0 3px rgba(139,115,85,.16)';
  };
  const focusOff = (e) => {
    e.target.style.borderColor = 'var(--border)';
    e.target.style.boxShadow = 'none';
  };

  return (
    <>
      <style>{responsive}</style>
      <div style={styles.wrapper} className="login-wrapper">
        <div style={styles.leftPanel} className="login-left">
          <div style={styles.brandContent}>
            <img src={logoUrl} alt="SCNT Vault" style={styles.brandLogo} />
            <div style={styles.brandLabel}>Inventory &amp; operations</div>
            <div style={styles.brandTagline}>
              Manage your perfumes, track stock and handle orders — all in one place.
            </div>
          </div>
        </div>

        <div style={styles.rightPanel} className="login-right">
          <div style={styles.formCard} className="login-card">
            <div style={styles.formTitle}>Sign in to SCNT Vault</div>
            <div style={styles.formSubtitle}>Use your staff account to manage inventory and sales.</div>

            {error && (
              <div style={styles.error} role="alert">
                <FaExclamationTriangle style={{ flexShrink: 0 }} />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleSubmit}>
              <div style={styles.inputGroup}>
                <label style={styles.inputLabel} htmlFor="login-email">Email</label>
                <div style={styles.inputWrapper}>
                  <FaEnvelope style={styles.inputIcon} />
                  <input
                    id="login-email"
                    type="email"
                    style={styles.input}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                    placeholder="your@email.com"
                    autoFocus
                    onFocus={focusOn}
                    onBlur={focusOff}
                  />
                </div>
              </div>

              <div style={styles.inputGroup}>
                <label style={styles.inputLabel} htmlFor="login-password">Password</label>
                <div style={styles.inputWrapper}>
                  <FaLock style={styles.inputIcon} />
                  <input
                    id="login-password"
                    type="password"
                    style={styles.input}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    placeholder="Enter password"
                    onFocus={focusOn}
                    onBlur={focusOff}
                  />
                </div>
                {password.length > 0 && (
                  <div style={{ marginTop: 8 }}>
                    <div style={{ height: 4, background: 'var(--border)', borderRadius: 2, overflow: 'hidden' }}>
                      <div style={{
                        height: '100%',
                        width: getPasswordStrength(password).width,
                        background: getPasswordStrength(password).color,
                        borderRadius: 2,
                        transition: 'width var(--dur) var(--ease)',
                      }} />
                    </div>
                    <div style={{ fontSize: 11, color: getPasswordStrength(password).color, marginTop: 4, fontWeight: 600 }}>
                      {getPasswordStrength(password).label}
                    </div>
                  </div>
                )}
              </div>

              <div style={{ textAlign: 'right', marginTop: -6, marginBottom: 18 }}>
                <button
                  type="button"
                  onClick={handleForgotPassword}
                  disabled={resetting || resetSent}
                  style={{
                    background: 'none', border: 'none', cursor: 'pointer',
                    fontSize: 12, fontWeight: 600,
                    color: resetting || resetSent ? 'var(--text-muted)' : 'var(--accent-dark)',
                  }}
                >
                  {resetting ? 'Sending…' : resetSent ? 'Reset email sent' : 'Forgot password?'}
                </button>
              </div>

              <button
                type="submit"
                style={{ ...styles.submitButton, ...(loading ? styles.busyButton : {}) }}
                disabled={loading}
              >
                {loading ? (
                  <>
                    <div className="spinner" style={{ width: 18, height: 18, borderTopColor: 'currentColor' }} />
                    Signing in…
                  </>
                ) : 'Sign in'}
              </button>
            </form>

            <div style={styles.footer}>SCNT Vault © {new Date().getFullYear()}</div>
          </div>
        </div>
      </div>
    </>
  );
}
