import { Outlet, NavLink, useNavigate } from 'react-router-dom';
import { useSuperAdminStore } from '../../stores/superAdminStore';

const navItems = [
  { path: 'dashboard', icon: '⊞', label: 'Dashboard' },
  { path: 'tenants', icon: '⊡', label: 'Tenants' },
  { path: 'billing', icon: '💳', label: 'Billing' },
  { path: 'email-settings', icon: '✉', label: 'Email Settings' },
  { path: 'ai-providers', icon: '⚡', label: 'AI Providers' },
  { path: 'platform-analytics', icon: '📊', label: 'Analytics' },
  { path: 'audit', icon: '📋', label: 'Audit Log' },
  { path: 'zoom-settings', icon: '📹', label: 'Zoom Integration' },
  { path: 'google-meet-settings', icon: '📹', label: 'Google Meet' },
];

export default function SuperAdminLayout() {
  const { logout } = useSuperAdminStore();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate('/super-admin/login');
  };

  return (
    <div className="h-screen flex overflow-hidden bg-dark-950">
      {/* Sidebar */}
      <div className="sa-sidebar flex-shrink-0 h-full">
        {/* Logo */}
        <div className="px-5 py-5 border-b border-dark-800">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-pulse-500 to-violet-600 flex items-center justify-center text-white font-black text-sm">P</div>
            <div>
              <div className="text-sm font-black text-white">Pulse</div>
              <div className="text-[10px] font-bold text-red-400 uppercase tracking-wider">Super Admin</div>
            </div>
          </div>
        </div>

        {/* Nav */}
        <nav className="flex-1 p-2 space-y-0.5 mt-2 overflow-y-auto">
          {navItems.map((item) => (
            <NavLink
              key={item.path}
              to={`/super-admin/${item.path}`}
              className={({ isActive }) => `sa-nav-item ${isActive ? 'active' : ''}`}
            >
              <span className="text-base w-5 text-center">{item.icon}</span>
              <span>{item.label}</span>
            </NavLink>
          ))}
        </nav>

        {/* Footer */}
        <div className="p-4 border-t border-dark-800">
          <div className="flex items-center gap-2 mb-3 px-2">
            <div className="w-7 h-7 rounded-full bg-pulse-500/20 border border-pulse-500/30 flex items-center justify-center text-xs font-bold text-pulse-400">
              SA
            </div>
            <div>
              <div className="text-xs font-semibold text-dark-200">Pulse Super Admin</div>
              <div className="text-[10px] text-dark-600">admin@pulse.com</div>
            </div>
          </div>
          <button onClick={handleLogout} className="sa-nav-item w-full text-dark-500 hover:text-red-400">
            <span>⎋</span>
            <span>Sign Out</span>
          </button>
        </div>
      </div>

      {/* Main content */}
      <div className="flex-1 overflow-auto bg-white dark:bg-dark-950">
        <Outlet />
      </div>
    </div>
  );
}
