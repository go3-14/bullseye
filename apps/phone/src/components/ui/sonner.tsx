import { Toaster as Sonner, type ToasterProps } from "sonner";
import { useColorScheme } from "@/lib/theme";

const Toaster = (props: ToasterProps) => {
  const scheme = useColorScheme();
  return (
    <Sonner
      theme={scheme}
      className="toaster group"
      style={
        {
          "--normal-bg": "var(--popover)",
          "--normal-text": "var(--popover-foreground)",
          "--normal-border": "var(--border)",
          fontFamily: "var(--font-sans)",
        } as React.CSSProperties
      }
      {...props}
    />
  );
};

export { Toaster };
