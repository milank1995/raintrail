const PATHS = {
  play: <path d="M8 5.2v13.6L19 12z" fill="currentColor" stroke="none" />,
  pause: <path d="M8.5 5v14M15.5 5v14" strokeWidth="3.4" />,
  again: <path d="M5 12a7 7 0 1 0 2.3-5.2M5 4.5V8h3.5" />,
  share: <path d="M12 15V4m0 0L8 8m4-4 4 4M5 13v5.5A1.5 1.5 0 0 0 6.5 20h11a1.5 1.5 0 0 0 1.5-1.5V13" />,
  search: <path d="m20 20-4.4-4.4M17.5 10.75a6.75 6.75 0 1 1-13.5 0 6.75 6.75 0 0 1 13.5 0Z" />,
  dice: <><rect x="4" y="4" width="16" height="16" rx="4" /><path d="M8.5 8.5h.01M15.5 15.5h.01M12 12h.01M15.5 8.5h.01M8.5 15.5h.01" strokeWidth="2.8" /></>,
  pin: <><path d="M12 21s6.5-6 6.5-11.2a6.5 6.5 0 0 0-13 0C5.5 15 12 21 12 21Z" /><path d="M12 10h.01" strokeWidth="3.4" /></>,
  link: <path d="M10 14a4 4 0 0 0 5.7 0l3-3A4 4 0 0 0 13 5.3l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3A4 4 0 0 0 11 18.700l1-1" />,
  why: <><path d="M3 18.500 9 8l4 6 2.500-3.500L21 18.500Z" /></>,
  back: <><circle cx="12" cy="12" r="6.500" /><path d="M12 2.500v3M12 18.500v3M2.500 12h3M18.500 12h3" /></>,
  menu: <path d="M4 7h16M4 12h16M4 17h16" />,
  locate: <><circle cx="12" cy="12" r="6.5" /><circle cx="12" cy="12" r="2" fill="currentColor" /><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3" /></>,
  layers: <path d="m12 3.500 8.500 4.700L12 13 3.500 8.200ZM4 12.500l8 4.500 8-4.500M4 16.500l8 4.500 8-4.500" />,
  river: <path d="M9 3c-3 3.500 5 5 3 9s-6 5-3 9M15 3c-3 3.500 5 5 3 9s-6 5-3 9" />,
  star: <path d="m12 3.500 2.600 5.400 5.900.8-4.300 4.100 1 5.900-5.200-2.800-5.200 2.800 1-5.900L3.500 9.700l5.900-.8Z" />,
  info: <><circle cx="12" cy="12" r="8.500" /><path d="M12 11v5M12 8h.01" /></>,
  next: <path d="m9 5 7 7-7 7" />,
  prev: <path d="m15 5-7 7 7 7" />,
  tick: <path d="m5 12.500 4.500 4.500L19 7.500" />,
  chat: <path d="M4.500 19.500 5.700 16A7.500 7.500 0 1 1 8.500 18.700Z" />,
  down: <path d="M12 4v11m0 0 4.500-4.500M12 15l-4.500-4.500M5 19.500h14" />,
  copy: <><rect x="8.500" y="8.500" width="11" height="11" rx="2.500" /><path d="M15.500 5.500A1.500 1.500 0 0 0 14 4.500H6.500a2 2 0 0 0-2 2V14a1.500 1.500 0 0 0 1 1.500" /></>,
  close: <path d="m6 6 12 12M18 6 6 18" />,
};
export function Icon({ name }: { name: keyof typeof PATHS }) {
  return <svg className="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{PATHS[name]}</svg>;
}
