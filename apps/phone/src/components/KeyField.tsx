import { useState } from "react";
import { KeyRound } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from "@/components/ui/input-group";
import { saveApiKey, useApiKey } from "@/game/apiKey";

/** Where movie ratings get their key. Collapses to one line once a key is saved. */
export function KeyField() {
  const key = useApiKey();
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState("");
  const save = () => {
    if (!value.trim()) return void toast.error("Paste your key first.");
    saveApiKey(value);
    setValue("");
    setEditing(false);
    toast.success("Key saved on this phone");
  };
  if (key && !editing) {
    return (
      <div className="text-muted-foreground flex items-center gap-2 text-sm">
        <KeyRound className="size-4 shrink-0" />
        <span className="flex-1">Movie ratings key saved</span>
        <Button variant="ghost" className="h-11 rounded-none" onClick={() => setEditing(true)}>Change</Button>
      </div>
    );
  }
  return (
    <Field>
      <FieldLabel htmlFor="mdb-key">Key for movie ratings</FieldLabel>
      <InputGroup className="bg-card h-12 rounded-none">
        <InputGroupAddon><KeyRound /></InputGroupAddon>
        <InputGroupInput id="mdb-key" type="password" autoComplete="off" value={value} placeholder="Paste your MDBList key"
          onChange={(e) => setValue(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") save(); }} />
        <InputGroupAddon align="inline-end">
          <InputGroupButton size="sm" variant="secondary" className="relative h-9 after:absolute after:-inset-1 rounded-none px-4" onClick={save}>Save</InputGroupButton>
        </InputGroupAddon>
      </InputGroup>
      <FieldDescription>
        Free from <a href="https://mdblist.com/preferences/" target="_blank" rel="noreferrer">mdblist.com, under Preferences, API</a>. It stays on this phone.
      </FieldDescription>
    </Field>
  );
}
