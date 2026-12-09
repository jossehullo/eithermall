'use client';

import { useAuth } from '@/context/AuthContext';

interface BackOfficeTopbarProps {
  onMenuClick?: () => void;
}

export default function BackOfficeTopbar({ onMenuClick }: BackOfficeTopbarProps) {
  const { user, logout } = useAuth();

  const username = user?.username || 'User';
  const initials = username.slice(0, 2).toUpperCase();

  return (
    <header className="min-h-[68px] md:h-[76px] bg-white border-b border-slate-200 px-3 sm:px-4 md:px-6 lg:px-8 flex items-center justify-between gap-3 shrink-0">
      {/* LEFT: MOBILE MENU AND SYSTEM IDENTITY */}

      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onMenuClick}
          aria-label="Open navigation menu"
          className="md:hidden flex-shrink-0 w-10 h-10 rounded-lg border border-slate-200 text-slate-700 flex items-center justify-center hover:bg-slate-100"
        >
          <span className="text-2xl leading-none">☰</span>
        </button>

        <div className="hidden sm:flex w-10 h-10 rounded-xl bg-blue-50 items-center justify-center text-blue-600 font-bold text-lg">
          E
        </div>

        <div className="min-w-0">
          <h1 className="text-sm sm:text-base md:text-lg font-bold text-slate-800 tracking-tight">
            Eithermall Retail
          </h1>

          <p className="hidden sm:block text-xs text-slate-500 mt-0.5">
            Retail Management System
          </p>
        </div>
      </div>

      {/* RIGHT: USER PROFILE */}

      <div className="flex items-center gap-2 sm:gap-3 md:gap-5 min-w-0">
        <div className="hidden sm:flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-blue-100 text-blue-700 flex items-center justify-center font-bold text-sm">
            {initials}
          </div>

          <div className="text-right">
            <p className="text-sm font-semibold text-slate-800">{username}</p>

            <p className="text-xs text-slate-500">{user?.email}</p>
          </div>
        </div>

        {/* LOGOUT */}

        <button
          type="button"
          onClick={logout}
          className="flex items-center gap-1.5 bg-red-50 hover:bg-red-100 text-red-600 border border-red-100 px-2.5 sm:px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold whitespace-nowrap"
        >
          <span>↪</span>
          <span>Logout</span>
        </button>
      </div>
    </header>
  );
}
