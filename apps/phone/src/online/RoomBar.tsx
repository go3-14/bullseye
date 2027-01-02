import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";

/** Top bar for every in-room screen: the code, a notice while reconnecting, and Leave. */
export function RoomBar({ code, reconnecting, onLeave, children }: { code: string; reconnecting: boolean; onLeave: () => void; children?: React.ReactNode }) {
  const [asking, setAsking] = useState(false);
  return (
    <>
      <header className="bg-background/85 border-border sticky top-0 z-10 -mx-4 mb-4 flex min-h-16 items-center gap-3 border-b px-4 py-2 backdrop-blur">
        <p className="min-w-0 flex-1">
          <span className="text-muted-foreground block text-sm">Room</span>
          <span className="font-tall text-win block text-2xl leading-none font-extrabold tracking-[0.15em]">{code}</span>
        </p>
        {reconnecting && (
          <span role="status" className="text-warn text-sm">Reconnecting</span>
        )}
        {children}
        <Button variant="outline" className="h-11 rounded-xl px-4" onClick={() => setAsking(true)}>Leave</Button>
      </header>
      <AlertDialog open={asking} onOpenChange={setAsking}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Leave room {code}?</AlertDialogTitle>
            <AlertDialogDescription>You won't get your place back once you leave.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="h-11">Stay</AlertDialogCancel>
            <AlertDialogAction className="h-11" onClick={onLeave}>Leave</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
