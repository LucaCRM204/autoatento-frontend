// src/App.tsx
// Un solo frontend para todos los clientes:
//   /superadmin  -> panel de PymeAtenta (sin tenant)
//   resto        -> CRM del tenant que corresponde al dominio o a /t/<slug> (TenantProvider)
//   .../restablecer?token=  -> elegir contraseña (invitación o recuperación)
//   .../vincular?token=     -> escanear el QR del WhatsApp de la cuenta (link de 1 hora)
import { lazy, Suspense } from "react";
import CRM from "./CRM";
import { TenantProvider } from "./tenant/TenantContext";
import { rutaInterna } from "./tenant/rutas";
import Restablecer from "./components/Restablecer";
import Vincular from "./components/Vincular";

const SuperAdminApp = lazy(() => import("./superadmin/SuperAdminApp"));

export default function App() {
  if (window.location.pathname.startsWith("/superadmin")) {
    return (
      <Suspense fallback={<div className="min-h-screen bg-slate-50" />}>
        <SuperAdminApp />
      </Suspense>
    );
  }
  return (
    <TenantProvider>
      {rutaInterna().startsWith("/restablecer") ? <Restablecer /> : rutaInterna().startsWith("/vincular") ? <Vincular /> : <CRM />}
    </TenantProvider>
  );
}
