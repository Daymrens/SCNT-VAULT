import React, { useState, useEffect } from 'react';
import { Outlet, Link, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import {
  FaHome, FaBoxes, FaBoxOpen, FaShoppingCart, FaAddressBook, FaUsers,
  FaCog, FaSignOutAlt, FaBars, FaChevronLeft, FaTimes,
  FaTruck, FaChartLine, FaMapMarkedAlt, FaMoon, FaSun, FaClipboardList
} from 'react-icons/fa';

const menuSections = [
  { label: 'Workspace', items: [
    { path: '/', icon: <FaHome />, label: 'Overview' },
    { path: '/products', icon: <FaBoxes />, label: 'Products' },
    { path: '/orders', icon: <FaShoppingCart />, label: 'Orders' },
  ] },
  { label: 'Relationships', items: [
    { path: '/customers', icon: <FaUsers />, label: 'Customers' },
    { path: '/contacts', icon: <FaAddressBook />, label: 'Messages' },
  ] },
  { label: 'Supply & insights', items: [
    { path: '/materials', icon: <FaBoxOpen />, label: 'Raw materials' },
    { path: '/batches', icon: <FaClipboardList />, label: 'Production batches' },
    { path: '/warehouses', icon: <FaMapMarkedAlt />, label: 'Storage map' },
    { path: '/purchasing', icon: <FaTruck />, label: 'Purchasing' },
    { path: '/reports', icon: <FaChartLine />, label: 'Reports' },
  ] },
  { label: 'Administration', items: [
    { path: '/settings', icon: <FaCog />, label: 'Settings' },
  ] },
];
const menuItems = menuSections.flatMap(section => section.items);

function useIsMobile(breakpoint = 768) {
  const [mobile, setMobile] = useState(() => window.innerWidth <= breakpoint);
  useEffect(() => {
    const handler = () => setMobile(window.innerWidth <= breakpoint);
    window.addEventListener('resize', handler);
    return () => window.removeEventListener('resize', handler);
  }, [breakpoint]);
  return mobile;
}

export default function Layout() {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [theme, setTheme] = useState(() => window.localStorage.getItem('scnt-admin-theme') || 'light');
  const isMobile = useIsMobile();
  const { currentUser, signOut } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => { setMobileOpen(false); }, [location.pathname]);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    window.localStorage.setItem('scnt-admin-theme', theme);
  }, [theme]);

  const handleLogout = async () => {
    try { await signOut(); navigate('/login'); }
    catch (e) { console.error(e); }
  };

  const sideW = collapsed ? 72 : 248;
  const pageLabel = menuItems.find(m => m.path === location.pathname)?.label
    || location.pathname.replace('/', '').replace(/-/g, ' ').replace(/\b\w/g, c => c.toUpperCase())
    || 'Overview';

  return (
    <div style={{ display: 'flex', minHeight: '100vh', background: 'var(--canvas)', color: 'var(--text)' }}>
      {isMobile && mobileOpen && (
        <div onClick={() => setMobileOpen(false)}
          style={{ position: 'fixed', inset: 0, background: 'rgba(26,26,26,0.45)', zIndex: 150 }} />
      )}

      <aside className={`admin-sidebar${mobileOpen ? ' is-open' : ''}`} style={{
        width: isMobile ? 248 : sideW,
        minWidth: isMobile ? 248 : sideW,
        display: 'flex', flexDirection: 'column',
        position: 'fixed', height: '100vh', zIndex: isMobile ? 200 : 100,
        transition: isMobile ? 'transform var(--dur) var(--ease)' : 'width var(--dur) var(--ease), min-width var(--dur) var(--ease)',
        overflow: 'hidden',
        borderRight: '1px solid var(--line)',
        transform: isMobile ? (mobileOpen ? 'translateX(0)' : 'translateX(-100%)') : 'translateX(0)',
      }}>
        <div style={{
          padding: collapsed && !isMobile ? '18px 0' : '18px 18px',
          display: 'flex', alignItems: 'center',
          justifyContent: collapsed && !isMobile ? 'center' : 'space-between',
          borderBottom: '1px solid var(--line-soft)',
          minHeight: 60,
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
            {collapsed && !isMobile ? (
              <img src={`${import.meta.env.BASE_URL}scnt-logo-mark.png`} alt="SCNT Vault"
                style={{ width: 40, height: 40, objectFit: 'contain', borderRadius: 'var(--r-xs)', flexShrink: 0 }} />
            ) : (
              <>
                <img src={`${import.meta.env.BASE_URL}scnt-logo.png`} alt="SCNT Vault"
                  style={{ width: 72, height: 40, objectFit: 'contain', borderRadius: 'var(--r-xs)', flexShrink: 0 }} />
                <span style={{
                  color: 'var(--muted)', fontSize: 10, fontWeight: 700,
                  textTransform: 'uppercase', letterSpacing: '0.12em', whiteSpace: 'nowrap',
                }}>Admin</span>
              </>
            )}
          </div>
          {isMobile && (
            <button onClick={() => setMobileOpen(false)} aria-label="Close navigation"
              style={{ background: 'var(--panel-2)', border: '1px solid var(--line)', borderRadius: 'var(--r-sm)',
                color: 'var(--muted)', cursor: 'pointer', width: 32, height: 32,
                display: 'grid', placeItems: 'center' }}>
              <FaTimes />
            </button>
          )}
        </div>

        <nav className="admin-navigation" aria-label="Main navigation" style={{ flex: 1, padding: '12px 10px', overflowY: 'auto', overflowX: 'hidden' }}>
          {menuSections.map(section => (
            <div className="admin-nav-section" key={section.label}>
              {(!collapsed || isMobile) && <p className="admin-nav-heading">{section.label}</p>}
              {section.items.map(item => {
                const active = location.pathname === item.path;
                return (
                  <Link key={item.path} to={item.path}
                    title={collapsed && !isMobile ? item.label : undefined}
                    className={`admin-nav-link${active ? ' is-active' : ''}`}
                    style={collapsed && !isMobile ? {
                      justifyContent: 'center', padding: '11px 0', gap: 0,
                    } : undefined}>
                    <span style={{ fontSize: 16, flexShrink: 0, display: 'grid', placeItems: 'center' }}>{item.icon}</span>
                    {(!collapsed || isMobile) && <span>{item.label}</span>}
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>

        {!isMobile && (
          <button onClick={() => setCollapsed(c => !c)} aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} style={{
            margin: 8, padding: 10,
            background: 'var(--panel-2)', border: '1px solid var(--line)', borderRadius: 'var(--r-sm)',
            color: 'var(--muted)', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center',
            gap: 8, fontSize: 12.5,
          }}>
            <FaChevronLeft style={{ transform: collapsed ? 'rotate(180deg)' : 'none', transition: 'transform var(--dur) var(--ease)' }} />
            {!collapsed && <span>Collapse</span>}
          </button>
        )}
      </aside>

      <div className="admin-main-column" style={{ flex: 1, marginLeft: isMobile ? 0 : sideW, transition: 'margin-left var(--dur) var(--ease)', display: 'flex', flexDirection: 'column', minHeight: '100vh', minWidth: 0 }}>
        <header style={{
          background: 'var(--panel)', padding: '0 22px', height: 60,
          display: 'flex', justifyContent: 'space-between', alignItems: 'center',
          gap: 16, position: 'sticky', top: 0, zIndex: 50,
          borderBottom: '1px solid var(--line)',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            {isMobile && (
              <button onClick={() => setMobileOpen(true)} aria-label="Open navigation" style={{
                background: 'none', border: 'none', color: 'var(--text)', cursor: 'pointer',
                fontSize: 18, padding: 4,
              }}>
                <FaBars />
              </button>
            )}
            {isMobile && (
              <span style={{ color: 'var(--text)', fontFamily: 'var(--font-display)', fontWeight: 600, fontSize: 16 }}>{pageLabel}</span>
            )}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginLeft: 'auto' }}>
            <button className="theme-toggle" onClick={() => setTheme(value => value === 'light' ? 'dark' : 'light')}
              aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} theme`}
              title={`Switch to ${theme === 'light' ? 'dark' : 'light'} theme`}>
              {theme === 'light' ? <FaMoon /> : <FaSun />}
            </button>
            {!isMobile && currentUser?.email && (
              <span style={{ fontSize: 12.5, color: 'var(--muted)' }}>{currentUser.email}</span>
            )}
            <button onClick={handleLogout} style={{
              display: 'flex', alignItems: 'center', gap: 6,
              padding: '7px 12px',
              background: 'var(--panel)', color: 'var(--danger-ink)',
              border: '1px solid var(--line)', borderRadius: 'var(--r-sm)',
              fontSize: 12.5, fontWeight: 600, cursor: 'pointer',
            }}>
              <FaSignOutAlt /> Logout
            </button>
          </div>
        </header>

        <main className="admin-main" style={{ flex: 1, minHeight: 'calc(100vh - 60px)' }}>
          <div className="admin-route" key={location.pathname}>
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}
