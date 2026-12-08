'use client';

import { usePathname } from 'next/navigation';

import { AuthProvider } from '@/context/AuthContext';
import { CartProvider } from '@/context/CartContext';

import RightNavbar from '@/components/navigation/RightNavbar';

export default function ClientRoot({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();

  const hideNav = pathname === '/' || pathname === '/login' || pathname === '/register';

  const isBackoffice = pathname.startsWith('/backoffice');

  return (
    <AuthProvider>
      <CartProvider>
        {!hideNav && <RightNavbar />}

        <main
          suppressHydrationWarning
          className={
            hideNav
              ? ''
              : isBackoffice
                ? 'h-screen pt-[70px] overflow-hidden'
                : 'pt-[110px]'
          }
        >
          {children}
        </main>
      </CartProvider>
    </AuthProvider>
  );
}
