// src/App.tsx
// Un solo frontend para todos los clientes:
//   /superadmin  -> panel de Alluma CRM (sin tenant)
//   resto        -> CRM del tenant que corresponde al dominio o a /t/<slug> (TenantProvider);
//                   las cuentas solo-Atiendex (agenda de turnos) ven la app de Atiendex
//   .../restablecer?token=  -> elegir contraseña (invitación o recuperación)
//   .../vincular?token=     -> escanear el QR del WhatsApp de la cuenta (link de 1 hora)
import { lazy, Suspense } from "react";
import CRM from "./CRM";
import { TenantProvider } from "./tenant/TenantContext";
import { rutaInterna } from "./tenant/rutas";
import Restablecer from "./components/Restablecer";
import Vincular from "./components/Vincular";
import TooltipGlobal from "./components/TooltipGlobal";
import { useTenant } from "./tenant/useTenant";
import { soloAtiendex } from "./atiendex/api";

const SuperAdminApp = lazy(() => import("./superadmin/SuperAdminApp"));
const AtiendexApp = lazy(() => import("./atiendex/AtiendexApp"));

/** Cuentas solo-Atiendex (turnos, sin embudo de ventas): su propia app; el resto, el CRM. */
function Principal() {
  const { tenant } = useTenant();
  if (!soloAtiendex(tenant)) return <CRM />;
  return (<Suspense fallback={<div className="atx min-h-screen" />}><AtiendexApp /></Suspense>);
}

/** panel.<dominio> (ej. panel.crmalluma.com.ar) es el panel superadmin: la raíz lleva a /superadmin. */
const ES_PANEL = window.location.hostname.startsWith("panel.");
if (ES_PANEL && !window.location.pathname.startsWith("/superadmin")) {
  window.history.replaceState(null, "", "/superadmin" + (window.location.pathname === "/" ? "" : window.location.pathname) + window.location.search);
}

export default function App() {
  if (ES_PANEL || window.location.pathname.startsWith("/superadmin")) {
    return (
      <Suspense fallback={<div className="min-h-screen bg-slate-50" />}>
        <SuperAdminApp />
        <TooltipGlobal />
      </Suspense>
    );
  }
  return (
    <TenantProvider>
      {rutaInterna().startsWith("/restablecer") ? <Restablecer /> : rutaInterna().startsWith("/vincular") ? <Vincular /> : <Principal />}
      <TooltipGlobal />
    </TenantProvider>
  );
}
