import type { CSSProperties, HTMLAttributes } from 'react';

interface PatchProps extends HTMLAttributes<HTMLDivElement> {
  w: number;
  h: number;
  cell: number;
  color: string;
}

/** A fabric patch: flat colour, faint cell grid, stitched inset edge. */
export function Patch({ w, h, cell, color, className = '', style, ...rest }: PatchProps) {
  return (
    <div
      className={`patch ${className}`}
      style={
        {
          width: w * cell,
          height: h * cell,
          '--c': color,
          '--cell': `${cell}px`,
          ...style,
        } as CSSProperties
      }
      {...rest}
    />
  );
}

/** A fixed grey blocker bar (1×1, 1×2 or 1×3). */
export function Blocker({ w, h, cell, style }: { w: number; h: number; cell: number; style?: CSSProperties }) {
  return <div className="blocker" style={{ width: w * cell, height: h * cell, ...style }} aria-hidden />;
}
