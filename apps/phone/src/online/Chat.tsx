import { useEffect, useLayoutEffect, useRef, useState, type FormEvent } from "react";
import { Dialog } from "radix-ui";
import { MessageSquare, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PlayerMark } from "@/table/PlayerMark";
import { cn } from "@/lib/utils";
import { EMOJIS, MAX_CHAT, TAUNTS, type ChatMsg, type ErrorCode } from "@cricket/shared";
import type { ScreenProps } from "./types";
import { loadChatPrefs, saveChatPrefs, type ChatPrefs } from "./chatPrefs";

/** Chat problems the server reports, in plain words. Other error codes are not chat's to show. */
export function chatError(code: ErrorCode): string | null {
  switch (code) {
    case "chat-link": return "Links are not allowed in chat.";
    case "chat-slur": return "That message was not sent. It uses language the chat does not allow.";
    case "chat-too-fast": return "You are sending too fast. Wait a moment, then try again.";
    case "chat-too-long": return `Messages can be up to ${MAX_CHAT} characters.`;
    default: return null;
  }
}

/** Messages from other players that arrived after `seenId`. Nothing is unread before the first message seen. */
export function countUnread(chat: ChatMsg[], seenId: string | null, self: string): number {
  const from = seenId === null ? 0 : chat.findIndex((m) => m.id === seenId) + 1;
  if (seenId !== null && from === 0) return 0;
  return chat.slice(from).filter((m) => m.pid !== self).length;
}

const lastId = (chat: ChatMsg[]) => chat.at(-1)?.id ?? null;

/** Chat button (in the room bar, so it never covers a control) and a bottom sheet with the room's messages. The sheet is a Radix dialog, so focus is trapped and returned. */
export function Chat({ link, room }: ScreenProps) {
  const [open, setOpen] = useState(false);
  const [seenId, setSeenId] = useState<string | null>(() => lastId(link.chat));
  const [prefs, setPrefs] = useState<ChatPrefs>(loadChatPrefs);
  const [error, setError] = useState<string | null>(null);
  const [text, setText] = useState("");
  const listRef = useRef<HTMLOListElement>(null);
  const atBottom = useRef(true);
  const live = link.status === "open";
  const unread = open ? 0 : countUnread(link.chat, seenId, room.you);

  useEffect(() => link.onError((code) => {
    const msg = chatError(code);
    if (msg) setError(msg);
  }), [link.onError]);

  // Follow new messages only while the reader is already at the bottom.
  useLayoutEffect(() => {
    const el = listRef.current;
    if (open && el && atBottom.current) el.scrollTop = el.scrollHeight;
  }, [open, link.chat]);

  const changeOpen = (next: boolean) => {
    setOpen(next);
    if (next) atBottom.current = true;
    else setSeenId(lastId(link.chat));
  };

  const togglePrefs = () => {
    const next = { ...prefs, hideSwearing: !prefs.hideSwearing };
    setPrefs(next);
    saveChatPrefs(next);
  };

  const send = (value: string) => {
    const t = value.trim();
    if (!t || !live) return false;
    setError(null);
    return link.send({ t: "chat", text: t });
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    // Keep what was typed if it couldn't be sent.
    if (send(text)) setText("");
  };

  return (
    <Dialog.Root open={open} onOpenChange={changeOpen}>
      <Dialog.Trigger asChild>
        <Button variant="outline" size="lg"
          aria-label={unread ? `Chat, ${unread} unread ${unread === 1 ? "message" : "messages"}` : "Chat"}
          className="relative h-11 min-w-11 shrink-0 rounded-xl px-3">
          <MessageSquare />
          {unread > 0 && (
            <span aria-hidden className="bg-win text-win-foreground font-tall absolute -top-2 -right-2 grid h-6 min-w-6 place-items-center rounded-full px-1.5 text-sm font-extrabold">
              {unread > 9 ? "9+" : unread}
            </span>
          )}
        </Button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/50" />
        <Dialog.Content className="bg-popover text-popover-foreground fixed inset-x-2 bottom-2 z-50 mx-auto flex h-[min(85dvh,42rem)] max-w-md flex-col rounded-2xl border outline-none">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b px-4 py-3">
            <Dialog.Title className="font-tall min-w-0 grow text-2xl leading-none font-extrabold uppercase">Table chat</Dialog.Title>
            <Dialog.Description className="sr-only">Messages from everyone at the table, with quick replies.</Dialog.Description>
            <button type="button" role="switch" aria-checked={prefs.hideSwearing} onClick={togglePrefs}
              className="focus-visible:ring-ring/50 flex h-11 shrink-0 items-center gap-2 rounded-xl px-2 text-sm outline-none focus-visible:ring-[3px]">
              Hide swearing
              <span aria-hidden className={cn("relative inline-block h-5 w-9 rounded-full border-2", prefs.hideSwearing ? "bg-primary border-primary" : "border-border")}>
                <span className={cn("absolute top-0 size-3.5 rounded-full bg-current transition-[left]", prefs.hideSwearing ? "left-4 text-primary-foreground" : "left-0 text-foreground")} />
              </span>
            </button>
            <Dialog.Close asChild>
              <Button variant="ghost" size="icon" aria-label="Close chat" className="size-11 rounded-xl">
                <X />
              </Button>
            </Dialog.Close>
          </div>

          <ol ref={listRef} role="log" aria-label="Messages"
            onScroll={(e) => { const el = e.currentTarget; atBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 24; }}
            className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-4 py-3">
            {link.chat.length === 0 && <li className="text-muted-foreground text-sm">No messages yet.</li>}
            {link.chat.map((m) => {
              const mine = m.pid === room.you;
              const seat = room.players.findIndex((p) => p.id === m.pid);
              return (
                <li key={m.id} className={cn("flex max-w-[85%] flex-col gap-1", mine ? "self-end items-end" : "self-start items-start")}>
                  <span className="text-muted-foreground flex items-center gap-1.5 text-sm">
                    {!mine && <PlayerMark index={seat} className="h-3.5" />}
                    {mine ? "You" : m.name} {new Date(m.at).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}
                    {mine && <PlayerMark index={seat} className="h-3.5" />}
                  </span>
                  <span className={cn("rounded-2xl px-3.5 py-2 break-words whitespace-pre-wrap", mine ? "bg-primary text-primary-foreground rounded-br-sm" : "bg-secondary text-secondary-foreground rounded-bl-sm")}>
                    {prefs.hideSwearing ? m.masked : m.text}
                  </span>
                </li>
              );
            })}
          </ol>

          <div className="flex flex-col gap-2 border-t px-4 py-3">
            {error && <p role="alert" className="text-destructive text-sm">{error}</p>}
            {!live && <p className="text-muted-foreground text-sm">Reconnecting. Messages can be sent when the connection is back.</p>}
            <div className="grid grid-cols-8 gap-1">
              {EMOJIS.map((e) => (
                <button key={e} type="button" disabled={!live} aria-label={`Send ${e}`} onClick={() => send(e)}
                  className="bg-secondary focus-visible:ring-ring/50 grid h-11 place-items-center rounded-lg text-xl outline-none focus-visible:ring-[3px] disabled:opacity-50">
                  {e}
                </button>
              ))}
            </div>
            <div className="flex max-h-28 flex-wrap content-start gap-2 overflow-y-auto">
              {TAUNTS.map((t) => (
                <Button key={t} type="button" variant="outline" disabled={!live} onClick={() => send(t)}
                  className="h-11 rounded-full px-4 font-normal">
                  {t}
                </Button>
              ))}
            </div>
            <form onSubmit={submit} className="flex gap-2">
              <Input value={text} onChange={(e) => setText(e.target.value)} maxLength={MAX_CHAT}
                placeholder="Type a message" aria-label="Message" disabled={!live} className="h-12 min-w-0 flex-1 rounded-xl text-base" />
              <Button type="submit" disabled={!live || !text.trim()} className="h-12 rounded-xl px-5">Send</Button>
            </form>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
