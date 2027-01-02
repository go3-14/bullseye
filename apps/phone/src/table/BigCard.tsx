import type { ReactNode } from "react";
import type { GameKind } from "@/game/types";
import { cn } from "@/lib/utils";

/** "Joe Root" -> ["Joe", "Root"]. Film titles are never split: they are all headline. */
export function cardName(name: string, kind: GameKind): [string, string] {
  const i = name.indexOf(" ");
  return kind === "movies" || i < 0 ? ["", name] : [name.slice(0, i), name.slice(i + 1)];
}

/** Headline size, as a share of the card's width, so the longest word fits on one line. Long titles shrink to stay within a few lines. */
export function headlineSize(text: string): string {
  const longest = Math.max(1, ...text.split(/\s+/).map((w) => [...w].length));
  const cqw = Math.min(32, 168 / longest, text.length > 18 ? 400 / text.length : 32);
  return `min(${Math.max(7, cqw).toFixed(1)}cqw, 34cqh)`;
}

/** The number side stretches to the card's width. */
export const valueSize = (text: string) => `min(${Math.min(44, 182 / Math.max(1, text.length)).toFixed(1)}cqw, 42cqh)`;

function Art({ kind }: { kind: GameKind }) {
  return (
    <svg className="card-art" viewBox="0 0 300 400" preserveAspectRatio="xMidYMid slice" aria-hidden>
      <g fill="none" stroke="currentColor" strokeWidth="1.5">
        {kind === "cricket" ? (
          <>
            <circle cx="245" cy="95" r="150" />
            <path d="M158 -28Q236 100 176 228M178 -38Q258 100 198 236" />
            <path d="M149 -20Q226 100 167 220M188 -40Q268 100 208 238" strokeWidth="9" strokeDasharray="2 9" />
          </>
        ) : (
          <>
            <circle cx="230" cy="105" r="138" />
            <circle cx="230" cy="105" r="20" />
            {[0, 72, 144, 216, 288].map((a) => <circle key={a} cx="230" cy="32" r="36" transform={`rotate(${a} 230 105)`} />)}
          </>
        )}
      </g>
    </svg>
  );
}

/**
 * A card: the name on one side, its number on the other. It fills its parent, which must be
 * `relative` and have a size; its lettering scales to match.
 * `value` is only put on the page once `up`, so a hidden number can't be found early.
 */
export function BigCard({ name, kind, note, poster, value, unit, up = false, tapped = false, onTap, tapLabel, children, className }: {
  name: string; kind: GameKind;
  /** Small line at the top, e.g. a country or a year. */
  note?: string | null;
  /** A film's poster, shown behind its title. */
  poster?: string;
  value?: string; unit?: string; up?: boolean;
  /** Turned by a tap: turn faster. */
  tapped?: boolean;
  /** Makes the whole card a button. Don't combine with buttons in `children`. */
  onTap?: () => void; tapLabel?: string;
  /** Goes under the name, e.g. a swap button. */
  children?: ReactNode; className?: string;
}) {
  // Film names end in their year, which the note already gives.
  const [first, last] = cardName(note && kind === "movies" ? name.replace(/ \(\d{4}\)$/, "") : name, kind);
  return (
    <div data-kind={kind} className={cn("table-card", up && "is-up", tapped && "is-tapped", className)}>
      <div className="card-turn">
        <div className="card-side card-name" aria-hidden={up}>
          {poster ? <img src={poster} alt="" className="card-poster" /> : <Art kind={kind} />}
          {note && <span className="card-note">{note}</span>}
          <p className="card-headline">{first && <span>{first} </span>}<b style={{ fontSize: headlineSize(last) }}>{last}</b></p>
          {children}
        </div>
        <div className="card-side card-value" aria-hidden={!up}>
          <span className="card-note">{name}</span>
          <p className="card-headline">{up && value != null && <b style={{ fontSize: valueSize(value) }}>{value}</b>}{unit && <span>{unit}</span>}</p>
        </div>
      </div>
      {onTap && <button type="button" className="card-tap" aria-label={tapLabel ?? (up ? "Next card" : `Turn over ${name}`)} onClick={onTap} />}
    </div>
  );
}
