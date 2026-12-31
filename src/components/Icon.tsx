const PATHS = {
  sun: 'M12 7.5a4.5 4.5 0 1 0 0 9a4.5 4.5 0 1 0 0-9M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M19.1 4.9l-1.8 1.8M6.7 17.3l-1.8 1.8',
  moon: 'M20.5 14.5A8.5 8.5 0 0 1 9.5 3.5a8.5 8.5 0 1 0 11 11Z',
  left: 'M15 5l-7 7 7 7',
  close: 'M6 6l12 12M18 6L6 18',
  heart: 'M12 20.5S3.5 15.6 3.5 9.4A4.7 4.7 0 0 1 12 6.7a4.7 4.7 0 0 1 8.5 2.7c0 6.2-8.5 11.1-8.5 11.1Z',
  undo: 'M8 5L4 9l4 4M4 9h10a5.5 5.5 0 0 1 0 11h-3',
  text: 'M5 7V5h14v2M12 5v14M9 19h6',
  cards:
    'M10.5 4h6A2.5 2.5 0 0 1 19 6.5v10a2.5 2.5 0 0 1-2.5 2.5h-6A2.5 2.5 0 0 1 8 16.5v-10A2.5 2.5 0 0 1 10.5 4M5 8v10a3 3 0 0 0 3 3h7',
  cup: 'M7 4h10v5a5 5 0 0 1-10 0ZM7 6H4c0 3 1 4.5 3.2 5M17 6h3c0 3-1 4.5-3.2 5M12 14v4M8 20h8',
  plus: 'M12 5v14M5 12h14',
  user: 'M12 4a4 4 0 1 0 0 8a4 4 0 1 0 0-8M4.5 20.5c1-4 4-6 7.5-6s6.5 2 7.5 6',
  flag: 'M6 21V4h11l-2 4 2 4H6',
  photo:
    'M6 5h12a3 3 0 0 1 3 3v8a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V8a3 3 0 0 1 3-3M9 8.8a1.7 1.7 0 1 0 0 3.4a1.7 1.7 0 1 0 0-3.4M4 17l5-4 3.5 3 3-2.5 4.5 4',
  share: 'M12 15V3M7.5 7.5 12 3l4.5 4.5M6 11v8a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2v-8',
  link: 'M10 14a4.5 4.5 0 0 0 6.4 0l3-3A4.5 4.5 0 0 0 13 4.6l-1 1M14 10a4.5 4.5 0 0 0-6.4 0l-3 3A4.5 4.5 0 0 0 11 19.4l1-1',
  ArrowLeft: 'M20 12H4M10 6l-6 6 6 6',
  ArrowRight: 'M4 12h16M14 6l6 6-6 6',
  ArrowUp: 'M12 20V4M6 10l6-6 6 6',
  ArrowDown: 'M12 4v16M6 14l6 6 6-6',
  save: 'M12 4v11M7 10.5l5 5 5-5M5 20h14',
}
export type IconName = keyof typeof PATHS

export function Icon({ name, size = 22 }: { name: IconName; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={name === 'heart' ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={PATHS[name]} />
    </svg>
  )
}
