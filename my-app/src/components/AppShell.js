import { useEffect, useRef, useState } from 'react';
import ActionIcon from './ActionIcon';
import businessDeskLogo from '../assets/business-desk-logo.png';
import { APP_ROUTES } from '../config/routes';
import { DOCUMENT_TYPES } from '../config/documents';
import { avatarInitials } from '../utils/formatters';

const navItems = [
  { route: APP_ROUTES.home, label: 'Overview', short: 'Home', icon: 'home' },
  { route: APP_ROUTES.quotations, label: 'Quotations', short: 'Quotes', icon: 'quotation' },
  { route: APP_ROUTES.bills, label: 'Bills', short: 'Bills', icon: 'bill', tone: 'bill' },
  { route: APP_ROUTES.clients, label: 'Clients', short: 'Clients', icon: 'clients' },
  { route: APP_ROUTES.employees, label: 'Employees', short: 'Team', icon: 'team' },
];

const isActive = (pathname, route) => {
  if (route === APP_ROUTES.employees) return pathname === route || pathname.startsWith('/employees/');
  if (route === APP_ROUTES.quotations) return pathname === route || pathname.startsWith('/quotation/');
  if (route === APP_ROUTES.bills) return pathname === route || pathname.startsWith('/bill/');
  return pathname === route;
};

// Shared chrome for every signed-in page: top bar, desktop sidebar, and the
// phone bottom navigation. Feature pop-ups render on top of it. Inside a partner
// website (embedded) one row of links replaces the logo, sidebar and logout.
function AppShell({ profile, user, pathname, navigate, logout, startNewDocument, embedded = false, children }) {
  const [createMenuOpen, setCreateMenuOpen] = useState(false);
  const createMenuRef = useRef(null);
  const displayName = user?.displayName || user?.username || '';

  useEffect(() => {
    if (!createMenuOpen) return undefined;
    const closeOnOutsideClick = (event) => {
      if (!createMenuRef.current?.contains(event.target)) setCreateMenuOpen(false);
    };
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') setCreateMenuOpen(false);
    };
    document.addEventListener('pointerdown', closeOnOutsideClick);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('pointerdown', closeOnOutsideClick);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [createMenuOpen]);

  const launchDocument = (type, source) => {
    setCreateMenuOpen(false);
    startNewDocument(type, source);
  };

  return (
    <div className={`app-shell ${embedded ? 'embedded' : ''}`}>
      <header className="topbar">
        {embedded && (
          <nav className="embedded-nav" aria-label="Workspace navigation">
            {navItems.map((item) => (
              <button type="button" key={item.route} className={`sidebar-link ${item.tone || ''} ${isActive(pathname, item.route) ? 'active' : ''}`} aria-current={isActive(pathname, item.route) ? 'page' : undefined} onClick={() => navigate(item.route)}>
                <ActionIcon type={item.icon} /><span>{item.label}</span>
              </button>
            ))}
          </nav>
        )}
        <button type="button" className="topbar-brand" onClick={() => navigate(APP_ROUTES.home)} aria-label="Go to overview">
          {profile?.logoUrl ? (
            <img src={profile.logoUrl} alt={`${profile.businessName || 'Business'} logo`} />
          ) : (
            <img className="business-desk-logo" src={businessDeskLogo} alt="Business Desk" />
          )}
          {profile?.businessName && <span className="topbar-business-name">{profile.businessName}</span>}
        </button>
        <div className="topbar-actions">
          <div className="topbar-create-menu" ref={createMenuRef}>
            <button type="button" className="topbar-create-action" aria-label="Create document" title="Create document" aria-haspopup="menu" aria-expanded={createMenuOpen} onClick={() => setCreateMenuOpen((open) => !open)}>
              <ActionIcon type="plus" /><span>New</span>
            </button>
            {createMenuOpen && (
              <div className="create-document-menu" role="menu">
                <button type="button" role="menuitem" className="menu-quotation" onClick={() => launchDocument(DOCUMENT_TYPES.quotation, 'create-menu')}><ActionIcon type="quotation" /><span><strong>New quotation</strong><small>Estimate for a client</small></span></button>
                <button type="button" role="menuitem" className="menu-bill" onClick={() => launchDocument(DOCUMENT_TYPES.bill, 'create-menu')}><ActionIcon type="bill" /><span><strong>New bill</strong><small>Invoice completed work</small></span></button>
              </div>
            )}
          </div>
          <button type="button" className={`topbar-profile ${pathname === APP_ROUTES.businessProfile ? 'active' : ''}`} aria-label="Business profile" title="Business profile" onClick={() => navigate(APP_ROUTES.businessProfile)}>
            <span className="avatar avatar-sm" aria-hidden="true">{avatarInitials(displayName, 'BD')}</span>
            <span className="topbar-user">{displayName}</span>
          </button>
          {!embedded && <button type="button" className="topbar-icon-action topbar-logout-action" aria-label="Log out" title="Log out" onClick={logout}><ActionIcon type="logout" /></button>}
        </div>
      </header>

      <div className="dashboard-layout">
        {!embedded && <aside className="dashboard-sidebar" aria-label="Workspace navigation">
          <p className="sidebar-label">Workspace</p>
          {navItems.map((item) => (
            <button type="button" key={item.route} className={`sidebar-link ${item.tone || ''} ${isActive(pathname, item.route) ? 'active' : ''}`} aria-current={isActive(pathname, item.route) ? 'page' : undefined} onClick={() => navigate(item.route)}>
              <ActionIcon type={item.icon} /><span>{item.label}</span>
            </button>
          ))}
          <button type="button" className={`sidebar-link ${pathname === APP_ROUTES.businessProfile ? 'active' : ''}`} onClick={() => navigate(APP_ROUTES.businessProfile)}>
            <ActionIcon type="building" /><span>Business profile</span>
          </button>
          <div className="sidebar-divider" />
          <p className="sidebar-label">Create</p>
          <button type="button" className="sidebar-create quotation-create" onClick={() => launchDocument(DOCUMENT_TYPES.quotation, 'sidebar')}><ActionIcon type="plus" /><span>New quotation</span></button>
          <button type="button" className="sidebar-create bill-create" onClick={() => launchDocument(DOCUMENT_TYPES.bill, 'sidebar')}><ActionIcon type="plus" /><span>New bill</span></button>
        </aside>}

        <main className="dashboard-main">{children}</main>
      </div>

      <nav className="bottom-nav" aria-label="Primary">
        {navItems.map((item) => (
          <button type="button" key={item.route} className={`bottom-nav-link ${item.tone || ''} ${isActive(pathname, item.route) ? 'active' : ''}`} aria-current={isActive(pathname, item.route) ? 'page' : undefined} onClick={() => navigate(item.route)}>
            <ActionIcon type={item.icon} /><span>{item.short}</span>
          </button>
        ))}
      </nav>
    </div>
  );
}

export default AppShell;
