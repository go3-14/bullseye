import { X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

/** A rounded label, with a remove button when `onRemove` is given. */
export function Chip({ children, label, onRemove, className }: { children: React.ReactNode; label: string; onRemove?: () => void; className?: string }) {
  return (
    <Badge variant="secondary" className={cn("h-9 max-w-full gap-1.5 rounded-full text-sm", onRemove ? "pr-1 pl-3" : "px-3", className)}>
      <span className="truncate">{children}</span>
      {onRemove && (
        <button type="button" className="hover:bg-background/60 focus-visible:ring-ring/50 relative grid size-7 shrink-0 place-items-center rounded-full outline-none after:absolute after:-inset-2 focus-visible:ring-[3px]"
          aria-label={`Remove ${label}`} onClick={onRemove}>
          <X className="size-3.5" />
        </button>
      )}
    </Badge>
  );
}
