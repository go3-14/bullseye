import { useState } from "react";
import { Plus, SearchX, WifiOff } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { KeyField } from "@/components/KeyField";
import { useApiKey } from "@/game/apiKey";
import { pickKey } from "@/game/rules";
import type { Pick } from "@/game/types";
import { PickRow, resultList } from "./PickRow";
import { SearchBox } from "./SearchBox";
import { useFilmSearch } from "./useFilmSearch";

export function MovieSearch({ takenBy, onPick }: { takenBy: (key: string) => string | undefined; onPick: (p: Pick) => boolean }) {
  const key = useApiKey();
  const [q, setQ] = useState("");
  const found = useFilmSearch(q, key);
  const typed = q.trim().replace(/\s+/g, " ").slice(0, 80);
  const pick = (p: Pick) => { if (onPick(p)) setQ(""); };

  return (
    <>
      {!key && <KeyField />}
      <SearchBox label="Search films" placeholder="Film title, e.g. Heat 1995" value={q} onChange={setQ}
        busy={found.status === "searching" ? <Spinner aria-label="Searching" /> : null} />
      {typed.length < 2 && (
        <p className="text-muted-foreground px-1 text-sm">Type the title from its first word. Add the year to narrow it down.</p>
      )}
      {found.status === "failed" && (
        <Alert>
          <WifiOff />
          <AlertDescription>{found.message}</AlertDescription>
        </Alert>
      )}
      {found.status === "searching" && (
        <div className="flex flex-col gap-2" aria-hidden>
          <Skeleton className="h-14 w-full" />
          <Skeleton className="h-14 w-full" />
        </div>
      )}
      {found.status === "done" && (found.films.length > 0 ? (
        <ul className={resultList}>
          {found.films.map((f) => {
            const film: Pick = { name: f.year ? `${f.title} (${f.year})` : f.title, ref: f.ref, total: null };
            return <PickRow key={f.ref} title={f.title} detail={f.year ? String(f.year) : "Year unknown"} takenBy={takenBy(pickKey(film))} onPick={() => pick(film)} />;
          })}
        </ul>
      ) : (
        <Empty className="bg-card gap-4 border p-5 md:p-5">
          <EmptyHeader>
            <EmptyMedia variant="icon"><SearchX /></EmptyMedia>
            <EmptyTitle>No film found</EmptyTitle>
            <EmptyDescription>Titles are matched from the first word. Check the spelling, or add it yourself.</EmptyDescription>
          </EmptyHeader>
        </Empty>
      ))}
      {typed.length >= 2 && found.status !== "searching" && (
        <Button variant="ghost" className="text-muted-foreground h-11 max-w-full self-start rounded-full" onClick={() => pick({ name: typed, manual: true, total: null })}>
          <Plus data-icon="inline-start" /> <span className="truncate">Add “{typed}” and type its rating</span>
        </Button>
      )}
    </>
  );
}
