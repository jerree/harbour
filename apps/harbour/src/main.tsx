import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@harbour/ui/theme.css";
import "./app.css";
import { Root } from "./Root.js";

const root = document.getElementById("root");
if (!root) throw new Error("No #root element found");

createRoot(root).render(
  <StrictMode>
    <Root />
  </StrictMode>
);
