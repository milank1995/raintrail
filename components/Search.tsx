'use client';

import { useId, useMemo, useState } from 'react';
import type { Town } from '@/lib/types';
import { Icon } from './Icon';

const plain = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');

export default function Search({ towns, onPick }: { towns: Town[]; onPick: (t: Town) => void }) {
  const [text, setText] = useState('');
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState(0);
  const id = useId();
  const found = useMemo(() => {
    const q = plain(text);
    if (q.length < 2) return [];
    return towns.map(t => { const n = plain(t[0]); return { t, s: n === q ? 9 : n.startsWith(q) ? 4 : n.includes(q) ? 0 : -9 }; })
      .filter(r => r.s >= 0).sort((a, b) => b.s + b.t[1] - a.s - a.t[1]).slice(0, 7).map(r => r.t);
  }, [text, towns]);
  const pick = (t?: Town) => { if (!t) return; onPick(t); setText(''); setOpen(false); (document.activeElement as HTMLElement | null)?.blur(); };
  const show = open && plain(text).length > 1;

  return (
    <div className="search">
      <Icon name="search" />
      <input type="text" role="combobox" aria-label="Search for a town or city" aria-expanded={show} aria-controls={id} aria-autocomplete="list" aria-activedescendant={show && found[at] ? `${id}-${at}` : undefined}
        placeholder="Search your town" autoComplete="off" value={text}
        onChange={e => { setText(e.target.value); setOpen(true); setAt(0); }} onFocus={() => setOpen(true)} onBlur={() => setTimeout(() => setOpen(false), 150)}
        onKeyDown={e => {
          if (e.key === 'ArrowDown') { e.preventDefault(); setAt(v => Math.min(found.length - 1, v + 1)); }
          else if (e.key === 'ArrowUp') { e.preventDefault(); setAt(v => Math.max(0, v - 1)); }
          else if (e.key === 'Enter') pick(found[at]);
          else if (e.key === 'Escape') setOpen(false);
        }} />
      {show && (
        <ul id={id} role="listbox">
          {/* pick on click, not when the finger lands: the list would close and the same tap would fall on the map below */}
          {found.map((t, i) => <li key={`${t[0]}${t[2]}`} id={`${id}-${i}`} role="option" aria-selected={i === at} onMouseDown={e => e.preventDefault()} onClick={() => pick(t)}>{t[0]}</li>)}
          {!found.length && <li className="none">That name is not on our list. Try tapping the map.</li>}
        </ul>
      )}
    </div>
  );
}
