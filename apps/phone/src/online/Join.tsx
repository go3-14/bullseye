import { useState } from "react";
import { Shuffle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { AppBar } from "@/components/AppBar";
import { MAX_NAME } from "@cricket/shared";
import { cleanName, normaliseCode } from "./code";
import { getGuest, randomName, saveGuestName } from "./guest";
import { createRoom, onlineAvailable, roomInfo } from "./server";

/**
 * Where a visit starts: choose a name, then create a room, or join one by code.
 * `linkCode` is set when the page was opened from an invite link.
 */
export function Join({ linkCode, onJoin, onBack }: { linkCode: string | null; onJoin: (code: string) => void; onBack: () => void }) {
  const [name, setName] = useState(() => getGuest().name);
  const [typed, setTyped] = useState("");
  const [error, setError] = useState<{ text: string; offerCreate: boolean } | null>(null);
  const [busy, setBusy] = useState(false);

  const chosenName = (): string | null => {
    const clean = cleanName(name);
    if (!clean) setError({ text: "Type a name first.", offerCreate: false });
    return clean;
  };

  const create = async () => {
    const clean = chosenName();
    if (!clean) return;
    saveGuestName(clean);
    setBusy(true);
    setError(null);
    try {
      onJoin(await createRoom());
    } catch {
      setError({ text: "Couldn't create a room. Check your connection, then try again.", offerCreate: false });
    } finally {
      setBusy(false);
    }
  };

  const join = async (code: string) => {
    const clean = chosenName();
    if (!clean) return;
    saveGuestName(clean);
    setBusy(true);
    setError(null);
    try {
      const info = await roomInfo(code);
      if (!info) setError({ text: `There's no room called ${code}.`, offerCreate: true });
      else if (info.full) setError({ text: "That room is full.", offerCreate: true });
      else onJoin(info.code);
    } catch {
      setError({ text: "Couldn't reach online play. Check your connection, then try again.", offerCreate: false });
    } finally {
      setBusy(false);
    }
  };

  const typedCode = normaliseCode(typed);
  const errorBox = error && (
    <div role="alert" className="border-destructive text-destructive bg-card flex flex-col gap-3 rounded-xl border p-4">
      <p>{error.text}</p>
      {error.offerCreate && (
        <Button variant="outline" className="text-foreground h-11 self-start" onClick={create} disabled={busy}>Create a room instead</Button>
      )}
    </div>
  );

  const nameField = (
    <Field>
      <FieldLabel htmlFor="online-name">Your name</FieldLabel>
      <div className="flex gap-2">
        <Input id="online-name" className="bg-card h-12" value={name} maxLength={MAX_NAME} autoComplete="off"
          onChange={(e) => setName(e.target.value)} />
        <Button variant="outline" size="icon" className="size-12 shrink-0 rounded-xl" aria-label="Pick another random name"
          onClick={() => setName(randomName())}>
          <Shuffle />
        </Button>
      </div>
      <FieldDescription>Other players see this name.</FieldDescription>
    </Field>
  );

  if (!onlineAvailable) {
    return (
      <>
        <AppBar title="Play with friends" onBack={onBack} backLabel="Home" />
        <p className="text-muted-foreground">Online play isn't available in this build.</p>
      </>
    );
  }

  if (linkCode) {
    return (
      <>
        <AppBar title="Join a room" onBack={onBack} backLabel="Home" />
        <div className="flex flex-1 flex-col gap-6">
          <section aria-label="Invite" className="flex flex-col items-center gap-2 py-4 text-center">
            <p className="text-muted-foreground">You've been invited to room</p>
            <p className="font-tall text-win text-[5rem] leading-none font-extrabold tracking-[0.12em]">{linkCode}</p>
          </section>
          {nameField}
          {errorBox}
          <Button className="h-14 w-full" disabled={busy} onClick={() => join(linkCode)}>Join room</Button>
        </div>
      </>
    );
  }

  return (
    <>
      <AppBar title="Play with friends" onBack={onBack} backLabel="Home" />
      <div className="flex flex-1 flex-col gap-8">
        {nameField}
        {errorBox}
        <section aria-labelledby="new-room" className="flex flex-col gap-3">
          <h2 id="new-room" className="font-tall text-2xl leading-none font-extrabold uppercase">New room</h2>
          <Button className="h-14 w-full" disabled={busy} onClick={create}>Create a room</Button>
        </section>
        <section aria-labelledby="have-code" className="flex flex-col gap-3">
          <h2 id="have-code" className="font-tall text-2xl leading-none font-extrabold uppercase">Have a code?</h2>
          <div className="flex gap-2">
            <Input aria-label="Room code" className="bg-card h-14 font-tall text-3xl font-extrabold tracking-[0.3em] uppercase" value={typed}
              maxLength={12} autoCapitalize="characters" autoComplete="off" spellCheck={false} placeholder="ABCDE"
              onChange={(e) => setTyped(e.target.value.toUpperCase())}
              onKeyDown={(e) => { if (e.key === "Enter" && typedCode) join(typedCode); }} />
            <Button variant="outline" className="h-14 shrink-0 rounded-xl px-5" disabled={busy || !typedCode}
              onClick={() => typedCode && join(typedCode)}>Join</Button>
          </div>
          {typed && !typedCode && <p className="text-muted-foreground text-sm">Codes are five letters or numbers.</p>}
        </section>
      </div>
    </>
  );
}
