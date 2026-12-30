'use client';

import { useEffect, useRef, type ReactNode } from 'react';
import { Icon } from './Icon';

export default function Sheet({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  const d = useRef<HTMLDialogElement>(null);
  useEffect(() => { const el = d.current; if (el && !el.open) el.showModal(); }, []);
  return (
    <dialog ref={d} className={wide ? 'sheet wide' : 'sheet'} aria-label={title} onClose={onClose} onClick={e => { if (e.target === d.current) d.current?.close(); }}>
      <div className="inner"><button className="round shut" onClick={() => d.current?.close()} aria-label="Close"><Icon name="close" /></button><h2>{title}</h2>{children}</div>
    </dialog>
  );
}
