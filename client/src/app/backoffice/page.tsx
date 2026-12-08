'use client';

const dashboardCards = [
  {
    title: "Today's Sales",
    value: 'KSh 0.00',
    description: 'Sales recorded today',
    icon: '↗',
    color: 'blue',
  },
  {
    title: 'Cash In Drawer',
    value: 'KSh 0.00',
    description: 'Current cash position',
    icon: '▣',
    color: 'emerald',
  },
  {
    title: 'Low Stock Items',
    value: '0',
    description: 'Items requiring attention',
    icon: '▤',
    color: 'orange',
  },
  {
    title: 'Pending Purchases',
    value: '0',
    description: 'Purchases awaiting completion',
    icon: '◷',
    color: 'violet',
  },
];

const colorStyles: Record<string, string> = {
  blue: 'bg-blue-50 text-blue-600',
  emerald: 'bg-emerald-50 text-emerald-600',
  orange: 'bg-orange-50 text-orange-600',
  violet: 'bg-violet-50 text-violet-600',
};

function DashboardCard({
  title,
  value,
  description,
  icon,
  color,
}: {
  title: string;
  value: string;
  description: string;
  icon: string;
  color: string;
}) {
  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm hover:shadow-md transition-shadow">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-sm font-medium text-slate-500">{title}</p>

          <h2 className="text-2xl lg:text-3xl font-bold text-slate-800 mt-3 tracking-tight">
            {value}
          </h2>
        </div>

        <div
          className={`w-11 h-11 rounded-xl flex items-center justify-center text-xl font-bold ${colorStyles[color]}`}
        >
          {icon}
        </div>
      </div>

      <p className="text-xs text-slate-400 mt-4">{description}</p>
    </div>
  );
}

export default function BackOfficeDashboard() {
  return (
    <div className="space-y-7">
      {/* PAGE HEADING */}

      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-blue-600 mb-2">
            Overview
          </p>

          <h1 className="text-2xl md:text-3xl font-bold text-slate-800 tracking-tight">
            Retail Dashboard
          </h1>

          <p className="text-sm text-slate-500 mt-2">
            Welcome to the Eithermall Retail Management System.
          </p>
        </div>

        <div className="flex items-center gap-2 bg-white border border-slate-200 rounded-xl px-4 py-3 shadow-sm">
          <span className="text-blue-600">▦</span>
          <span className="text-sm font-medium text-slate-600">Business Overview</span>
        </div>
      </div>

      {/* KPI CARDS */}

      <section>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-base font-bold text-slate-700">Business Summary</h2>

          <span className="text-xs text-slate-400">Today's snapshot</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 lg:gap-5">
          {dashboardCards.map(card => (
            <DashboardCard key={card.title} {...card} />
          ))}
        </div>
      </section>

      {/* WORKSPACE INTRODUCTION */}

      <section className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
        <div className="p-6 md:p-8">
          <div className="flex flex-col md:flex-row md:items-center gap-5">
            <div className="w-14 h-14 shrink-0 rounded-2xl bg-blue-50 flex items-center justify-center text-2xl text-blue-600">
              ◈
            </div>

            <div className="flex-1">
              <h2 className="text-lg font-bold text-slate-800">
                Your Retail Operations Workspace
              </h2>

              <p className="text-sm text-slate-500 mt-2 leading-6">
                Manage your retail operations from one central location. Access
                purchasing, inventory, point of sale, sales, finance and business reports
                using the navigation panel.
              </p>
            </div>
          </div>

          <div className="border-t border-slate-100 mt-6 pt-5 grid grid-cols-1 sm:grid-cols-3 gap-5">
            <div>
              <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
                Purchasing
              </p>
              <p className="text-sm font-medium text-slate-700 mt-2">
                Manage suppliers and purchases
              </p>
            </div>

            <div>
              <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
                Inventory
              </p>
              <p className="text-sm font-medium text-slate-700 mt-2">
                Manage products and stock
              </p>
            </div>

            <div>
              <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
                Finance
              </p>
              <p className="text-sm font-medium text-slate-700 mt-2">
                Manage business finances
              </p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
