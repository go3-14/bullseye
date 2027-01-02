import { useCallback, useEffect, useMemo, useRef, useSyncExternalStore } from "react";
import { toast } from "sonner";
import type { ClientMsg } from "@cricket/shared";
import { RoomConnection, type Dial } from "./connection";
import { getGuest, saveGuestName } from "./guest";
import { wsUrl } from "./server";
import type { RoomLink } from "./types";

const browserDial: Dial = (url, events) => {
  const ws = new WebSocket(url);
  ws.onopen = () => events.open();
  ws.onmessage = (e) => events.message(String(e.data));
  ws.onclose = (e) => events.close(e.code);
  return {
    send: (data) => ws.send(data),
    close: () => ws.close(),
  };
};

/** The live connection to a room, for the screens. Reconnects itself; see RoomConnection. */
export function useRoom(code: string, name: string): RoomLink {
  const nameRef = useRef(name);
  useEffect(() => { nameRef.current = name; }, [name]);

  const conn = useMemo(
    () => new RoomConnection({
      url: wsUrl(code),
      hello: (): ClientMsg => ({ t: "hello", token: getGuest().token, name: nameRef.current }),
      dial: browserDial,
    }),
    [code],
  );

  useEffect(() => {
    conn.start();
    const wake = () => { if (document.visibilityState !== "hidden") conn.wake(); };
    window.addEventListener("online", wake);
    // Losing the network doesn't close the socket, so check it now rather than at the next ping.
    window.addEventListener("offline", wake);
    document.addEventListener("visibilitychange", wake);
    return () => {
      window.removeEventListener("online", wake);
      window.removeEventListener("offline", wake);
      document.removeEventListener("visibilitychange", wake);
      conn.stop();
    };
  }, [conn]);

  const snap = useSyncExternalStore(conn.subscribe, conn.getSnapshot);

  const send = useCallback((msg: ClientMsg) => {
    if (msg.t === "rename") {
      nameRef.current = msg.name;
      saveGuestName(msg.name);
    }
    const sent = conn.send(msg);
    if (!sent) toast.error("Not connected. Try again in a moment.");
    return sent;
  }, [conn]);

  return useMemo(() => ({ ...snap, send, onError: conn.onError }), [snap, send, conn]);
}
