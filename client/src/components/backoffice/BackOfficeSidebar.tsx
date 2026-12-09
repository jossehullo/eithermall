'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

import { useAuth } from '@/context/AuthContext';
import { sidebarMenu } from './SidebarMenu';
import type { SidebarMenuItem } from '@/types/backoffice';

interface BackOfficeSidebarProps {
  mobileOpen?: boolean;
  onNavigate?: () => void;
}

export default function BackOfficeSidebar({
  mobileOpen = false,
  onNavigate,
}: BackOfficeSidebarProps) {
  const { user } = useAuth();
  const pathname = usePathname();

  const isAdmin = user?.role === 'admin' || user?.isAdmin === true;
  const userPermissions = user?.permissions || [];

  const [reportsOpen, setReportsOpen] = useState(true);
  const [setupOpen, setSetupOpen] = useState(true);

  const hasPermission = (permission?: string) => {
    if (isAdmin) return true;
    if (!permission) return false;
    return userPermissions.includes(permission);
  };

  const canViewItem = (item: SidebarMenuItem) => {
    if (item.adminOnly) return isAdmin;
    if (!item.permission) return true;
    return hasPermission(item.permission);
  };

  const visibleMenu = sidebarMenu
    .map(item => {
      if (item.adminOnly && !isAdmin) return null;

      if (item.permission && !hasPermission(item.permission)) {
        return null;
      }

      const visibleChildren = item.children?.filter(child => {
        if (child.adminOnly) return isAdmin;
        return hasPermission(child.permission);
      });

      if (item.children) {
        if (!visibleChildren?.length) return null;

        return {
          ...item,
          children: visibleChildren,
        };
      }

      return canViewItem(item) ? item : null;
    })
    .filter(Boolean) as SidebarMenuItem[];

  const isActive = (href?: string) => {
    if (!href) return false;

    return pathname === href || pathname.startsWith(`${href}/`);
  };

  return (
    <aside
      className={`w-64 lg:w-72 h-full bg-[#102b49] text-white flex flex-col overflow-hidden ${
        mobileOpen ? 'block' : ''
      }`}
    >
      {/* BRAND */}

      <div className="px-6 py-6 border-b border-white/10 shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-500 flex items-center justify-center font-bold text-xl shadow-lg shadow-blue-950/30">
            E
          </div>

          <div>
            <h2 className="text-lg font-bold tracking-wide">Eithermall</h2>
            <p className="text-xs text-blue-200">Retail Management</p>
          </div>
        </div>
      </div>

      {/* SECTION TITLE */}

      <div className="px-6 pt-6 pb-3 shrink-0">
        <p className="text-[10px] font-bold uppercase tracking-[2px] text-blue-300/70">
          Workspace
        </p>
      </div>

      {/* NAVIGATION */}

      <nav className="flex-1 overflow-y-auto bo-scrollbar px-3 pb-5">
        {visibleMenu.map(item => {
          const isReports = item.title === 'Reports';
          const isSetup = item.title === 'Setup';

          const isOpen = isReports ? reportsOpen : isSetup ? setupOpen : true;

          const hasActiveChild = item.children?.some(child => isActive(child.href));

          const active = isActive(item.href) || hasActiveChild;

          const icon =
            (
              {
                Dashboard: '▦',
                POS: '▣',
                Purchasing: '⇄',
                Inventory: '▤',
                Sales: '↗',
                Finance: '◈',
                Reports: '▥',
                Setup: '⚙',
              } as Record<string, string>
            )[item.title] || '•';

          return (
            <div key={item.title} className="mb-1">
              {/* PARENT */}

              {item.children ? (
                <button
                  type="button"
                  onClick={() => {
                    if (isReports) {
                      setReportsOpen(v => !v);
                    } else if (isSetup) {
                      setSetupOpen(v => !v);
                    }
                  }}
                  className={`w-full flex items-center justify-between px-4 py-3 rounded-xl text-sm font-semibold ${
                    active
                      ? 'bg-white/10 text-white'
                      : 'text-blue-100 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  <span className="flex items-center gap-3">
                    <span className="w-5 text-center text-base text-blue-300">
                      {icon}
                    </span>
                    {item.title}
                  </span>

                  <span className="text-blue-200 text-xs">{isOpen ? '▾' : '▸'}</span>
                </button>
              ) : item.href ? (
                <Link
                  href={item.href}
                  onClick={onNavigate}
                  className={`flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-semibold ${
                    active
                      ? 'bg-blue-600 text-white shadow-lg shadow-blue-950/30'
                      : 'text-blue-100 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  <span className="w-5 text-center text-base">{icon}</span>
                  {item.title}
                </Link>
              ) : (
                <div className="px-4 py-3 text-sm font-semibold text-blue-100">
                  {item.title}
                </div>
              )}

              {/* CHILDREN */}

              {item.children && isOpen && (
                <div className="ml-7 mt-1 mb-2 pl-4 border-l border-white/15 space-y-1">
                  {item.children.map(child => {
                    const childActive = isActive(child.href);

                    return (
                      <Link
                        key={child.title}
                        href={child.href!}
                        onClick={onNavigate}
                        className={`block px-3 py-2 rounded-lg text-xs ${
                          childActive
                            ? 'bg-blue-500/25 text-white font-semibold'
                            : 'text-blue-200 hover:bg-white/10 hover:text-white'
                        }`}
                      >
                        {child.title}
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </nav>

      {/* FOOTER */}

      <div className="px-5 py-4 border-t border-white/10 shrink-0">
        <p className="text-xs text-blue-300/70">Eithermall Retail ERP</p>
        <p className="text-[10px] text-blue-300/50 mt-1">Management System</p>
      </div>
    </aside>
  );
}
