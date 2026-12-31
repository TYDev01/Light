import type { ReactNode } from "react";

export type Tone = "green" | "red" | "blue" | "dim";

export function Note({ tone, children }: { tone: Tone; children: ReactNode }) {
  return <span className={`card-note note-${tone}`}>{children}</span>;
}

type TileProps = { label: string; value: ReactNode; unit?: string; note?: ReactNode };

function TileBody({ label, value, unit, note }: TileProps) {
  return (
    <>
      <div className="card-label">{label}</div>
      <div className="card-value">
        {value}
        {unit && <span className="unit">{unit}</span>}
      </div>
      {note}
    </>
  );
}

/** A figure in its own card. */
export const StatCard = (props: TileProps) => <div className="card"><TileBody {...props} /></div>;
/** A figure inside a larger card. */
export const Tile = (props: TileProps) => <div className="spend-sub"><TileBody {...props} /></div>;

export function Panel({ title, action, className = "energy-card", children }: {
  title: string;
  action?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={`card ${className}`}>
      <div className="spend-head">
        <div className="card-label flush">{title}</div>
        {action}
      </div>
      {children}
    </div>
  );
}

export const Empty = ({ children }: { children: ReactNode }) => <div className="spend-empty">{children}</div>;

export const PageTitle = ({ children }: { children: ReactNode }) => <h1 className="page-title">{children}</h1>;
