import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

/** One search result. Never shows the score: that is the thing being guessed. */
export function PickRow({ title, detail, note, takenBy, onPick }: { title: string; detail?: string | null; note?: string | null; takenBy?: string; onPick: () => void }) {
  return (
    <li className="flex items-center gap-3 py-2 pr-2 pl-4">
      <div className="min-w-0 flex-1">
        <div className="line-clamp-2 font-medium break-words">{title}</div>
        {detail && <div className="text-muted-foreground truncate text-sm">{detail}</div>}
        {note && <div className="text-muted-foreground truncate text-sm">{note}</div>}
        {takenBy && <Badge variant="outline" className="border-warn text-warn mt-1 max-w-full"><span className="truncate">Taken by {takenBy}</span></Badge>}
      </div>
      <Button className="h-11 rounded-none px-5" disabled={!!takenBy} onClick={onPick} aria-label={`Pick ${title}${detail ? `, ${detail}` : ""}`}>Pick</Button>
    </li>
  );
}

export const resultList = "bg-card flex flex-col divide-y overflow-hidden rounded-none border";
