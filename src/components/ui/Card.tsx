import type { HTMLAttributes, ReactNode } from 'react';

export default function Card({
  children,
  className = '',
  padded = true,
  ...rest
}: { children: ReactNode; className?: string; padded?: boolean } & Omit<HTMLAttributes<HTMLDivElement>, 'children' | 'className'>) {
  return (
    <div className={`rounded-2xl border border-line bg-surface-raised shadow-card ${padded ? 'p-5' : ''} ${className}`} {...rest}>
      {children}
    </div>
  );
}
