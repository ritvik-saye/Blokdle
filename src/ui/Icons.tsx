type Name = 'back' | 'more' | 'hint' | 'stats' | 'help' | 'close' | 'share' | 'arrow' | 'sound' | 'mute' | 'reset' | 'flag' | 'eye' | 'chat';

const paths: Record<Name, string> = {
  back: 'M15 5l-7 7 7 7',
  more: 'M5 12h.01M12 12h.01M19 12h.01',
  hint: 'M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z',
  stats: 'M5 20V11M12 20V5M19 20v-7',
  help: 'M9.2 9a3 3 0 1 1 4.1 2.8c-.8.4-1.3 1-1.3 1.9V15M12 18.5h.01',
  close: 'M6 6l12 12M18 6L6 18',
  share: 'M12 4v11M7.5 8.5L12 4l4.5 4.5M5 13v6h14v-6',
  arrow: 'M5 12h14M13 6l6 6-6 6',
  sound: 'M4 10v4h4l5 4V6L8 10H4zM16.5 9a4 4 0 0 1 0 6',
  mute: 'M4 10v4h4l5 4V6L8 10H4zM17 10l4 4M21 10l-4 4',
  reset: 'M4 12a8 8 0 1 0 2.4-5.7M4 4v4.3h4.3',
  flag: 'M5 21V4M5 4h11l-2 4 2 4H5',
  chat: 'M4 5h16v11H11l-5 4v-4H4z',
  eye: 'M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
};

export function Icon({ name, size = 22 }: { name: Name; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={name === 'more' ? 3.2 : 1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d={paths[name]} />
    </svg>
  );
}
