// Splice mark: two pieces joined at a slanted seam, white on the left,
// tangerine on the right. Same 48px drawing lives in the hub as SpliceIcon.
export function GameLogo({ size = 26 }) {
  return (
    <svg viewBox="0 0 48 48" width={size} height={size} aria-hidden="true" style={{ flexShrink: 0 }}>
      <path d="M10 13H26L22 35H10a4 4 0 0 1-4-4V17a4 4 0 0 1 4-4Z" fill="#eef4f6" />
      <path d="M29.5 13H38a4 4 0 0 1 4 4V31a4 4 0 0 1-4 4H25.5Z" fill="#ff8a3d" />
    </svg>
  );
}
