import { useEffect, useRef, useState } from 'react';
import { UserProfile } from '../types';
import { Compass, Calendar, Briefcase, LogIn, LogOut, ShieldCheck, UserRound, MessageCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { T } from '../strings';

type TabKey = 'browse' | 'guest' | 'host' | 'chat' | 'myinfo' | 'admin';

interface NavbarProps {
  currentTab: TabKey;
  setTab: (tab: TabKey) => void;
  currentUser: UserProfile | null;
  onOpenAuth: () => void;
  onLogout: () => void;
  onResetToHome?: () => void;
  guestAlert?: boolean;
  hostBadge?: number;
  isAdmin?: boolean;
  adminBadge?: number;
}

function Badge({ count, tone = 'blue' }: { count: number; tone?: 'blue' | 'rose' }) {
  if (!count) return null;
  return (
    <span
      className={`ml-0.5 min-w-[16px] h-4 px-1 inline-flex items-center justify-center rounded-full text-[9px] font-black text-white ${
        tone === 'rose' ? 'bg-rose-500' : 'bg-blue-600'
      }`}
    >
      {count > 9 ? '9+' : count}
    </span>
  );
}

export default function Navbar({
  currentTab,
  setTab,
  currentUser,
  onOpenAuth,
  onLogout,
  onResetToHome,
  guestAlert = false,
  hostBadge = 0,
  isAdmin = false,
  adminBadge = 0,
}: NavbarProps) {

  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const handleClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, [menuOpen]);

  return (
    <header className="sticky top-0 z-40 w-full bg-white/90 backdrop-blur-md border-b border-neutral-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex justify-between items-center h-16">
          {/* Logo / Brand */}
          <div
            className="cursor-pointer"
            onClick={() => (onResetToHome ? onResetToHome() : setTab('browse'))}
          >
            <span className="font-black text-black tracking-tight text-xl">IMTAM</span>
          </div>

          {/* Navigation Links (Tabs) */}
          <nav className="hidden md:flex items-center gap-1 bg-neutral-100 p-1 rounded-xl">
            <button
              onClick={() => setTab('browse')}
              className={`flex items-center gap-1.5 text-xs font-bold px-3.5 py-1.5 rounded-lg transition-colors cursor-pointer ${
                currentTab === 'browse'
                  ? 'bg-white text-[#008000] shadow-xs'
                  : 'text-neutral-500 hover:text-neutral-950'
              }`}
            >
              <Compass className="w-3.5 h-3.5" />
              {T.navbar.findListingsAndTours}
            </button>
            <button
              onClick={() => {
                if (!currentUser) {
                  onOpenAuth();
                } else {
                  setTab('guest');
                }
              }}
              className={`flex items-center gap-1.5 text-xs font-bold px-3.5 py-1.5 rounded-lg transition-colors cursor-pointer ${
                currentTab === 'guest'
                  ? 'bg-white text-[#008000] shadow-xs'
                  : 'text-neutral-500 hover:text-neutral-950'
              }`}
            >
              <Calendar className="w-3.5 h-3.5" />
              {T.navbar.myTourBookings}
              {guestAlert && (
                <span aria-label="새 알림" className="ml-0.5 w-4 h-4 inline-flex items-center justify-center rounded-full bg-rose-500 text-white text-[10px] font-black">!</span>
              )}

            </button>
            <button
              onClick={() => {
                if (!currentUser) {
                  onOpenAuth();
                } else {
                  setTab('host');
                }
              }}
              className={`flex items-center gap-1.5 text-xs font-bold px-3.5 py-1.5 rounded-lg transition-colors cursor-pointer ${
                currentTab === 'host'
                  ? 'bg-white text-[#008000] shadow-xs'
                  : 'text-neutral-500 hover:text-neutral-950'
              }`}
            >
              <Briefcase className="w-3.5 h-3.5" />
              {T.navbar.myListingsManagement}
            </button>
            <Button
              variant="ghost"
              onClick={() => currentUser ? setTab('chat') : onOpenAuth()}
              className={`h-auto gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-bold ${currentTab === 'chat' ? 'bg-background text-filter shadow-xs' : 'text-muted-foreground'}`}
            >
              <MessageCircle className="size-3.5" />
              {T.navbar.chat}
            </Button>
            <button
              onClick={() => {
                if (!currentUser) {
                  onOpenAuth();
                } else {
                  setTab('myinfo');
                }
              }}
              className={`flex items-center gap-1.5 text-xs font-bold px-3.5 py-1.5 rounded-lg transition-colors cursor-pointer ${
                currentTab === 'myinfo'
                  ? 'bg-white text-[#008000] shadow-xs'
                  : 'text-neutral-500 hover:text-neutral-950'
              }`}
            >
              <UserRound className="w-3.5 h-3.5" />
              {T.navbar.myInfo}
              <Badge count={hostBadge} tone="rose" />
            </button>
            {isAdmin && (
              <button
                onClick={() => setTab('admin')}
                className={`flex items-center gap-1.5 text-xs font-bold px-3.5 py-1.5 rounded-lg transition-colors cursor-pointer ${
                  currentTab === 'admin'
                    ? 'bg-white text-[#008000] shadow-xs'
                    : 'text-neutral-500 hover:text-neutral-950'
                }`}
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                {T.admin.tabLabel}
                <Badge count={adminBadge} tone="rose" />
              </button>
            )}
          </nav>

          {/* User profile */}
          <div className="flex items-center gap-3">
            {/* Profile widget or Login Trigger */}
            {currentUser ? (
              <div className="relative" ref={menuRef}>
                <button
                  onClick={() => setMenuOpen((v) => !v)}
                  className="rounded-full cursor-pointer transition-all"
                  aria-haspopup="menu"
                  aria-expanded={menuOpen}
                  aria-label={T.navbar.userMenuAriaLabel}
                >
                  <img
                    src={currentUser.avatar}
                    alt={currentUser.name}
                    className={`w-9 h-9 rounded-full object-cover transition-all border-[1.5px] border-black ${
                      menuOpen
                        ? 'ring-2 ring-blue-500 ring-offset-2'
                        : 'ring-1 ring-neutral-200 hover:ring-neutral-300'
                    }`}
                  />
                </button>

                {menuOpen && (
                  <div className="absolute right-0 mt-3 w-56 origin-top-right rounded-2xl bg-white shadow-[0_12px_32px_-8px_rgba(15,23,42,0.18)] border border-neutral-200/80 overflow-hidden z-50 animate-fadeIn">
                    <div className="flex items-center gap-3 px-4 py-3.5 bg-neutral-50/80">
                      <img
                        src={currentUser.avatar}
                        alt={currentUser.name}
                        className="w-9 h-9 rounded-full object-cover ring-1 ring-neutral-200"
                      />
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-neutral-900 truncate">{currentUser.name}</p>
                        <p className="text-[11px] text-neutral-500 truncate">{T.navbar.imtamMember}</p>

                      </div>
                    </div>
                    <div className="h-px bg-neutral-100" />
                    <div className="p-1.5">
                      <button
                        onClick={() => {
                          setMenuOpen(false);
                          onLogout();
                        }}
                        className="w-full text-left px-3 py-2.5 rounded-xl text-xs font-bold text-neutral-600 hover:bg-rose-50 hover:text-rose-600 flex items-center gap-2.5 cursor-pointer transition-colors"
                      >
                        <LogOut className="w-4 h-4" />
                        {T.navbar.logout}
                      </button>
                    </div>
                  </div>
                )}
              </div>

            ) : (
              <button
                onClick={onOpenAuth}
                className="bg-white border border-[#008000] text-[#008000] hover:bg-[#008000] hover:text-white text-xs font-bold py-2 px-3.5 rounded-xl cursor-pointer flex items-center gap-1.5 transition-colors"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>{T.navbar.loginSignup}</span>
              </button>
            )}
          </div>
        </div>

        {/* Mobile Sub-Navigation Links */}
        <div className="md:hidden flex justify-around border-t border-neutral-100 py-2">
          <button
            onClick={() => setTab('browse')}
            className={`flex flex-col items-center gap-0.5 text-[10px] font-bold px-2 py-1 transition-colors ${
              currentTab === 'browse' ? 'text-[#008000]' : 'text-neutral-400'
            }`}
          >
            <Compass className="w-4 h-4" />
            <span>{T.navbar.mobileListingsTours}</span>
          </button>
          <button
            onClick={() => {
              if (!currentUser) {
                onOpenAuth();
              } else {
                setTab('guest');
              }
            }}
            className={`flex flex-col items-center gap-0.5 text-[10px] font-bold px-2 py-1 transition-colors ${
              currentTab === 'guest' ? 'text-[#008000]' : 'text-neutral-400'
            }`}
          >
            <div className="relative">
              <Calendar className="w-4 h-4" />
              {guestAlert && (
                <span aria-label="새 알림" className="absolute -top-1 -right-2 w-3.5 h-3.5 inline-flex items-center justify-center rounded-full bg-rose-500 text-white text-[9px] font-black">!</span>
              )}
            </div>
            <span>{T.navbar.mobileBookingHistory}</span>

          </button>
          <button
            onClick={() => {
              if (!currentUser) {
                onOpenAuth();
              } else {
                setTab('host');
              }
            }}
            className={`flex flex-col items-center gap-0.5 text-[10px] font-bold px-2 py-1 transition-colors ${
              currentTab === 'host' ? 'text-[#008000]' : 'text-neutral-400'
            }`}
          >
            <div className="relative">
              <Briefcase className="w-4 h-4" />
            </div>
            <span>{T.navbar.mobileListingsShort}</span>
          </button>
          <Button
            variant="ghost"
            onClick={() => currentUser ? setTab('chat') : onOpenAuth()}
            className={`h-auto flex-col gap-0.5 px-2 py-1 text-[10px] font-bold ${currentTab === 'chat' ? 'text-filter' : 'text-muted-foreground'}`}
          >
            <MessageCircle className="size-4" />
            <span>{T.navbar.chat}</span>
          </Button>
          <button
            onClick={() => {
              if (!currentUser) {
                onOpenAuth();
              } else {
                setTab('myinfo');
              }
            }}
            className={`flex flex-col items-center gap-0.5 text-[10px] font-bold px-2 py-1 transition-colors ${
              currentTab === 'myinfo' ? 'text-[#008000]' : 'text-neutral-400'
            }`}
          >
            <div className="relative">
              <UserRound className="w-4 h-4" />
              {hostBadge > 0 && (
                <span className="absolute -top-1 -right-2 min-w-[14px] h-3.5 px-1 inline-flex items-center justify-center rounded-full bg-rose-500 text-white text-[8px] font-black">
                  {hostBadge > 9 ? '9+' : hostBadge}
                </span>
              )}
            </div>
            <span>{T.navbar.myInfo}</span>
          </button>
          {isAdmin && (
            <button
              onClick={() => setTab('admin')}
              className={`flex flex-col items-center gap-0.5 text-[10px] font-bold px-2 py-1 transition-colors ${
                currentTab === 'admin' ? 'text-[#008000]' : 'text-neutral-400'
              }`}
            >
              <div className="relative">
                <ShieldCheck className="w-4 h-4" />
                {adminBadge > 0 && (
                  <span className="absolute -top-1 -right-2 min-w-[14px] h-3.5 px-1 inline-flex items-center justify-center rounded-full bg-rose-500 text-white text-[8px] font-black">
                    {adminBadge > 9 ? '9+' : adminBadge}
                  </span>
                )}
              </div>
              <span>{T.admin.tabLabel}</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
