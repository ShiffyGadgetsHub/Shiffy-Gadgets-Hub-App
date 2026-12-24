import { useMemo, useState } from 'react';
import { AlertCircle, Wallet, Clock, Users, Search, WalletCards, Undo2, Eye } from 'lucide-react';
import { useInventoryStore } from '../store/inventoryStore';
import { useAuthStore } from '../store/authStore';
import { useSettingsStore } from '../store/settingsStore';
import { formatCurrency, formatDateTime, pendingDuration } from '../lib/format';
import { transactionEvents, eventsOnDay, describeDay, formatDay } from '../lib/activity';
import PageHeader from '../components/ui/PageHeader';
import StatCard from '../components/ui/StatCard';
import Card from '../components/ui/Card';
import DateFilter from '../components/ui/DateFilter';
import Badge, { conditionTone, paymentStatusTone, simTypeTone } from '../components/ui/Badge';
import ProductIcon from '../components/ui/ProductIcon';
import ActionMenu from '../components/ui/ActionMenu';
import EmptyState from '../components/ui/EmptyState';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import RecordPaymentModal from '../components/inventory/RecordPaymentModal';
import type { Transaction } from '../types';

export default function OutstandingPage() {
  const transactions = useInventoryStore((s) => s.transactions);
  const returnItem = useInventoryStore((s) => s.returnItem);
  const currencySymbol = useSettingsStore((s) => s.settings.currencySymbol);
  const user = useAuthStore((s) => s.currentUser());

  const [search, setSearch] = useState('');
  const [day, setDay] = useState('');
  const [paymentTxn, setPaymentTxn] = useState<Transaction | null>(null);
  const [returnTarget, setReturnTarget] = useState<Transaction | null>(null);

  const outstanding = useMemo(() => transactions.filter((t) => t.status === 'with_customer'), [transactions]);

  const stats = useMemo(() => {
    const balance = outstanding.reduce((sum, t) => sum + (t.totalAmount - t.amountPaid), 0);
    const unpaid = outstanding.filter((t) => t.paymentStatus === 'unpaid').length;
    const partial = outstanding.filter((t) => t.paymentStatus === 'partial').length;
    return { count: outstanding.length, balance, unpaid, partial };
  }, [outstanding]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return outstanding
      .map((t) => ({ t, dayEvents: day ? eventsOnDay(transactionEvents(t), day) : [] }))
      .filter(({ t, dayEvents }) => {
        // A chosen day shows items taken out or paid towards that day.
        if (day && dayEvents.length === 0) return false;
        return !q || t.itemName.toLowerCase().includes(q) || t.customerName.toLowerCase().includes(q) || t.receiptNo.toLowerCase().includes(q);
      })
      .sort((a, b) => b.t.takenDate.localeCompare(a.t.takenDate)); // newest first
  }, [outstanding, search, day]);

  return (
    <div className="space-y-5">
      <PageHeader title="Outstanding" subtitle="Every item out with a customer that still has a balance owing." />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Outstanding Deals" value={stats.count} icon={Clock} tone="amber" />
        <StatCard label="Outstanding Balance" value={formatCurrency(stats.balance, currencySymbol)} icon={Wallet} tone="rose" />
        <StatCard label="Fully Unpaid" value={stats.unpaid} icon={AlertCircle} tone="rose" />
        <StatCard label="Partially Paid" value={stats.partial} icon={WalletCards} tone="pink" />
      </div>

      <Card>
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative min-w-[200px] flex-1">
            <Search size={15} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-faint" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search item, customer or receipt no…"
              className="h-10 w-full rounded-lg border border-line bg-surface-soft pl-9 pr-3 text-sm text-ink outline-none focus:border-brand-400"
            />
          </div>
          <DateFilter value={day} onChange={setDay} />
        </div>
      </Card>

      {day && (
        <p className="-mt-2 px-1 text-sm text-ink-soft">
          <span className="font-semibold text-ink">{filtered.length}</span> outstanding {filtered.length === 1 ? 'deal' : 'deals'} with activity on{' '}
          <span className="font-semibold text-ink">{formatDay(day)}</span>
        </p>
      )}

      {filtered.length === 0 ? (
        day ? (
          <EmptyState icon={Users} title="Nothing on this day" message={`No outstanding item was taken out or paid towards on ${formatDay(day)}.`} />
        ) : (
          <EmptyState icon={Users} title="Nothing outstanding" message="Every item taken out has been fully paid or returned." />
        )
      ) : (
        <Card padded={false}>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b-2 border-line bg-surface text-xs uppercase tracking-wide text-ink-soft">
                  <th className="px-5 py-3 font-semibold">Item</th>
                  <th className="px-5 py-3 font-semibold">Customer</th>
                  <th className="px-5 py-3 font-semibold">Taken</th>
                  <th className="px-5 py-3 font-semibold">Paid / Total</th>
                  <th className="px-5 py-3 font-semibold">Balance</th>
                  <th className="px-5 py-3 font-semibold">Status</th>
                  <th className="px-5 py-3 font-semibold">Staff</th>
                  <th className="px-5 py-3 text-right font-semibold">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {filtered.map(({ t, dayEvents }) => (
                  <tr key={t.id} className="hover:bg-surface/60">
                    <td className="px-5 py-3">
                      <div className="flex items-center gap-3">
                        <ProductIcon category={t.itemCategory} size="sm" />
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-ink">{t.itemName}</p>
                          <div className="mt-1 flex items-center gap-1.5">
                            <Badge tone={conditionTone(t.itemCondition)}>{t.itemCondition}</Badge>
                            {t.itemSimType && <Badge tone={simTypeTone(t.itemSimType)}>{t.itemSimType}</Badge>}
                            <span className="text-xs text-ink-faint">{t.itemCategory}</span>
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="px-5 py-3 text-ink-soft">
                      {t.customerName}
                      {t.customerPhone && <p className="text-xs text-ink-faint">{t.customerPhone}</p>}
                    </td>
                    <td className="px-5 py-3 text-ink-soft">
                      {formatDateTime(t.takenDate)}
                      <p className="text-xs font-medium text-amber-600">Outstanding {pendingDuration(t.takenDate)}</p>
                      {day && <p className="text-[11px] text-brand-600 dark:text-brand-400">On this day: {describeDay(dayEvents)}</p>}
                    </td>
                    <td className="px-5 py-3 text-ink">
                      {formatCurrency(t.amountPaid, currencySymbol)}
                      <span className="text-ink-faint"> / {formatCurrency(t.totalAmount, currencySymbol)}</span>
                    </td>
                    <td className="px-5 py-3 font-semibold text-rose-600">{formatCurrency(t.totalAmount - t.amountPaid, currencySymbol)}</td>
                    <td className="px-5 py-3">
                      <div className="flex flex-col gap-1">
                        <Badge tone="amber">Outstanding</Badge>
                        <Badge tone={paymentStatusTone(t.paymentStatus)}>{t.paymentStatus === 'partial' ? 'Partial payment' : 'Unpaid'}</Badge>
                      </div>
                    </td>
                    <td className="px-5 py-3 text-ink-soft">{t.staffName}</td>
                    <td className="px-5 py-3 text-right">
                      <ActionMenu
                        items={[
                          { label: 'View invoice', icon: Eye, onClick: () => window.open(`/receipt/${t.id}`, '_blank') },
                          { label: 'Record payment', icon: Wallet, onClick: () => setPaymentTxn(t) },
                          { label: 'Return item', icon: Undo2, onClick: () => setReturnTarget(t) },
                        ]}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <RecordPaymentModal transaction={paymentTxn} onClose={() => setPaymentTxn(null)} />
      <ConfirmDialog
        open={!!returnTarget}
        title="Return item"
        message={`Are you sure ${returnTarget?.customerName} is returning "${returnTarget?.itemName}"?`}
        confirmLabel="Yes"
        cancelLabel="No"
        onCancel={() => setReturnTarget(null)}
        onConfirm={() => {
          if (returnTarget) returnItem(returnTarget.id, user?.name ?? 'Staff');
          setReturnTarget(null);
        }}
      />
    </div>
  );
}
