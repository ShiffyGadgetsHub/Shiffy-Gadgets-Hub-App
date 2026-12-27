import { useRef, useState, type CSSProperties } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Printer, MessageCircleMore, Landmark, Share2, Download, Loader2 } from 'lucide-react';
import { useInventoryStore } from '../store/inventoryStore';
import { useSettingsStore } from '../store/settingsStore';
import { useNotificationStore } from '../store/notificationStore';
import { useAuthStore } from '../store/authStore';
import { formatCurrency, formatDateTime } from '../lib/format';
import { whatsappLink } from '../lib/whatsapp';
import { isRunningAsApp } from '../lib/appManifest';
import { makeInvoicePdf, canSharePdf, sharePdf, downloadPdf } from '../lib/invoicePdf';
import { buildInvoice, getInvoiceLines } from '../lib/invoice';
import Button from '../components/ui/Button';
import logoMark from '../assets/logo-mark.png';

// The invoice is a document meant to look the same regardless of the app's theme —
// pin its CSS variables to the light-mode values so it never shifts under dark mode.
const lightScope = {
  colorScheme: 'light',
  '--surface': '#f6f7fb',
  '--surface-soft': '#ffffff',
  '--surface-raised': '#ffffff',
  '--ink': '#171a2b',
  '--ink-soft': '#5b6072',
  '--ink-faint': '#9598a8',
  '--line': '#e7e8f0',
} as CSSProperties;

export default function ReceiptPage() {
  const { transactionId } = useParams();
  const navigate = useNavigate();
  const transactions = useInventoryStore((s) => s.transactions);
  const items = useInventoryStore((s) => s.items);
  const settings = useSettingsStore((s) => s.settings);
  const logActivity = useNotificationStore((s) => s.logActivity);
  const user = useAuthStore((s) => s.currentUser());
  const printingRef = useRef(false);
  const [printTried, setPrintTried] = useState(false);
  const invoiceRef = useRef<HTMLDivElement>(null);
  const [pdfBusy, setPdfBusy] = useState<'share' | 'download' | null>(null);
  // Set when the PDF was made but the browser wanted a fresh tap to share it.
  const [pdfReady, setPdfReady] = useState<File | null>(null);
  const [pdfError, setPdfError] = useState('');
  // Printing does nothing in the installed phone app, so there the invoice
  // is made into a PDF to share or download instead.
  const [inApp] = useState(isRunningAsApp);
  const [shareable] = useState(canSharePdf);

  const txn = transactions.find((t) => t.id === transactionId);

  if (!txn) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-surface" style={lightScope}>
        <p className="text-ink-soft">Invoice not found.</p>
      </div>
    );
  }

  // Every item sold together is on this one invoice.
  const invoice = buildInvoice(getInvoiceLines(transactions, txn));
  const itemsById = new Map(items.map((i) => [i.id, i]));
  const balance = invoice.balance;
  const statusLabel =
    invoice.status === 'paid' ? 'Paid' : invoice.status === 'partial' ? 'Partially Paid' : invoice.status === 'returned' ? 'Returned' : 'Unpaid';
  const statusPillClass =
    invoice.status === 'paid'
      ? 'bg-emerald-50 text-emerald-700'
      : invoice.status === 'partial'
      ? 'bg-amber-50 text-amber-700'
      : invoice.status === 'returned'
      ? 'bg-sky-50 text-sky-700'
      : 'bg-rose-50 text-rose-700';
  const completedDates = invoice.active.map((t) => t.completedDate).filter((d): d is string => !!d);
  const invoiceDate =
    invoice.status === 'paid' && completedDates.length ? completedDates.reduce((a, b) => (b > a ? b : a)) : invoice.takenDate;
  const itemSummary = invoice.active.length > 1 ? `${invoice.active.length} items` : invoice.active[0]?.itemName ?? txn.itemName;
  const hasBankDetails = settings.bankName && settings.bankAccountNumber && settings.bankAccountName;

  function goBack() {
    if (window.history.length > 1) navigate(-1);
    else window.close();
  }

  function sendWhatsApp() {
    if (!txn || !txn.customerPhone) return;
    const message = `Hi ${txn.customerName}, here is your invoice ${txn.receiptNo} from ${settings.storeName} for ${itemSummary} — ${
      balance > 0 ? `balance owing: ${formatCurrency(balance, settings.currencySymbol)}` : 'paid in full'
    }. Thank you for your business!`;
    window.open(whatsappLink(txn.customerPhone, message), '_blank');
    logActivity('Invoice sent', `${user?.name ?? txn.staffName} sent invoice ${txn.receiptNo} to ${txn.customerName} on WhatsApp.`, user?.name ?? txn.staffName);
  }

  function printReceipt() {
    if (!txn) return;
    // Ignore extra taps while a print is already open: browsers block a page
    // that asks to print several times in a row ("blocked from automatically
    // printing"), and that block makes the button seem dead.
    if (printingRef.current) return;
    printingRef.current = true;
    setPrintTried(true);
    const staffName = user?.name ?? txn.staffName;
    const subject = `${staffName} generated invoice ${txn.receiptNo} for ${txn.customerName}.`;
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      window.removeEventListener('afterprint', finish);
      printingRef.current = false;
      // Logged only after printing: a network request still running when
      // print() is called makes some browsers (Safari / iPhone) skip printing.
      logActivity('Receipt generated', subject, staffName);
    };
    window.addEventListener('afterprint', finish);
    try {
      // Called first and straight from the tap, so the browser treats it as
      // the user's own action rather than an automatic print.
      window.print();
    } catch {
      /* print not available — the help note below explains the menu route */
    }
    // print() blocks on desktop but returns at once on phones; make sure the
    // button unlocks and the activity is logged even if afterprint never fires.
    setTimeout(finish, 1500);
  }

  const pdfName = `Invoice-${txn.receiptNo.replace(/[^\w-]+/g, '-')}.pdf`;
  const pdfTitle = `Invoice ${txn.receiptNo} — ${settings.storeName}`;

  async function buildPdf(): Promise<File | null> {
    if (!txn || !invoiceRef.current) return null;
    try {
      const file = await makeInvoicePdf(invoiceRef.current, pdfName);
      const staffName = user?.name ?? txn.staffName;
      logActivity('Receipt generated', `${staffName} generated invoice ${txn.receiptNo} (PDF) for ${txn.customerName}.`, staffName);
      return file;
    } catch {
      setPdfError('Could not make the PDF. Please try again.');
      return null;
    }
  }

  async function sharePdfClick() {
    if (pdfBusy) return;
    setPdfError('');
    if (pdfReady) {
      const file = pdfReady;
      setPdfReady(null);
      const result = await sharePdf(file, pdfTitle);
      if (result === 'failed' || result === 'needs-tap') downloadPdf(file);
      return;
    }
    setPdfBusy('share');
    const file = await buildPdf();
    setPdfBusy(null);
    if (!file) return;
    const result = await sharePdf(file, pdfTitle);
    if (result === 'needs-tap') setPdfReady(file);
    else if (result === 'failed') downloadPdf(file);
  }

  async function downloadPdfClick() {
    if (pdfBusy) return;
    setPdfError('');
    setPdfBusy('download');
    const file = await buildPdf();
    setPdfBusy(null);
    if (file) downloadPdf(file);
  }

  return (
    <div className="min-h-screen bg-[#eef1f8] py-10" style={lightScope}>
      <div className="no-print mx-auto mb-5 flex max-w-2xl flex-wrap items-center justify-between gap-2 px-4">
        <Button variant="outline" icon={<ArrowLeft size={15} />} onClick={goBack}>
          Back
        </Button>
        <div className="flex flex-wrap items-center justify-end gap-2">
          {txn.customerPhone && (
            <Button variant="outline" icon={<MessageCircleMore size={15} />} onClick={sendWhatsApp}>
              Send on WhatsApp
            </Button>
          )}
          {shareable && (
            <Button
              variant={inApp || pdfReady ? 'primary' : 'outline'}
              icon={pdfBusy === 'share' ? <Loader2 size={15} className="animate-spin" /> : <Share2 size={15} />}
              onClick={sharePdfClick}
              disabled={pdfBusy !== null}
            >
              {pdfBusy === 'share' ? 'Making PDF…' : pdfReady ? 'Tap to share PDF' : 'Share PDF'}
            </Button>
          )}
          {inApp ? (
            <Button
              variant={shareable ? 'outline' : 'primary'}
              icon={pdfBusy === 'download' ? <Loader2 size={15} className="animate-spin" /> : <Download size={15} />}
              onClick={downloadPdfClick}
              disabled={pdfBusy !== null}
            >
              {pdfBusy === 'download' ? 'Making PDF…' : 'Download PDF'}
            </Button>
          ) : (
            <Button icon={<Printer size={15} />} onClick={printReceipt}>
              Print / Save PDF
            </Button>
          )}
        </div>
      </div>
      {pdfError && <p className="no-print mx-auto mb-4 max-w-2xl px-4 text-center text-xs font-medium text-rose-600">{pdfError}</p>}
      {inApp && (
        <p className="no-print mx-auto mb-4 max-w-2xl px-4 text-center text-xs text-ink-soft">
          To print from the app: tap <span className="font-medium text-ink">Download PDF</span>, open the file, then tap Print in the PDF viewer
          {shareable && (
            <>
              {' '}
              — or tap <span className="font-medium text-ink">Share PDF</span> and pick Print or a printer app
            </>
          )}
          .
        </p>
      )}
      {!inApp && printTried && (
        <p className="no-print mx-auto mb-4 max-w-2xl px-4 text-center text-xs text-ink-soft">
          Print window didn't open? Use your browser menu instead: <span className="font-medium text-ink">⋮ → Print</span> (Chrome/Android) or{' '}
          <span className="font-medium text-ink">Share → Print</span> (iPhone){shareable ? ', or tap Share PDF' : ''}.
        </p>
      )}
      {txn.customerPhone && (
        <p className="no-print mx-auto mb-6 max-w-2xl px-4 text-center text-xs text-ink-faint">
          {shareable
            ? 'To send the invoice file itself, tap "Share PDF" and pick WhatsApp. "Send on WhatsApp" only sends a text message.'
            : `WhatsApp opens a chat with this message pre-filled. To attach this invoice itself, use "${inApp ? 'Download PDF' : 'Print / Save PDF'}" first, then attach the saved file in the chat — WhatsApp links can't attach files automatically.`}
        </p>
      )}

      <div ref={invoiceRef} className="mx-auto max-w-2xl overflow-hidden rounded-[22px] bg-white shadow-[0_20px_50px_-20px_rgba(10,40,120,0.35)] print:rounded-none print:shadow-none">
        {/* Banner */}
        <div className="relative overflow-hidden bg-gradient-to-br from-brand-600 via-brand-700 to-[#0a1a3f] px-8 pb-16 pt-9 text-white">
          <div
            className="pointer-events-none absolute -right-10 -top-16 h-56 w-56 rotate-12 bg-white/10"
            style={{ clipPath: 'polygon(30% 0%, 100% 0%, 100% 100%, 0% 70%)' }}
          />
          <div
            className="pointer-events-none absolute -right-6 top-10 h-40 w-40 rotate-12 bg-accent-400/25"
            style={{ clipPath: 'polygon(30% 0%, 100% 0%, 100% 100%, 0% 70%)' }}
          />
          <div className="relative flex items-start justify-between gap-4">
            <div>
              <p className="text-[34px] font-black leading-none tracking-tight">INVOICE</p>
              <p className="mt-2 text-xs font-medium uppercase tracking-[0.25em] text-white/60">{txn.receiptNo}</p>
            </div>
            <div className="flex items-center gap-3 rounded-xl bg-white/95 px-3 py-2 shadow-lg">
              {settings.logo ? (
                <img src={settings.logo} alt={settings.storeName} className="h-14 w-14 rounded-lg object-cover" />
              ) : (
                <img src={logoMark} alt="" className="h-14 w-14 object-contain" />
              )}
              <div className="text-right">
                <p className="text-sm font-bold leading-tight text-[#0a1a3f]">{settings.storeName}</p>
                <p className="max-w-[140px] text-[10px] leading-tight text-[#5b6072]">{settings.address}</p>
              </div>
            </div>
          </div>
        </div>

        {/* Bill To / Total due — overlaps the banner */}
        <div className="relative -mt-8 px-8">
          <div className="grid grid-cols-2 gap-4 rounded-2xl border border-line bg-white p-5 shadow-[0_8px_24px_-12px_rgba(10,40,120,0.25)]">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-faint">Bill To</p>
              <p className="mt-1.5 text-base font-bold text-ink">{txn.customerName}</p>
              {txn.customerPhone && <p className="text-sm text-ink-soft">{txn.customerPhone}</p>}
              <p className="mt-1.5 text-xs text-ink-faint">{formatDateTime(invoiceDate)}</p>
            </div>
            <div className="text-right">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-faint">
                {balance > 0 ? 'Total Due' : 'Total Paid'}
              </p>
              <p className={`mt-1.5 text-2xl font-black ${balance > 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
                {formatCurrency(balance > 0 ? balance : invoice.total, settings.currencySymbol)}
              </p>
              <span className={`mt-1.5 inline-block rounded-full px-2.5 py-1 text-xs font-semibold ${statusPillClass}`}>{statusLabel}</span>
            </div>
          </div>
        </div>

        <div className="space-y-7 px-8 pb-8 pt-7">
          {/* Items table */}
          <div className="overflow-hidden rounded-xl border border-line">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="bg-[#0a1a3f] text-[11px] uppercase tracking-wide text-white">
                  <th className="py-3 pl-4 font-semibold">Description</th>
                  <th className="py-3 font-semibold">Qty</th>
                  <th className="py-3 text-right font-semibold">Price</th>
                  <th className="py-3 pr-4 text-right font-semibold">Total</th>
                </tr>
              </thead>
              <tbody>
                {invoice.lines.map((line, idx) => {
                  const unit = itemsById.get(line.itemId);
                  const returned = line.status === 'returned';
                  return (
                    <tr key={line.id} className={`align-top ${idx % 2 === 0 ? 'bg-surface/60' : ''} ${returned ? 'opacity-60' : ''}`}>
                      <td className="py-4 pl-4">
                        <p className={`font-semibold text-ink ${returned ? 'line-through' : ''}`}>{line.itemName}</p>
                        <p className="text-xs text-ink-faint">
                          {line.itemCategory} · {line.itemCondition}
                          {line.itemSimType && ` · ${line.itemSimType}`} · {line.itemColor}
                          {returned && <span className="font-semibold text-sky-700"> · Returned</span>}
                        </p>
                        {unit && (unit.serialNumber || unit.imei) && (
                          <p className="mt-1 font-mono text-[11px] text-ink-faint">
                            {unit.serialNumber && <>S/N: {unit.serialNumber}</>}
                            {unit.serialNumber && unit.imei && ' · '}
                            {unit.imei && <>IMEI: {unit.imei}</>}
                          </p>
                        )}
                      </td>
                      <td className="py-4 text-ink-soft">1</td>
                      <td className="py-4 text-right text-ink-soft">{formatCurrency(line.totalAmount, settings.currencySymbol)}</td>
                      <td className={`py-4 pr-4 text-right font-semibold text-ink ${returned ? 'line-through' : ''}`}>
                        {formatCurrency(line.totalAmount, settings.currencySymbol)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Payment method + totals */}
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
            <div className="space-y-4">
              {hasBankDetails && (
                <div>
                  <p className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-ink-faint">
                    <Landmark size={13} /> Payment Method
                  </p>
                  <div className="space-y-1 text-sm">
                    <p className="text-ink-soft">
                      Bank transfer — <span className="font-medium text-ink">{settings.bankName}</span>
                    </p>
                    <p className="text-ink-soft">
                      Acct No. <span className="font-mono font-medium text-ink">{settings.bankAccountNumber}</span>
                    </p>
                    <p className="text-ink-soft">
                      Acct Name <span className="font-medium text-ink">{settings.bankAccountName}</span>
                    </p>
                  </div>
                </div>
              )}
              <div>
                <p className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-ink-faint">Note</p>
                <p className="text-xs text-ink-faint">{settings.receiptFooter}</p>
              </div>
            </div>

            <div className="space-y-2 rounded-xl bg-surface p-5 text-sm">
              <div className="flex justify-between">
                <span className="text-ink-soft">Sub Total</span>
                <span className="font-medium text-ink">{formatCurrency(invoice.total, settings.currencySymbol)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-ink-soft">Amount Paid</span>
                <span className="font-medium text-ink">{formatCurrency(invoice.paid, settings.currencySymbol)}</span>
              </div>
              {balance > 0 && (
                <div className="flex justify-between text-rose-600">
                  <span>Balance</span>
                  <span className="font-semibold">{formatCurrency(balance, settings.currencySymbol)}</span>
                </div>
              )}
              <div className="flex items-center justify-between rounded-lg bg-brand-500 px-3 py-2.5 text-white">
                <span className="text-xs font-bold uppercase tracking-wide">{balance > 0 ? 'Total Due' : 'Total Paid'}</span>
                <span className="text-base font-black">{formatCurrency(balance > 0 ? balance : invoice.total, settings.currencySymbol)}</span>
              </div>
            </div>
          </div>

          {/* Signature */}
          <div className="flex items-end justify-end gap-3 border-t border-dashed border-line pt-6">
            <div className="text-right">
              <p className="font-signature text-3xl leading-none text-ink">{settings.storeName}</p>
              <p className="mt-1 border-t border-line pt-1 text-xs font-medium text-ink-soft">{settings.storeName}</p>
              <p className="text-[11px] italic text-ink-faint">Served by {txn.staffName}</p>
            </div>
          </div>
        </div>

        {/* Footer bar */}
        <div className="bg-[#0a1a3f] px-8 py-4 text-center text-xs text-white/70">
          {settings.supportPhone}
          {settings.supportPhone2 && ` / ${settings.supportPhone2}`} · {settings.supportEmail}
        </div>
      </div>
    </div>
  );
}
