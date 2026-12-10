import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import ErrorBoundary from "./errores/ErrorBoundary";
import CapaAvisos from "./ui/CapaAvisos";
import { instalarReporteDeErrores } from "./errores/reportar";
import "./index.css";
import { destinoAlias } from "./tenant/rutas";

instalarReporteDeErrores();

// /t/sandocall -> /t/pymeatenta (alias de la marca; el slug real no cambia)
const alias = destinoAlias();
if (alias) window.history.replaceState(null, "", alias);

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <ErrorBoundary>
      <App />
      <CapaAvisos />
    </ErrorBoundary>
  </React.StrictMode>
);
