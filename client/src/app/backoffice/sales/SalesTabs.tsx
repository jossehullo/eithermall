'use client';

import { useEffect, useState } from 'react';

import { useAuth } from '@/context/AuthContext';

import SalesOverview from './SalesOverview';
import SalesInvoicesTab from './SalesInvoicesTab';
import SalesPaymentsTab from './SalesPaymentsTab';
import SalesProductsTab from './SalesProductsTab';
import SalesOutsourcedTab from './SalesOutsourcedTab';
import SalesReturnsTab from './SalesReturnsTab';

type Props = {
  data: any;
  selectedDate: string;
};

export default function SalesTabs({ data, selectedDate }: Props) {
  const [activeTab, setActiveTab] = useState('Overview');

  const { user } = useAuth();

  const isAdmin = user?.role === 'admin';

  const hasPermission = (permission: string) => {
    if (isAdmin) return true;

    return user?.permissions?.includes(permission) ?? false;
  };

  const canViewReturns = hasPermission('sales.return');

  useEffect(() => {
    if (activeTab === 'Returns' && !canViewReturns) {
      setActiveTab('Overview');
    }
  }, [activeTab, canViewReturns]);

  const tabs = [
    'Overview',
    'Invoices',
    'Payments',
    'Sold Products',
    'Outsourced',
    ...(canViewReturns ? ['Returns'] : []),
  ];

  return (
    <div className="space-y-6">
      {/* Tabs */}
      <div className="flex gap-2 overflow-x-auto border-b">
        {tabs.map(tab => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            className={`whitespace-nowrap border-b-2 px-4 py-2 ${
              activeTab === tab
                ? 'border-blue-600 font-semibold text-blue-600'
                : 'border-transparent'
            }`}
          >
            {tab}
          </button>
        ))}
      </div>

      {/* Content */}
      {activeTab === 'Overview' && (
        <SalesOverview data={data} selectedDate={selectedDate} />
      )}

      {activeTab === 'Invoices' && <SalesInvoicesTab data={data} />}

      {activeTab === 'Payments' && (
        <SalesPaymentsTab data={data} selectedDate={selectedDate} />
      )}

      {activeTab === 'Sold Products' && <SalesProductsTab items={data?.sales ?? []} />}

      {activeTab === 'Outsourced' && (
        <SalesOutsourcedTab items={data?.outsourcedItems ?? []} />
      )}

      {activeTab === 'Returns' && canViewReturns && <SalesReturnsTab />}
    </div>
  );
}
