import { ExternalLink } from "lucide-react";
import { letterboxdUrl } from "@/game/links";
import type { Pick } from "@/game/types";

export function LetterboxdLink({ pick }: { pick: Pick }) {
  return (
    <a href={letterboxdUrl(pick)} target="_blank" rel="noreferrer" aria-label={`Open ${pick.name} on Letterboxd`}
      className="text-primary focus-visible:ring-ring/50 inline-flex min-h-11 items-center gap-1.5 self-start rounded-none text-sm font-medium underline-offset-4 outline-none hover:underline focus-visible:ring-[3px]">
      Open on Letterboxd <ExternalLink className="size-3.5" />
    </a>
  );
}
