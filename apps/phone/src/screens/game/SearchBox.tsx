import { Search } from "lucide-react";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";

export function SearchBox({ label, placeholder, value, onChange, busy }: { label: string; placeholder: string; value: string; onChange: (v: string) => void; busy?: React.ReactNode }) {
  return (
    <InputGroup className="bg-card h-12 rounded-full">
      <InputGroupAddon><Search /></InputGroupAddon>
      <InputGroupInput type="search" aria-label={label} className="text-base md:text-base" value={value} placeholder={placeholder}
        autoComplete="off" autoCapitalize="off" autoCorrect="off" spellCheck={false} onChange={(e) => onChange(e.target.value)} />
      {busy && <InputGroupAddon align="inline-end">{busy}</InputGroupAddon>}
    </InputGroup>
  );
}
