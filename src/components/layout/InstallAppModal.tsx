import { Share, SquarePlus, MoreVertical, MonitorDown } from 'lucide-react';
import Modal from '../ui/Modal';
import Button from '../ui/Button';
import { isIOS } from '../../lib/appManifest';

/** Shown when the browser can't open its own install dialog (iPhone/iPad, Firefox, or dismissed before). */
export default function InstallAppModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const ios = isIOS();

  const steps = ios
    ? [
        { icon: Share, text: <>Tap the <b>Share</b> button in Safari (the square with an arrow).</> },
        { icon: SquarePlus, text: <>Scroll down and tap <b>Add to Home Screen</b>.</> },
        { icon: SquarePlus, text: <>Tap <b>Add</b>. The Shiffy icon appears on your home screen.</> },
      ]
    : [
        { icon: MoreVertical, text: <>Open your browser menu (<b>⋮</b> at the top right in Chrome).</> },
        { icon: MonitorDown, text: <>Tap <b>Install app</b> or <b>Add to Home screen</b>.</> },
        { icon: SquarePlus, text: <>Confirm. The Shiffy icon appears on your home screen or desktop.</> },
      ];

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Install the app"
      size="sm"
      footer={<Button onClick={onClose}>Got it</Button>}
    >
      <p className="text-sm text-ink-soft">
        Open Shiffy straight from your home screen, like any other app. No need to find the link each time.
      </p>
      {ios && (
        <p className="mt-2 text-xs text-ink-faint">On iPhone and iPad this only works in Safari.</p>
      )}
      <ol className="mt-4 space-y-3">
        {steps.map((s, i) => (
          <li key={i} className="flex items-start gap-3">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-600 dark:bg-brand-500/10 dark:text-brand-400">
              <s.icon size={16} />
            </span>
            <span className="pt-1.5 text-sm text-ink">{s.text}</span>
          </li>
        ))}
      </ol>
    </Modal>
  );
}
