import { useLocation, useNavigate } from 'react-router-dom';
import {
    AlertTriangle,
    Award,
    BarChart3,
    Bell,
    Building2,
    ChevronLeft,
    ChevronRight,
    FilePlus2,
    FileText,
    FolderKanban,
    History,
    LayoutDashboard,
    ListChecks,
    LogOut,
    ShieldAlert,
    SlidersHorizontal,
    UserCheck,
    UserCircle,
    UserPlus,
    Users,
    X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export function Sidebar({ collapsed, onToggleCollapse, mobileOpen, onCloseMobile, }) {
    const { user, logout } = useAuth();
    const navigate = useNavigate();
    const location = useLocation();
    if (!user)
        return null;

    const activeTabParam = new URLSearchParams(location.search).get('tab') || 'overview';
    const roleLabel = user.role === 'coordinator'
        ? user.category || 'Coordinator'
        : user.role === 'admin'
            ? 'Platform Admin'
            : 'Student';

    const goTab = (tab) => {
        navigate(tab === 'overview' ? '/' : `/?tab=${tab}`);
        onCloseMobile();
    };

    const navLinks = (() => {
        if (user.role === 'student') {
            return [
                { tab: 'overview', label: 'Overview', icon: LayoutDashboard },
                { tab: 'raise-ticket', label: 'Raise a Ticket', icon: FilePlus2 },
                { tab: 'history', label: 'History', icon: History },
                { tab: 'urgent', label: 'Urgent Reminder', icon: AlertTriangle },
                { tab: 'profile', label: 'Profile', icon: UserCircle },
            ];
        }
        if (user.role === 'coordinator') {
            return [
                { tab: 'overview', label: 'Overview', icon: LayoutDashboard },
                { tab: 'all-requests', label: 'All Requests', icon: ListChecks },
                { tab: 'my-cases', label: 'My Cases', icon: FolderKanban },
                { tab: 'honour-decrease', label: 'Honour Score Decrease', icon: Award },
                { tab: 'student-registration', label: 'Student Registration', icon: UserPlus },
                { tab: 'profile', label: 'Profile', icon: UserCircle },
            ];
        }
        return [
            { tab: 'overview', label: 'Overview', icon: LayoutDashboard },
            { tab: 'honour-approvals', label: 'Honour Score Approvals', icon: Award },
            { tab: 'departments', label: 'Department-wise Cases', icon: Building2 },
            { tab: 'coordinators', label: 'Coordinators', icon: Users },
            { tab: 'urgent-alerts', label: 'Urgent Alerts', icon: ShieldAlert },
            { tab: 'impact', label: 'Impact', icon: BarChart3 },
            { tab: 'notifications', label: 'Notification Manager', icon: Bell },
            { tab: 'settings', label: 'Settings', icon: SlidersHorizontal },
            { tab: 'audit-log', label: 'Audit Log', icon: FileText },
            { tab: 'profile', label: 'Profile', icon: UserCheck },
        ];
    })();

    const sidebarContent = (<aside className={`neu-sidebar relative flex flex-col justify-between h-full transition-all duration-200 select-none ${collapsed ? 'w-[80px] px-3 py-4' : 'w-[258px] px-4 py-4'}`}>
      <button type="button" onClick={onToggleCollapse} aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} className="hidden lg:flex items-center justify-center absolute -right-3.5 top-16 w-7 h-7 rounded-full bg-[#7fa68a] text-white shadow-md hover:bg-[#2f5240] transition-colors z-20 cursor-pointer">
        {collapsed ? <ChevronRight className="w-4 h-4"/> : <ChevronLeft className="w-4 h-4"/>}
      </button>

      <button type="button" onClick={onCloseMobile} aria-label="Close navigation menu" className="lg:hidden self-end mb-2 p-2 rounded-xl text-[#2f5240] dark:text-[#d5dec9]">
        <X className="w-5 h-5"/>
      </button>

      <div className="space-y-5 overflow-y-auto pr-0.5 flex-1">
        <div className={`bg-[#2f5240] text-white rounded-[18px] shadow-md transition-all ${collapsed ? 'p-2 flex flex-col items-center' : 'p-3.5 flex items-center gap-3'}`}>
          <img src={user.avatarUrl || '/src/assets/images/avatar_student_ravi_1796925374680.jpg'} alt={user.name} referrerPolicy="no-referrer" className="w-10 h-10 rounded-full object-cover ring-2 ring-white/25 shrink-0"/>
          {!collapsed && (<div className="min-w-0">
              <p className="font-display font-semibold text-sm leading-tight truncate">
                {user.name}
              </p>
              <p className="text-[11px] text-[#c7d9ce] truncate mt-0.5">{roleLabel}</p>
            </div>)}
        </div>

        <nav className="space-y-1.5" aria-label="Workspace navigation">
          {!collapsed && (<p className="px-3 pb-1 text-[11px] font-semibold text-[#6b7063] dark:text-[#9aa396]">
              Menu
            </p>)}
          {navLinks.map((link) => {
            const Icon = link.icon;
            const active = activeTabParam === link.tab;
            return (<button key={link.tab} type="button" onClick={() => goTab(link.tab)} title={link.label} className={`w-full flex items-center gap-2.5 rounded-[14px] text-[13px] font-medium transition-all whitespace-nowrap cursor-pointer ${collapsed ? 'justify-center p-2.5' : 'px-3 py-2.5'} ${active
                    ? 'bg-[#f4f4f5] dark:bg-white/15 text-[#1c2220] dark:text-white shadow-sm font-semibold'
                    : 'text-[#393f36] dark:text-[#ced5cb] hover:bg-white/45 dark:hover:bg-white/10'}`}>
                <Icon className="w-4 h-4 shrink-0"/>
                {!collapsed && <span className="truncate">{link.label}</span>}
              </button>);
        })}
        </nav>
      </div>

      <div className="pt-3 border-t border-black/10 dark:border-white/10">
        <button type="button" onClick={() => {
            logout();
            navigate('/login');
        }} title="Logout" className={`w-full flex items-center gap-2.5 rounded-[14px] text-xs font-semibold text-[#393f36] dark:text-[#ced5cb] hover:bg-white/45 dark:hover:bg-white/10 py-2.5 px-3 transition-colors cursor-pointer ${collapsed ? 'justify-center' : ''}`}>
          <LogOut className="w-4 h-4 shrink-0"/>
          {!collapsed && <span>Logout</span>}
        </button>
      </div>
    </aside>);

    return (<>
      <div className="hidden lg:block h-[calc(100vh-2rem)] sticky top-4 shrink-0">
        {sidebarContent}
      </div>

      {mobileOpen && (<div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-black/40 backdrop-blur-xs" onClick={onCloseMobile} aria-hidden="true"/>
          <div className="relative z-10 p-3 h-full">{sidebarContent}</div>
        </div>)}
    </>);
}
