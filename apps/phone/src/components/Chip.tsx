import { X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

/** A rounded label, with a remove button when `onRemove` is given. */
/** `image` sits at the start, e.g. a film poster. */
export function Chip({ children, label, onRemove, className, image }: { children: React.ReactNode; label: string; onRemove?: () => void; className?: string; image?: React.ReactNode }) {
  return (
    <Badge variant="secondary" className={cn("h-9 max-w-full gap-1.5 rounded-none text-sm", onRemove ? "pr-1" : "pr-3", image ? "pl-1" : "pl-3", className)}>
      {image}
      <span className="truncate">{children}</span>
      {onRemove && (
        <button type="button" className="hover:bg-background/60 focus-visible:ring-ring/50 relative grid size-7 shrink-0 place-items-center rounded-none outline-none after:absolute after:-inset-2 focus-visible:ring-[3px]"
          aria-label={`Remove ${label}`} onClick={onRemove}>
          <X className="size-3.5" />
        </button>
      )}
    </Badge>
  );
}
