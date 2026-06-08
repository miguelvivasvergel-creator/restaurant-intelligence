import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import "./index.css";
import { applyCachedTheme } from "./theme/applyTheme";

// Aplicar el tema cacheado ANTES del primer render para evitar parpadeo (FOUC).
applyCachedTheme();

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);