'use client';

import { useId, useMemo, useRef, useState } from 'react';
import type { Town } from '@/lib/types';
import { Icon } from './Icon';

const plain = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
/** Shown before anything is typed: one start for each corner of the country. */
const FIRST = ['Mumbai', 'Delhi', 'Bengaluru', 'Varanasi', 'Shimla', 'Guwahati'];

/** The part of a name that was typed, in bold. */
function Name({ text, typed }: { text: string; typed: string }) {
  const at = text.toLowerCase().indexOf(typed.trim().toLowerCase());
  if (!typed.trim() || at < 0) return <b>{text}</b>;
  const end = at + typed.trim().length;
  return <b>{text.slice(0, at)}<mark>{text.slice(at, end)}</mark>{text.slice(end)}</b>;
}

export default function Search({ towns, onPick }: { towns: Town[]; onPick: (t: Town) => void }) {
  const [text, setText] = useState('');
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const id = useId();
  const q = plain(text);
  const first = useMemo(() => FIRST.map(n => towns.find(t => t[0] === n)).filter(t => t !== undefined), [towns]);
  const found = useMemo(() => {
    if (q.length < 2) return [];
    const score = (n: string) => n === q ? 9 : n.startsWith(q) ? 4 : n.includes(q) ? 0 : -9;
    return towns.map(t => {
      const own = score(plain(t[0])), also = Math.max(-9, ...(t[5]?.split(', ') ?? []).map(n => score(plain(n))));
      return { t, s: Math.max(own, also) };
    }).filter(r => r.s >= 0).sort((a, b) => b.s + b.t[1] - a.s - a.t[1]).slice(0, 8).map(r => r.t);
  }, [q, towns]);
  const list = q.length < 2 ? first : found;
  const show = open && towns.length > 0;
  const pick = (t?: Town) => { if (!t) return; onPick(t); setText(''); setOpen(false); input.current?.blur(); };

  return (
    <div className="search" data-open={show || undefined}>
      <Icon name="search" />
      <input ref={input} type="text" role="combobox" aria-label="Search for a town or city" aria-expanded={show} aria-controls={id} aria-autocomplete="list" aria-activedescendant={show && list[at] ? `${id}-${at}` : undefined}
        placeholder="Search your town" autoComplete="off" autoCorrect="off" spellCheck={false} enterKeyHint="go" value={text}
        onChange={e => { setText(e.target.value); setOpen(true); setAt(0); }} onFocus={() => { setOpen(true); setAt(0); }} onBlur={() => setTimeout(() => setOpen(false), 150)}
        onKeyDown={e => {
          if (e.key === 'ArrowDown') { e.preventDefault(); setAt(v => Math.min(list.length - 1, v + 1)); }
          else if (e.key === 'ArrowUp') { e.preventDefault(); setAt(v => Math.max(0, v - 1)); }
          else if (e.key === 'Enter') pick(q.length < 2 ? undefined : list[at]);
          else if (e.key === 'Escape') { setOpen(false); input.current?.blur(); }
        }} />
      {text && <button className="clear" onMouseDown={e => e.preventDefault()} onClick={() => { setText(''); setAt(0); input.current?.focus(); }} aria-label="Clear the search"><Icon name="close" /></button>}
      {show && (
        <div className="found" onMouseDown={e => e.preventDefault()}>
          {q.length < 2 && <p className="hint">Try one of these, or type a name</p>}
          <ul id={id} role="listbox" aria-label="Towns">
            {/* pick on click, not when the finger lands: the list would close and the same tap would fall on the map below */}
            {list.map((t, i) => (
              <li key={`${t[0]}${t[2]}`} id={`${id}-${i}`} role="option" aria-selected={i === at} onMouseEnter={() => setAt(i)} onClick={() => pick(t)}>
                <Icon name="pin" />
                <span><Name text={t[0]} typed={text} /><small>{t[4]}{t[5] && q.length > 1 && !plain(t[0]).includes(q) ? <>. Also called <Name text={t[5]} typed={text} /></> : null}</small></span>
              </li>
            ))}
          </ul>
          {q.length > 1 && !found.length && <p className="none"><b>No town called “{text.trim()}”</b>Small villages are not on the list yet. Close this and tap your village on the map instead.</p>}
        </div>
      )}
    </div>
  );
}
