import { Fragment, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { TrendingUp, Wallet, LineChart, Boxes, Tag, Search, Download, Wallet as WalletIcon, Undo2, Receipt } from 'lucide-react';
import { useInventoryStore } from '../store/inventoryStore';
import { useCatalogStore } from '../store/catalogStore';
import { useSettingsStore } from '../store/settingsStore';
import { useAuthStore } from '../store/authStore';
import { formatCurrency, formatDateTime, pendingDuration } from '../lib/format';
import { returnMessage, invoiceKey } from '../lib/invoice';
import { getOutstandingBalance, getTotalSales, getProfit, getStockValue } from '../lib/stats';
import { exportToExcel } from '../lib/export';
import { transactionEvents, eventsOnDay, describeDay, formatDay, dayKey } from '../lib/activity';
import DayHeaderRow from '../components/ui/DayTable';
import { ACTION_STICKY, DAY_TABLE, DAY_TABLE_BOX, DAY_TH, dayStart } from '../lib/dayTable';
import PageHeader from '../components/ui/PageHeader';
import StatCard from '../components/ui/StatCard';
import Card from '../components/ui/Card';
import FilterSelect from '../components/ui/FilterSelect';
import DateFilter from '../components/ui/DateFilter';
import Button from '../components/ui/Button';
import Badge, { transactionStatusTone, conditionTone, simTypeTone } from '../components/ui/Badge';
import ProductIcon from '../components/ui/ProductIcon';
import ActionMenu from '../components/ui/ActionMenu';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import RecordPaymentModal from '../components/inventory/RecordPaymentModal';
import type { Transaction } from '../types';

const STATUS_LABEL: Record<string, string> = { with_customer: 'Outstanding', returned: 'Returned', completed: 'Completed' };

export default function TransactionsPage() {
  const navigate = useNavigate();
  const items = useInventoryStore((s) => s.items);
  const transactions = useInventoryStore((s) => s.transactions);
  const returnItem = useInventoryStore((s) => s.returnItem);
  const categories = useCatalogStore((s) => s.categories);
  const currencySymbol = useSettingsStore((s) => s.settings.currencySymbol);
  const user = useAuthStore((s) => s.currentUser());

  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('All');
  const [condition, setCondition] = useState('All');
  const [simType, setSimType] = useState('All');
  const [category, setCategory] = useState('All');
  const [day, setDay] = useState('');
  const [paymentTxn, setPaymentTxn] = useState<Transaction | null>(null);
  const [returnTarget, setReturnTarget] = useState<Transaction | null>(null);

  const stats = useMemo(
    () => ({
      totalSales: getTotalSales(transactions),
      outstanding: getOutstandingBalance(transactions),
      profit: getProfit(items, transactions),
      stock: getStockValue(items),
    }),
    [items, transactions]
  );

  // How many items each invoice holds, to label items sold together.
  const invoiceSizes = useMemo(() => {
    const m = new Map<string, number>();
    for (const t of transactions) m.set(invoiceKey(t), (m.get(invoiceKey(t)) ?? 0) + 1);
    return m;
  }, [transactions]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return transactions
      .map((t) => ({ t, dayEvents: day ? eventsOnDay(transactionEvents(t), day) : [] }))
      .filter(({ t, dayEvents }) => {
        // A chosen day shows every sale taken out, paid, completed or returned that day.
        if (day && dayEvents.length === 0) return false;
        if (status !== 'All' && t.status !== status) return false;
        if (condition !== 'All' && t.itemCondition !== condition) return false;
        if (simType !== 'All' && t.itemSimType !== simType) return false;
        if (category !== 'All' && t.itemCategory !== category) return false;
        if (!q) return true;
        return t.itemName.toLowerCase().includes(q) || t.customerName.toLowerCase().includes(q) || t.receiptNo.toLowerCase().includes(q);
      })
      // Newest first.
      .sort((a, b) => b.t.takenDate.localeCompare(a.t.takenDate));
  }, [transactions, search, status, condition, simType, category, day]);
  // Day headers: by the day the item was taken, or the chosen day.
  const rowDays = useMemo(() => filtered.map(({ t }) => day || dayKey(t.takenDate)), [filtered, day]);

  function handleExport() {
    exportToExcel(
      'gadgetstock-transactions',
      'Transactions',
      filtered.map(({ t }) => ({
        Item: t.itemName,
        Condition: t.itemCondition,
        'SIM Type': t.itemSimType ?? '',
        Category: t.itemCategory,
        Customer: t.customerName,
        'Taken Date': formatDateTime(t.takenDate),
        Paid: t.amountPaid,
        Total: t.totalAmount,
        Status: STATUS_LABEL[t.status],
        Staff: t.staffName,
      }))
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader title="Transaction" subtitle="Every sale, release and return — with running balances." />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-5">
        <StatCard label="Total Sales" value={formatCurrency(stats.totalSales, currencySymbol)} icon={TrendingUp} tone="emerald" />
        <StatCard label="Outstanding Balance" value={formatCurrency(stats.outstanding, currencySymbol)} icon={Wallet} tone="rose" />
        <StatCard label="Profit" value={formatCurrency(stats.profit, currencySymbol)} icon={LineChart} tone="brand" />
        <StatCard label="Stock cost" value={formatCurrency(stats.stock.cost, currencySymbol)} sublabel="What you paid for items in stock" icon={Boxes} tone="violet" />
        <StatCard
          label="Expected sales value"
          value={formatCurrency(stats.stock.expected, currencySymbol)}
          sublabel={
            stats.stock.unpriced > 0
              ? `Priced items only · ${stats.stock.unpriced} with no set price`
              : 'Sales price of items in stock'
          }
          icon={Tag}
          tone="emerald"
        />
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
          <FilterSelect value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="All">All Status</option>
            <option value="with_customer">Outstanding</option>
            <option value="completed">Completed</option>
            <option value="returned">Returned</option>
          </FilterSelect>
          <FilterSelect value={condition} onChange={(e) => setCondition(e.target.value)}>
            <option value="All">All Conditions</option>
            <option value="New">New</option>
            <option value="Used">Used</option>
          </FilterSelect>
          <FilterSelect value={simType} onChange={(e) => setSimType(e.target.value)}>
            <option value="All">All SIM Types</option>
            <option value="eSIM">eSIM</option>
            <option value="PS">PS</option>
          </FilterSelect>
          <FilterSelect value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="All">All Categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.name}>{c.name}</option>
            ))}
          </FilterSelect>
          <DateFilter value={day} onChange={setDay} />
          <Button variant="outline" icon={<Download size={15} />} onClick={handleExport} className="ml-auto">
            Export
          </Button>
        </div>
      </Card>

      {day && (
        <p className="-mt-2 px-1 text-sm text-ink-soft">
          <span className="font-semibold text-ink">{filtered.length}</span> {filtered.length === 1 ? 'transaction' : 'transactions'} with activity on{' '}
          <span className="font-semibold text-ink">{formatDay(day)}</span>
        </p>
      )}

      <Card padded={false}>
        <div className={DAY_TABLE_BOX}>
          <table className={DAY_TABLE}>
            <thead>
              <tr className="text-xs uppercase tracking-wide text-ink-soft">
                <th className={`${DAY_TH} px-5`}>Item</th>
                <th className={`${DAY_TH} px-5`}>Customer</th>
                <th className={`${DAY_TH} px-5`}>Taken</th>
                <th className={`${DAY_TH} px-5`}>Paid / Total</th>
                <th className={`${DAY_TH} px-5`}>Status</th>
                <th className={`${DAY_TH} px-5`}>Staff</th>
                <th className={`${DAY_TH} ${ACTION_STICKY} z-30 px-5 text-right`}>Action</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map(({ t, dayEvents }, i) => {
                const { isNew, count } = dayStart(rowDays, i);
                return (
                <Fragment key={t.id}>
                {isNew && <DayHeaderRow day={rowDays[i]} count={count} colSpan={7} noun="sale" />}
                <tr className="hover:bg-surface/60">
                  <td className="border-b border-line px-5 py-3">
                    <div className="flex items-center gap-3">
                      <ProductIcon category={t.itemCategory} size="sm" />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-ink">{t.itemName}</p>
                        <div className="mt-1 flex items-center gap-1.5">
                          <Badge tone={conditionTone(t.itemCondition)}>{t.itemCondition}</Badge>
                          {t.itemSimType && <Badge tone={simTypeTone(t.itemSimType)}>{t.itemSimType}</Badge>}
                          <span className="text-xs text-ink-faint">{t.itemCategory}</span>
                        </div>
                        {(invoiceSizes.get(invoiceKey(t)) ?? 1) > 1 && (
                          <p className="mt-1 text-[11px] text-ink-faint">
                            Invoice {t.receiptNo} · {invoiceSizes.get(invoiceKey(t))} items
                          </p>
                        )}
                      </div>
                    </div>
                  </td>
                  <td className="border-b border-line px-5 py-3 text-ink-soft">{t.customerName}</td>
                  <td className="border-b border-line px-5 py-3 text-ink-soft">
                    {formatDateTime(t.takenDate)}
                    {t.status === 'with_customer' && <p className="text-xs font-medium text-amber-600">Outstanding {pendingDuration(t.takenDate)}</p>}
                    {day && <p className="text-[11px] text-brand-600 dark:text-brand-400">On this day: {describeDay(dayEvents)}</p>}
                  </td>
                  <td className="border-b border-line px-5 py-3 text-ink">
                    {formatCurrency(t.amountPaid, currencySymbol)}
                    <span className="text-ink-faint"> / {formatCurrency(t.totalAmount, currencySymbol)}</span>
                  </td>
                  <td className="border-b border-line px-5 py-3">
                    <Badge tone={transactionStatusTone(t.status)}>{STATUS_LABEL[t.status]}</Badge>
                  </td>
                  <td className="border-b border-line px-5 py-3 text-ink-soft">{t.staffName}</td>
                  <td className={`${ACTION_STICKY} z-[5] border-b border-line bg-surface-raised px-5 py-3 text-right`}>
                    {t.status === 'with_customer' ? (
                      <ActionMenu
                        items={[
                          { label: 'Record payment', icon: WalletIcon, onClick: () => setPaymentTxn(t) },
                          { label: 'Return item', icon: Undo2, onClick: () => setReturnTarget(t) },
                        ]}
                      />
                    ) : t.status === 'completed' ? (
                      <ActionMenu items={[{ label: 'Generate receipt', icon: Receipt, onClick: () => navigate(`/receipt/${t.id}`) }]} />
                    ) : (
                      <span className="text-xs text-ink-faint">—</span>
                    )}
                  </td>
                </tr>
                </Fragment>
                );
              })}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-5 py-10 text-center text-ink-faint">
                    {day ? `No sales, payments or returns on ${formatDay(day)}.` : 'No transactions found.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>

      <RecordPaymentModal transaction={paymentTxn} onClose={() => setPaymentTxn(null)} />
      <ConfirmDialog
        open={!!returnTarget}
        title="Return item"
        message={returnMessage(transactions, returnTarget, currencySymbol)}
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
