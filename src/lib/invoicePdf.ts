/**
 * Turns the on-screen invoice into a PDF file, for places where the browser's
 * own print does nothing — mainly the installed home-screen app on phones,
 * where window.print() fails silently and there is no browser menu to fall
 * back on. Both libraries are loaded only when this runs, so they add nothing
 * to the app's start-up size.
 */

/** Width the invoice is laid out at for the PDF (its desktop width, max-w-2xl). */
const INVOICE_WIDTH = 672;

export async function makeInvoicePdf(el: HTMLElement, fileName: string): Promise<File> {
  const [{ default: html2canvas }, { jsPDF }] = await Promise.all([import('html2canvas-pro'), import('jspdf')]);
  await document.fonts?.ready;

  const canvas = await html2canvas(el, {
    scale: 2,
    backgroundColor: '#ffffff',
    useCORS: true,
    logging: false,
    // Lay the copy out at desktop width so a phone gives the same
    // two-column invoice as a laptop, not the narrow phone layout.
    windowWidth: INVOICE_WIDTH + 48,
    onclone: (_doc, clone) => {
      clone.style.width = `${INVOICE_WIDTH}px`;
      clone.style.maxWidth = 'none';
      clone.style.margin = '0';
      clone.style.borderRadius = '0';
      clone.style.boxShadow = 'none';
    },
  });

  const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageW = pdf.internal.pageSize.getWidth();
  const pageH = pdf.internal.pageSize.getHeight();
  const margin = 10;
  // Fit the whole invoice on one page, keeping its proportions.
  const scale = Math.min((pageW - margin * 2) / canvas.width, (pageH - margin * 2) / canvas.height);
  const w = canvas.width * scale;
  const h = canvas.height * scale;
  pdf.addImage(canvas.toDataURL('image/jpeg', 0.92), 'JPEG', (pageW - w) / 2, margin, w, h);

  return new File([pdf.output('blob')], fileName, { type: 'application/pdf' });
}

/** Whether this device can hand a PDF file to the phone's Share menu. */
export function canSharePdf(): boolean {
  try {
    const probe = new File([''], 'probe.pdf', { type: 'application/pdf' });
    return typeof navigator.share === 'function' && !!navigator.canShare?.({ files: [probe] });
  } catch {
    return false;
  }
}

export type ShareResult = 'shared' | 'cancelled' | 'needs-tap' | 'failed';

/**
 * Opens the Share menu with the PDF. Browsers only allow this straight after
 * a tap; if building the PDF took too long the browser refuses with
 * NotAllowedError, and the caller should offer a second tap ('needs-tap').
 */
export async function sharePdf(file: File, title: string): Promise<ShareResult> {
  try {
    await navigator.share({ files: [file], title });
    return 'shared';
  } catch (e) {
    const name = (e as DOMException)?.name;
    if (name === 'AbortError') return 'cancelled';
    if (name === 'NotAllowedError') return 'needs-tap';
    return 'failed';
  }
}

/** Saves the PDF to the device (Downloads on Android, a preview on iPhone). */
export function downloadPdf(file: File) {
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = file.name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
