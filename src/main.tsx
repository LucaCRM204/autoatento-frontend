import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import ErrorBoundary from "./errores/ErrorBoundary";
import { instalarReporteDeErrores } from "./errores/reportar";
import "./index.css";

instalarReporteDeErrores();

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </React.StrictMode>
);
