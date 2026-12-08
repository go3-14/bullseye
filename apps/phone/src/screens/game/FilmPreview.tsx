import { useEffect, useState } from "react";
import { ChevronDown, Film as FilmIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { MdbError, PROBLEMS, filmInfo, infoLine, runtimeLabel, type Film, type FilmInfo } from "@/game/mdblist";
import type { Pick } from "@/game/types";
import { cn } from "@/lib/utils";

type Look = { status: "loading" } | { status: "ready"; info: FilmInfo } | { status: "failed"; message: string };

/** The pick a film makes, with whatever the preview found out about it. */
export function filmPick(f: Film, info: FilmInfo | null): Pick {
  const line = infoLine(f.year, info);
  return {
    name: f.year ? `${f.title} (${f.year})` : f.title,
    ref: f.ref,
    total: null,
    ...(info?.poster ? { poster: info.poster } : {}),
    ...(line ? { info: line } : {}),
  };
}

export function Poster({ src, title, className }: { src?: string | null; title: string; className?: string }) {
  return src ? (
    <img src={src} alt={`Poster for ${title}`} loading="lazy" referrerPolicy="no-referrer"
      className={cn("bg-muted aspect-[2/3] shrink-0 self-start rounded-none border object-cover", className)} />
  ) : (
    <div className={cn("bg-muted text-muted-foreground grid aspect-[2/3] shrink-0 self-start place-items-center rounded-none border", className)} aria-hidden>
      <FilmIcon className="size-5" />
    </div>
  );
}

/**
 * One film in the search results. Tapping it opens a preview (poster, runtime, genres, plot) so films
 * with the same title can be told apart; picking happens from there. Never shows a rating.
 */
export function FilmRow({ film, apiKey, same, open, onToggle, takenBy, onPick }: {
  film: Film; apiKey: string; same: boolean; open: boolean; onToggle: () => void;
  takenBy?: string; onPick: (p: Pick) => void;
}) {
  const year = film.year ? String(film.year) : "Year unknown";
  return (
    <li className={cn(open && "bg-muted/50")}>
      <button type="button" aria-expanded={open} onClick={onToggle}
        className="focus-visible:ring-ring/50 flex min-h-14 w-full items-center gap-3 py-2 pr-3 pl-4 text-left outline-none focus-visible:ring-[3px] focus-visible:ring-inset">
        <span className="min-w-0 flex-1">
          <span className="line-clamp-2 block font-medium break-words">{film.title}</span>
          <span className="text-muted-foreground block truncate text-sm">
            {same ? <><span className="text-foreground font-semibold">{year}</span> · other films share this title</> : year}
          </span>
          {takenBy && <Badge variant="outline" className="border-warn text-warn mt-1 max-w-full"><span className="truncate">Taken by {takenBy}</span></Badge>}
        </span>
        <span className="text-muted-foreground shrink-0 text-sm">{open ? "Close" : "View"}</span>
        <ChevronDown className={cn("text-muted-foreground size-4 shrink-0 transition-transform", open && "rotate-180")} />
      </button>
      {open && <FilmPreview film={film} apiKey={apiKey} takenBy={takenBy} onPick={onPick} onBack={onToggle} />}
    </li>
  );
}

function FilmPreview({ film, apiKey, takenBy, onPick, onBack }: { film: Film; apiKey: string; takenBy?: string; onPick: (p: Pick) => void; onBack: () => void }) {
  const [look, setLook] = useState<Look>({ status: "loading" });
  useEffect(() => {
    const stop = new AbortController();
    setLook({ status: "loading" });
    filmInfo(film.ref, apiKey, stop.signal).then(
      (info) => setLook({ status: "ready", info }),
      (e) => { if (!stop.signal.aborted) setLook({ status: "failed", message: e instanceof MdbError ? e.message : PROBLEMS.other }); },
    );
    return () => stop.abort();
  }, [film.ref, apiKey]);

  const info = look.status === "ready" ? look.info : null;
  const facts = [info?.runtime ? runtimeLabel(info.runtime) : null, info?.genres.join(", ") || null, info?.certification, info?.country].filter(Boolean).join(" · ");
  return (
    <div className="flex gap-3 px-4 pb-3">
      {look.status === "loading" ? <Skeleton className="aspect-[2/3] w-24 shrink-0 rounded-none" /> : <Poster src={info?.poster} title={film.title} className="w-24" />}
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        {look.status === "loading" && <><Skeleton className="h-4 w-3/4" /><Skeleton className="h-4 w-1/2" /><Skeleton className="h-12 w-full" /></>}
        {look.status === "failed" && <p className="text-muted-foreground text-sm">Couldn't load details. {look.message}</p>}
        {info?.tagline && <p className="text-sm font-medium italic break-words">{info.tagline}</p>}
        {facts && <p className="text-muted-foreground text-sm break-words">{facts}</p>}
        {info?.blurb && <p className="text-sm break-words">{info.blurb}</p>}
        {look.status === "ready" && !info?.tagline && !facts && !info?.blurb && <p className="text-muted-foreground text-sm">No details for this film.</p>}
        <div className="mt-auto flex flex-wrap gap-2 pt-1">
          <Button className="h-11 rounded-none px-5" disabled={!!takenBy || look.status === "loading"}
            aria-label={`Pick ${film.title}${film.year ? `, ${film.year}` : ""}`} onClick={() => onPick(filmPick(film, info))}>
            Pick this film
          </Button>
          <Button variant="ghost" className="h-11 rounded-none" onClick={onBack}>Back</Button>
        </div>
      </div>
    </div>
  );
}
