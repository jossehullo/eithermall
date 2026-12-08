'use client';

import { useAuth } from '@/context/AuthContext';

export default function BackOfficeTopbar() {
  const { user, logout } = useAuth();

  const username = user?.username || 'User';
  const initials = username.slice(0, 2).toUpperCase();

  return (
    <header className="h-[76px] bg-white border-b border-slate-200 px-4 md:px-6 lg:px-8 flex items-center justify-between gap-4 shrink-0">
      {/* LEFT: SYSTEM IDENTITY */}

      <div className="flex items-center gap-3 min-w-0">
        <div className="hidden sm:flex w-10 h-10 rounded-xl bg-blue-50 items-center justify-center text-blue-600 font-bold text-lg">
          E
        </div>

        <div className="min-w-0">
          <h1 className="text-base md:text-lg font-bold text-slate-800 tracking-tight">
            Eithermall Retail
          </h1>

          <p className="text-xs text-slate-500 mt-0.5">Retail Management System</p>
        </div>
      </div>

      {/* RIGHT: USER PROFILE */}

      <div className="flex items-center gap-3 md:gap-5">
        <div className="hidden sm:flex items-center gap-3">
          {/* USER AVATAR */}

          <div className="w-10 h-10 rounded-full bg-blue-100 text-blue-700 flex items-center justify-center font-bold text-sm">
            {initials}
          </div>

          {/* USER DETAILS */}

          <div className="text-right">
            <p className="text-sm font-semibold text-slate-800">{username}</p>

            <p className="text-xs text-slate-500">{user?.email}</p>
          </div>
        </div>

        {/* LOGOUT */}

        <button
          type="button"
          onClick={logout}
          className="flex items-center gap-2 bg-red-50 hover:bg-red-100 text-red-600 border border-red-100 px-3 md:px-4 py-2.5 rounded-xl text-sm font-semibold"
        >
          <span>↪</span>
          <span>Logout</span>
        </button>
      </div>
    </header>
  );
}
