import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import { applyColorScheme } from "./lib/theme";
import "@fontsource/press-start-2p";
import "@fontsource/jersey-10";
import "@fontsource-variable/pixelify-sans";
import "./index.css";

applyColorScheme();
window.scrollTo(0, 0);
createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
