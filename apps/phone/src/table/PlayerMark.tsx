import { cn } from "@/lib/utils";

const COLOURS = ["bg-player-1", "bg-player-2", "bg-player-3", "bg-player-4", "bg-player-5", "bg-player-6", "bg-player-7", "bg-player-8"];

/** The bar of colour beside a player's name, by their position in the game, so it stays the same everywhere. */
export function PlayerMark({ index, className }: { index: number; className?: string }) {
  return <span aria-hidden className={cn("h-[1.1em] w-1 shrink-0 rounded-full", COLOURS[Math.max(0, index) % COLOURS.length], className)} />;
}
