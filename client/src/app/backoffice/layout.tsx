'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';

import { useAuth } from '@/context/AuthContext';

import BackOfficeSidebar from '@/components/backoffice/BackOfficeSidebar';
import BackOfficeTopbar from '@/components/backoffice/BackOfficeTopbar';

export default function BackOfficeLayout({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const router = useRouter();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    if (loading) return;

    if (!user) {
      router.replace('/login');
      return;
    }

    if (user.role !== 'staff' && user.role !== 'admin') {
      router.replace('/not-authorized');
    }
  }, [user, loading, router]);

  // Close mobile navigation when navigating to another page.
  useEffect(() => {
    setMobileMenuOpen(false);
  }, [router]);

  // Prevent background scrolling while mobile menu is open.
  useEffect(() => {
    if (!mobileMenuOpen) return;

    document.body.style.overflow = 'hidden';

    return () => {
      document.body.style.overflow = '';
    };
  }, [mobileMenuOpen]);

  if (loading) {
    return (
      <div className="backoffice-shell flex items-center justify-center h-screen">
        <div className="text-center">
          <div className="w-10 h-10 border-4 border-blue-100 border-t-blue-600 rounded-full animate-spin mx-auto mb-4" />

          <p className="text-sm font-medium text-slate-600">Loading Retail System...</p>
        </div>
      </div>
    );
  }

  if (!user || (user.role !== 'staff' && user.role !== 'admin')) {
    return null;
  }

  return (
    <div className="backoffice-shell h-dvh min-h-0 overflow-hidden">
      <div className="flex h-full min-h-0">
        {/* MOBILE SIDEBAR BACKDROP */}

        {mobileMenuOpen && (
          <button
            type="button"
            aria-label="Close navigation menu"
            onClick={() => setMobileMenuOpen(false)}
            className="fixed inset-0 z-40 bg-black/50 md:hidden"
          />
        )}

        {/* SIDEBAR */}

        <div
          className={`fixed inset-y-0 left-0 z-50 h-dvh w-64 transform transition-transform duration-300 ease-in-out md:relative md:translate-x-0 md:h-full md:shrink-0 ${
            mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
          }`}
        >
          <BackOfficeSidebar
            mobileOpen={mobileMenuOpen}
            onNavigate={() => setMobileMenuOpen(false)}
          />
        </div>

        {/* MAIN WORKSPACE */}

        <div className="flex flex-col flex-1 min-w-0 min-h-0 h-full overflow-hidden">
          {/* TOPBAR */}

          <div className="shrink-0 bg-white border-b border-slate-200">
            <BackOfficeTopbar onMenuClick={() => setMobileMenuOpen(true)} />
          </div>

          {/* PAGE CONTENT */}

          <main className="flex-1 min-h-0 min-w-0 overflow-y-auto overflow-x-hidden bo-scrollbar p-3 sm:p-4 md:p-6 lg:p-8">
            <div className="w-full max-w-[1800px] mx-auto min-w-0">{children}</div>
          </main>
        </div>
      </div>
    </div>
  );
}
