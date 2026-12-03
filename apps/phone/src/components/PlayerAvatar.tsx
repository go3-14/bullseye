import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";

const COLOURS = ["bg-player-1", "bg-player-2", "bg-player-3", "bg-player-4", "bg-player-5", "bg-player-6"];

/** A player's initial on their own colour, by their position in the game, so it stays the same everywhere. */
export function PlayerAvatar({ name, index, className }: { name: string; index: number; className?: string }) {
  return (
    <Avatar className={className} aria-hidden>
      <AvatarFallback className={cn("font-display text-player-foreground font-bold", COLOURS[Math.max(0, index) % COLOURS.length])}>
        {[...name.trim()][0]?.toUpperCase() ?? "?"}
      </AvatarFallback>
    </Avatar>
  );
}
