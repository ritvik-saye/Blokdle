/** Wordmark with a tiny quilt block: four blocks tucked around one grey blocker. */
export function Logo({ small }: { small?: boolean }) {
  return (
    <div className={`logo${small ? ' is-small' : ''}`} aria-label="Blokdle">
      <svg className="logo-mark" viewBox="0 0 30 30" aria-hidden>
        <rect x="1" y="1" width="16" height="10" rx="2" fill="#E4572E" />
        <rect x="19" y="1" width="10" height="16" rx="2" fill="#2A9D8F" />
        <rect x="13" y="19" width="16" height="10" rx="2" fill="#F2A93B" />
        <rect x="1" y="13" width="10" height="16" rx="2" fill="#3D5A98" />
        <rect x="13" y="13" width="4" height="4" rx="1" className="logo-knot" />
      </svg>
      <span className="logo-word">blokdle</span>
    </div>
  );
}
