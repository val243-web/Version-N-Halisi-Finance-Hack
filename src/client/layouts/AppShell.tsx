import React from 'react';
import {
  Bell,
  ClipboardList,
  FolderKanban,
  Home,
  LogOut,
  ShieldCheck,
  User,
  Wallet,
} from 'lucide-react';
import { FoundCreditLogo } from '../components/ui/Logo.tsx';

export type AppRoute =
  | 'dashboard'
  | 'projects'
  | 'project-new'
  | 'project-detail'
  | 'credit-request'
  | 'evaluation'
  | 'credits'
  | 'identity'
  | 'notifications'
  | 'profile';

interface AppShellProps {
  activeTab: 'dashboard' | 'projects' | 'notifications' | 'profile';
  unreadCount: number;
  userName: string;
  onNavigate: (route: AppRoute) => void;
  onLogout: () => void;
  children: React.ReactNode;
}

export const AppShell: React.FC<AppShellProps> = ({
  activeTab,
  unreadCount,
  userName,
  onNavigate,
  onLogout,
  children,
}) => {
  const desktopNavItems: Array<{
    id: AppRoute;
    tabMatch: AppShellProps['activeTab'] | 'other';
    label: string;
    icon: React.ReactNode;
  }> = [
    {
      id: 'dashboard',
      tabMatch: 'dashboard',
      label: 'Accueil',
      icon: <Home className="w-5 h-5" />,
    },
    {
      id: 'projects',
      tabMatch: 'projects',
      label: 'Mes projets',
      icon: <FolderKanban className="w-5 h-5" />,
    },
    {
      id: 'credit-request',
      tabMatch: 'other',
      label: 'Demande de crédit',
      icon: <ClipboardList className="w-5 h-5" />,
    },
    {
      id: 'credits',
      tabMatch: 'other',
      label: 'Crédits & Suivi',
      icon: <Wallet className="w-5 h-5" />,
    },
    {
      id: 'identity',
      tabMatch: 'other',
      label: 'Identité Halisi',
      icon: <ShieldCheck className="w-5 h-5" />,
    },
    {
      id: 'notifications',
      tabMatch: 'notifications',
      label: unreadCount > 0 ? `Notifications (${unreadCount})` : 'Notifications',
      icon: <Bell className="w-5 h-5" />,
    },
    {
      id: 'profile',
      tabMatch: 'profile',
      label: 'Mon profil',
      icon: <User className="w-5 h-5" />,
    },
  ];

  const mobileTabs: Array<{
    id: AppShellProps['activeTab'];
    label: string;
    icon: React.ReactNode;
    badge?: number;
  }> = [
    { id: 'dashboard', label: 'Accueil', icon: <Home className="w-5 h-5" /> },
    { id: 'projects', label: 'Projets', icon: <FolderKanban className="w-5 h-5" /> },
    {
      id: 'notifications',
      label: 'Notifications',
      icon: <Bell className="w-5 h-5" />,
      badge: unreadCount,
    },
    { id: 'profile', label: 'Profil', icon: <User className="w-5 h-5" /> },
  ];

  return (
    <div className="min-h-screen bg-[#F8F9FA] text-[#171717] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 bg-white border-r border-[#E8E8E8] sticky top-0 h-screen shrink-0">
        <div className="px-6 py-6 border-b border-[#E8E8E8] flex items-center justify-center">
          <button
            type="button"
            onClick={() => onNavigate('dashboard')}
            className="cursor-pointer focus-visible:outline-none"
          >
            <FoundCreditLogo variant="bordeaux" size="sm" />
          </button>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto" aria-label="Navigation principale">
          {desktopNavItems.map((item) => {
            const isActive = item.tabMatch === activeTab;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className={`w-full min-h-[44px] px-3.5 py-2.5 rounded-xl flex items-center gap-3 text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  isActive
                    ? 'bg-[#FAF4F5] text-[#8B1E3F]'
                    : 'text-[#777777] hover:bg-[#F8F9FA] hover:text-[#171717]'
                }`}
              >
                {item.icon}
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-[#E8E8E8] space-y-3">
          <div className="flex items-center gap-3 px-2">
            <img
              src="/src/assets/images/entrepreneur_avatar_1796282047457.jpg"
              alt={userName}
              referrerPolicy="no-referrer"
              className="w-9 h-9 rounded-full object-cover border border-[#E8E8E8] bg-[#FAF4F5]"
            />
            <div className="min-w-0">
              <p className="text-sm font-medium text-[#171717] truncate">{userName}</p>
              <p className="text-xs text-[#777777]">Entrepreneur</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onLogout}
            className="w-full min-h-[44px] px-3.5 py-2 rounded-xl flex items-center gap-2.5 text-sm font-medium text-[#777777] hover:bg-[#FAF4F5] hover:text-[#8B1E3F] transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>Se déconnecter</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        <main className="flex-1 w-full max-w-6xl mx-auto pb-24 lg:pb-10">
          {children}
        </main>
      </div>

      {/* Mobile Fixed Bottom Navigation (4 tabs matching mockup) */}
      <nav
        aria-label="Navigation mobile"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white border-t border-[#E8E8E8] shadow-[0_-2px_10px_rgba(23,23,23,0.05)]"
      >
        <div className="grid grid-cols-4 h-16 max-w-lg mx-auto">
          {mobileTabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onNavigate(tab.id)}
                className={`relative flex flex-col items-center justify-center min-h-[44px] gap-0.5 cursor-pointer transition-colors ${
                  active ? 'text-[#8B1E3F]' : 'text-[#777777] hover:text-[#171717]'
                }`}
              >
                <div className="relative">
                  {tab.icon}
                  {tab.badge && tab.badge > 0 ? (
                    <span className="absolute -top-1 -right-1.5 w-4 h-4 rounded-full bg-[#8B1E3F] text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                      {tab.badge > 9 ? '9+' : tab.badge}
                    </span>
                  ) : null}
                </div>
                <span className="text-[11px] font-medium whitespace-nowrap">
                  {tab.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
};
