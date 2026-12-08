'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

import { useAuth } from '@/context/AuthContext';

import BackOfficeSidebar from '@/components/backoffice/BackOfficeSidebar';
import BackOfficeTopbar from '@/components/backoffice/BackOfficeTopbar';

export default function BackOfficeLayout({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const router = useRouter();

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
    <div className="backoffice-shell h-full min-h-0 overflow-hidden">
      <div className="flex h-full min-h-0">
        {/* SIDEBAR */}

        <div className="h-full shrink-0 overflow-hidden">
          <BackOfficeSidebar />
        </div>

        {/* MAIN WORKSPACE */}

        <div className="flex flex-col flex-1 min-w-0 min-h-0 h-full overflow-hidden">
          {/* TOPBAR */}

          <div className="shrink-0 bg-white border-b border-slate-200">
            <BackOfficeTopbar />
          </div>

          {/* PAGE CONTENT */}

          <main className="flex-1 min-h-0 overflow-y-auto bo-scrollbar p-4 md:p-6 lg:p-8">
            <div className="w-full max-w-[1800px] mx-auto">{children}</div>
          </main>
        </div>
      </div>
    </div>
  );
}
