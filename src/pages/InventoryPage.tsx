import { Fragment, useMemo, useState, type KeyboardEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Boxes, Clock, CheckCircle2, Search, Plus, ShoppingCart, Eye, Edit2, Trash2, PackageX, Wallet, Undo2, Receipt } from 'lucide-react';
import { useInventoryStore } from '../store/inventoryStore';
import { useCatalogStore } from '../store/catalogStore';
import { useSettingsStore } from '../store/settingsStore';
import { useAuthStore } from '../store/authStore';
import { useToastStore } from '../store/toastStore';
import { formatSalesPrice, formatDateTime } from '../lib/format';
import { returnMessage } from '../lib/invoice';
import { getItemsInStock, getCompletedTransactions, getItemTransaction } from '../lib/stats';
import { itemEvents, latestEvent, eventsOnDay, describeDay, formatDay, transactionsByItem, dayKey, todayKey } from '../lib/activity';
import { isEidCode } from '../lib/scanCodes';
import { useBasePath, useIsStaffView } from '../lib/useBasePath';
import PageHeader from '../components/ui/PageHeader';
import StatCard from '../components/ui/StatCard';
import Card from '../components/ui/Card';
import Button from '../components/ui/Button';
import FilterSelect from '../components/ui/FilterSelect';
import DateFilter from '../components/ui/DateFilter';
import Badge, { itemStatusTone, conditionTone, simTypeTone } from '../components/ui/Badge';
import ProductIcon from '../components/ui/ProductIcon';
import ActionMenu from '../components/ui/ActionMenu';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import EmptyState from '../components/ui/EmptyState';
import ReleaseItemModal from '../components/inventory/ReleaseItemModal';
import RecordPaymentModal from '../components/inventory/RecordPaymentModal';
import EditItemModal from '../components/inventory/EditItemModal';
import AddSaleModal from '../components/inventory/AddSaleModal';
import type { InventoryItem, Transaction } from '../types';

const STATUS_LABEL: Record<string, string> = { in_stock: 'In Stock', out: 'Out / Outstanding', sold: 'Sold' };

const TH = 'sticky top-0 z-20 h-10 border-b-2 border-line bg-surface px-3 font-semibold';
const TD = 'border-b border-line px-3 py-3 group-hover:bg-surface/60';

/** "Today · Sat, Jan 2, 2027", "Yesterday · …", or just the date. */
function dayLabel(day: string): string {
  const today = todayKey();
  const y = new Date();
  y.setDate(y.getDate() - 1);
  const yesterday = dayKey(y.toISOString());
  const date = formatDay(day);
  return day === today ? `Today · ${date}` : day === yesterday ? `Yesterday · ${date}` : date;
}

export default function InventoryPage() {
  const navigate = useNavigate();
  const base = useBasePath();
  const isStaff = useIsStaffView();
  const [params, setParams] = useSearchParams();
  const items = useInventoryStore((s) => s.items);
  const transactions = useInventoryStore((s) => s.transactions);
  const deleteItem = useInventoryStore((s) => s.deleteItem);
  const returnItem = useInventoryStore((s) => s.returnItem);
  const categories = useCatalogStore((s) => s.categories);
  const currencySymbol = useSettingsStore((s) => s.settings.currencySymbol);
  const user = useAuthStore((s) => s.currentUser());

  const [search, setSearch] = useState(params.get('q') ?? '');
  const [category, setCategory] = useState('All');
  const [condition, setCondition] = useState('All');
  const [simType, setSimType] = useState('All');
  const [status, setStatus] = useState('All');
  const [day, setDay] = useState('');

  const [releaseItem, setReleaseItem] = useState<InventoryItem | null>(null);
  const [paymentItem, setPaymentItem] = useState<InventoryItem | null>(null);
  const [editItem, setEditItem] = useState<InventoryItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<InventoryItem | null>(null);
  const [returnTarget, setReturnTarget] = useState<Transaction | null>(null);
  const [addSaleOpen, setAddSaleOpen] = useState(false);

  function setSearchValue(value: string) {
    setSearch(value);
    setParams((p) => {
      if (value) p.set('q', value);
      else p.delete('q');
      return p;
    });
  }

  function handleSearchKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key !== 'Enter') return;
    const q = search.trim();
    if (q && isEidCode(q)) {
      useToastStore.getState().push({
        tone: 'warning',
        title: 'Wrong barcode scanned',
        message: 'That looks like an EID number. This search only matches by serial number or IMEI — scan one of those barcodes instead.',
      });
      setSearchValue('');
    }
  }

  const stats = useMemo(() => {
    const breakdown = <T,>(list: T[], condition: (x: T) => 'New' | 'Used') => {
      const newCount = list.filter((x) => condition(x) === 'New').length;
      return { total: list.length, newCount, usedCount: list.length - newCount };
    };
    return {
      inStock: breakdown(getItemsInStock(items), (i) => i.condition),
      pending: breakdown(
        items.filter((i) => i.status === 'out'),
        (i) => i.condition
      ),
      sold: breakdown(getCompletedTransactions(transactions), (t) => t.itemCondition),
    };
  }, [items, transactions]);

  const byItem = useMemo(() => transactionsByItem(transactions), [transactions]);

  // Newest first, by the latest thing that happened to each unit (added,
  // taken out, paid, sold, returned) — with any filter, status or date.
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items
      .map((item) => {
        const events = itemEvents(item, byItem.get(item.id) ?? []);
        const dayEvents = day ? eventsOnDay(events, day) : [];
        const latest = latestEvent(events);
        return { item, latest, dayEvents, sortDate: dayEvents.length ? dayEvents[dayEvents.length - 1].date : latest.date };
      })
      .filter(({ item, dayEvents }) => {
        if (day && dayEvents.length === 0) return false;
        if (category !== 'All' && item.category !== category) return false;
        if (condition !== 'All' && item.condition !== condition) return false;
        if (simType !== 'All' && item.simType !== simType) return false;
        if (status !== 'All' && item.status !== status) return false;
        if (!q) return true;
        const txn = getItemTransaction(transactions, item.id);
        return (
          item.name.toLowerCase().includes(q) ||
          item.serialNumber.toLowerCase().includes(q) ||
          (item.imei ?? '').toLowerCase().includes(q) ||
          (txn?.customerName ?? '').toLowerCase().includes(q) ||
          item.supplier.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.sortDate.localeCompare(a.sortDate));
  }, [items, byItem, transactions, search, category, condition, simType, status, day]);

  // When searching by supplier, say so above the table and show the supplier
  // under each item; otherwise the table looks exactly as before.
  const searchQ = search.trim().toLowerCase();
  const supplierMatches = searchQ ? filtered.map((r) => r.item).filter((i) => i.supplier.toLowerCase().includes(searchQ)) : [];
  const matchedSuppliers = [...new Set(supplierMatches.map((i) => i.supplier.trim()))];

  return (
    <div className="space-y-5">
      <PageHeader title="Inventory" subtitle="Every unit you've ever stocked, tracked by serial number." />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard label="Items in Stock" value={stats.inStock.total} sublabel={`${stats.inStock.newCount} New · ${stats.inStock.usedCount} Used`} icon={Boxes} tone="brand" />
        <StatCard label="Out / Outstanding return" value={stats.pending.total} sublabel={`${stats.pending.newCount} New · ${stats.pending.usedCount} Used`} icon={Clock} tone="amber" />
        <StatCard label="Item Sold" value={stats.sold.total} sublabel={`${stats.sold.newCount} New · ${stats.sold.usedCount} Used`} icon={CheckCircle2} tone="emerald" />
      </div>

      <Card>
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative min-w-[200px] flex-1">
            <Search size={15} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-faint" />
            <input
              value={search}
              onChange={(e) => setSearchValue(e.target.value)}
              onKeyDown={handleSearchKeyDown}
              placeholder="Search or scan name, serial, IMEI, customer or supplier…"
              className="h-10 w-full rounded-lg border border-line bg-surface-soft pl-9 pr-3 text-sm text-ink outline-none focus:border-brand-400"
            />
          </div>
          <FilterSelect value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="All">All Categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.name}>{c.name}</option>
            ))}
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
          <FilterSelect value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="All">All Status</option>
            <option value="in_stock">In Stock</option>
            <option value="out">Out / Outstanding</option>
            <option value="sold">Sold</option>
          </FilterSelect>
          <DateFilter value={day} onChange={setDay} />
          <div className="ml-auto flex items-center gap-2">
            <Button variant="outline" icon={<ShoppingCart size={15} />} onClick={() => setAddSaleOpen(true)}>
              Add Sales
            </Button>
            <Button variant="dark" icon={<Plus size={15} />} onClick={() => navigate(`${base}/add-stock`)}>
              Add Stock
            </Button>
          </div>
        </div>
      </Card>

      {day && (
        <p className="-mt-2 px-1 text-sm text-ink-soft">
          <span className="font-semibold text-ink">{filtered.length}</span> {filtered.length === 1 ? 'item' : 'items'} with activity on{' '}
          <span className="font-semibold text-ink">{formatDay(day)}</span>
        </p>
      )}

      {supplierMatches.length > 0 && (
        <p className="-mt-2 px-1 text-sm text-ink-soft">
          <span className="font-semibold text-ink">{supplierMatches.length}</span>{' '}
          {supplierMatches.length === 1 ? 'item' : 'items'} taken from{' '}
          <span className="font-semibold text-ink">
            {matchedSuppliers.length <= 3 ? matchedSuppliers.join(', ') : `${matchedSuppliers.length} suppliers`}
          </span>
          {supplierMatches.length !== filtered.length && ` · ${filtered.length - supplierMatches.length} other matches`}
        </p>
      )}

      {filtered.length === 0 ? (
        <EmptyState
          icon={PackageX}
          title="No items found"
          message={day ? `Nothing was added, taken out, paid for, sold or returned on ${formatDay(day)}.` : 'Try adjusting your search or filters, or add new stock to get started.'}
        />
      ) : (
        <Card padded={false}>
          {/* Scrolls inside the card so the column and day headers can stay pinned at the top. */}
          <div className="max-h-[calc(100vh-12rem)] min-h-[16rem] overflow-auto rounded-2xl">
            <table className="w-full border-separate border-spacing-0 text-left text-sm">
              <thead>
                <tr className="text-xs uppercase tracking-wide text-ink-soft">
                  {['Product Name', 'Condition', 'SIM', 'Serial No.', 'Color', 'Price', 'Status', 'Taken By'].map((h) => (
                    <th key={h} className={`${TH} whitespace-nowrap`}>
                      {h}
                    </th>
                  ))}
                  <th className={`${TH} right-0 z-30 text-right shadow-[-6px_0_8px_-6px_rgba(0,0,0,0.15)]`}>Action</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map(({ item, latest, dayEvents, sortDate }, rowIndex) => {
                  // A day header above the first item of each day: Today, Yesterday, then dates.
                  const rowDay = dayKey(sortDate);
                  const newDay = rowIndex === 0 || dayKey(filtered[rowIndex - 1].sortDate) !== rowDay;
                  const dayCount = newDay ? filtered.filter((r) => dayKey(r.sortDate) === rowDay).length : 0;
                  const txn = getItemTransaction(transactions, item.id);
                  const editDeleteItems = isStaff
                    ? []
                    : [
                        { label: 'Edit', icon: Edit2, onClick: () => setEditItem(item) },
                        { label: 'Delete', icon: Trash2, onClick: () => setDeleteTarget(item), danger: true },
                      ];
                  const menuItems =
                    item.status === 'in_stock'
                      ? [
                          { label: 'View details', icon: Eye, onClick: () => navigate(`${base}/inventory/${item.id}`) },
                          { label: 'Release item', icon: PackageX, onClick: () => setReleaseItem(item) },
                          ...editDeleteItems,
                        ]
                      : item.status === 'out'
                      ? [
                          { label: 'View details', icon: Eye, onClick: () => navigate(`${base}/inventory/${item.id}`) },
                          { label: 'Record payment', icon: Wallet, onClick: () => setPaymentItem(item) },
                          { label: 'Return item', icon: Undo2, onClick: () => txn && setReturnTarget(txn) },
                          ...editDeleteItems,
                        ]
                      : [
                          { label: 'View details', icon: Eye, onClick: () => navigate(`${base}/inventory/${item.id}`) },
                          ...(txn ? [{ label: 'Generate receipt', icon: Receipt, onClick: () => navigate(`/receipt/${txn.id}`) }] : []),
                          ...(isStaff ? [] : [{ label: 'Delete', icon: Trash2, onClick: () => setDeleteTarget(item), danger: true }]),
                        ];

                  return (
                    <Fragment key={item.id}>
                    {newDay && (
                      <tr>
                        <td colSpan={9} className="sticky top-10 z-10 border-b border-l-4 border-line border-l-brand-500 bg-surface px-3 py-2">
                          <span className="sticky left-3 text-xs font-semibold text-brand-600 dark:text-brand-400">
                            {dayLabel(rowDay)}
                            <span className="ml-2 font-normal text-ink-faint">
                              {dayCount} {dayCount === 1 ? 'item' : 'items'}
                            </span>
                          </span>
                        </td>
                      </tr>
                    )}
                    <tr className="group">
                      <td className={TD}>
                        <button onClick={() => navigate(`${base}/inventory/${item.id}`)} className="flex items-center gap-3 text-left">
                          <ProductIcon category={item.category} size="sm" />
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium text-ink hover:text-brand-500">{item.name}</p>
                            <p className="text-xs text-ink-faint">
                              {item.brand}
                              {searchQ && item.supplier.toLowerCase().includes(searchQ) && (
                                <span className="text-brand-600 dark:text-brand-400"> · from {item.supplier}</span>
                              )}
                            </p>
                          </div>
                        </button>
                      </td>
                      <td className={TD}>
                        <Badge tone={conditionTone(item.condition)}>{item.condition}</Badge>
                      </td>
                      <td className={TD}>
                        {item.simType ? <Badge tone={simTypeTone(item.simType)}>{item.simType}</Badge> : <span className="text-ink-faint">—</span>}
                      </td>
                      <td className={`${TD} font-mono text-xs text-ink-soft`}>{item.serialNumber || <span className="font-sans text-ink-faint">—</span>}</td>
                      <td className={`${TD} text-ink-soft`}>{item.color}</td>
                      <td className={`${TD} font-medium text-ink`}>{formatSalesPrice(item.sellingPrice, currencySymbol)}</td>
                      <td className={TD}>
                        <Badge tone={itemStatusTone(item.status)}>{STATUS_LABEL[item.status]}</Badge>
                        <p className="mt-1 whitespace-nowrap text-[11px] text-ink-faint">
                          {day ? describeDay(dayEvents) : `${latest.label} · ${formatDateTime(latest.date)}`}
                        </p>
                      </td>
                      <td className={`${TD} text-ink-soft`}>{item.status === 'in_stock' ? '—' : txn?.customerName ?? '—'}</td>
                      <td className="sticky right-0 z-[5] border-b border-line bg-surface-raised px-3 py-3 text-right shadow-[-6px_0_8px_-6px_rgba(0,0,0,0.15)]">
                        <ActionMenu items={menuItems} />
                      </td>
                    </tr>
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <AddSaleModal open={addSaleOpen} onClose={() => setAddSaleOpen(false)} />
      <ReleaseItemModal item={releaseItem} onClose={() => setReleaseItem(null)} />
      <RecordPaymentModal transaction={paymentItem ? getItemTransaction(transactions, paymentItem.id) ?? null : null} onClose={() => setPaymentItem(null)} />
      {!isStaff && (
        <>
          <EditItemModal item={editItem} onClose={() => setEditItem(null)} />
          <ConfirmDialog
            open={!!deleteTarget}
            title="Delete item"
            message={`Are you sure you want to delete "${deleteTarget?.name}"? This cannot be undone.`}
            confirmLabel="Delete"
            danger
            onCancel={() => setDeleteTarget(null)}
            onConfirm={() => {
              if (deleteTarget) deleteItem(deleteTarget.id, user?.name ?? 'Staff');
              setDeleteTarget(null);
            }}
          />
        </>
      )}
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
