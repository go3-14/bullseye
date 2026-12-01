import { ChevronLeft } from "lucide-react";
import { Button } from "@/components/ui/button";

export function AppBar({ title, onBack, backLabel, right }: { title: string; onBack?: () => void; backLabel?: string; right?: React.ReactNode }) {
  return (
    <header className="bg-background/85 sticky top-0 z-10 -mx-4 mb-4 flex h-14 items-center gap-1 border-b px-2 backdrop-blur supports-[backdrop-filter]:bg-background/70">
      {onBack ? (
        <Button variant="ghost" size="icon" className="size-11" onClick={onBack} aria-label={backLabel ?? "Back"}>
          <ChevronLeft className="size-6" />
        </Button>
      ) : (
        <span className="w-2" />
      )}
      <h1 className="min-w-0 flex-1 truncate text-lg font-semibold tracking-tight">{title}</h1>
      {right}
    </header>
  );
}
