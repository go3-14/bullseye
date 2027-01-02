import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Share2 } from "lucide-react";
import { MAX_NAME, MAX_PICKS, ROUND_CHOICES, TIMERS, type Settings } from "@cricket/shared";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { PlayerMark } from "@/table/PlayerMark";
import { cn } from "@/lib/utils";
import { cleanName } from "./code";
import { playerMark, startProblem, timerLabel } from "./lobby";
import type { ScreenProps } from "./types";

const choice = "h-11 min-w-11 rounded-xl border-2 px-4";

export function Lobby({ link, room }: ScreenProps) {
  const isHost = room.host === room.you;
  const me = room.players.find((p) => p.id === room.you);
  const problem = startProblem(room.players);
  // Players who were already here when the lobby opened do not animate in; anyone who joins later does.
  const [arrived] = useState(() => new Set(room.players.map((p) => p.id)));
  const [draft, setDraft] = useState(me?.name ?? "");
  const [nameError, setNameError] = useState<string | null>(null);
  const [showLink, setShowLink] = useState(false);
  const url = `${location.origin}${location.pathname}?room=${room.code}`;

  const rename = () => {
    const name = cleanName(draft);
    if (!name) return setNameError(`Type a name of 1 to ${MAX_NAME} characters.`);
    setNameError(null);
    setDraft(name);
    if (name !== me?.name) link.send({ t: "rename", name });
  };

  // Settings are sent whole, so a second quick tap builds on the first instead of undoing it.
  const wanted = useRef(room.settings);
  useEffect(() => { wanted.current = room.settings; }, [room.settings]);
  const setSettings = (next: Partial<Settings>) => {
    wanted.current = { ...wanted.current, ...next };
    link.send({ t: "settings", settings: wanted.current });
  };

  const share = async () => {
    if (navigator.share) {
      try {
        await navigator.share({ title: "Bullseye", text: `Join my Bullseye room, code ${room.code}`, url });
        return;
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") return;
      }
    }
    if (navigator.clipboard) {
      try {
        await navigator.clipboard.writeText(url);
        toast.success("Link copied");
        return;
      } catch {
        // Not allowed here: show the link to copy by hand.
      }
    }
    setShowLink(true);
  };

  return (
    <div className="flex flex-1 flex-col gap-8 pb-4">
      <section aria-labelledby="code" className="flex flex-col gap-3">
        <h2 id="code" className="text-muted-foreground text-sm">Room code</h2>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
          <p className="font-tall text-win text-[5rem] leading-none font-extrabold tracking-[0.12em]">{room.code}</p>
          <Button variant="outline" className="h-11 rounded-xl px-4" onClick={share}>
            <Share2 />Share invite
          </Button>
        </div>
        {showLink && (
          <Field>
            <FieldLabel htmlFor="invite-link">Invite link</FieldLabel>
            <Input id="invite-link" readOnly value={url} className="bg-card h-12" onFocus={(e) => e.currentTarget.select()} />
          </Field>
        )}
      </section>

      <section aria-labelledby="players" className="flex flex-col gap-3">
        <h2 id="players" className="font-tall text-2xl leading-none font-extrabold uppercase">Players</h2>
        <ul className="bg-card divide-border divide-y rounded-xl">
          {room.players.map((p, i) => {
            const mark = playerMark(p, room.host);
            return (
              <li key={p.id} className={cn("flex min-h-12 items-center justify-between gap-3 px-4 py-2", !arrived.has(p.id) && "deal")}>
                <span className="flex min-w-0 flex-1 items-center gap-3">
                  <PlayerMark index={i} className="h-5" />
                  <span className={cn("min-w-0 truncate text-base", p.status !== "on" && "text-muted-foreground")}>
                    {p.name}{p.id === room.you ? " (you)" : ""}
                  </span>
                </span>
                {mark && (
                  <span className={cn("shrink-0 rounded-full border px-2.5 py-0.5 text-sm", mark === "Host" ? "border-win text-win" : "border-border text-muted-foreground")}>
                    {mark}
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      <section className="flex flex-col gap-3">
        <Field data-invalid={nameError ? true : undefined}>
          <FieldLabel htmlFor="lobby-name">Your name</FieldLabel>
          <div className="flex gap-2">
            <Input id="lobby-name" className="bg-card h-12" value={draft} maxLength={MAX_NAME} autoComplete="off"
              onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") rename(); }} />
            <Button variant="outline" className="h-12 shrink-0 rounded-xl px-4" onClick={rename}>Save</Button>
          </div>
          {nameError && <p role="alert" className="text-destructive text-sm">{nameError}</p>}
        </Field>
      </section>

      <section aria-labelledby="settings" className="flex flex-col gap-4">
        <h2 id="settings" className="font-tall text-2xl leading-none font-extrabold uppercase">Settings</h2>
        {isHost ? (
          <>
            <SettingRow label="Picks each round">
              {Array.from({ length: MAX_PICKS }, (_, i) => i + 1).map((n) => (
                <ChoiceButton key={n} pressed={room.settings.picks === n} onClick={() => setSettings({ picks: n })}>{n}</ChoiceButton>
              ))}
            </SettingRow>
            <SettingRow label="Time to pick">
              {TIMERS.map((t) => (
                <ChoiceButton key={String(t)} pressed={room.settings.timer === t} onClick={() => setSettings({ timer: t })}>
                  {t === null ? "None" : `${t}s`}
                </ChoiceButton>
              ))}
            </SettingRow>
            <SettingRow label="Rounds">
              {ROUND_CHOICES.map((n) => (
                <ChoiceButton key={n} pressed={room.settings.rounds === n} onClick={() => setSettings({ rounds: n })}>{n}</ChoiceButton>
              ))}
            </SettingRow>
          </>
        ) : (
          <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2">
            <dt className="text-muted-foreground">Picks each round</dt>
            <dd>{room.settings.picks}</dd>
            <dt className="text-muted-foreground">Time to pick</dt>
            <dd>{timerLabel(room.settings.timer)}</dd>
            <dt className="text-muted-foreground">Rounds</dt>
            <dd>{room.settings.rounds}</dd>
          </dl>
        )}
      </section>

      {isHost ? (
        <section aria-labelledby="start" className="bg-background/90 border-border sticky bottom-0 -mx-4 mt-auto flex flex-col gap-2 border-t px-4 pt-3 pb-4 backdrop-blur">
          <Button className="h-14 w-full" disabled={problem !== null} onClick={() => link.send({ t: "begin" })}>Start game</Button>
          {problem && <p className="text-muted-foreground text-sm">{problem}</p>}
        </section>
      ) : (
        <section aria-labelledby="start" className="mt-auto">
          <p className="text-muted-foreground">Waiting for the host to start the game.</p>
        </section>
      )}
    </div>
  );
}

function SettingRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-2">
      <p className="text-muted-foreground text-sm">{label}</p>
      <div className="flex flex-wrap gap-2">{children}</div>
    </div>
  );
}

function ChoiceButton({ pressed, onClick, children }: { pressed: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <Button type="button" variant="outline" aria-pressed={pressed} onClick={onClick}
      className={cn(choice, pressed && "bg-lit text-ink border-glow hover:bg-lit")}>
      {children}
    </Button>
  );
}
