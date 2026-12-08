const icons = {
  heart: 'M20.8 9.4c0 4.2-8.8 9.6-8.8 9.6S3.2 13.6 3.2 9.4a4.5 4.5 0 0 1 8.8-1.2 4.5 4.5 0 0 1 8.8 1.2Z',
  comment: 'M5 5h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H9l-4 3v-3a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Z',
  bookmark: 'M6 4h12v17l-6-4-6 4z',
  trash: 'M4 7h16M10 11v6m4-6v6M6 7l1 13h10l1-13M9 7V4h6v3',
  send: 'M3 10 21 3l-7 18-3-8-8-3Zm8 3 10-10',
  camera: 'M4 7h4l1.6-2h4.8L16 7h4a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1Zm11 6a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',
  book: 'M12 6C9 4 6 4 3 5v14c3-1 6-1 9 1 3-2 6-2 9-1V5c-3-1-6-1-9 1Zm0 0v14',
  search: 'M15.5 15.5 21 21M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0Z',
  image: 'M3 17l5-5 4 4 4-6 5 5M5 4h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Zm4 4h.01',
  article: 'M6 3h9l4 4v14H6V3Zm8 0v5h5M9 12h7m-7 4h7',
  cart: 'M3 4h2l3 11h10l3-8H6m4 12h.01m7 0h.01',
  smile: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Zm-3.5-6a4.5 4.5 0 0 0 7 0M9 9.5h.01M15 9.5h.01',
  code: 'm8 8-4 4 4 4m8-8 4 4-4 4m-5-10-2 12',
  paw: 'M7 11a1.6 1.6 0 1 0 0-3.2A1.6 1.6 0 0 0 7 11Zm10 0a1.6 1.6 0 1 0 0-3.2 1.6 1.6 0 0 0 0 3.2ZM10 8a1.6 1.6 0 1 0 0-3.2A1.6 1.6 0 0 0 10 8Zm4 0a1.6 1.6 0 1 0 0-3.2A1.6 1.6 0 0 0 14 8Zm-2 3c-3 0-5 3-5 5 0 1.6 1.4 2.4 2.8 2.2 1-.2 1.4-.6 2.2-.6s1.2.4 2.2.6c1.4.2 2.8-.6 2.8-2.2 0-2-2-5-5-5Z',
  film: 'M4 5h16v14H4V5Zm4 0v14m8-14v14M4 9h4m8 0h4M4 15h4m8 0h4',
  gamepad: 'M7 8h10a4 4 0 0 1 4 4v1a3 3 0 0 1-5.2 2L14 13h-4l-1.8 2A3 3 0 0 1 3 13v-1a4 4 0 0 1 4-4Zm.5 2.5v3m-1.5-1.5h3m7-.5h.01m2 1h.01',
  music: 'M9 18V6l11-2v12M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0Zm11-2a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',
  plane: 'M21 4 3 11l7 2.5L12.5 21 21 4Zm-11 9.5 6-5',
  food: 'M6 3v8a2 2 0 0 0 2 2v8m0-18v7m3-7v7a2 2 0 0 1-2 2m8-12c-2 1.5-3 4-3 7 0 1.7 1 3 3 3v8V3Z',
} as const

export type FeedIconKind = keyof typeof icons

export function FeedIcon({ kind }: { kind: FeedIconKind }) {
  return (
    <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">
      <path d={icons[kind]} />
    </svg>
  )
}
