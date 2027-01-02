import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import { applyColorScheme } from "./lib/theme";
import "@fontsource-variable/big-shoulders-display";
import "@fontsource-variable/figtree";
import "./index.css";

applyColorScheme();
window.scrollTo(0, 0);
createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
