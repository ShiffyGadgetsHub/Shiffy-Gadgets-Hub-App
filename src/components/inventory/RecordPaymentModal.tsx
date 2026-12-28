import { useState } from 'react';
import Modal from '../ui/Modal';
import Button from '../ui/Button';
import { FieldWrap, NumberInput } from '../ui/Field';
import { useInventoryStore } from '../../store/inventoryStore';
import { useAuthStore } from '../../store/authStore';
import { useSettingsStore } from '../../store/settingsStore';
import { formatCurrency, parseNumberInput } from '../../lib/format';
import { buildInvoice, getInvoiceLines } from '../../lib/invoice';
import type { Transaction } from '../../types';

/**
 * Records a payment toward the whole invoice the given item is on. On a
 * multi-item invoice the money is shared across the items, and none of
 * them counts as sold until the whole invoice is paid.
 */
export default function RecordPaymentModal({ transaction, onClose }: { transaction: Transaction | null; onClose: () => void }) {
  const addPayment = useInventoryStore((s) => s.addPayment);
  const transactions = useInventoryStore((s) => s.transactions);
  const user = useAuthStore((s) => s.currentUser());
  const currencySymbol = useSettingsStore((s) => s.settings.currencySymbol);
  const [amount, setAmount] = useState('');

  if (!transaction) return null;
  const invoice = buildInvoice(getInvoiceLines(transactions, transaction));
  const multi = invoice.active.length > 1;
  const balance = invoice.balance;

  function close() {
    setAmount('');
    onClose();
  }

  function submit() {
    const value = parseNumberInput(amount);
    if (!transaction || value <= 0) return;
    addPayment(transaction.id, Math.min(value, balance), user?.name ?? 'Staff');
    close();
  }

  return (
    <Modal
      open={!!transaction}
      onClose={close}
      title={multi ? `Record payment — invoice ${invoice.receiptNo}` : `Record payment — ${transaction.itemName}`}
      footer={
        <>
          <Button variant="outline" onClick={close}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={parseNumberInput(amount) <= 0}>
            Record Payment
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {multi && (
          <div className="rounded-xl border border-line">
            <p className="border-b border-line px-4 py-2 text-xs font-semibold text-ink-soft">
              {invoice.customerName} · {invoice.active.length} items on this invoice
            </p>
            <div className="max-h-48 divide-y divide-line overflow-y-auto text-sm">
              {invoice.active.map((t) => {
                const left = t.totalAmount - t.amountPaid;
                return (
                  <div key={t.id} className="flex items-center justify-between gap-3 px-4 py-2">
                    <span className="min-w-0 truncate text-ink">{t.itemName}</span>
                    <span className={`shrink-0 text-xs font-medium ${t.status === 'completed' ? 'text-emerald-600' : left < t.totalAmount ? 'text-amber-600' : 'text-ink-soft'}`}>
                      {t.status === 'completed' ? 'Paid' : `${formatCurrency(left, currencySymbol)} left`}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}
        <div className="grid grid-cols-2 gap-3 rounded-xl bg-surface px-4 py-3 text-sm">
          <div>
            <p className="text-ink-faint">{multi ? 'Invoice total' : 'Total price'}</p>
            <p className="font-semibold text-ink">{formatCurrency(invoice.total, currencySymbol)}</p>
          </div>
          <div>
            <p className="text-ink-faint">Already paid</p>
            <p className="font-semibold text-ink">{formatCurrency(invoice.paid, currencySymbol)}</p>
          </div>
          <div className="col-span-2 border-t border-line pt-3">
            <p className="text-ink-faint">Balance remaining</p>
            <p className="font-semibold text-rose-600">{formatCurrency(balance, currencySymbol)}</p>
          </div>
        </div>
        <FieldWrap label="Amount received" required hint={multi ? 'For the whole invoice. Items count as sold only when the full invoice is paid.' : undefined}>
          <NumberInput prefix={currencySymbol} value={amount} onValueChange={setAmount} placeholder="0" autoFocus />
        </FieldWrap>
      </div>
    </Modal>
  );
}
