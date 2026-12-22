import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import "./styles.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <TooltipProvider delayDuration={400}>
      <div className="scene" aria-hidden="true" />
      <App />
      <Toaster position="top-center" richColors closeButton />
    </TooltipProvider>
  </StrictMode>,
);
