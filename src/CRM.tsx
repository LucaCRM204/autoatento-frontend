import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { useEvento } from "./hooks/useEvento";
import { useRealtime, type LeadSocket, type RealtimeNotification } from "./hooks/useRealtime";
import { UserPresencePanel } from "./components/UserPresencePanel";
import {
  Calendar,
  Users,
  Trophy,
  Plus,
  Phone,
  BarChart3,
  Settings,
  Home,
  X,
  Menu,
  Trash2,
  Edit3,
  Bell,
  UserCheck,
  Download,
  Search,
  Filter,
  User,
  ChevronDown,
  FileText,
  Target,
  RefreshCw,
  UserPlus,
  MessageCircle,
  Bot,
  SlidersHorizontal,
  UserX,
  CreditCard,
  CalendarCheck,
  PhoneOutgoing,
} from "lucide-react";
import { hayVueltaOAuth } from "./atiendex/oauth";
// Turnos (Atiendex) dentro del CRM: se carga solo si la cuenta tiene agenda
const TurnosCRM = lazy(() => import("./atiendex/TurnosCRM"));
// Sando Call · Llamadas con IA (llamadas con IA para recuperar leads fríos): solo si la cuenta tiene el módulo
const LlamadorCRM = lazy(() => import("./llamador/LlamadorCRM"));
import MiCuentaFacturacion from "./components/MiCuentaFacturacion";
import BannerCobranza from "./components/BannerCobranza";
import { api, AVISO_LOGIN } from "./api";
import { getTenantSlug } from "./tenant/store";

/** localStorage: tenant de la sesión guardada (en el host compartido conviven varios). */
const SESION_TENANT = "pa_sesion_tenant";
import { useTenant } from "./tenant/useTenant";
import { BrandMark, PoweredBy } from "./tenant/branding";
import WhatsAppAdmin, { MODELOS_FIAT } from "./components/WhatsAppAdmin";
import Configuracion from "./components/Configuracion";
import Ranking from "./components/Ranking";
import WhatsAppEstado from "./components/WhatsAppEstado";
import WhatsAppConexion from "./components/WhatsAppConexion";
import CambiarClave from "./components/CambiarClave";
import AccesosUsuario, { EstadoAcceso, type UsuarioAcceso } from "./components/AccesosUsuario";
import { fechaHora } from "./components/accesosFormato";
import { prefijoTenant, rutaInterna, irA } from "./tenant/rutas";
import FichaLead from "./ficha/FichaLead";
import { clicEnFila, FILA_CLICABLE, NOMBRE_LINK } from "./components/filaLead";
import Dialogo from "./ui/Dialogo";
import ReportePublicidad from "./components/ReportePublicidad";
import { opcionesCanal, SIN_CANAL } from "./ficha/canales";
import { avisar, confirmar, mensajeDeError, estadoHttp } from "./ui/avisos";
import { telefonoInternacional } from "./utils/telefono";
import { diaLocal, mesLocal } from "./utils/fechas";
import { exportarLeadsExcel, rangoDelMes, ROLES_EXPORTAN } from "./services/exportar";
import { CamposNuevoLead, EtiquetaSelector, CamposFicha, ResumenLead } from "./components/CamposLead";
import { leerCamposNuevoLead, limpiarCamposNuevoLead } from "./components/camposNuevoLead";
import { roles, estados, fuentes, v as voc, etiquetas as etiquetasCrm, camposExtra, campoColumna, completarPlantilla, crm as crmCfg, parseCampos, esGanada } from "./tenant/crm";
import {
  listUsers,
  createUser as apiCreateUser,
  updateUser as apiUpdateUser,
  previaBaja,
  darDeBaja,
  type PreviaBaja,
  type User as Usuario,
} from "./services/users";
import {
  listLeads,
  createLead as apiCreateLead,
  updateLead as apiUpdateLead,
  deleteLead as apiDeleteLead,
  type Lead,
} from "./services/leads";
import { generarPresupuestoPDF } from "./services/presupuestos";
// import { PushNotificationSettings } from './components/PushNotificationSettings';
import WhatsAppPanel from './components/WhatsAppPanel';
import LeadDistribution from './components/DistribucionLeads';
import AgentInbox from './components/AgentInbox';
import MisTareas from './components/MisTareas';
import { mostrarLinkCopiable, AYUDA_INVITACION } from './components/mostrarLink';
import {
  listMetas,
  createMeta as apiCreateMeta,
  updateMeta as apiUpdateMeta,
  deleteMeta as apiDeleteMeta,
  // getProgresoMeta, // No usado por ahora
  type Meta,
} from "./services/metas";
// ===== Utilidades de jerarquía =====
function buildIndex(users: Usuario[]) {
  const byId = new Map<number | null, Usuario>(users.map((u) => [u.id, u]));
  const children = new Map<number, number[]>();
  users.forEach((u) => children.set(u.id, []));
  users.forEach((u) => {
    if (u.reportsTo) (children.get(u.reportsTo) as number[] | undefined)?.push(u.id);
  });
  return { byId, children };
}

function getDescendantUserIds(
  rootId: number,
  childrenIndex: Map<number, number[]>
) {
  const out: number[] = [];
  const stack = [...(childrenIndex.get(rootId) || [])];
  while (stack.length) {
    const id = stack.pop()!;
    out.push(id);
    const kids = childrenIndex.get(id) || [];
    for (const k of kids) stack.push(k);
  }
  return out;
}

// Roles, estados y fuentes salen del rubro del tenant (src/tenant/crm.ts,
// config editable en Configuración). Se importan como objetos mutables.

// Actualizar el tipo LeadRow para incluir notasInternas
// Marcas y URL del bot de WhatsApp: salen del tenant (config.marcas,
// config.wa_bot_url) vía useTenant() dentro de CRM.


const PARA_ATENDER = '__atender';

const MOTIVO_ATENDER: Record<string, string> = {
  cupo: 'Se agotaron las respuestas de IA del mes',
  apagada: 'La IA está en pausa',
  tope_global: 'La IA está en pausa',
  tope_usd: 'Se alcanzó el tope de IA del mes',
  pedido_bot: 'El bot lo derivó a una persona',
  pedido_cliente: 'El cliente pidió hablar con una persona',
};

/** Marca "Para atender": el bot derivó el lead a una persona. Tocarla lo marca como atendido. */
function ParaAtender({ lead, onAtendido }: { lead: LeadRow; onAtendido: (l: LeadRow) => Promise<void> }) {
  const [ocupado, setOcupado] = useState(false);
  if (!lead.atender) return null;
  const motivo = (lead.atender.motivo && MOTIVO_ATENDER[lead.atender.motivo]) || 'El bot lo derivó a una persona';
  return (
    <button
      type="button"
      disabled={ocupado}
      onClick={async (e) => {
        e.stopPropagation();
        if (!(await confirmar(`${motivo}.\n\n¿Ya le escribiste? Se saca la marca "Para atender".`))) return;
        setOcupado(true);
        try { await onAtendido(lead); } finally { setOcupado(false); }
      }}
      title={`${motivo}. Tocá para marcarlo como atendido.`}
      className="mt-1 inline-flex items-center gap-1 rounded-full bg-red-100 px-2 py-0.5 text-xs font-semibold text-red-800 hover:bg-red-200 disabled:opacity-50"
    >
      {ocupado ? 'Guardando…' : 'Para atender'}
    </button>
  );
}

type LeadRow = {
  id: number;
  nombre: string;
  telefono: string;
  modelo: string;
  marca?: string;
  formaPago?: string;
  infoUsado?: string;
  entrega?: boolean;
  fecha?: string;
  estado: keyof typeof estados;
  etiqueta?: string | null; // caliente / tibio / frío (config del rubro)
  /** El bot lo derivó a una persona (cupo de IA agotado, IA en pausa o pedido del cliente). */
  atender?: { motivo: string | null; desde: string | null } | null;
  campos?: Record<string, unknown> | null; // campos personalizados del rubro
  vendedor: number | null;
  notas?: string;
  fuente: keyof typeof fuentes | string;
  /** Canal de marketing (leads.canal_ref): google-ads, meta-ads, instagram... */
  canal?: string | null;
  historial?: Array<{
    estado: string;
    timestamp: string;
    usuario: string;
  }>;
  created_by?: number;
  created_at?: string;
  last_status_change?: string;
  recordatorios?: Array<{
    id: number;
    fecha: string;
    hora: string;
    descripcion: string;
    completado: boolean;
  }>;
  notasInternas?: NotaInterna[]; // se cargan del backend al abrir el modal
  notasCount?: number; // cantidad guardada en la base (viene en GET /leads)
  notasSinLeer?: number; // notas de otros que este usuario todavía no abrió
};
/**
 * Lead del backend → fila del CRM. Un solo mapeo para la carga inicial, el
 * tiempo real y las respuestas de alta/edición. "fecha" es el instante de alta
 * (created_at), así los filtros por día/mes usan la hora local y no UTC.
 */
function leadDesdeApi(L: Lead | LeadSocket): LeadRow {
  const l = L as Lead;
  return {
    id: l.id,
    nombre: l.nombre || "",
    telefono: l.telefono || "",
    modelo: l.modelo || "",
    marca: l.marca,
    formaPago: l.formaPago ?? undefined,
    infoUsado: l.infoUsado,
    entrega: l.entrega,
    fecha: l.created_at || l.fecha || "",
    estado: (l.estado || "nuevo") as LeadRow["estado"],
    vendedor: l.assigned_to ?? l.vendedor ?? null,
    notas: l.notas || "",
    fuente: (l.fuente || "otro") as LeadRow["fuente"],
    canal: l.canal_ref ?? null,
    etiqueta: l.etiqueta ?? null,
    atender: Number(l.atender_humano) === 1 ? { motivo: l.atender_motivo ?? null, desde: l.atender_desde ?? null } : null,
    campos: parseCampos(l.campos),
    historial: l.historial || [],
    created_by: l.created_by || undefined,
    created_at: l.created_at || undefined,
    last_status_change: l.last_status_change || undefined,
    ...(l.notas_count !== undefined ? { notasCount: Number(l.notas_count) || 0 } : {}),
    ...(l.notas_sin_leer !== undefined ? { notasSinLeer: Number(l.notas_sin_leer) || 0 } : {}),
    // Si el evento no trae recordatorios, no se pisan los que ya están cargados
    ...(l.recordatorios ? { recordatorios: l.recordatorios } : {}),
  };
}

type Alert = {
  id: number; // > 0: guardada en la base · < 0: local (ranking)
  userId: number;
  type: "lead_assigned" | "ranking_change" | "recordatorio" | "tarea" | string;
  message: string;
  ts: string;
  read: boolean;
  leadNombre?: string | null;
  leadId?: number | null;
};
/** Alerta tal como la devuelve GET /api/alertas. */
type AlertaApi = { id: number; user_id: number; type: string; message: string; timestamp: string; is_read: number | boolean; lead_nombre?: string | null; lead_id?: number | null };
type Seccion = "dashboard" | "leads" | "calendar" | "ranking" | "users" | "alerts" | "team" | "tareas" | "analytics" | "metas" | "asignar_tareas" | "whatsapp" | "whatsapp_admin" | "whatsapp_conexion" | "agente" | "configuracion" | "facturacion" | "turnos" | "llamador";
/** Cambio del historial de un lead (GET /leads/:id/historial). */
type HistorialEntrada = { action: string; field_name?: string | null; old_value?: string | null; new_value?: string | null; created_at: string; user_name?: string | null };
type NotaApi = { id: number; lead_id?: number; leadId?: number; texto: string; usuario?: string; user_id?: number; userId?: number; timestamp: string };
type RecordatorioApi = { id: number; fecha: string; hora: string; descripcion: string; completado: number | boolean };
type TareaApi = {
  id: number; lead_id: number; asignado_a: number; tipo: TareaSeguimiento["tipo"]; prioridad: TareaSeguimiento["prioridad"];
  fecha_limite: string; descripcion: string; completada: number | boolean; created_by?: number; creador_nombre?: string | null;
  lead_nombre?: string; lead_telefono?: string; lead_modelo?: string; lead_estado?: string; lead_vendedor?: number | null;
};
type CotizacionPlan = {
  cuotas: number;
  valorCuota: number;
  tasaInteres: number;
  totalFinanciado: number;
};

type Cotizacion = {
  id: number;
  leadId: number;
  vehiculo: string;
  precioContado: number;
  anticipo: number;
  valorUsado: number;
  planes: CotizacionPlan[];
  bonificaciones?: string;
  notas?: string;
  created_at: string;
  created_by: number;
};
type TareaSeguimiento = {
  id: number;
  leadId: number;
  asignadoA: number; // NUEVO: ID del vendedor a quien se asigna
  tipo: 'llamar' | 'whatsapp' | 'email' | 'cotizar' | 'seguimiento' | 'recuperar_perdido';
  prioridad: 'alta' | 'media' | 'baja';
  fechaLimite: string;
  descripcion: string;
  completada: boolean;
  lead?: LeadRow;
  manual?: boolean;
  createdBy?: number; // Quién creó la tarea
  createdByName?: string; // Nombre de quien creó
  recordatorioId?: number; // si sale de un recordatorio: completarla lo marca hecho en la base
};
// Tipo para Metas

// Tipo para Notas Internas
type NotaInterna = {
  id: number;
  leadId: number;
  texto: string;
  usuario: string;
  userId: number;
  timestamp: string;
};
export default function CRM() {
  // Multi-tenant: branding, módulos y config del tenant (ver src/tenant)
  const { tenant, modulo, nombreMarca, recargar: recargarTenant } = useTenant();
  const WHATSAPP_BOT_URL = tenant.config.wa_bot_url || "";
  const [users, setUsers] = useState<Usuario[]>([]);
  const [leads, setLeads] = useState<LeadRow[]>([]);
  const { byId: userById, children: childrenIndex } = useMemo(
    () => buildIndex(users),
    [users]
  );

  const [currentUser, setCurrentUser] = useState<Usuario | null>(null);
  const rolActual: string = currentUser?.role ?? "";
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  // Menú lateral en el celular (en pantallas grandes siempre está a la vista)
  const [menuAbierto, setMenuAbierto] = useState(false);
  const [activeSection, setActiveSection] = useState<
  Seccion
>(() => (/^\/facturacion/.test(rutaInterna()) ? "facturacion" : hayVueltaOAuth() ? "turnos" : "dashboard"));
  // Si la sesión se cerró sola (venció, usuario dado de baja), el login muestra el motivo
  const [loginError, setLoginError] = useState(() => {
    const m = sessionStorage.getItem(AVISO_LOGIN);
    if (m) sessionStorage.removeItem(AVISO_LOGIN);
    return m || "";
  });
  // Error al traer los datos después de entrar (no es un problema de contraseña)
  const [errorCarga, setErrorCarga] = useState("");
  // Mientras llegan usuarios y leads no se muestran listas vacías ni contadores en 0
  const [cargandoDatos, setCargandoDatos] = useState(false);
  // Contraseña provisoria o pedido de cambio: hasta elegir otra, el CRM solo muestra esa pantalla
  const [cambioObligado, setCambioObligado] = useState(false);
  useEffect(() => {
    const on = () => setCambioObligado(true);
    window.addEventListener("pymeatenta:cambiar-clave", on);
    return () => window.removeEventListener("pymeatenta:cambiar-clave", on);
  }, []);
  const [selectedEstado, setSelectedEstado] = useState<string | null>(null);
  const [selectedTeam, setSelectedTeam] = useState<string>("todos");

  // Estados para búsqueda y filtrado de leads
  const [searchText, setSearchText] = useState("");
  const [selectedVendedorFilter, setSelectedVendedorFilter] = useState<number | null>(null);
  const [selectedEstadoFilter, setSelectedEstadoFilter] = useState<string>("");
  const [selectedGerenteFilter, setSelectedGerenteFilter] = useState<string>("");
  const [selectedSupervisorFilter, setSelectedSupervisorFilter] = useState<string>("");
  const [selectedDayFilter, setSelectedDayFilter] = useState<string>("");
  const [selectedFuenteFilter, setSelectedFuenteFilter] = useState<string>("");
  const [selectedCanalFilter, setSelectedCanalFilter] = useState<string>("");
  const [showFilters, setShowFilters] = useState(false);
  const [selectedMonth, setSelectedMonth] = useState<string>("");
  const [selectedYear, setSelectedYear] = useState<string>(new Date().getFullYear().toString());
  const [dateFilterType, setDateFilterType] = useState<"created" | "status_change">("status_change");
  // Período para el reporte "Leads por Gerencia × Fuente"
  const [gerenciaReportPeriod, setGerenciaReportPeriod] = useState<"day" | "week" | "month">("day");
  const [gerenciaReportNivel, setGerenciaReportNivel] = useState<"gerencia" | "supervisor">("gerencia");
  const [gerenciaReportDate, setGerenciaReportDate] = useState<string>(diaLocal());
  // Estados para paginación de leads
  const [currentPage, setCurrentPage] = useState(1);
  const LEADS_PER_PAGE = 30;
  // Estados para filtrado de usuarios
  const [userSearchText, setUserSearchText] = useState("");
  const [selectedTeamFilter, setSelectedTeamFilter] = useState<string>("todos");
  const [exportando, setExportando] = useState(false);
  /** Años para los filtros: desde el lead más viejo hasta el año actual. */
  const aniosDisponibles = useMemo(() => {
    const actual = new Date().getFullYear();
    let min = actual;
    for (const l of leads) {
      const y = new Date(l.created_at || l.fecha || "").getFullYear();
      if (y && y < min && y > 2000) min = y;
    }
    return Array.from({ length: actual - min + 1 }, (_, i) => String(actual - i));
  }, [leads]);
  const leadsPorVendedor = useMemo(() => {
    const m = new Map<number, number>();
    for (const l of leads) if (l.vendedor) m.set(l.vendedor, (m.get(l.vendedor) || 0) + 1);
    return m;
  }, [leads]);
  const [selectedRoleFilter, setSelectedRoleFilter] = useState<string>("todos");
  const [userSortBy, setUserSortBy] = useState<"name" | "role" | "team" | "performance">("team");
  const [showUserFilters, setShowUserFilters] = useState(false);
  const [selectedLeads, setSelectedLeads] = useState<Set<number>>(new Set());
  const [showBulkReassignModal, setShowBulkReassignModal] = useState(false);
  const [bulkReassignVendorId, setBulkReassignVendorId] = useState<number | null>(null);
  // Estados para reasignación
  const [showReassignModal, setShowReassignModal] = useState(false);
  const [leadToReassign, setLeadToReassign] = useState<LeadRow | null>(null);
  const [selectedVendorForReassign, setSelectedVendorForReassign] =
    useState<number | null>(null);

  // Estados para confirmación de eliminación
  const [showDeleteConfirmModal, setShowDeleteConfirmModal] = useState(false);
  const [userToDelete, setUserToDelete] = useState<Usuario | null>(null);
  const [bajaPrevia, setBajaPrevia] = useState<PreviaBaja | null>(null);
  const [dandoDeBaja, setDandoDeBaja] = useState(false);
  const [guardandoUsuario, setGuardandoUsuario] = useState(false);
  const [busquedaLeadTarea, setBusquedaLeadTarea] = useState("");

  // Estados para confirmación de eliminación de leads
  const [showDeleteLeadConfirmModal, setShowDeleteLeadConfirmModal] = useState(false);
  const [leadToDelete, setLeadToDelete] = useState<LeadRow | null>(null);

  // Estados para modales
  const [showNewLeadModal, setShowNewLeadModal] = useState(false);
  const [creatingLead, setCreatingLead] = useState(false);
  const [showObservacionesModal, setShowObservacionesModal] = useState(false);
  const [showHistorialModal, setShowHistorialModal] = useState(false);
  const [editingLeadObservaciones, setEditingLeadObservaciones] =
    useState<LeadRow | null>(null);
  const [viewingLeadHistorial, setViewingLeadHistorial] =
    useState<LeadRow | null>(null);
  const [historialData, setHistorialData] = useState<HistorialEntrada[]>([]);
  const [historialLoading, setHistorialLoading] = useState(false);

  // Estados para calendario
  const [selectedCalendarUserId, setSelectedCalendarUserId] = useState<number | null>(null);

  // Estados para gestión de usuarios
  const [showUserModal, setShowUserModal] = useState(false);
  const [editingUser, setEditingUser] = useState<Usuario | null>(null);
  const [modalRole, setModalRole] = useState<
    "owner" | "director" | "gerente" | "supervisor" | "vendedor"
  >("vendedor");
  const [modalReportsTo, setModalReportsTo] = useState<number | null>(null);
// Estados para modal de presupuesto personalizado
const [showPresupuestoPersonalizadoModal, setShowPresupuestoPersonalizadoModal] = useState<boolean>(false);
const [leadParaPresupuesto, setLeadParaPresupuesto] = useState<LeadRow | null>(null);
const [generandoPdf, setGenerandoPdf] = useState(false);
// Estados para recordatorios
const [showRecordatoriosModal, setShowRecordatoriosModal] = useState(false);
const [leadParaRecordatorios, setLeadParaRecordatorios] = useState<LeadRow | null>(null);
const [showAddRecordatorioModal, setShowAddRecordatorioModal] = useState(false);
// Agregar estados para cotización 
const [showCotizadorModal, setShowCotizadorModal] = useState(false);
const [leadParaCotizacion, setLeadParaCotizacion] = useState<LeadRow | null>(null);
const [cotizacionActual, setCotizacionActual] = useState<Partial<Cotizacion>>({});
const [tareasPendientes, setTareasPendientes] = useState<TareaSeguimiento[]>([]);
// Agregar después de los otros useState
const [showAsignarTareaModal, setShowAsignarTareaModal] = useState(false);
const [leadParaAsignarTarea, setLeadParaAsignarTarea] = useState<LeadRow | null>(null);
const [vendedorSeleccionadoTarea, setVendedorSeleccionadoTarea] = useState<number | null>(null);
// AGREGAR ESTA LÍNEA:
const [showSeleccionarLeadModal, setShowSeleccionarLeadModal] = useState(false);

// Estados para Metas
const [metas, setMetas] = useState<Meta[]>([]);
const [showMetasModal, setShowMetasModal] = useState(false);
const [editingMeta, setEditingMeta] = useState<Meta | null>(null);

// Estados para Notas Internas
const [showNotasModal, setShowNotasModal] = useState(false);
const [leadParaNotas, setLeadParaNotas] = useState<LeadRow | null>(null);

// Estados para Plantillas WhatsApp
const [showPlantillasModal, setShowPlantillasModal] = useState(false);
const [leadParaWhatsApp, setLeadParaWhatsApp] = useState<LeadRow | null>(null);
const [leadParaMiniChat, setLeadParaMiniChat] = useState<LeadRow | null>(null);
// NUEVOS ESTADOS PARA REASIGNACIÓN MASIVA
const [showReasignacionMasivaModal, setShowReasignacionMasivaModal] = useState(false);
const [modoSeleccionMasiva, setModoSeleccionMasiva] = useState(false);
const [equipoDestinoReasignacion, setEquipoDestinoReasignacion] = useState<string>("");

  // ===== CONEXIONES EN VIVO =====
  const recentlyCreatedIds = useRef<Set<number>>(new Set());

  // Ficha del lead: /t/<slug>/leads/<id> (página propia, se puede compartir el link)
  const [ruta, setRuta] = useState(() => rutaInterna());
  useEffect(() => {
    const alCambiar = () => setRuta(rutaInterna());
    window.addEventListener("popstate", alCambiar);
    return () => window.removeEventListener("popstate", alCambiar);
  }, []);
  const fichaId = (() => { const m = /^\/leads\/(\d+)\/?$/.exec(ruta); return m ? Number(m[1]) : null; })();
  const abrirFicha = (id: number) => irA(`/leads/${id}`);
  const irASeccion = (s: Seccion) => {
    setActiveSection(s);
    if (fichaId) irA("/");
  };

  const mapLeadToRow = leadDesdeApi;

  const {
    isConnected,
    onlineUsers,
  } = useRealtime({
    token: isAuthenticated ? localStorage.getItem("token") : null,
    onLeadCreated: (newLead: LeadSocket) => {
      const mapped = mapLeadToRow(newLead);
      if (recentlyCreatedIds.current.has(mapped.id)) {
        recentlyCreatedIds.current.delete(mapped.id);
        return;
      }
      setLeads(prev => prev.find(l => l.id === mapped.id) ? prev : [mapped, ...prev]);
    },
    onLeadUpdated: (updatedLead: LeadSocket) => {
      const mapped = mapLeadToRow(updatedLead);
      setLeads(prev => prev.map(l => l.id === mapped.id ? { ...l, ...mapped } : l));
    },
    onLeadDeleted: (leadId: number) => {
      setLeads(prev => prev.filter(l => l.id !== leadId));
    },
    onNotification: (n: RealtimeNotification) => {
      if (!n?.targetUserId || n.targetUserId === currentUser?.id) {
        cargarAlertas();
        cargarTareas();
      }
    },
  });

  // ===== Login contra backend =====
  const handleLogin = async (email: string, password: string, sesion?: { token: string; user: Usuario }) => {
  try {
    const r = sesion
      ? { data: { ok: true, token: sesion.token, user: sesion.user } }
      : await api.post("/auth/login", {
      email,
      password,
      allowInactiveUsers: true
    });

    if (r.data?.ok && r.data?.token) {
      localStorage.setItem("token", r.data.token);
      localStorage.setItem("user", JSON.stringify(r.data.user));
      localStorage.setItem(SESION_TENANT, getTenantSlug() || "");

      api.defaults.headers.common["Authorization"] = `Bearer ${r.data.token}`;

      const u =
        r.data.user || {
          id: 0,
          name: r.data?.user?.email || email,
          email,
          role: r.data?.user?.role || "owner",
          reportsTo: null,
          active: r.data?.user?.active ?? true,
        };

      setCurrentUser(u);
      setIsAuthenticated(true);
      setLoginError("");
      setErrorCarga("");
      if (r.data.debe_cambiar_clave) {
        setCambioObligado(true);
        return;
      }
      await cargarDatos(u);
    } else {
      throw new Error("Respuesta inválida del servidor");
    }
  } catch (err) {
    setLoginError(estadoHttp(err) ? mensajeDeError(err, "Email o contraseña incorrectos") : "No hay conexión con el servidor. Revisá internet y probá de nuevo.");
    setIsAuthenticated(false);
  }
};

  // Datos del CRM después de entrar. Si falla, la sesión sigue abierta y se ofrece reintentar.
  const cargarDatos = async (u: Usuario) => {
    setCargandoDatos(true);
    try {
      const [uu, ll] = await Promise.all([listUsers(), listLeads()]);
      const mappedLeads: LeadRow[] = (ll || []).map(leadDesdeApi);
      setUsers(uu || []);
      // El rol o el equipo pueden haber cambiado desde el último login
      const fresco = (uu || []).find((x) => x.id === u.id);
      if (fresco) {
        setCurrentUser((prev) => (prev ? { ...prev, ...fresco } : fresco));
        localStorage.setItem("user", JSON.stringify({ ...u, ...fresco }));
      }
      setLeads(mappedLeads);
      setCargandoDatos(false);
      cargarRecordatoriosPendientes();

      try {
  if (modulo("metas")) {
    const mm = await listMetas();
    setMetas(mm || []);
  }
} catch (error) {
  avisar(mensajeDeError(error, 'No se pudieron cargar las metas.'), 'error');
}

    } catch (err) {
      setCargandoDatos(false);
      if (estadoHttp(err) === 401) return; // el interceptor ya cerró la sesión
      if ((err as { response?: { data?: { codigo?: string } } })?.response?.data?.codigo === "debe_cambiar_clave") return setCambioObligado(true);
      setErrorCarga(mensajeDeError(err, "No se pudieron cargar tus datos. Revisá la conexión y tocá Reintentar."));
    }
  };

// Recargar la página no cierra la sesión: si hay token guardado para este tenant, se retoma
useEffect(() => {
  if (sessionStorage.getItem("aa_imp")) return;
  const token = localStorage.getItem("token");
  const raw = localStorage.getItem("user");
  if (!token || !raw) return;
  if ((localStorage.getItem(SESION_TENANT) || "") !== (getTenantSlug() || "")) return;
  try {
    const user = JSON.parse(raw);
    handleLogin(user?.email || "", "", { token, user });
  } catch {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
  }
  // eslint-disable-next-line react-hooks/exhaustive-deps
}, []);

// "Entrar como owner" desde el panel de Sando Call: TenantProvider deja la
// sesión en sessionStorage (aa_imp) y acá se inicia como un login normal.
useEffect(() => {
  const imp = sessionStorage.getItem("aa_imp");
  if (!imp) return;
  sessionStorage.removeItem("aa_imp");
  try {
    const { token, user } = JSON.parse(imp);
    if (token) handleLogin(user?.email || "", "", { token, user });
  } catch {
    avisar("El acceso de soporte no es válido o venció. Pedí uno nuevo desde el panel.", "error");
  }
  // eslint-disable-next-line react-hooks/exhaustive-deps
}, []);
// Plantillas de WhatsApp: salen de la config del rubro (Configuración > Plantillas).
// plantillasBase queda como respaldo si el tenant no tiene ninguna.
const plantillasBase = {
  primerContacto: {
    nombre: "Primer Contacto",
    emoji: "👋",
    plantilla: (nombre: string, modelo: string, vendedor: string) =>
      `Hola ${nombre}! 👋 Soy ${vendedor} de ${nombreMarca}.\n\nVi que consultaste por el ${modelo}. Justo tenemos unidades disponibles 🚗\n\n¿Tenés 5 minutos para una llamada o preferís que te envíe la cotización por acá?`,
  },
  cotizacion: {
    nombre: "Enviar Cotización",
    emoji: "💰",
    plantilla: (nombre: string, modelo: string) =>
      `Hola ${nombre}! Te paso la cotización completa del ${modelo}.\n\n¿Tenés alguna pregunta sobre los planes de financiación? Estoy para ayudarte 😊`,
  },
  seguimiento: {
    nombre: "Seguimiento (3 días)",
    emoji: "🔄",
    plantilla: (nombre: string, modelo: string) =>
      `Hola ${nombre}! ¿Cómo estás?\n\nTe escribo para saber si pudiste revisar la cotización del ${modelo} que te envié.\n\n¿Tenés alguna duda? Quedamos en contacto 📱`,
  },
  seguimientoSuave: {
    nombre: "Seguimiento Suave",
    emoji: "👀",
    plantilla: (nombre: string) =>
      `Hola ${nombre}! ¿Cómo va todo?\n\nSolo quería saber si seguís interesado o si necesitás algo más de info.\n\nSin presiones, quedamos en contacto 😊`,
  },
  cierre: {
    nombre: "Cierre de Venta",
    emoji: "🎉",
    plantilla: (nombre: string, modelo: string) =>
      `¡Hola ${nombre}! 🎉\n\nBuenas noticias: el ${modelo} que te interesaba sigue disponible.\n\nSi querés podemos coordinar para que vengas a verlo y si te convence, te lo llevás.\n\n¿Te viene bien esta semana?`,
  },
  reactivacion: {
    nombre: "Reactivar Lead Viejo",
    emoji: "🔔",
    plantilla: (nombre: string, modelo: string) =>
      `Hola ${nombre}! ¿Cómo estás?\n\nHace un tiempo consultaste por el ${modelo}.\n\nEste mes tenemos una promo especial con bonificaciones y quería avisarte por si seguís buscando.\n\n¿Seguís interesado? 🚗`,
  },
  agradecimiento: {
    nombre: "Post-Venta",
    emoji: "🙏",
    plantilla: (nombre: string, modelo: string) =>
      `Hola ${nombre}! Muchas gracias por confiar en nosotros para la compra de tu ${modelo} 🚗\n\nCualquier cosa que necesites, acá estoy para ayudarte.\n\n¡Disfrutá tu 0km! 🎉`,
  },
};
const plantillasCrm = crmCfg()?.plantillas || [];
const plantillasWhatsApp: Record<string, { nombre: string; emoji: string; plantilla: (nombre: string, modelo: string, vendedor: string) => string }> =
  plantillasCrm.length
    ? Object.fromEntries(plantillasCrm.map((pl) => [pl.key, {
        nombre: pl.nombre,
        emoji: pl.emoji || '💬',
        plantilla: (nombre: string, modelo: string, vendedor: string) => completarPlantilla(pl.texto, {
          nombre, item: modelo || voc('item').toLowerCase(), vendedor: vendedor || '', empresa: nombreMarca,
        }),
      }]))
    : plantillasBase;
  // ===== Acceso por rol =====
  const getAccessibleUserIds = (user: Usuario | null) => {
    if (!user) return [] as number[];
    if (["owner", "director", "dueño"].includes(user.role))
      return users.map((u) => u.id);
    const ids = [user.id, ...getDescendantUserIds(user.id, childrenIndex)];
    return ids;
  };
  
  const canCreateUsers = () =>
    currentUser && ["owner", "director", "gerente"].includes(currentUser.role);

  const canManageUsers = () =>
    currentUser && ["owner", "director", "gerente", "dueño"].includes(currentUser.role);

  const isOwner = () => currentUser?.role === "owner" || currentUser?.role === "dueño";

  const canCreateLeads = () =>
    currentUser && ["owner", "director", "gerente", "supervisor", "vendedor"].includes(currentUser.role);

  const canDeleteLeads = () => {
  const canDelete = currentUser && ["owner", "director"].includes(currentUser.role);
  return canDelete;
};

  // Mostrar teléfono a todos los roles
  const showPhone = (telefono: string) => {
    if (!telefono) return '';
    return telefono;
  };

  // ===== Funciones de filtro por equipo =====
  const getTeamManagerById = (teamId: string) => {
    if (teamId === "todos") return null;
    return users.find(
      (u) => u.role === "gerente" && u.id.toString() === teamId
    );
  };

  const getTeamUserIds = (teamId: string) => {
    if (teamId === "todos") return [];
    const manager = getTeamManagerById(teamId);
    if (!manager) return [];

    const descendants = getDescendantUserIds(manager.id, childrenIndex);
    return [manager.id, ...descendants];
  };
  const getFilteredLeadsByTeam = (teamId?: string) => {
    if (!currentUser) return [] as LeadRow[];

    if (teamId && teamId !== "todos" && ["owner", "director", "dueño"].includes(currentUser.role)) {
      const teamUserIds = getTeamUserIds(teamId);
      return leads.filter((l) => l.vendedor && teamUserIds.includes(l.vendedor));
    }

    return leadsDelTablero();
  };

  /** Excel del tablero: mismos filtros que se ven (equipo, mes y tipo de fecha), armado por el servidor. */
  const exportarDashboard = async (estado?: string) => {
    if (exportando) return;
    const teamFilter = ["owner", "director"].includes(rolActual) ? selectedTeam : undefined;
    const rango = selectedMonth && selectedYear ? rangoDelMes(selectedYear, selectedMonth) : {};
    setExportando(true);
    try {
      const n = await exportarLeadsExcel({
        estado,
        equipo: teamFilter && teamFilter !== "todos" ? Number(teamFilter) : undefined,
        ...rango,
        fecha_tipo: dateFilterType,
      });
      avisar(n ? `Excel descargado: ${n} ${n === 1 ? "lead" : "leads"}` : "El Excel salió vacío: no hay leads con esos filtros", n ? "ok" : "info");
    } catch (e) {
      avisar((e as Error).message, "error");
    } finally {
      setExportando(false);
    }
  };

  /** Excel de la pantalla Leads con los filtros puestos (lo arma el servidor). */
  const exportarListado = async () => {
    if (exportando) return;
    const pad = (n: number | string) => String(n).padStart(2, "0");
    let rango: { desde?: string; hasta?: string } = {};
    if (selectedMonth && selectedYear) {
      rango = selectedDayFilter
        ? { desde: `${selectedYear}-${selectedMonth}-${selectedDayFilter}`, hasta: `${selectedYear}-${selectedMonth}-${selectedDayFilter}` }
        : rangoDelMes(selectedYear, selectedMonth);
    } else if (selectedDayFilter) {
      const hoy = new Date();
      const dia = `${hoy.getFullYear()}-${pad(hoy.getMonth() + 1)}-${selectedDayFilter}`;
      rango = { desde: dia, hasta: dia };
    }
    const equipo = selectedSupervisorFilter || selectedGerenteFilter;
    setExportando(true);
    try {
      const n = await exportarLeadsExcel({
        q: searchText.trim() || undefined,
        estado: selectedEstadoFilter && selectedEstadoFilter !== PARA_ATENDER ? selectedEstadoFilter : undefined,
        ...(selectedEstadoFilter === PARA_ATENDER ? { para_atender: 1 } : {}),
        fuente: selectedFuenteFilter || undefined,
        canal: selectedCanalFilter || undefined,
        vendedor: selectedVendedorFilter === 0 ? "sin" : selectedVendedorFilter ?? undefined,
        equipo: equipo ? Number(equipo) : undefined,
        ...rango,
        fecha_tipo: dateFilterType,
      });
      avisar(n ? `Excel descargado: ${n} ${n === 1 ? "lead" : "leads"}` : "El Excel salió vacío: no hay leads con esos filtros", n ? "ok" : "info");
    } catch (e) {
      avisar((e as Error).message, "error");
    } finally {
      setExportando(false);
    }
  };

  const getAvailableVendorsForAssignment = () => {
    if (!currentUser) return [];

    const visibleUserIds = getAccessibleUserIds(currentUser);
    
    return users.filter((u) => {
      if (u.role !== "vendedor" || !u.active) return false;
      if (!visibleUserIds.includes(u.id)) return false;
      return true;
    });
  };

  const getVisibleUsers = () => {
    if (!currentUser) return [];

    return users.filter((u) => {
      if (currentUser.role === "owner") return true;

      if (currentUser.role === "director") return u.role !== "owner";

      if (currentUser.role === "gerente") {
        if (u.id === currentUser.id) return true;

        if (u.reportsTo === currentUser.id) return true;

        const userSupervisor = userById.get(u.reportsTo);
        return userSupervisor && userSupervisor.reportsTo === currentUser.id;
      }

      if (currentUser.role === "supervisor") {
        if (u.id === currentUser.id) return true;
        return u.reportsTo === currentUser.id;
      }

      if (currentUser.role === "vendedor") {
        return u.id === currentUser.id;
      }

      return false;
    });
  };
const abrirPresupuestoPersonalizado = (lead: LeadRow): void => {
  setLeadParaPresupuesto(lead);
  setShowPresupuestoPersonalizadoModal(true);
};

const handleGenerarPresupuestoPDF = async (): Promise<void> => {
  if (!leadParaPresupuesto || generandoPdf) return;
  const campo = (id: string) => ((document.getElementById(id) as HTMLInputElement | HTMLTextAreaElement | null)?.value || '').trim();
  const imagenCargada = (id: string) => {
    const img = document.getElementById(id) as HTMLImageElement | null;
    return img && !img.classList.contains('hidden') && img.src.startsWith('data:image') ? img.src : '';
  };

  const vehiculo = campo('plan-pensado');
  const valor = campo('valor-plan');
  if (!vehiculo || !valor) {
    avisar('Completá al menos el nombre del vehículo y el valor.', 'error');
    return;
  }
  const cuotas = [
    { tramo: '2 a 12', valor: campo('cuota-2-12') },
    { tramo: '13 a 84', valor: campo('cuota-13-84') },
  ].filter((c) => c.valor);

  setGenerandoPdf(true);
  try {
    await generarPresupuestoPDF({
      cliente: leadParaPresupuesto.nombre,
      telefono: leadParaPresupuesto.telefono,
      vendedor: currentUser?.name || '',
      empresa: nombreMarca,
      vehiculo,
      valor,
      anticipo: campo('anticipo'),
      cuota1: campo('cuota-1-valor'),
      cuotas,
      adjudicacion: campo('adjudicacion'),
      usado: { modelo: campo('modelo-usado'), anio: campo('anio-usado'), kilometros: campo('kilometros'), valor: campo('valor-estimado') },
      observaciones: campo('observaciones'),
      imagenes: [1, 2, 3].map((n) => imagenCargada(`preview-${n}`)).filter(Boolean),
      imagenCotizador: imagenCargada('preview-cotizador') || undefined,
    });

    const lead = leadParaPresupuesto;
    setShowPresupuestoPersonalizadoModal(false);
    setLeadParaPresupuesto(null);
    const enviarWhatsApp = await confirmar({
      titulo: 'PDF descargado',
      texto: '¿Querés abrir WhatsApp para mandárselo al cliente? Vas a tener que adjuntar el PDF desde tus descargas.',
      confirmarTexto: 'Abrir WhatsApp',
    });
    if (enviarWhatsApp) {
      const mensaje = `Hola ${lead.nombre}! 👋\n\nTe preparé el presupuesto del ${vehiculo}. Te lo adjunto en PDF para que lo revises con tranquilidad.\n\n¿Tenés alguna consulta? Estoy para ayudarte 😊`;
      window.open(`https://wa.me/${telefonoInternacional(lead.telefono)}?text=${encodeURIComponent(mensaje)}`, '_blank');
    }
  } catch (error) {
    avisar(mensajeDeError(error, 'No se pudo generar el PDF. Revisá las imágenes e intentá de nuevo.'), 'error');
  } finally {
    setGenerandoPdf(false);
  }
};
  // ===== Funciones para filtrar y ordenar usuarios =====
  const getFilteredAndSortedUsers = () => {
    let filteredUsers = getVisibleUsers();

    // Aplicar filtro de búsqueda
    if (userSearchText.trim()) {
      const searchLower = userSearchText.toLowerCase().trim();
      filteredUsers = filteredUsers.filter((u) => {
        const manager = u.reportsTo ? userById.get(u.reportsTo) : null;
        return (
          u.name.toLowerCase().includes(searchLower) ||
          u.email.toLowerCase().includes(searchLower) ||
          (roles[u.role] || u.role).toLowerCase().includes(searchLower) ||
          (manager && manager.name.toLowerCase().includes(searchLower))
        );
      });
    }

    // Aplicar filtro por equipo
    if (selectedTeamFilter !== "todos") {
      if (selectedTeamFilter === "sin_equipo") {
        filteredUsers = filteredUsers.filter((u) => !u.reportsTo);
      } else {
        const teamUserIds = getTeamUserIds(selectedTeamFilter);
        filteredUsers = filteredUsers.filter((u) => 
          teamUserIds.includes(u.id) || u.id.toString() === selectedTeamFilter
        );
      }
    }

    // Aplicar filtro por rol
    if (selectedRoleFilter !== "todos") {
      filteredUsers = filteredUsers.filter((u) => u.role === selectedRoleFilter);
    }

    // Ordenar según criterio seleccionado
    filteredUsers.sort((a, b) => {
      switch (userSortBy) {
        case "name":
          return a.name.localeCompare(b.name);
        case "role": {
          const roleOrder = ["owner", "director", "gerente", "supervisor", "vendedor"];
          const aRoleIndex = roleOrder.indexOf(a.role);
          const bRoleIndex = roleOrder.indexOf(b.role);
          if (aRoleIndex !== bRoleIndex) {
            return aRoleIndex - bRoleIndex;
          }
          return a.name.localeCompare(b.name);
        }
        case "team": {
          const aManager = a.reportsTo ? userById.get(a.reportsTo) : null;
          const bManager = b.reportsTo ? userById.get(b.reportsTo) : null;
          const aTeam = aManager?.name || "Sin equipo";
          const bTeam = bManager?.name || "Sin equipo";
          if (aTeam !== bTeam) {
            return aTeam.localeCompare(bTeam);
          }
          return a.name.localeCompare(b.name);
        }
        case "performance":
          if (a.role === "vendedor" && b.role === "vendedor") {
            const aLeads = leads.filter((l) => l.vendedor === a.id);
            const bLeads = leads.filter((l) => l.vendedor === b.id);
            const aVentas = aLeads.filter((l) => esGanada(l.estado)).length;
            const bVentas = bLeads.filter((l) => esGanada(l.estado)).length;
            if (aVentas !== bVentas) {
              return bVentas - aVentas; // Mayor ventas primero
            }
            return bLeads.length - aLeads.length; // Más leads primero
          }
          // Si no son vendedores, ordenar por nombre
          return a.name.localeCompare(b.name);
        default:
          return a.name.localeCompare(b.name);
      }
    });

    return filteredUsers;
  };

  const clearUserFilters = () => {
    setUserSearchText("");
    setSelectedTeamFilter("todos");
    setSelectedRoleFilter("todos");
  };

  const getActiveUserFiltersCount = () => {
    let count = 0;
    if (userSearchText.trim()) count++;
    if (selectedTeamFilter !== "todos") count++;
    if (selectedRoleFilter !== "todos") count++;
    return count;
  };
const getFilteredAndSearchedLeads = () => {
    if (!currentUser) return [] as LeadRow[];
    const visibleUserIds = getAccessibleUserIds(currentUser);
    let filteredLeads = leads.filter((l) =>
      l.vendedor ? visibleUserIds.includes(l.vendedor) : true
    );
    // Filtro por gerente (equipo)
    if (selectedGerenteFilter) {
      const gerenteId = parseInt(selectedGerenteFilter);
      const teamIds = [gerenteId, ...getDescendantUserIds(gerenteId, childrenIndex)];
      filteredLeads = filteredLeads.filter((l) => l.vendedor && teamIds.includes(l.vendedor));
    }
    // Filtro por supervisor
    if (selectedSupervisorFilter) {
      const supId = parseInt(selectedSupervisorFilter);
      const supIds = [supId, ...getDescendantUserIds(supId, childrenIndex)];
      filteredLeads = filteredLeads.filter((l) => l.vendedor && supIds.includes(l.vendedor));
    }
    if (selectedVendedorFilter === 0) {
      filteredLeads = filteredLeads.filter((l) => !l.vendedor);
    } else if (selectedVendedorFilter !== null) {
      filteredLeads = filteredLeads.filter((l) => l.vendedor === selectedVendedorFilter);
    }
    if (selectedEstadoFilter === PARA_ATENDER) {
      filteredLeads = filteredLeads.filter((l) => !!l.atender);
    } else if (selectedEstadoFilter) {
      filteredLeads = filteredLeads.filter((l) => l.estado === selectedEstadoFilter);
    }
    if (selectedFuenteFilter) {
      filteredLeads = filteredLeads.filter((l) => l.fuente === selectedFuenteFilter);
    }
    if (selectedCanalFilter) {
      filteredLeads = filteredLeads.filter((l) => (selectedCanalFilter === SIN_CANAL ? !l.canal : l.canal === selectedCanalFilter));
    }
    if (searchText && searchText.trim()) {
      const searchLower = String(searchText).toLowerCase().trim();
      filteredLeads = filteredLeads.filter((l) => {
        if (!l) return false;
        try {
          const nombre = String(l.nombre || '').toLowerCase();
          const telefono = String(l.telefono || '');
          const modelo = String(l.modelo || '').toLowerCase();
          const notas = String(l.notas || '').toLowerCase();
          const formaPago = String(l.formaPago || '').toLowerCase();
          const infoUsado = String(l.infoUsado || '').toLowerCase();
          
          const vendedor = l.vendedor ? userById.get(l.vendedor) : null;
          const vendedorNombre = String(vendedor?.name || '').toLowerCase();
          
          const creadoPor = l.created_by ? userById.get(l.created_by) : null;
          const creadoPorNombre = String(creadoPor?.name || '').toLowerCase();
          
          return (
            nombre.includes(searchLower) ||
            telefono.includes(searchLower) ||
            modelo.includes(searchLower) ||
            notas.includes(searchLower) ||
            formaPago.includes(searchLower) ||
            infoUsado.includes(searchLower) ||
            vendedorNombre.includes(searchLower) ||
            creadoPorNombre.includes(searchLower)
          );
        } catch {
          return false;
        }
      });
    }
    return filteredLeads;
  };

  const getFilteredLeadsByDate = () => {
    let filteredLeads = getFilteredAndSearchedLeads();
    
    if (selectedMonth && selectedYear) {
      filteredLeads = filteredLeads.filter((lead) => {
        const dateToCheck = dateFilterType === "status_change" 
          ? (lead.last_status_change || lead.fecha || lead.created_at)
          : (lead.fecha || lead.created_at);
        
        if (!dateToCheck) return false;
        
        const leadDate = new Date(dateToCheck);
        const leadMonth = (leadDate.getMonth() + 1).toString().padStart(2, '0');
        const leadYear = leadDate.getFullYear().toString();
        const leadDay = leadDate.getDate().toString().padStart(2, '0');
        
        if (leadMonth !== selectedMonth || leadYear !== selectedYear) return false;
        if (selectedDayFilter && leadDay !== selectedDayFilter) return false;
        return true;
      });
    } else if (selectedDayFilter) {
      const now = new Date();
      const currentMonth = (now.getMonth() + 1).toString().padStart(2, '0');
      const currentYear = now.getFullYear().toString();
      filteredLeads = filteredLeads.filter((lead) => {
        const dateToCheck = dateFilterType === "status_change"
          ? (lead.last_status_change || lead.fecha || lead.created_at)
          : (lead.fecha || lead.created_at);
        if (!dateToCheck) return false;
        const leadDate = new Date(dateToCheck);
        return leadDate.getDate().toString().padStart(2, '0') === selectedDayFilter
          && (leadDate.getMonth() + 1).toString().padStart(2, '0') === currentMonth
          && leadDate.getFullYear().toString() === currentYear;
      });
    }
    
    return filteredLeads;
  };
const getPaginatedLeads = () => {
  const filteredLeads = getFilteredLeadsByDate();
  const totalPages = Math.ceil(filteredLeads.length / LEADS_PER_PAGE);
  const startIndex = (currentPage - 1) * LEADS_PER_PAGE;
  const endIndex = startIndex + LEADS_PER_PAGE;
  const paginatedLeads = filteredLeads.slice(startIndex, endIndex);
  
  return {
    leads: paginatedLeads,
    totalLeads: filteredLeads.length,
    totalPages,
    currentPage,
    startIndex: startIndex + 1,
    endIndex: Math.min(endIndex, filteredLeads.length)
  };
};

 const clearFilters = () => {
  setSearchText("");
  setSelectedVendedorFilter(null);
  setSelectedEstadoFilter("");
  setSelectedFuenteFilter("");
  setSelectedCanalFilter("");
  setSelectedGerenteFilter("");
  setSelectedSupervisorFilter("");
  setSelectedDayFilter("");
  setSelectedMonth("");
  setSelectedYear(new Date().getFullYear().toString());
  setCurrentPage(1); // AGREGAR ESTA LÍNEA
};
// Resetear página cuando cambian los filtros
useEffect(() => {
  setCurrentPage(1);
}, [searchText, selectedVendedorFilter, selectedEstadoFilter, selectedFuenteFilter, selectedCanalFilter, selectedMonth, selectedYear, selectedGerenteFilter, selectedSupervisorFilter, selectedDayFilter]);
  const getActiveFiltersCount = () => {
    let count = 0;
    if (searchText.trim()) count++;
    if (selectedVendedorFilter !== null) count++;
    if (selectedEstadoFilter) count++;
    if (selectedFuenteFilter) count++;
    if (selectedCanalFilter) count++;
    if (selectedGerenteFilter) count++;
    if (selectedSupervisorFilter) count++;
    if (selectedMonth) count++;
    if (selectedDayFilter) count++;
    return count;
  };

  const getAvailableVendorsForReassign = () => {
    if (!currentUser) return [];

    const visibleUsers = getVisibleUsers();
    return visibleUsers.filter((u) => u.role === "vendedor" && u.active);
  };

  const openReassignModal = (lead: LeadRow) => {
    setLeadToReassign(lead);
    setSelectedVendorForReassign(lead.vendedor);
    setShowReassignModal(true);
  };

  const handleReassignLead = async () => {
    if (!leadToReassign) return;

    try {
      await apiUpdateLead(
        leadToReassign.id,
        { vendedor: selectedVendorForReassign }
      );

      setLeads((prev) =>
        prev.map((l) =>
          l.id === leadToReassign.id
          ? { ...l, vendedor: selectedVendorForReassign }
          : l
        )
      );

      if (selectedVendorForReassign) {
        pushAlert(
          selectedVendorForReassign,
          "lead_assigned",
          `Lead reasignado: ${leadToReassign.nombre} - ${leadToReassign.modelo}`
        );
      }

      addHistorialEntry(
        leadToReassign.id,
        `Reasignado a ${
          selectedVendorForReassign
            ? userById.get(selectedVendorForReassign)?.name
            : "Sin asignar"
        }`
      );

      setShowReassignModal(false);
      setLeadToReassign(null);
      setSelectedVendorForReassign(null);
    } catch (e) {
      avisar(mensajeDeError(e, "No se pudo reasignar el lead. Probá de nuevo."), "error");
    }
  };

  // AGREGAR LAS 3 FUNCIONES NUEVAS AQUÍ (FUERA de handleReassignLead)
  const toggleLeadSelection = (leadId: number) => {
    setSelectedLeads(prev => {
      const newSet = new Set(prev);
      if (newSet.has(leadId)) {
        newSet.delete(leadId);
      } else {
        newSet.add(leadId);
      }
      return newSet;
    });
  };

  
  const handleBulkReassign = async () => {
    if (bulkReassignVendorId === undefined) {
      avisar("Selecciona un vendedor");
      return;
    }

    const leadsToReassign = Array.from(selectedLeads);
    
    if (leadsToReassign.length === 0) {
      avisar("No hay leads seleccionados");
      return;
    }

    const confirmMsg = `¿Reasignar ${leadsToReassign.length} leads a ${
      bulkReassignVendorId ? userById.get(bulkReassignVendorId)?.name : "Sin asignar"
    }?`;
    
    if (!(await confirmar(confirmMsg))) return;

    try {
      const promises = leadsToReassign.map(leadId =>
        apiUpdateLead(leadId, { vendedor: bulkReassignVendorId })
      );
      
      await Promise.all(promises);

      setLeads(prev =>
        prev.map(l =>
          selectedLeads.has(l.id)
            ? { ...l, vendedor: bulkReassignVendorId }
            : l
        )
      );

      if (bulkReassignVendorId) {
        pushAlert(
          bulkReassignVendorId,
          "lead_assigned",
          `${leadsToReassign.length} leads asignados masivamente`
        );
      }

      leadsToReassign.forEach(leadId => {
        addHistorialEntry(
          leadId,
          `Reasignación masiva a ${
            bulkReassignVendorId
              ? userById.get(bulkReassignVendorId)?.name
              : "Sin asignar"
          }`
        );
      });
     
   setShowBulkReassignModal(false);
      setBulkReassignVendorId(null);
      setSelectedLeads(new Set());
      
    } catch {
      avisar('Error al reasignar los leads. Por favor intenta nuevamente.');
    }
  };

  // ===== Notas internas y recordatorios: viven en el backend =====
  const mapNotaApi = (n: NotaApi): NotaInterna => ({
    id: n.id,
    leadId: n.lead_id ?? n.leadId ?? 0,
    texto: n.texto,
    usuario: n.usuario || "Usuario",
    userId: n.user_id ?? n.userId ?? 0,
    timestamp: n.timestamp,
  });

  const mapRecordatorioApi = (r: RecordatorioApi) => ({
    id: r.id,
    fecha: String(r.fecha).slice(0, 10),
    hora: String(r.hora).slice(0, 5),
    descripcion: r.descripcion,
    completado: !!r.completado,
  });

  // Actualiza el lead en la lista y en el modal abierto (si es el mismo)
  const actualizarLeadLocal = (leadId: number, fn: (l: LeadRow) => LeadRow) => {
    setLeads((prev) => prev.map((l) => (l.id === leadId ? fn(l) : l)));
    setLeadParaNotas((p) => (p && p.id === leadId ? fn(p) : p));
    setLeadParaRecordatorios((p) => (p && p.id === leadId ? fn(p) : p));
  };

  // El botón 📝 muestra solo las notas nuevas de otros; al abrirlas se van
  const cantNotas = (l: LeadRow) => l.notasSinLeer ?? 0;

  const abrirNotas = async (lead: LeadRow) => {
    setLeadParaNotas(lead); setShowNotasModal(true);
    try {
      const res = await api.get(`/notas/leads/${lead.id}/notas`);
      const notas = (res.data.notas || []).map(mapNotaApi);
      actualizarLeadLocal(lead.id, (l) => ({ ...l, notasInternas: notas, notasCount: notas.length, notasSinLeer: 0 }));
      api.post(`/notas/leads/${lead.id}/notas/leidas`).catch(() => { /* marcar como leídas no es crítico */ });
    } catch (e) {
      avisar(mensajeDeError(e, "No se pudieron cargar las notas."), "error");
    }
  };

  const abrirRecordatorios = async (lead: LeadRow) => {
    setLeadParaRecordatorios(lead); setShowRecordatoriosModal(true);
    try {
      const res = await api.get(`/recordatorios/leads/${lead.id}/recordatorios`);
      const recs = (res.data.recordatorios || []).map(mapRecordatorioApi);
      actualizarLeadLocal(lead.id, (l) => ({ ...l, recordatorios: recs }));
    } catch (e) {
      avisar(mensajeDeError(e, "No se pudieron cargar los recordatorios."), "error");
    }
  };

  // Notas automáticas (tareas, plantillas): se guardan sin bloquear la UI
  const guardarNotaAuto = async (leadId: number, texto: string) => {
    try {
      const res = await api.post(`/notas/leads/${leadId}/notas`, { texto });
      const nota = mapNotaApi(res.data.nota);
      actualizarLeadLocal(leadId, (l) => ({
        ...l,
        notasInternas: l.notasInternas ? [...l.notasInternas, nota] : undefined,
        notasCount: (l.notasCount || 0) + 1,
      }));
    } catch {
      // la nota automática es un extra: si falla, el cambio principal ya quedó guardado
    }
  };

  // Recordatorios pendientes del usuario (propios y de sus leads, incluidos
  // los del Agente IA): alimentan el calendario y las tareas
  const cargarRecordatoriosPendientes = async () => {
    try {
      const res = await api.get("/recordatorios/recordatorios/pendientes");
      const porLead = new Map<number, ReturnType<typeof mapRecordatorioApi>[]>();
      for (const r of res.data.recordatorios || []) {
        const lista = porLead.get(r.lead_id) || [];
        lista.push(mapRecordatorioApi(r));
        porLead.set(r.lead_id, lista);
      }
      setLeads((prev) => prev.map((l) => (porLead.has(l.id) ? { ...l, recordatorios: porLead.get(l.id) } : l)));
    } catch {
      // se reintenta en la próxima carga; no interrumpe
    }
  };

  // Función para agregar recordatorio (se guarda en el backend)
  const handleAgregarRecordatorio = async () => {
    if (!leadParaRecordatorios) return;

    const fecha = (document.getElementById("recordatorio-fecha") as HTMLInputElement)?.value;
    const hora = (document.getElementById("recordatorio-hora") as HTMLInputElement)?.value;
    const descripcion = (document.getElementById("recordatorio-desc") as HTMLTextAreaElement)?.value?.trim();

    if (!fecha || !hora || !descripcion) {
      avisar("Por favor completa todos los campos del recordatorio");
      return;
    }

    try {
      const res = await api.post("/recordatorios/recordatorios", {
        leadId: leadParaRecordatorios.id,
        fecha,
        hora,
        descripcion,
      });
      const nuevo = mapRecordatorioApi(res.data.recordatorio);
      actualizarLeadLocal(leadParaRecordatorios.id, (l) => ({
        ...l,
        recordatorios: [...(l.recordatorios || []), nuevo],
      }));
      setShowAddRecordatorioModal(false);
    } catch {
      avisar("No se pudo guardar el recordatorio. Probá de nuevo.");
    }
  };
const handleEliminarRecordatorio = async (leadId: number, recordatorioId: number) => {
  if (!(await confirmar({ titulo: "¿Eliminar este recordatorio?", confirmarTexto: 'Eliminar', peligro: true }))) return;
  try {
    await api.delete(`/recordatorios/recordatorios/${recordatorioId}`);
    actualizarLeadLocal(leadId, (l) => ({
      ...l,
      recordatorios: l.recordatorios?.filter((r) => r.id !== recordatorioId),
    }));
  } catch (e) {
    avisar(mensajeDeError(e, "No se pudo eliminar el recordatorio"));
  }
};
// Función para calcular cuotas
const generarPlanesCotizacion = (
  precioContado: number,
  anticipo: number,
  valorUsado: number
): CotizacionPlan[] => {
  const montoFinanciar = precioContado - anticipo - valorUsado;
  
  const planesBase = [
    { cuotas: 12 },
    { cuotas: 24 },
    { cuotas: 36 },
    { cuotas: 48 },
    { cuotas: 60 },
    { cuotas: 84 }
  ];
  
  return planesBase.map(plan => {
    const valorCuota = Math.round(montoFinanciar / plan.cuotas);
    return {
      cuotas: plan.cuotas,
      valorCuota: valorCuota,
      tasaInteres: 0,
      totalFinanciado: montoFinanciar
    };
  });
};

// Función para marcar recordatorio como completado (se guarda en el backend)
const handleToggleRecordatorio = async (leadId: number, recordatorioId: number) => {
  const lead = leads.find((l) => l.id === leadId) || leadParaRecordatorios;
  const actual = lead?.recordatorios?.find((r) => r.id === recordatorioId);
  const completado = !actual?.completado;
  actualizarLeadLocal(leadId, (l) => ({
    ...l,
    recordatorios: l.recordatorios?.map((r) => (r.id === recordatorioId ? { ...r, completado } : r)),
  }));
  try {
    await api.put(`/recordatorios/recordatorios/${recordatorioId}`, { completado });
  } catch (e) {
    avisar(mensajeDeError(e, "No se pudo actualizar el recordatorio."), "error");
    actualizarLeadLocal(leadId, (l) => ({
      ...l,
      recordatorios: l.recordatorios?.map((r) => (r.id === recordatorioId ? { ...r, completado: !completado } : r)),
    }));
    avisar("No se pudo actualizar el recordatorio");
  }
};


// Función para generar tareas automáticas basadas en el estado del lead
const generarTareasAutomaticas = (leads: LeadRow[]): TareaSeguimiento[] => {
  const ahora = new Date();
  const tareas: TareaSeguimiento[] = [];
  let tareaId = 1;

  leads.forEach(lead => {
    const ultimoCambio = lead.last_status_change 
      ? new Date(lead.last_status_change)
      : new Date(lead.created_at || '');
    
    const horasSinActividad = (ahora.getTime() - ultimoCambio.getTime()) / (1000 * 60 * 60);
    const diasSinActividad = Math.floor(horasSinActividad / 24);

    // Lógica de tareas según estado y tiempo
    switch (lead.estado) {
      case 'nuevo':
        if (horasSinActividad > 2) {
          tareas.push({
            id: tareaId++,
            leadId: lead.id,
            asignadoA: lead.vendedor || 0,
            tipo: 'llamar',
            prioridad: horasSinActividad > 24 ? 'alta' : 'media',
            fechaLimite: new Date(ahora.getTime() + 4 * 60 * 60 * 1000).toISOString(),
            descripcion: `Realizar primer contacto con ${lead.nombre}`,
            completada: false,
            lead
          });
        }
        break;

      case 'contactado':
        if (diasSinActividad > 1) {
          tareas.push({
            id: tareaId++,
            leadId: lead.id,
            asignadoA: lead.vendedor || 0,
            tipo: 'whatsapp',
            prioridad: diasSinActividad > 3 ? 'alta' : 'media',
            fechaLimite: new Date(ahora.getTime() + 12 * 60 * 60 * 1000).toISOString(),
            descripcion: `Enviar información del ${lead.modelo} a ${lead.nombre}`,
            completada: false,
            lead
          });
        }
        break;

      case 'interesado':
        if (diasSinActividad > 2) {
          tareas.push({
            id: tareaId++,
            leadId: lead.id,
            asignadoA: lead.vendedor || 0,
            tipo: 'cotizar',
            prioridad: 'alta',
            fechaLimite: new Date(ahora.getTime() + 8 * 60 * 60 * 1000).toISOString(),
            descripcion: `Enviar cotización personalizada para ${lead.modelo}`,
            completada: false,
            lead
          });
        }
        break;

      case 'negociacion':
        if (diasSinActividad > 1) {
          tareas.push({
            id: tareaId++,
            leadId: lead.id,
            asignadoA: lead.vendedor || 0,
            tipo: 'seguimiento',
            prioridad: 'alta',
            fechaLimite: new Date(ahora.getTime() + 6 * 60 * 60 * 1000).toISOString(),
            descripcion: `Seguimiento urgente - ${lead.nombre} en negociación`,
            completada: false,
            lead
          });
        }
        break;

      case 'no_contesta_2':
      case 'no_contesta_3':
        tareas.push({
          id: tareaId++,
          leadId: lead.id,
          asignadoA: lead.vendedor || 0,
          tipo: 'llamar',
          prioridad: 'alta',
          fechaLimite: new Date(ahora.getTime() + 24 * 60 * 60 * 1000).toISOString(),
          descripcion: `Reintentar contacto con ${lead.nombre} - ${lead.estado.replace('_', ' ')}`,
          completada: false,
          lead
        });
        break;
    }

    // Tareas por recordatorios
    if (lead.recordatorios) {
      lead.recordatorios
        .filter(r => !r.completado)
        .forEach(recordatorio => {
          const fechaRecordatorio = new Date(`${recordatorio.fecha}T${recordatorio.hora}`);
          if (fechaRecordatorio <= ahora || 
              (fechaRecordatorio.getTime() - ahora.getTime()) < 4 * 60 * 60 * 1000) {
            tareas.push({
              id: tareaId++,
              leadId: lead.id,
              asignadoA: lead.vendedor || 0,
              tipo: 'seguimiento',
              prioridad: fechaRecordatorio <= ahora ? 'alta' : 'media',
              fechaLimite: fechaRecordatorio.toISOString(),
              descripcion: recordatorio.descripcion,
              completada: false,
              recordatorioId: recordatorio.id,
              lead
            });
          }
        });
    }
  });

  return tareas.sort((a, b) => {
    // Ordenar por prioridad y luego por fecha
    const prioridadOrder = { alta: 0, media: 1, baja: 2 };
    if (prioridadOrder[a.prioridad] !== prioridadOrder[b.prioridad]) {
      return prioridadOrder[a.prioridad] - prioridadOrder[b.prioridad];
    }
    return new Date(a.fechaLimite).getTime() - new Date(b.fechaLimite).getTime();
  });
};

// Las tareas automáticas se recalculan cuando cambian los leads o el usuario (no con cada filtro)
const regenerarTareasAutomaticas = useEvento(() => {
  if (currentUser && leads.length > 0) {
    const leadsFiltrados = getFilteredLeads();
    const tareasGeneradas = generarTareasAutomaticas(leadsFiltrados);
    
    // Solo agregar tareas automáticas para el vendedor actual
    const tareasAutomaticas = tareasGeneradas.map(t => ({
      ...t,
      asignadoA: t.lead?.vendedor || currentUser.id
    }));
    
    setTareasPendientes(prev => {
      // Mantener las tareas asignadas (vienen del backend) con el lead actualizado
      const tareasManules = prev
        .filter(t => t.manual)
        .map(t => ({ ...t, lead: leads.find(l => l.id === t.leadId) || t.lead }));
      return [...tareasManules, ...tareasAutomaticas];
    });
  }
});
useEffect(() => { regenerarTareasAutomaticas(); }, [leads, currentUser, regenerarTareasAutomaticas]);

// ===== Tareas asignadas: viven en el backend (/api/tareas) =====
const mapTareaApi = (t: TareaApi): TareaSeguimiento => ({
  id: t.id,
  leadId: t.lead_id,
  asignadoA: t.asignado_a,
  tipo: t.tipo,
  prioridad: t.prioridad,
  fechaLimite: t.fecha_limite,
  descripcion: t.descripcion,
  completada: !!t.completada,
  manual: true,
  createdBy: t.created_by,
  createdByName: t.creador_nombre || undefined,
  lead: leads.find((l) => l.id === t.lead_id) || leadDesdeApi({
    id: t.lead_id,
    nombre: t.lead_nombre,
    telefono: t.lead_telefono,
    modelo: t.lead_modelo,
    estado: t.lead_estado,
    assigned_to: t.lead_vendedor ?? null,
  }),
});

const cargarTareas = async () => {
  if (!modulo("asignar_tareas")) return;
  try {
    const res = await api.get("/tareas");
    const manuales = (res.data.tareas || []).map(mapTareaApi);
    setTareasPendientes((prev) => [...manuales, ...prev.filter((t) => !t.manual)]);
  } catch (e) {
    avisar(mensajeDeError(e, "No se pudieron cargar las tareas."), "error");
  }
};

const refrescarTareas = useEvento(() => { cargarTareas(); });
useEffect(() => {
  if (!currentUser?.id) return;
  refrescarTareas();
  const t = setInterval(refrescarTareas, 60 * 1000);
  return () => clearInterval(t);
}, [currentUser?.id, refrescarTareas]);

const completarTarea = async (tareaId: number) => {
  const tarea = tareasPendientes.find(t => t.manual && t.id === tareaId);
  if (!tarea) return;
  setTareasPendientes(prev =>
    prev.map(t => (t.manual && t.id === tareaId ? { ...t, completada: true } : t))
  );
  try {
    // El backend valida el permiso y le avisa a quien la asignó
    await api.put(`/tareas/${tareaId}/completar`);
  } catch (e) {
    setTareasPendientes(prev =>
      prev.map(t => (t.manual && t.id === tareaId ? { ...t, completada: false } : t))
    );
    avisar(mensajeDeError(e, 'No se pudo completar la tarea'));
  }
};

const eliminarTareaAsignada = async (tareaId: number) => {
  if (!(await confirmar({ titulo: '¿Eliminar esta tarea?', confirmarTexto: 'Eliminar', peligro: true }))) return;
  try {
    await api.delete(`/tareas/${tareaId}`);
    setTareasPendientes(prev => prev.filter(t => !(t.manual && t.id === tareaId)));
  } catch (e) {
    avisar(mensajeDeError(e, 'No se pudo eliminar la tarea'));
  }
};
const handleAsignarTareaAVendedor = async () => {
  if (!leadParaAsignarTarea || !vendedorSeleccionadoTarea) {
    avisar('Por favor selecciona un vendedor');
    return;
  }

  const tipo = (document.getElementById('tarea-tipo') as HTMLSelectElement)?.value as TareaSeguimiento['tipo'];
  const prioridad = (document.getElementById('tarea-prioridad') as HTMLSelectElement)?.value as TareaSeguimiento['prioridad'];
  const fechaLimite = (document.getElementById('tarea-fecha') as HTMLInputElement)?.value;
  const horaLimite = (document.getElementById('tarea-hora') as HTMLInputElement)?.value || '12:00';
  const descripcion = (document.getElementById('tarea-descripcion') as HTMLTextAreaElement)?.value?.trim();

  if (!fechaLimite || !descripcion) {
    avisar('Por favor completa la fecha y descripción de la tarea');
    return;
  }

  const fechaHoraISO = `${fechaLimite}T${horaLimite}:00`;
  const vendedor = userById.get(vendedorSeleccionadoTarea);

  try {
    // El backend la guarda y le manda la alerta al vendedor
    const res = await api.post('/tareas', {
      leadId: leadParaAsignarTarea.id,
      asignadoA: vendedorSeleccionadoTarea,
      tipo,
      prioridad,
      fechaLimite: fechaHoraISO,
      descripcion,
    });
    const nueva = mapTareaApi(res.data.tarea);
    setTareasPendientes(prev => [nueva, ...prev]);
  } catch (e) {
    avisar(mensajeDeError(e, 'No se pudo asignar la tarea'));
    return;
  }

  guardarNotaAuto(leadParaAsignarTarea.id, `📋 ${currentUser?.name} asignó tarea a ${vendedor?.name}: ${descripcion}`);

  setShowAsignarTareaModal(false);
  setLeadParaAsignarTarea(null);
  setVendedorSeleccionadoTarea(null);
  avisar(`✅ Tarea asignada a ${vendedor?.name}`);
};
  // Aviso de recordatorios que vencen ahora (hora local, una sola vez cada uno)
  const recordatoriosAvisados = useRef<Set<number>>(new Set());
  useEffect(() => {
    const pad = (n: number) => String(n).padStart(2, "0");
    const verificarRecordatorios = () => {
      const ahora = new Date();
      const hoy = `${ahora.getFullYear()}-${pad(ahora.getMonth() + 1)}-${pad(ahora.getDate())}`;
      leads.forEach((lead) => {
        if (lead.vendedor !== currentUser?.id || !lead.recordatorios) return;
        lead.recordatorios.forEach((rec) => {
          if (rec.completado || rec.fecha !== hoy || recordatoriosAvisados.current.has(rec.id)) return;
          const minutos = (ahora.getTime() - new Date(`${rec.fecha}T${rec.hora}`).getTime()) / 60000;
          // Vence ahora (hasta 5 minutos tarde): se avisa una vez
          if (minutos >= 0 && minutos < 5) {
            recordatoriosAvisados.current.add(rec.id);
            avisar(`🔔 Recordatorio: ${lead.nombre}${lead.modelo ? ` (${lead.modelo})` : ""}\n${rec.descripcion}`, "info");
          }
        });
      });
    };
    const interval = setInterval(verificarRecordatorios, 60000);
    verificarRecordatorios();
    return () => clearInterval(interval);
  }, [leads, currentUser]);

  const openDeleteLeadConfirm = (lead: LeadRow) => {
    setLeadToDelete(lead);
    setShowDeleteLeadConfirmModal(true);
  };

  const confirmDeleteLead = async () => {
    if (!leadToDelete) return;

    try {
      await apiDeleteLead(leadToDelete.id);
      setLeads((prev) => prev.filter((l) => l.id !== leadToDelete.id));
      setShowDeleteLeadConfirmModal(false);
      setLeadToDelete(null);
    } catch {
      avisar("Error al eliminar el lead. Por favor, intenta nuevamente.");
    }
  };

  // ===== Alertas: se guardan en la base (tabla alertas) =====
  // Las de ranking se calculan en cada navegador, así que quedan locales
  // (si se guardaran, cada usuario conectado generaría la misma alerta).
  const [alerts, setAlerts] = useState<Alert[]>([]);

  const cargarAlertas = async () => {
    try {
      const res = await api.get("/alertas", { params: { limit: 50 } });
      const mapped: Alert[] = ((res.data.alertas || []) as AlertaApi[]).map((a) => ({
        id: a.id,
        userId: a.user_id,
        type: a.type,
        message: a.message,
        ts: a.timestamp,
        read: !!a.is_read,
        leadNombre: a.lead_nombre || null,
        leadId: a.lead_id ?? null,
      }));
      setAlerts((prev) => [...mapped, ...prev.filter((a) => a.id < 0)]);
    } catch {
      // se reintenta en la próxima carga; no interrumpe
    }
  };

  const pushAlert = (userId: number, type: Alert["type"], message: string) => {
    api
      .post("/alertas", { userId, type, message })
      .then(() => { if (userId === currentUser?.id) cargarAlertas(); })
      .catch(() => { /* la alerta igual se muestra en esta sesión */ });
  };

  const marcarAlertaLeida = (id: number) => {
    setAlerts((prev) => prev.map((a) => (a.id === id ? { ...a, read: true } : a)));
    if (id > 0) api.put(`/alertas/${id}/leer`).catch(() => { /* marcar como leída no es crítico */ });
  };

  const marcarTodasLeidas = () => {
    setAlerts((prev) => prev.map((a) => (a.userId === currentUser?.id ? { ...a, read: true } : a)));
    api.put("/alertas/leer-todas").catch(() => { /* marcar como leídas no es crítico */ });
  };

  // Alertas del backend (Agente IA, recordatorios vencidos, asignaciones):
  // al entrar, cada minuto y cuando llega una notificación en tiempo real
  useEffect(() => {
    if (!currentUser?.id) return;
    cargarAlertas();
    const t = setInterval(cargarAlertas, 60 * 1000);
    return () => clearInterval(t);
  }, [currentUser?.id]);

  // Usar las alertas en el navbar para mostrar contador
  const unreadAlerts = alerts.filter(a => a.userId === currentUser?.id && !a.read).length;
  // ===== Filtrados y ranking =====
  const visibleUserIds = getAccessibleUserIds(currentUser);

  const getFilteredLeads = () => {
    if (!currentUser) return [] as LeadRow[];
    
    const visibleUserIds = getAccessibleUserIds(currentUser);
    return leads.filter((l) =>
      l.vendedor && visibleUserIds.includes(l.vendedor)
    );
  };

/** Tablero: dueño y director cuentan todo lo que ven (incluidos los sin asignar); el resto, lo asignado a su equipo. */
/** Etapas que se pueden elegir (si el lead está en una que ya no existe, se muestra igual para no perderla). */
const opcionesEstado = (actual: string) => {
  const todas = Object.entries(estados);
  return actual && !(actual in estados) ? [...todas, [actual, { label: actual, color: "bg-gray-500" }] as const] : todas;
};
// Mi Equipo: leads del equipo en el mes/año elegidos en el Dashboard (tarjetas y lista usan lo mismo)
  const leadsMiEquipoDelPeriodo = () => {
    const delEquipo = getFilteredLeadsByTeam(["owner", "director"].includes(rolActual) ? selectedTeam : undefined);
    if (!selectedMonth || !selectedYear) return delEquipo;
    const mes = `${selectedYear}-${selectedMonth}`;
    return delEquipo.filter((lead) => {
      const d = dateFilterType === "status_change"
        ? (lead.last_status_change || lead.fecha || lead.created_at)
        : (lead.fecha || lead.created_at);
      return !!d && mesLocal(new Date(d)) === mes;
    });
  };
const leadsDelTablero = () => (["owner", "director", "dueño"].includes(rolActual) ? leads : getFilteredLeads());

const getDashboardStats = (teamFilter?: string) => {
    let filteredLeads: LeadRow[];
    
    if (teamFilter && teamFilter !== "todos" && ["owner", "director", "dueño"].includes(rolActual)) {
      const teamUserIds = getTeamUserIds(teamFilter);
      filteredLeads = leads.filter((l) => l.vendedor && teamUserIds.includes(l.vendedor));
    } else {
      filteredLeads = leadsDelTablero();
    }
    
    // FILTRO POR FECHA (esta parte es NUEVA)
    if (selectedMonth && selectedYear) {
      filteredLeads = filteredLeads.filter((lead) => {
        const dateToCheck = dateFilterType === "status_change" 
          ? (lead.last_status_change || lead.fecha || lead.created_at)
          : (lead.fecha || lead.created_at);
        
        if (!dateToCheck) return false;
        
        const leadDate = new Date(dateToCheck);
        const leadMonth = (leadDate.getMonth() + 1).toString().padStart(2, '0');
        const leadYear = leadDate.getFullYear().toString();
        
        return leadMonth === selectedMonth && leadYear === selectedYear;
      });
    }
    
    const vendidos = filteredLeads.filter((lead) => esGanada(lead.estado)).length;
    const conversion = filteredLeads.length > 0
      ? ((vendidos / filteredLeads.length) * 100).toFixed(1)
      : "0";
    
    return { totalLeads: filteredLeads.length, vendidos, conversion };
  };
  const getSourceMetrics = (teamFilter?: string) => {
    let filteredLeads: LeadRow[];
    
    if (teamFilter && teamFilter !== "todos" && ["owner", "director", "dueño"].includes(rolActual)) {
      const teamUserIds = getTeamUserIds(teamFilter);
      filteredLeads = leads.filter((l) => l.vendedor && teamUserIds.includes(l.vendedor));
    } else {
      filteredLeads = leadsDelTablero();
    }
    
    // FILTRO POR FECHA (esta parte es NUEVA)
    if (selectedMonth && selectedYear) {
      filteredLeads = filteredLeads.filter((lead) => {
        const dateToCheck = dateFilterType === "status_change" 
          ? (lead.last_status_change || lead.fecha || lead.created_at)
          : (lead.fecha || lead.created_at);
        
        if (!dateToCheck) return false;
        
        const leadDate = new Date(dateToCheck);
        const leadMonth = (leadDate.getMonth() + 1).toString().padStart(2, '0');
        const leadYear = leadDate.getFullYear().toString();
        
        return leadMonth === selectedMonth && leadYear === selectedYear;
      });
    }
    
    const sourceData = Object.keys(fuentes)
      .map((source) => {
        const sourceLeads = filteredLeads.filter((lead) => lead.fuente === source);
        const vendidos = sourceLeads.filter((lead) => esGanada(lead.estado)).length;
        const conversion = sourceLeads.length > 0
          ? ((vendidos / sourceLeads.length) * 100).toFixed(1)
          : "0";
        return {
          source,
          total: sourceLeads.length,
          vendidos,
          conversion: parseFloat(conversion),
          ...fuentes[source],
        };
      })
      .filter((item) => item.total > 0)
      .sort((a, b) => b.total - a.total);

    return sourceData;
  };
 
  // Etiqueta y campos personalizados del rubro (ficha del lead)
  const guardarDatosLead = async (leadId: number, patch: { etiqueta?: string | null; campos?: Record<string, unknown> }) => {
    try {
      const updated = await apiUpdateLead(leadId, patch);
      const cambios: Partial<LeadRow> = {
        ...(patch.etiqueta !== undefined ? { etiqueta: updated?.etiqueta ?? patch.etiqueta } : {}),
        ...(patch.campos !== undefined ? { campos: parseCampos(updated?.campos) ?? null } : {}),
      };
      setLeads((prev) => prev.map((l) => (l.id === leadId ? { ...l, ...cambios } : l)));
      setLeadParaNotas((prev) => (prev && prev.id === leadId ? { ...prev, ...cambios } : prev));
    } catch (e) {
      avisar(mensajeDeError(e, 'No se pudo guardar'));
      throw e;
    }
  };

  /** Saca la marca "Para atender" que puso el bot al derivar el lead. */
  const marcarAtendido = async (lead: LeadRow) => {
    try {
      await api.put(`/leads/${lead.id}`, { atender_humano: false });
      setLeads((prev) => prev.map((l) => (l.id === lead.id ? { ...l, atender: null } : l)));
    } catch (e) {
      avisar(mensajeDeError(e, 'No se pudo marcar como atendido, probá de nuevo'));
    }
  };

  // ===== Acciones de Leads (API) =====
  const mapLeadFromApi = leadDesdeApi;

  const addHistorialEntry = (leadId: number, estado: string) => {
    if (!currentUser) return;
    setLeads((prev) =>
      prev.map((lead) =>
        lead.id === leadId
          ? {
              ...lead,
              historial: [
                ...(lead.historial || []),
                {
                  estado,
                  timestamp: new Date().toISOString(),
                  usuario: currentUser.name,
                },
              ],
            }
          : lead
      )
    );
  };

  const handleUpdateLeadStatus = async (leadId: number, newStatus: string) => {
    try {
      const updated = await apiUpdateLead(leadId, { estado: newStatus });
      setLeads((prev) =>
        prev.map((l) => (l.id === leadId ? { ...l, ...mapLeadFromApi(updated) } : l))
      );

      addHistorialEntry(leadId, newStatus);
    } catch (e) {
      avisar(mensajeDeError(e, "No se pudo cambiar el estado del lead. Probá de nuevo."), "error");
    }
  };

  const handleUpdateObservaciones = async (
    leadId: number,
    observaciones: string
  ) => {
    try {
      const updated = await apiUpdateLead(leadId, { notas: observaciones });
      setLeads((prev) =>
        prev.map((l) => (l.id === leadId ? { ...l, ...mapLeadFromApi(updated) } : l))
      );
      setShowObservacionesModal(false);
      setEditingLeadObservaciones(null);
    } catch (e) {
      avisar(mensajeDeError(e, "No se pudieron guardar las observaciones. Probá de nuevo."), "error");
    }
  };

  const fetchLeadHistory = async (leadId: number) => {
    setHistorialLoading(true);
    try {
      const res = await api.get(`/leads/${leadId}/history`);
      setHistorialData(res.data.history || []);
    } catch (e) {
      avisar(mensajeDeError(e, "No se pudo cargar el historial."), "error");
      setHistorialData([]);
    }
    setHistorialLoading(false);
  };

  const openHistorialModal = (lead: LeadRow) => {
    setViewingLeadHistorial(lead);
    setShowHistorialModal(true);
    fetchLeadHistory(lead.id);
  };

  const handleCreateLead = async () => {
    if (creatingLead) return;
    setCreatingLead(true);
    try {
      const nombre = (document.getElementById("new-nombre") as HTMLInputElement)
        ?.value
        ?.trim();
      const telefono = (
        document.getElementById("new-telefono") as HTMLInputElement
      )?.value?.trim();
      const modelo = (document.getElementById("new-modelo") as HTMLInputElement)
        ?.value
        ?.trim();
      const formaPago = (document.getElementById("new-formaPago") as HTMLSelectElement)?.value;
      const infoUsado = (
        document.getElementById("new-infoUsado") as HTMLInputElement
      )?.value?.trim();
      const entrega = (document.getElementById("new-entrega") as HTMLInputElement)
        ?.checked;
      const fecha = (document.getElementById("new-fecha") as HTMLInputElement)
        ?.value;
      const autoAssign = (
        document.getElementById("new-autoassign") as HTMLInputElement
      )?.checked;
      const vendedorSelVal = (document.getElementById("new-vendedor") as HTMLSelectElement)
        ?.value;

      // Campos según el rubro (Configuración > Campos)
      const campoModelo = campoColumna('modelo');
      const extra = leerCamposNuevoLead();
      const faltan = [
        !nombre && 'Nombre',
        !telefono && 'Teléfono',
        campoModelo?.requerido && !modelo && campoModelo.label,
        ...extra.faltan,
      ].filter(Boolean);
      if (faltan.length) {
        avisar(`Por favor completá los campos obligatorios: ${faltan.join(', ')}`);
        return;
      }

      const vendedor_idSelRaw = parseInt(vendedorSelVal, 10);
      const vendedor_idSel = Number.isNaN(vendedor_idSelRaw)
        ? null
        : vendedor_idSelRaw;

      const fuente = (document.getElementById("new-fuente") as HTMLSelectElement)?.value || "creado_por";

      // Automático: lo elige el servidor con el mismo reparto que los leads que
      // entran solos (porcentajes y pausas de Distribución).
      let vendedor_id: number | null = null;
      if (autoAssign) {
        vendedor_id = null;
      } else {
        if (vendedor_idSel) {
          const selectedVendor = users.find(u => u.id === vendedor_idSel);
          const availableVendors = getAvailableVendorsForAssignment();
          
          if (selectedVendor && selectedVendor.active && availableVendors.some(v => v.id === vendedor_idSel)) {
            vendedor_id = vendedor_idSel;
          } else {
            avisar("El vendedor seleccionado no está disponible. Por favor selecciona otro vendedor o usa la asignación automática.");
            return;
          }
        } else {
          vendedor_id = null;
        }
      }

      const leadData = {
        nombre,
        telefono,
        modelo: modelo || null,
        formaPago: formaPago || (campoColumna('formaPago') ? "Contado" : null),
        infoUsado: infoUsado || undefined,
        entrega: !!entrega,
        campos: extra.campos,
        etiqueta: extra.etiqueta,
        notas: `Creado por: ${currentUser?.name}${infoUsado ? `\nInfo usado: ${infoUsado}` : ''}${entrega ? '\nEntrega usado: Sí' : ''}`,
        estado: "nuevo",
        fuente,
        fecha: fecha || diaLocal(),
        vendedor: vendedor_id,
        sin_asignar: !autoAssign && !vendedor_id,
      };

      const created = await apiCreateLead(leadData);
      const mapped = mapLeadFromApi(created);
      recentlyCreatedIds.current.add(mapped.id);
      
      if (mapped.vendedor) {
        pushAlert(
          mapped.vendedor,
          "lead_assigned",
          `Nuevo lead asignado: ${mapped.nombre} (creado por ${currentUser?.name})`
        );
      }
      
      // El aviso en tiempo real (lead:created) puede llegar antes que esta respuesta: si ya está, se actualiza en vez de duplicarlo
      setLeads((prev) => (prev.some((l) => l.id === mapped.id)
        ? prev.map((l) => (l.id === mapped.id ? { ...l, ...mapped } : l))
        : [mapped, ...prev]));
      setShowNewLeadModal(false);

      const limpiar = (id: string) => { const el = document.getElementById(id) as HTMLInputElement | null; if (el) { if (el.type === 'checkbox') el.checked = false; else el.value = ''; } };
      ["new-nombre", "new-telefono", "new-modelo", "new-infoUsado", "new-fecha", "new-entrega"].forEach(limpiar);
      const selFuente = document.getElementById("new-fuente") as HTMLSelectElement | null;
      if (selFuente) selFuente.value = "creado_por";
      limpiarCamposNuevoLead();

      addHistorialEntry(mapped.id, `Creado por ${currentUser?.name}`);
      const asignado = mapped.vendedor ? userById.get(mapped.vendedor)?.name : null;
      avisar(asignado ? `Lead creado y asignado a ${asignado}` : "Lead creado (sin asignar)", "ok");
    } catch (e) {
      avisar(mensajeDeError(e, "No se pudo crear el lead. Probá de nuevo."), "error");
    } finally {
      setCreatingLead(false);
    }
  };
// Junta TODOS los vendedores activos que cuelgan de un líder (gerente o supervisor),
// bajando por toda la jerarquía: gerente -> supervisor -> vendedor.
const getVendedoresBajoLider = (liderId: number) => {
  const encontrados: typeof users = [];
  const bajar = (parentId: number) => {
    for (const u of users) {
      if (u.reportsTo !== parentId || u.active === false) continue;
      if (u.role === 'vendedor') encontrados.push(u);
      else bajar(u.id); // supervisor / gerente intermedio → seguir bajando
    }
  };
  bajar(liderId);
  return encontrados;
};

// ===== REASIGNACIÓN MASIVA =====
const handleReasignacionMasiva = async () => {
  if (selectedLeads.size === 0) {
    avisar("Selecciona al menos un lead para reasignar");
    return;
  }

  if (!equipoDestinoReasignacion) {
    avisar("Selecciona un gerente/supervisor");
    return;
  }

  try {
    // Obtener el ID del líder seleccionado (gerente o supervisor)
    const gerenteId = parseInt(equipoDestinoReasignacion);

    // Vendedores de TODA la jerarquía debajo del líder (recursivo)
    const vendedoresDelGerente = getVendedoresBajoLider(gerenteId);

    if (vendedoresDelGerente.length === 0) {
      avisar("Este equipo no tiene vendedores activos asignados");
      return;
    }

    // Distribuir leads equitativamente (round-robin)
    const leadsArray = Array.from(selectedLeads);
    const hoy = diaLocal(); // YYYY-MM-DD (mismo formato que el backend)
    let vendedorIndex = 0;
    let ok = 0;
    const fallidos: number[] = [];

    for (const leadId of leadsArray) {
      // Asignar vendedor de forma rotativa
      const vendedorAsignado = vendedoresDelGerente[vendedorIndex];
      vendedorIndex = (vendedorIndex + 1) % vendedoresDelGerente.length;

      try {
        // Payload MÍNIMO: solo lo necesario. No mandamos el lead entero
        // para no arrastrar marca/campos que rompan la validación del backend.
        await apiUpdateLead(leadId, {
          vendedor: vendedorAsignado.id,
          estado: 'rellamado',
          fecha: hoy,
        });
        ok++;
      } catch {
        fallidos.push(leadId);
      }
    }

    // Recargar datos
    const [usersData, leadsData] = await Promise.all([
      listUsers(),
      listLeads(),
    ]);
    setUsers(usersData);
    setLeads((leadsData || []).map(mapLeadFromApi));
    cargarRecordatoriosPendientes();
    
    // Limpiar selección
    setSelectedLeads(new Set());
    setShowReasignacionMasivaModal(false);
    setModoSeleccionMasiva(false);
    setEquipoDestinoReasignacion("");

    const gerenteNombre = users.find(u => u.id === gerenteId)?.name || 'gerente';
    if (fallidos.length === 0) {
      avisar(`✅ ${ok} leads reasignados equitativamente a los vendedores de ${gerenteNombre}`);
    } else {
      avisar(`⚠️ ${ok} reasignados a ${gerenteNombre}. ${fallidos.length} fallaron (IDs: ${fallidos.join(', ')}). Revisá la consola.`);
    }
  } catch {
    avisar("Error al reasignar leads");
  }
};

  // ===== Agenda: recordatorios guardados en el servidor (no hay eventos sueltos) =====
  const visibleUsers = currentUser ? getVisibleUsers() : [];
  const agenda = useMemo(() => {
    const uid = selectedCalendarUserId || currentUser?.id;
    const items: { lead: LeadRow; rec: NonNullable<LeadRow["recordatorios"]>[number] }[] = [];
    for (const lead of leads) {
      if (lead.vendedor !== uid || !lead.recordatorios) continue;
      for (const rec of lead.recordatorios) if (!rec.completado) items.push({ lead, rec });
    }
    return items.sort((x, y) => (`${x.rec.fecha} ${x.rec.hora}` > `${y.rec.fecha} ${y.rec.hora}` ? 1 : -1));
  }, [leads, selectedCalendarUserId, currentUser]);
  const formatterEs = new Intl.DateTimeFormat("es-AR", {
    weekday: "long",
    day: "2-digit",
    month: "long",
  });

  // ===== Gestión de Usuarios (API) =====
  const validRolesByUser = (user: Usuario | null) => {
    if (!user) return [];
    switch (user.role) {
      case "owner":
        return ["director", "gerente", "supervisor", "vendedor"];
      case "director":
        return ["gerente", "supervisor", "vendedor"];
      case "gerente":
        return ["supervisor", "vendedor"];
      default:
        return [];
    }
  };
  /**
   * A quién puede reportar alguien de este rol: usuarios activos de rango más
   * alto, y si quien edita es gerente, solo él o gente de su equipo (igual que
   * valida el backend). Primero el de rango más cercano (vendedor → supervisor).
   */
  const validManagersByRole = (role: string) => {
    const RANGO: Record<string, number> = { owner: 0, dueño: 0, director: 1, gerente: 2, supervisor: 3, vendedor: 4 };
    if (role === "owner" || !currentUser) return [];
    const equipo = ["owner", "dueño", "director"].includes(currentUser.role)
      ? null
      : new Set<number>([currentUser.id, ...getDescendantUserIds(currentUser.id, childrenIndex)]);
    return users
      .filter((u) => !!Number(u.active ?? 1) && (RANGO[u.role] ?? 9) < (RANGO[role] ?? 9) && (equipo === null || equipo.has(u.id)) && u.id !== editingUser?.id)
      .sort((x, y) => (RANGO[y.role] ?? 9) - (RANGO[x.role] ?? 9) || String(x.name).localeCompare(String(y.name)));
  };

  /** A quién reporta lo elegido en el modal: lo elegido si es válido; si no (ej. la lista
   *  todavía no había cargado al abrir), el primero válido, que es lo que muestra el select. */
  const jefeDelModal = (): number | null => {
    if (modalRole === "owner") return null;
    const jefes = validManagersByRole(modalRole);
    return jefes.some((j) => j.id === modalReportsTo) ? modalReportsTo : jefes[0]?.id ?? null;
  };

  /** Roles que se ofrecen en el modal: uno mismo no se cambia el rol. */
  const rolesParaModal = (u: Usuario | null): string[] => {
    if (u && u.id === currentUser?.id) return [u.role];
    const lista = validRolesByUser(currentUser);
    return u && !lista.includes(u.role) ? [u.role, ...lista] : lista;
  };

  const openCreateUser = () => {
    setEditingUser(null);
    const availableRoles = validRolesByUser(currentUser);
    const roleDefault = (availableRoles?.[0] as typeof modalRole) || "vendedor";
    const validManagers = validManagersByRole(roleDefault);
    setModalRole(roleDefault);
    setModalReportsTo(validManagers[0]?.id ?? null);
    setShowUserModal(true);
  };

  const openEditUser = (u: Usuario) => {
    setEditingUser(u);
    setModalRole(u.role as typeof modalRole);
    const jefes = validManagersByRole(u.role);
    setModalReportsTo(u.role === "owner" ? null : u.reportsTo ?? jefes[0]?.id ?? null);
    setShowUserModal(true);
  };

  const saveUser = async () => {
    if (guardandoUsuario) return;
    const name = (document.getElementById("u-name") as HTMLInputElement).value.trim();
    const email = (document.getElementById("u-email") as HTMLInputElement).value.trim();
    const password = (document.getElementById("u-pass") as HTMLInputElement).value;
    const active = (document.getElementById("u-active") as HTMLInputElement).checked;

    if (!name || !email) {
      avisar("Nombre y email son obligatorios");
      return;
    }
    
    if (password && password.length < 8) {
      avisar("La contraseña tiene que tener al menos 8 caracteres");
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      avisar("El email no es válido", "error");
      return;
    }
    const finalReportsTo = jefeDelModal();
    if (modalRole !== "owner" && !finalReportsTo) {
      avisar("Elegí a quién reporta", "error");
      return;
    }
    // Destildar "activo" es dar de baja: sus leads abiertos se reparten
    if (editingUser && !!Number(editingUser.active ?? 1) && !active) {
      const ok = await confirmar({
        titulo: `¿Dar de baja a ${editingUser.name}?`,
        texto: "No va a poder entrar más y sus leads abiertos se reparten automáticamente entre los vendedores disponibles.",
        confirmarTexto: "Dar de baja",
        peligro: true,
      });
      if (!ok) return;
    }

    setGuardandoUsuario(true);
    try {
      if (editingUser) {
        const updateData: Partial<Usuario> & { password?: string } = {
          name,
          email,
          role: modalRole,
          reportsTo: finalReportsTo,
          active: active ? 1 : 0,
        };
        
        if (password && password.trim()) {
          updateData.password = password.trim();
        }

        const updated = await apiUpdateUser(editingUser.id, updateData);
        setUsers((prev) => prev.map((u) => (u.id === editingUser.id ? updated : u)));
        // Si se dio de baja, sus leads cambiaron de dueño
        if (!!Number(editingUser.active ?? 1) && !active) setLeads((await listLeads()).map(leadDesdeApi));
        avisar("Usuario guardado", "ok");
      } else {
        // Sin contraseña: el backend le manda una invitación por email para que la elija
        const createData = {
          name,
          email,
          ...(password.trim() ? { password: password.trim() } : {}),
          role: modalRole,
          reportsTo: finalReportsTo,
          active: active ? 1 : 0,
        };
        
        const created = await apiCreateUser(createData);
        setUsers((prev) => [...prev, created]);
        if (created?.invitacion) {
          if (!created.invitacion.enviada && created.invitacion.link) {
            mostrarLinkCopiable({ titulo: 'Usuario creado', mensaje: `No pudimos mandarle el email a ${email}. Pasale este link para que elija su contraseña:`, link: created.invitacion.link, ayuda: AYUDA_INVITACION });
          } else {
            avisar(created.invitacion.enviada
              ? `Le mandamos a ${email} un email para que elija su contraseña.`
              : 'El usuario quedó creado pero no se pudo mandar el email de invitación. Probá "Reenviar invitación" más tarde.');
          }
        }
      }
      setShowUserModal(false);
    } catch (e) {
      avisar(mensajeDeError(e, `No se pudo ${editingUser ? "guardar" : "crear"} el usuario. Probá de nuevo.`), "error");
    } finally {
      setGuardandoUsuario(false);
    }
  };

  const openDeleteConfirm = async (user: Usuario) => {
    setUserToDelete(user);
    setBajaPrevia(null);
    setShowDeleteConfirmModal(true);
    try {
      setBajaPrevia(await previaBaja(user.id));
    } catch (e) {
      setShowDeleteConfirmModal(false);
      setUserToDelete(null);
      avisar(mensajeDeError(e, "No se pudo consultar qué pasa con sus leads. Probá de nuevo."), "error");
    }
  };

  const cerrarBaja = () => {
    if (dandoDeBaja) return;
    setShowDeleteConfirmModal(false);
    setUserToDelete(null);
    setBajaPrevia(null);
  };

  const confirmDeleteUser = async () => {
    if (!userToDelete || dandoDeBaja) return;
    setDandoDeBaja(true);
    try {
      const r = await darDeBaja(userToDelete.id);
      // Sus leads cambiaron de dueño y su equipo de jefe: se recarga todo
      const [uu, ll] = await Promise.all([listUsers(), listLeads()]);
      setUsers(uu);
      setLeads(ll.map(leadDesdeApi));
      setShowDeleteConfirmModal(false);
      setUserToDelete(null);
      setBajaPrevia(null);
      const partes = [`${userToDelete.name} quedó dado de baja.`];
      if (r.reasignados) partes.push(`${r.reasignados} ${r.reasignados === 1 ? "lead pasó" : "leads pasaron"} a otros vendedores.`);
      if (r.sin_destino) partes.push(`${r.sin_destino} quedaron sin asignar: no había a quién pasarlos.`);
      if (r.subordinados_movidos) partes.push(`Su equipo pasó a reportarle a su jefe.`);
      avisar(partes.join(" "), r.sin_destino ? "info" : "ok");
    } catch (e) {
      avisar(mensajeDeError(e, "No se pudo dar de baja. Probá de nuevo."), "error");
    } finally {
      setDandoDeBaja(false);
    }
  };
// Agregar estas funciones antes del return final

const handleAgregarNota = async () => {
  if (!leadParaNotas || !currentUser) return;

  const textarea = document.getElementById("nueva-nota-interna") as HTMLTextAreaElement | null;
  const textoNota = textarea?.value?.trim();

  if (!textoNota) {
    avisar("Escribe algo en la nota");
    return;
  }

  try {
    const res = await api.post(`/notas/leads/${leadParaNotas.id}/notas`, { texto: textoNota });
    const nueva = mapNotaApi(res.data.nota);
    actualizarLeadLocal(leadParaNotas.id, (l) => ({
      ...l,
      notasInternas: [...(l.notasInternas || []), nueva],
      notasCount: (l.notasCount || 0) + 1,
    }));
    if (textarea) textarea.value = "";
  } catch {
    avisar("No se pudo guardar la nota. Probá de nuevo.");
  }
};

const handleEliminarNota = async (leadId: number, notaId: number) => {
  if (!(await confirmar({ titulo: "¿Eliminar esta nota interna?", confirmarTexto: 'Eliminar', peligro: true }))) return;
  try {
    await api.delete(`/notas/notas/${notaId}`);
    actualizarLeadLocal(leadId, (l) => ({
      ...l,
      notasInternas: l.notasInternas?.filter((n) => n.id !== notaId),
      notasCount: Math.max(0, (l.notasCount || 1) - 1),
    }));
  } catch (e) {
    avisar(mensajeDeError(e, "No se pudo eliminar la nota"));
  }
};

// Función para calcular meta del mes actual
const getMetaActual = (vendedor_id: number) => {
  const mesActual = mesLocal();
  return metas.find(m => m.vendedor_id === vendedor_id && m.mes === mesActual);
};

// Función para calcular progreso del mes
// Leads del vendedor que se movieron en el mes (YYYY-MM, hora local) y cuántos son venta.
// Una venta cuenta en el mes en que pasó a "ganada" (su último cambio de etapa).
const getProgresoMes = (vendedor_id: number, mes: string = mesLocal()) => {
  const leadsDelMes = leads.filter((lead) => {
    if (lead.vendedor !== vendedor_id) return false;
    const dateToCheck = lead.last_status_change || lead.fecha || lead.created_at;
    return !!dateToCheck && mesLocal(new Date(dateToCheck)) === mes;
  });
  return {
    ventas: leadsDelMes.filter((l) => esGanada(l.estado)).length,
    leads: leadsDelMes.length,
  };
};

  // ===== UI: Login =====
  if (!isAuthenticated) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4 bg-fondo">
        <div className="bg-white rounded-2xl border border-borde shadow-sm p-8 w-full max-w-md">
          <div className="text-center mb-8">
            <div className="flex items-center justify-center mb-4">
              <BrandMark tenant={tenant} size={48} />
              <div className="ml-3 text-left">
                <h1 className="text-2xl font-bold text-gray-800">{nombreMarca}</h1>
                <p className="text-sm text-gray-600">CRM</p>
              </div>
            </div>
            <p className="text-gray-600">Sistema de gestión CRM</p>
          </div>

          <div className="space-y-6">
            <div>
              <label htmlFor="email" className="block text-sm font-medium text-gray-700 mb-2">Email</label>
              <input
                type="email"
                id="email"
                className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                placeholder="tu@email.com"
              />
            </div>
            <div>
              <label htmlFor="password" className="block text-sm font-medium text-gray-700 mb-2">Contraseña</label>
              <input
                type="password"
                id="password"
                className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                placeholder="••••••••"
              />
            </div>
            {loginError && (
              <div className="bg-red-50 border border-red-200 rounded-lg p-3">
                <p className="text-red-700 text-sm">{loginError}</p>
              </div>
            )}

            <button
              onClick={() =>
                handleLogin(
                  (document.getElementById("email") as HTMLInputElement).value,
                  (document.getElementById("password") as HTMLInputElement).value
                )
              }
              className="w-full bg-acento text-white py-3 px-4 rounded-lg font-semibold hover:bg-acento-hover transition-colors"
            >
              Iniciar Sesión
            </button>
            <button
              type="button"
              onClick={() => { window.location.href = `${prefijoTenant()}/restablecer`; }}
              className="w-full text-sm text-gray-600 hover:text-gray-900"
            >
              ¿Olvidaste tu contraseña?
            </button>
          </div>
          <div className="text-center mt-8"><PoweredBy /></div>
        </div>
      </div>
    );
  }

  if (cambioObligado && currentUser) {
    const salir = async () => {
      try { await api.post("/auth/logout"); } catch { /* sin conexión: se cierra igual acá */ }
      localStorage.clear();
      sessionStorage.clear();
      window.location.reload();
    };
    return (
      <div className="min-h-screen flex items-center justify-center p-4 bg-fondo">
        <div className="bg-white rounded-2xl border border-borde shadow-sm p-8 w-full max-w-md">
          <div className="flex items-center gap-3 mb-6">
            <BrandMark tenant={tenant} size={40} />
            <div><div className="font-semibold text-gray-900">{nombreMarca}</div><div className="text-xs text-gray-500">{currentUser.email}</div></div>
          </div>
          <CambiarClave obligatorio onSalir={salir} onListo={(tk) => {
            localStorage.setItem("token", tk);
            api.defaults.headers.common["Authorization"] = `Bearer ${tk}`;
            setCambioObligado(false);
            avisar("Listo, contraseña cambiada", "ok");
            cargarDatos(currentUser);
          }} />
        </div>
      </div>
    );
  }

  // ===== UI autenticada =====
  return (
    <div className="min-h-screen bg-gray-100 md:flex">
      {/* Barra superior del celular: marca y botón del menú */}
      <div className="md:hidden sticky top-0 z-30 flex items-center gap-3 bg-white border-b border-borde px-3 py-2">
        <button
          type="button"
          onClick={() => setMenuAbierto(true)}
          className="rounded-lg p-2 text-gray-700 hover:bg-gray-100"
          aria-label="Abrir menú"
        >
          <Menu size={24} />
        </button>
        <BrandMark tenant={tenant} size={32} />
        <span className="min-w-0 flex-1 truncate font-semibold text-gray-900">{nombreMarca}</span>
      </div>
      {menuAbierto && (
        <div className="fixed inset-0 z-40 bg-black/40 md:hidden" onClick={() => setMenuAbierto(false)} aria-hidden="true" />
      )}
      {/* Sidebar: fija en pantallas grandes, cajón deslizable en el celular */}
      <div
        className={`bg-white text-gray-900 border-r border-borde w-72 md:w-64 p-4 flex flex-col fixed inset-y-0 left-0 z-50 overflow-y-auto transition-transform duration-200 md:static md:z-auto md:min-h-screen md:translate-x-0 ${menuAbierto ? "translate-x-0" : "-translate-x-full"}`}
      >
        <div className="mb-8">
          <div className="flex items-center mb-4">
            <div className="relative shrink-0">
              <BrandMark tenant={tenant} size={40} />
            </div>
            <div className="ml-3 min-w-0 flex-1">
              <h1 className="text-lg font-bold leading-tight text-gray-900 break-words">{nombreMarca}</h1>
              <p className="text-xs text-gray-600">CRM</p>
            </div>
            <button
              type="button"
              onClick={() => setMenuAbierto(false)}
              className="md:hidden ml-2 rounded-lg p-2 text-gray-500 hover:bg-gray-100"
              aria-label="Cerrar menú"
            >
              <X size={20} />
            </button>
          </div>

          <div className="text-sm text-gray-700">
            <p>{currentUser?.name || currentUser?.email}</p>
            <p className="text-blue-700">
              {roles[rolActual] || rolActual}
            </p>
            {!currentUser?.active && (
              <p className="text-red-600 text-xs mt-1">
                ⚠️ Usuario desactivado - No recibe leads nuevos
              </p>
            )}
          </div>
          <div className={`mt-3 flex items-center gap-2 text-xs ${isConnected ? 'text-green-700' : 'text-red-600'}`}>
            <div className={`w-2 h-2 rounded-full ${isConnected ? 'bg-green-400 animate-pulse' : 'bg-red-400'}`} />
            {isConnected ? '🟢 En vivo' : '🔴 Desconectado'}
          </div>
          {(modulo("whatsapp_bot") || modulo("chat_whatsapp")) && (
            <WhatsAppEstado
              onAbrir={modulo("whatsapp_bot") && (isOwner() || ["director", "gerente"].includes(rolActual)) ? () => { setActiveSection(WHATSAPP_BOT_URL ? "whatsapp_admin" : "whatsapp_conexion"); setMenuAbierto(false); } : undefined}
            />
          )}
        </div>
        <nav className="space-y-2">
  {(() => {
    return [
      { key: "dashboard", label: "Dashboard", Icon: Home },
    { key: "leads", label: voc('leads'), Icon: Users },
    { key: "tareas", label: "Mis Tareas", Icon: Bell, badge: tareasPendientes.filter(t => !t.completada && t.prioridad === 'alta' && (currentUser?.role !== 'vendedor' || t.asignadoA === currentUser?.id)).length },
    { key: "calendar", label: "Agenda", Icon: Calendar },
    ...(modulo("agenda") ? [{ key: "turnos", label: "Turnos (Atiendex)", Icon: CalendarCheck }] : []),
    ...(modulo("llamador") && (isOwner() || ["director", "gerente"].includes(rolActual)) ? [{ key: "llamador", label: "Llamadas con IA", Icon: PhoneOutgoing }] : []),
    ...(modulo("ranking") ? [{ key: "ranking", label: "Ranking", Icon: Trophy }] : []),
    
    // Gestión de Metas
    ...(modulo("metas") && (["supervisor", "gerente", "director", "owner"].includes(rolActual))
      ? [{ key: "metas", label: "Gestión de Metas", Icon: Target }]
      : []),
    
    ...(["supervisor", "gerente", "director", "owner"].includes(rolActual)
      ? [{ key: "team", label: "Mi Equipo", Icon: UserCheck }]
      : []),
    ...(modulo("asignar_tareas") && (["supervisor", "gerente", "director", "owner"].includes(rolActual))
  ? [{
      key: "asignar_tareas",  
      label: "Asignar Tareas", 
      Icon: Bell,
      badge: tareasPendientes.filter(t => 
        t.createdBy === currentUser?.id && !t.completada
      ).length
    }]
  : []),
    ...(modulo("analytics") && (isOwner() || currentUser?.role === "director" || currentUser?.role === "gerente")
      ? [{ key: "analytics", label: "Análisis Diario", Icon: BarChart3 }]
      : []),
    { key: "alerts", label: "Alertas", Icon: Bell, badge: unreadAlerts },
    ...(canManageUsers()
      ? [{ key: "users", label: "Usuarios", Icon: Settings }]
      : []),
    ...(!!WHATSAPP_BOT_URL && modulo("whatsapp_bot") && (isOwner() || ["director", "gerente"].includes(rolActual))
      ? [{ key: "whatsapp_admin", label: "WhatsApp Admin", Icon: MessageCircle }]
      : []),
    ...(!WHATSAPP_BOT_URL && modulo("whatsapp_bot") && (isOwner() || ["director", "gerente"].includes(rolActual))
      ? [{ key: "whatsapp_conexion", label: "WhatsApp", Icon: MessageCircle }]
      : []),
    ...(modulo("agente_ia") && (isOwner() || ["director", "gerente"].includes(rolActual))
      ? [{ key: "agente", label: "Agente IA", Icon: Bot }]
      : []),
    ...(isOwner() || currentUser?.role === "director"
      ? [{ key: "configuracion", label: "Configuración", Icon: SlidersHorizontal }]
      : []),
    ...(isOwner() || currentUser?.role === "director"
      ? [{ key: "facturacion", label: "Mi cuenta", Icon: CreditCard }]
      : []),
  ];
  })().map(({ key, label, Icon, badge }) => (
            <button
              key={key}
              onClick={() => { irASeccion(key as Seccion); setMenuAbierto(false); }}
              className={`w-full flex items-center justify-between space-x-3 px-3 py-2 rounded-lg transition-colors ${
                activeSection === key && !fichaId
                  ? "bg-primario text-white"
                  : "text-gray-700 hover:bg-gray-100"
              }`}
            >
              <div className="flex items-center space-x-3">
                <Icon size={20} />
                <span>{label}</span>
              </div>
              {badge !== undefined && badge > 0 && (
                <span className="bg-red-500 text-white text-xs rounded-full px-2 py-0.5 min-w-[20px] text-center">
                  {badge}
                </span>
              )}
            </button>
          ))}
        </nav>
      
        {["owner", "director", "gerente"].includes(rolActual) && (
          <div className="mt-4 mb-4">
            <UserPresencePanel onlineUsers={onlineUsers} allUsers={users} currentUserRole={currentUser?.role} />
          </div>
        )}

{/* Botón de Cerrar Sesión */}
        <div className="mt-auto pt-4 border-t border-borde">
          <button
            onClick={async () => {
              try {
                // Llamar al endpoint de logout
                await api.post('/auth/logout');
              } catch {
                // Sin conexión: la sesión se cierra igual en este dispositivo
              } finally {
                // Limpiar todo el storage local
                localStorage.removeItem('token');
                localStorage.removeItem('user');
                localStorage.clear();
                sessionStorage.clear();
                
                // Limpiar el header de autorización
                delete api.defaults.headers.common['Authorization'];
                
                // Cambiar estado a no autenticado
                setIsAuthenticated(false);
                setCurrentUser(null);
                setUsers([]);
                setLeads([]);
                
                // Opcional: recargar la página para limpiar todo
                window.location.reload();
              }
            }}
            className="w-full flex items-center space-x-3 px-3 py-2 rounded-lg text-red-600 hover:bg-red-50 transition-colors"
          >
            <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"></path>
              <polyline points="16 17 21 12 16 7"></polyline>
              <line x1="21" y1="12" x2="9" y2="12"></line>
            </svg>
            <span>Cerrar Sesión</span>
          </button>
          <PoweredBy className="px-3 mt-4" />
        </div>
      </div>
     

      {/* Main */}
      <div className="relative flex-1 min-w-0 p-3 sm:p-6" aria-busy={cargandoDatos}>
        {cargandoDatos && (
          <div role="status" className="absolute inset-0 z-20 flex items-start justify-center bg-gray-100 pt-24">
            <div className="flex items-center gap-3 text-gray-600">
              <span className="h-5 w-5 animate-spin rounded-full border-2 border-gray-300 border-t-gray-600" />
              Cargando tus datos…
            </div>
          </div>
        )}
        {errorCarga && (
          <div role="alert" className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">
            <span>{errorCarga}</span>
            <button onClick={() => { setErrorCarga(""); if (currentUser) cargarDatos(currentUser); }} className="rounded-md bg-red-600 px-3 py-1.5 font-medium text-white hover:bg-red-700">Reintentar</button>
          </div>
        )}
        <BannerCobranza onPagar={isOwner() || currentUser?.role === "director" ? () => irASeccion("facturacion") : undefined} />
        {fichaId ? (
          <FichaLead
            key={fichaId}
            leadId={fichaId}
            vendedoresReasignables={getAvailableVendorsForReassign()}
            puedeReasignar={(v) => canManageUsers() || (rolActual === "supervisor" && !!v && getVisibleUsers().some((u) => u.id === v))}
            chatHabilitado={modulo("chat_whatsapp")}
            onVolver={() => irA("/")}
          />
        ) : (<>
        {/* Dashboard */}
        {activeSection === "dashboard" && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
  <h2 className="text-2xl sm:text-3xl font-bold text-gray-800">Dashboard</h2>
  <div className="flex flex-wrap items-center gap-2">
    {["owner", "director", "dueño"].includes(rolActual) && (
      <select
        value={selectedTeam}
        onChange={(e) => setSelectedTeam(e.target.value)}
        className="px-3 py-2 border border-gray-300 rounded-lg bg-white"
      >
        <option value="todos">Todos los equipos</option>
        {users
          .filter((u) => u.role === "gerente")
          .map((gerente) => (
            <option key={gerente.id} value={gerente.id.toString()}>
              Equipo {gerente.name}
            </option>
          ))}
      </select>
    )}
    
    {/* AGREGAR ESTOS SELECTORES DE FECHA */}
    <select
      value={dateFilterType}
      onChange={(e) => setDateFilterType(e.target.value as "created" | "status_change")}
      className="px-3 py-2 border border-gray-300 rounded-lg bg-white text-sm"
    >
      <option value="status_change">Por cambio de estado</option>
      <option value="created">Por fecha de creación</option>
    </select>
    
    <select
      value={selectedMonth}
      onChange={(e) => setSelectedMonth(e.target.value)}
      className="px-3 py-2 border border-gray-300 rounded-lg bg-white"
    >
      <option value="">Todos los meses</option>
      <option value="01">Enero</option>
      <option value="02">Febrero</option>
      <option value="03">Marzo</option>
      <option value="04">Abril</option>
      <option value="05">Mayo</option>
      <option value="06">Junio</option>
      <option value="07">Julio</option>
      <option value="08">Agosto</option>
      <option value="09">Septiembre</option>
      <option value="10">Octubre</option>
      <option value="11">Noviembre</option>
      <option value="12">Diciembre</option>
    </select>
    
    <select
      value={selectedYear}
      onChange={(e) => setSelectedYear(e.target.value)}
      className="px-3 py-2 border border-gray-300 rounded-lg bg-white"
    >
      {aniosDisponibles.map((a) => <option key={a} value={a}>{a}</option>)}
    </select>
    
    {canCreateLeads() && (
      <button
        onClick={() => setShowNewLeadModal(true)}
        className="flex items-center space-x-2 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700"
      >
        <Plus size={20} />
        <span>Nuevo Lead</span>
      </button>
    )}
  </div>
</div>

            {/* Estadísticas principales */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {(() => {
                const teamFilter = ["owner", "director", "dueño"].includes(rolActual)
                  ? selectedTeam
                  : undefined;
                const stats = getDashboardStats(teamFilter);
                return (
                  <>
                    <div className="bg-white rounded-xl shadow-lg p-6">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <p className="text-sm font-medium text-gray-600">Total Leads</p>
                          <p className="text-3xl font-bold text-gray-900">
                            {stats.totalLeads}
                          </p>
                        </div>
                        <div className="bg-blue-500 p-3 rounded-full">
                          <Users className="h-6 w-6 text-white" />
                        </div>
                      </div>
                    </div>
                    <div className="bg-white rounded-xl shadow-lg p-6">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <p className="text-sm font-medium text-gray-600">Ventas</p>
                          <p className="text-3xl font-bold text-green-600">
                            {stats.vendidos}
                          </p>
                        </div>
                        <div className="bg-green-500 p-3 rounded-full">
                          <Trophy className="h-6 w-6 text-white" />
                        </div>
                      </div>
                    </div>
                    <div className="bg-white rounded-xl shadow-lg p-6">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <p className="text-sm font-medium text-gray-600">
                            Conversión
                          </p>
                          <p className="text-3xl font-bold text-purple-600">
                            {stats.conversion}%
                          </p>
                        </div>
                        <div className="bg-purple-500 p-3 rounded-full">
                          <BarChart3 className="h-6 w-6 text-white" />
                        </div>
                      </div>
                    </div>
                  </>
                );
              })()}
            </div>
{/* Panel de Metas - Solo para vendedores */}
{currentUser?.role === "vendedor" && (() => {
  const metaActual = getMetaActual(currentUser.id);
  const progreso = getProgresoMes(currentUser.id);
  
  if (!metaActual) {
    return (
      <div className="bg-gradient-to-r from-purple-100 to-pink-100 border-2 border-dashed border-purple-300 rounded-xl p-6">
        <div className="text-center">
          <Trophy size={48} className="mx-auto text-purple-400 mb-3" />
          <p className="text-gray-600">No tienes metas asignadas para este mes</p>
          <p className="text-sm text-gray-500 mt-2">
            Consulta con tu supervisor para establecer tus objetivos
          </p>
        </div>
      </div>
    );
  }
  
  const porcentajeVentas = metaActual.meta_ventas > 0 
    ? Math.min((progreso.ventas / metaActual.meta_ventas) * 100, 100)
    : 0;
  
  const porcentajeLeads = metaActual.meta_leads > 0
    ? Math.min((progreso.leads / metaActual.meta_leads) * 100, 100)
    : 0;
  
  const superaMeta = progreso.ventas >= metaActual.meta_ventas;
  
  return (
    <div className={`rounded-xl p-6 ${
      superaMeta 
        ? 'bg-gradient-to-r from-green-500 to-emerald-500' 
        : 'bg-gradient-to-r from-purple-500 to-pink-500'
    } text-white shadow-lg`}>
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-xl font-bold flex items-center">
          <Trophy className="mr-2" size={24} />
          {superaMeta ? '🎉 ¡Meta Cumplida!' : '🎯 Mi Meta del Mes'}
        </h3>
        <span className="text-sm opacity-90">
          {new Date().toLocaleDateString('es-AR', { month: 'long', year: 'numeric' })}
        </span>
      </div>
      
      <div className="grid grid-cols-2 gap-6">
        {/* Meta de Ventas */}
        <div>
          <p className="text-sm opacity-90 mb-1">Meta de Ventas</p>
          <p className="text-4xl font-bold mb-2">
            {progreso.ventas} / {metaActual.meta_ventas}
          </p>
          <div className="w-full bg-white bg-opacity-30 rounded-full h-3">
            <div 
              className="bg-white h-3 rounded-full transition-all duration-500 flex items-center justify-end pr-1"
              style={{ width: `${porcentajeVentas}%` }}
            >
              {porcentajeVentas >= 20 && (
                <span className="text-xs font-bold" style={{ color: superaMeta ? '#10b981' : '#a855f7' }}>
                  {porcentajeVentas.toFixed(0)}%
                </span>
              )}
            </div>
          </div>
          {porcentajeVentas < 20 && (
            <p className="text-xs mt-1 opacity-75">{porcentajeVentas.toFixed(0)}%</p>
          )}
          
          {superaMeta ? (
            <p className="text-sm mt-2 font-medium">
              ✨ ¡Superaste tu meta en {progreso.ventas - metaActual.meta_ventas} ventas!
            </p>
          ) : (
            <p className="text-sm mt-2 opacity-90">
              Te faltan {metaActual.meta_ventas - progreso.ventas} ventas
            </p>
          )}
        </div>
        
        {/* Meta de Leads */}
        <div>
          <p className="text-sm opacity-90 mb-1">Meta de Leads Gestionados</p>
          <p className="text-4xl font-bold mb-2">
            {progreso.leads} / {metaActual.meta_leads}
          </p>
          <div className="w-full bg-white bg-opacity-30 rounded-full h-3">
            <div 
              className="bg-white h-3 rounded-full transition-all duration-500 flex items-center justify-end pr-1"
              style={{ width: `${porcentajeLeads}%` }}
            >
              {porcentajeLeads >= 20 && (
                <span className="text-xs font-bold" style={{ color: superaMeta ? '#10b981' : '#a855f7' }}>
                  {porcentajeLeads.toFixed(0)}%
                </span>
              )}
            </div>
          </div>
          {porcentajeLeads < 20 && (
            <p className="text-xs mt-1 opacity-75">{porcentajeLeads.toFixed(0)}%</p>
          )}
          
          {progreso.leads >= metaActual.meta_leads ? (
            <p className="text-sm mt-2 font-medium">
              ✅ ¡Meta de leads alcanzada!
            </p>
          ) : (
            <p className="text-sm mt-2 opacity-90">
              Te faltan {metaActual.meta_leads - progreso.leads} leads
            </p>
          )}
        </div>
      </div>
      
      {/* Motivación adicional */}
      {!superaMeta && porcentajeVentas >= 80 && (
        <div className="mt-4 bg-white bg-opacity-20 rounded-lg p-3">
          <p className="text-sm font-medium">
            💪 ¡Estás muy cerca! Solo te falta {metaActual.meta_ventas - progreso.ventas} venta{metaActual.meta_ventas - progreso.ventas > 1 ? 's' : ''} para alcanzar tu objetivo
          </p>
        </div>
      )}
    </div>
  );
})()}
            {/* Estados de Leads con posibilidad de editar estados */}
<div className="bg-white rounded-xl shadow-lg p-6">
  <div className="flex items-center justify-between mb-4">
    <h3 className="text-xl font-semibold text-gray-800">Estados de Leads</h3>
    <div className="flex items-center space-x-2">
      {ROLES_EXPORTAN.includes(rolActual) && (
        <>
          <span className="text-sm text-gray-600">{exportando ? "Preparando Excel…" : "Descargar Excel:"}</span>
          <button
            onClick={() => exportarDashboard()}
            disabled={exportando}
            className="px-3 py-1 bg-green-600 text-white text-xs rounded hover:bg-green-700 flex items-center space-x-1"
            title="Descargar Excel completo"
          >
            <Download size={12} />
            <span>Todos</span>
          </button>
        </>
      )}
      {selectedEstado && (
        <button
          onClick={() => setSelectedEstado(null)}
          className="text-sm text-blue-600 hover:text-blue-800 flex items-center space-x-1"
        >
          <X size={16} />
          <span>Cerrar filtro</span>
        </button>
      )}
    </div>
  </div>
  <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
    {Object.entries(estados).map(([key, estado]) => {
      const teamFilter = ["owner", "director"].includes(rolActual)
        ? selectedTeam
        : undefined;
      
      // Obtener leads filtrados por equipo
      let filteredLeads = teamFilter && teamFilter !== "todos"
        ? getFilteredLeadsByTeam(teamFilter)
        : leadsDelTablero();
      
      // APLICAR FILTRO DE FECHA - ESTA ES LA PARTE CLAVE
      if (selectedMonth && selectedYear) {
        filteredLeads = filteredLeads.filter((lead) => {
          const dateToCheck = dateFilterType === "status_change" 
            ? (lead.last_status_change || lead.fecha || lead.created_at)
            : (lead.fecha || lead.created_at);
          
          if (!dateToCheck) return false;
          
          const leadDate = new Date(dateToCheck);
          const leadMonth = (leadDate.getMonth() + 1).toString().padStart(2, '0');
          const leadYear = leadDate.getFullYear().toString();
          
          return leadMonth === selectedMonth && leadYear === selectedYear;
        });
      }
      
      // Contar leads en este estado específico
      const count = filteredLeads.filter((l) => l.estado === key).length;
      const percentage = filteredLeads.length > 0 
        ? ((count / filteredLeads.length) * 100).toFixed(1)
        : "0";
      
      return (
        <div key={key} className="relative group">
          <button
            onClick={() => setSelectedEstado(selectedEstado === key ? null : key)}
            className={`w-full text-center transition-all duration-200 transform hover:scale-105 ${
              selectedEstado === key ? "ring-4 ring-blue-300 ring-opacity-50" : ""
            }`}
            title={`Ver todos los leads en estado: ${estado.label}`}
          >
            <div className={`${estado.color} text-white rounded-lg p-4 mb-2 relative cursor-pointer hover:opacity-90 transition-opacity`}>
              <div className="text-2xl font-bold">{count}</div>
              <div className="text-xs opacity-75">{percentage}%</div>
            </div>
          </button>
          {/* Fuera del botón de la tarjeta (un botón no puede ir dentro de otro) */}
          {ROLES_EXPORTAN.includes(rolActual) && count > 0 && (
            <button
              onClick={() => exportarDashboard(key)}
              disabled={exportando}
              className="absolute top-2 right-2 text-white opacity-100 sm:opacity-0 sm:group-hover:opacity-100 focus:opacity-100 transition-opacity bg-white/20 hover:bg-white/40 rounded p-1"
              title={`Descargar Excel: ${estado.label}`}
              aria-label={`Descargar Excel: ${estado.label}`}
            >
              <Download size={12} />
            </button>
          )}
          <div className="text-sm text-gray-600 text-center font-medium">
            {estado.label}
          </div>
        </div>
      );
    })}
  </div>

  {/* Lista filtrada con edición de estados y botón de eliminar */}
  {selectedEstado && (
    <div className="mt-6 border-t pt-6">
      <h4 className="text-lg font-semibold text-gray-800 mb-4">
        Leads en estado:{" "}
        <span
          className={`px-3 py-1 rounded-full text-white text-sm ${
            estados[selectedEstado]?.color || "bg-gray-500"
          }`}
        >
          {estados[selectedEstado]?.label || "Desconocido"}
        </span>
        {selectedMonth && selectedYear && (
          <span className="ml-2 text-sm text-gray-600">
            - {selectedMonth}/{selectedYear}
          </span>
        )}
      </h4>

      {(() => {
        const teamFilter = ["owner", "director"].includes(rolActual)
          ? selectedTeam
          : undefined;
        
        let filteredLeads = teamFilter && teamFilter !== "todos"
          ? getFilteredLeadsByTeam(teamFilter)
          : leadsDelTablero();
        
        // Aplicar filtro de fecha
        if (selectedMonth && selectedYear) {
          filteredLeads = filteredLeads.filter((lead) => {
            const dateToCheck = dateFilterType === "status_change" 
              ? (lead.last_status_change || lead.fecha || lead.created_at)
              : (lead.fecha || lead.created_at);
            
            if (!dateToCheck) return false;
            
            const leadDate = new Date(dateToCheck);
            const leadMonth = (leadDate.getMonth() + 1).toString().padStart(2, '0');
            const leadYear = leadDate.getFullYear().toString();
            
            return leadMonth === selectedMonth && leadYear === selectedYear;
          });
        }
        
        const leadsFiltrados = filteredLeads.filter(
          (l) => l.estado === selectedEstado
        );

        if (leadsFiltrados.length === 0) {
          return (
            <p className="text-gray-500 text-center py-8">
              No hay leads en estado "{estados[selectedEstado]?.label || "Desconocido"}"
              {selectedMonth && selectedYear && ` para ${selectedMonth}/${selectedYear}`}
            </p>
          );
        }

        return (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">
                    Cliente
                  </th>
                  <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">
                    Contacto
                  </th>
                  <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">
                    {voc('item')}
                  </th>
                  <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">
                    Estado
                  </th>
                  <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">
                    Fuente
                  </th>
                  <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">
                    Vendedor
                  </th>
                  <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">
                    Fecha
                  </th>
                  <th className="px-4 py-2 text-center text-xs font-medium text-gray-500 uppercase">
                    Acciones
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                {leadsFiltrados.map((lead) => {
                  const vendedor = lead.vendedor
                    ? userById.get(lead.vendedor)
                    : null;
                  const canReassign =
                    canManageUsers() ||
                    (currentUser?.role === "supervisor" &&
                      lead.vendedor &&
                      getVisibleUsers().some((u) => u.id === lead.vendedor));
                  
                  return (
                    <tr key={lead.id} onClick={(e) => clicEnFila(e, () => abrirFicha(lead.id))} className={`hover:bg-gray-50 ${FILA_CLICABLE}`}>
                      <td className="px-4 py-2">
                        <button type="button" onClick={() => abrirFicha(lead.id)} className={NOMBRE_LINK}>
                          {lead.nombre}
                        </button>
                        <ParaAtender lead={lead} onAtendido={marcarAtendido} />
                      </td>
                      <td className="px-4 py-2">
                        <div className="flex items-center space-x-1">
                          <Phone size={12} className="text-gray-400" />
                          <span className="text-gray-700">{showPhone(lead.telefono)}</span>
                        </div>
                      </td>
                      <td className="px-4 py-2">
                        <div>
                          <div className="font-medium text-gray-900">
                            {lead.modelo}
                          </div>
                          <div className="text-xs text-gray-500">
                            {lead.formaPago}
                          </div>
                          {lead.infoUsado && (
                            <div className="text-xs text-orange-600">
                              Usado: {lead.infoUsado}
                            </div>
                          )}
<ResumenLead lead={lead} />
                        </div>
                      </td>
                      <td className="px-4 py-2">
                        <select
                          value={lead.estado}
                          onChange={(e) =>
                            handleUpdateLeadStatus(lead.id, e.target.value)
                          }
                          className={`text-xs font-medium rounded-full px-2 py-1 border-0 text-white ${estados[lead.estado]?.color || "bg-gray-500"}`}
                        >
                          {opcionesEstado(lead.estado).map(([key, estado]) => (
                            <option key={key} value={key} className="text-black">
                              {estado.label}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-4 py-2">
                        <div className="flex items-center space-x-1">
                          <span className="text-sm">
                            {fuentes[lead.fuente as string]?.icon || "❓"}
                          </span>
                          <span className="text-xs text-gray-600">
                            {fuentes[lead.fuente as string]?.label ||
                              String(lead.fuente)}
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-2 text-gray-700">
                        <div>
                          {vendedor?.name || "Sin asignar"}
                          {vendedor && !vendedor.active && (
                            <div className="text-xs text-red-600">
                              (Desactivado)
                            </div>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-2 text-gray-500 text-xs">
                        {lead.fecha ? String(lead.fecha).slice(0, 10) : "—"}
                      </td>
                      <td className="px-4 py-2 text-center">
                        <div className="flex items-center justify-center space-x-1">
                          {/* Plantilla WhatsApp */}
<button
  onClick={(e) => {
    e.stopPropagation();
    setLeadParaWhatsApp(lead);
    setShowPlantillasModal(true);
  }}
  className="px-2 py-1 text-xs rounded bg-green-100 text-green-700 hover:bg-green-200 flex items-center space-x-1"
  data-tip="Enviar WhatsApp con plantilla" aria-label="Enviar WhatsApp con plantilla"
>
  <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor">
    <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893A11.821 11.821 0 0020.89 3.587"/>
  </svg>
  <span>💬</span>
</button>

{/* Mini Chat WhatsApp en vivo */}
{modulo("chat_whatsapp") && (
<button
  onClick={(e) => {
    e.stopPropagation();
    setLeadParaMiniChat(lead);
  }}
  className="px-2 py-1 text-xs rounded bg-green-600 text-white hover:bg-green-700 flex items-center space-x-1"
  data-tip="Chat de WhatsApp en vivo" aria-label="Chat de WhatsApp en vivo"
>
  <MessageCircle size={12} />
  <span>Chat</span>
</button>
)}

{/* NUEVO: Botón de Notas Internas */}
<button
  onClick={(e) => {
    e.stopPropagation();
    abrirNotas(lead);
  }}
  className="px-2 py-1 text-xs rounded bg-yellow-100 text-yellow-700 hover:bg-yellow-200 flex items-center space-x-1"
  data-tip="Notas internas del equipo" aria-label="Notas internas del equipo"
>
  <span>📝</span>
  <span className="hidden sm:inline">
    {cantNotas(lead) > 0 ? `(${cantNotas(lead)})` : ''}
  </span>
</button>
 {modulo("presupuestos") && (
<button
      onClick={(e) => {
        e.stopPropagation();
        setLeadParaCotizacion(lead);
        setShowCotizadorModal(true);
      }}
      className="px-2 py-1 text-xs rounded bg-blue-100 text-blue-700 hover:bg-blue-200 flex items-center space-x-1"
      data-tip="Cotizar" aria-label="Cotizar"
    >
      <span>💰</span>
      <span>Cotiz</span>
    </button>
)}
    
    
                          {modulo("presupuestos") && (
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              abrirPresupuestoPersonalizado(lead);
                            }}
                            className="px-2 py-1 text-xs rounded bg-purple-100 text-purple-700 hover:bg-purple-200 flex items-center space-x-1"
                            data-tip="Generar presupuesto personalizado" aria-label="Generar presupuesto personalizado"
                          >
                            <FileText size={12} />
                            <span>Presup</span>
                          </button>
                          )}
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              abrirRecordatorios(lead);
                            }}
                            className="px-2 py-1 text-xs rounded bg-yellow-100 text-yellow-700 hover:bg-yellow-200 flex items-center space-x-1"
                            data-tip="Recordatorios de seguimiento" aria-label="Recordatorios de seguimiento"
                          >
                            <Calendar size={12} />
                            <span className="hidden sm:inline">
                              {lead.recordatorios && lead.recordatorios.length > 0 
                                ? `(${lead.recordatorios.filter(r => !r.completado).length})` 
                                : ''}
                            </span>
                          </button>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              setEditingLeadObservaciones(lead);
                              setShowObservacionesModal(true);
                            }}
                            className="px-2 py-1 text-xs rounded bg-blue-100 text-blue-700 hover:bg-blue-200"
                            data-tip="Ver o editar observaciones" aria-label="Ver o editar observaciones"
                          >
                            {lead.notas && lead.notas.length > 0 ? "Ver" : "Obs"}
                          </button>
                          {canReassign && (
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                openReassignModal(lead);
                              }}
                              className="px-2 py-1 text-xs rounded bg-purple-100 text-purple-700 hover:bg-purple-200"
                              data-tip="Reasignar lead" aria-label="Reasignar lead"
                            >
                              Reasignar
                            </button>
                          )}
                          {canDeleteLeads() && (
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                openDeleteLeadConfirm(lead);
                              }}
                              className="px-2 py-1 text-xs rounded bg-red-100 text-red-700 hover:bg-red-200"
                              data-tip="Eliminar lead permanentemente" aria-label="Eliminar lead permanentemente"
                            >
                              <Trash2 size={12} />
                            </button>
                          )}
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              abrirFicha(lead.id);
                            }}
                            className="px-2 py-1 text-xs rounded bg-gray-100 text-gray-700 hover:bg-gray-200"
                            data-tip="Abrir la ficha del lead" aria-label="Abrir la ficha del lead"
                          >
                            Ver ficha
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        );
      })()}
    </div>
  )}
</div>

            {/* Publicidad: leads y ventas por campaña y por anuncio */}
            {(() => {
              const y = selectedYear || String(new Date().getFullYear());
              const desde = selectedMonth ? `${y}-${selectedMonth}-01` : `${y}-01-01`;
              const hasta = selectedMonth ? diaLocal(new Date(Number(y), Number(selectedMonth), 0)) : `${y}-12-31`;
              return <ReportePublicidad desde={desde} hasta={hasta} venta={voc("ventas")} />;
            })()}

            {/* Métricas por fuente */}
            <div className="bg-white rounded-xl shadow-lg p-6">
              <h3 className="text-xl font-semibold text-gray-800 mb-4">
                Performance por Fuente
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {(() => {
                  const teamFilter = ["owner", "director"].includes(rolActual)
                    ? selectedTeam
                    : undefined;
                  return getSourceMetrics(teamFilter).map((item) => (
                    <div key={item.source} className="border border-gray-200 rounded-lg p-4">
                      <div className="flex items-center space-x-2 mb-2">
                        <span className="text-lg">{item.icon}</span>
                        <span className="font-medium text-gray-900">{item.label}</span>
                      </div>
                      <div className="space-y-1 text-sm">
                        <div className="flex justify-between">
                          <span>Total:</span>
                          <span className="font-semibold">{item.total}</span>
                        </div>
                        <div className="flex justify-between">
                          <span>Ventas:</span>
                          <span className="font-semibold text-green-600">{item.vendidos}</span>
                        </div>
                        <div className="flex justify-between">
                          <span>Conversión:</span>
                          <span className="font-semibold text-purple-600">
                            {item.conversion}%
                          </span>
                        </div>
                      </div>
                    </div>
                  ));
                })()}
              </div>
            </div>
          </div>
        )}

        {/* Sección Leads */}
{activeSection === "leads" && (
  <div className="space-y-6">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 className="text-2xl sm:text-3xl font-bold text-gray-800">Gestión de Leads</h2>
      <div className="flex flex-wrap items-center gap-2">
        {selectedLeads.size > 0 && (canManageUsers() || currentUser?.role === "supervisor") && (
          <button
            onClick={() => {
              setBulkReassignVendorId(null);
              setShowBulkReassignModal(true);
            }}
            className="flex items-center space-x-2 px-4 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700"
          >
            <UserCheck size={20} />
            <span>Reasignar {selectedLeads.size} seleccionados</span>
          </button>
        )}
        {ROLES_EXPORTAN.includes(rolActual) && (
          <button
            onClick={exportarListado}
            disabled={exportando}
            className="flex items-center space-x-2 px-4 py-2 border border-green-600 text-green-700 rounded-lg hover:bg-green-50 disabled:opacity-50"
            title="Descargar en Excel los leads de esta lista (con los filtros puestos)"
          >
            <Download size={20} />
            <span>{exportando ? "Preparando…" : "Exportar Excel"}</span>
          </button>
        )}
        {canCreateLeads() && (
          <button
            onClick={() => setShowNewLeadModal(true)}
            className="flex items-center space-x-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
          >
            <Plus size={20} />
            <span>Nuevo Lead</span>
          </button>
        )}
        
        {/* BOTONES DE REASIGNACIÓN MASIVA */}
        {(currentUser?.role === "owner" || currentUser?.role === "director" || currentUser?.role === "gerente") && (
          <button
            onClick={() => setModoSeleccionMasiva(!modoSeleccionMasiva)}
            className={`flex items-center space-x-2 px-4 py-2 rounded-lg font-medium transition-all ${
              modoSeleccionMasiva
                ? 'bg-orange-600 text-white hover:bg-orange-700'
                : 'bg-purple-600 text-white hover:bg-purple-700'
            }`}
          >
            {modoSeleccionMasiva ? <X size={20} /> : <RefreshCw size={20} />}
            <span>{modoSeleccionMasiva ? 'Cancelar Selección' : 'Reasignar Masivo'}</span>
          </button>
        )}

        {modoSeleccionMasiva && selectedLeads.size > 0 && (
          <button
            onClick={() => setShowReasignacionMasivaModal(true)}
            className="flex items-center space-x-2 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 font-medium"
          >
            <UserPlus size={20} />
            <span>Reasignar {selectedLeads.size} Leads</span>
          </button>
        )}

        {modoSeleccionMasiva && (
          <div className="flex space-x-2">
            <button
              onClick={() => {
                const todosLosIds = getFilteredLeadsByDate().map(l => l.id);
                setSelectedLeads(new Set(todosLosIds));
              }}
              className="px-3 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600 text-sm"
            >
              Seleccionar Todos
            </button>
            <button
              onClick={() => setSelectedLeads(new Set())}
              className="px-3 py-2 bg-gray-500 text-white rounded-lg hover:bg-gray-600 text-sm"
            >
              Deseleccionar Todos
            </button>
          </div>
        )}
      </div>
    </div>

    {/* Barra de búsqueda y filtros */}
    <div className="bg-white rounded-xl shadow-lg p-6">
      <div className="flex flex-col lg:flex-row gap-4">
        {/* Búsqueda de texto */}
        <div className="flex-1">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400" size={20} />
            <input
              type="text"
              placeholder="Buscar por cliente, teléfono, modelo, vendedor, observaciones..."
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
            />
          </div>
        </div>

        {/* Botón para mostrar/ocultar filtros */}
        <div className="flex items-center space-x-3">
          <button
            onClick={() => setShowFilters(!showFilters)}
            className={`flex items-center space-x-2 px-4 py-2 rounded-lg border transition-colors ${
              showFilters || getActiveFiltersCount() > 0
                ? "bg-blue-100 border-blue-300 text-blue-700"
                : "bg-gray-50 border-gray-300 text-gray-700 hover:bg-gray-100"
            }`}
          >
            <Filter size={20} />
            <span>Filtros</span>
            {getActiveFiltersCount() > 0 && (
              <span className="bg-blue-500 text-white text-xs rounded-full px-2 py-1 min-w-[20px] text-center">
                {getActiveFiltersCount()}
              </span>
            )}
          </button>

          {getActiveFiltersCount() > 0 && (
            <button
              onClick={clearFilters}
              className="flex items-center space-x-2 px-4 py-2 bg-red-100 text-red-700 rounded-lg hover:bg-red-200"
            >
              <X size={16} />
              <span>Limpiar</span>
            </button>
          )}
        </div>
      </div>

      {/* Panel de filtros expandible */}
      {showFilters && (
        <div className="mt-4 pt-4 border-t border-gray-200">
          <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-8 gap-3">
            {/* Filtro por gerente - solo owner/director */}
            {currentUser && ['owner', 'director', 'dueño'].includes(currentUser.role) && (
            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">Gerente</label>
              <select
                value={selectedGerenteFilter}
                onChange={(e) => {
                  setSelectedGerenteFilter(e.target.value);
                  setSelectedSupervisorFilter("");
                  setSelectedVendedorFilter(null);
                }}
                className="w-full px-2 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 text-sm"
              >
                <option value="">Todos</option>
                {users.filter((u) => u.role === "gerente" && u.active).map((g) => (
                  <option key={g.id} value={g.id}>{g.name}</option>
                ))}
              </select>
            </div>
            )}

            {/* Filtro por supervisor - owner/director/gerente */}
            {currentUser && ['owner', 'director', 'dueño', 'gerente'].includes(currentUser.role) && (
            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">Supervisor</label>
              <select
                value={selectedSupervisorFilter}
                onChange={(e) => {
                  setSelectedSupervisorFilter(e.target.value);
                  setSelectedVendedorFilter(null);
                }}
                className="w-full px-2 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 text-sm"
              >
                <option value="">Todos</option>
                {users.filter((u) => {
                  if (u.role !== "supervisor" || !u.active) return false;
                  if (selectedGerenteFilter) return u.reportsTo === parseInt(selectedGerenteFilter);
                  if (currentUser.role === "gerente") return u.reportsTo === currentUser.id;
                  return true;
                }).map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
            </div>
            )}

            {/* Filtro por vendedor - owner/director/gerente/supervisor */}
            {currentUser && ['owner', 'director', 'dueño', 'gerente', 'supervisor'].includes(currentUser.role) && (
            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">Vendedor</label>
              <select
                value={selectedVendedorFilter ?? ""}
                onChange={(e) => setSelectedVendedorFilter(e.target.value !== "" ? parseInt(e.target.value, 10) : null)}
                className="w-full px-2 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 text-sm"
              >
                <option value="">Todos</option>
                <option value="0">Sin asignar</option>
                {getVisibleUsers()
                  .filter((u) => {
                    if (u.role !== "vendedor") return false;
                    // Vendedores del equipo elegido (o del propio), a cualquier nivel: también los que reportan directo al gerente
                    const raiz = selectedSupervisorFilter
                      ? parseInt(selectedSupervisorFilter)
                      : selectedGerenteFilter
                        ? parseInt(selectedGerenteFilter)
                        : ["gerente", "supervisor"].includes(currentUser.role) ? currentUser.id : null;
                    return raiz === null || getDescendantUserIds(raiz, childrenIndex).includes(u.id);
                  })
                  .map((vendedor) => {
                    const leadsCount = leadsPorVendedor.get(vendedor.id) || 0;
                    return (
                      <option key={vendedor.id} value={vendedor.id}>
                        {vendedor.name} ({leadsCount})
                      </option>
                    );
                  })}
              </select>
            </div>
            )}

            {/* Filtro por estado */}
            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">Estado</label>
              <select
                value={selectedEstadoFilter}
                onChange={(e) => setSelectedEstadoFilter(e.target.value)}
                className="w-full px-2 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 text-sm"
              >
                <option value="">Todos</option>
                <option value={PARA_ATENDER}>Para atender (derivados por el bot)</option>
                {Object.entries(estados).map(([key, estado]) => (
                  <option key={key} value={key}>{estado.label}</option>
                ))}
              </select>
            </div>

            {/* Filtro por fuente */}
            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">Fuente</label>
              <select
                value={selectedFuenteFilter}
                onChange={(e) => setSelectedFuenteFilter(e.target.value)}
                className="w-full px-2 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 text-sm"
              >
                <option value="">Todas</option>
                {Object.entries(fuentes).map(([key, fuente]) => (
                  <option key={key} value={key}>{fuente.icon} {fuente.label}</option>
                ))}
              </select>
            </div>

            {/* Filtro por canal de marketing (Google Ads, Meta Ads, Instagram...) */}
            <div>
              <label htmlFor="filtro-canal" className="block text-xs font-medium text-gray-700 mb-1">Canal</label>
              <select
                id="filtro-canal"
                value={selectedCanalFilter}
                onChange={(e) => setSelectedCanalFilter(e.target.value)}
                className="w-full px-2 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 text-sm"
              >
                <option value="">Todos</option>
                {opcionesCanal(leads.map((l) => l.canal)).map(([key, label]) => (
                  <option key={key} value={key}>{label}</option>
                ))}
                <option value={SIN_CANAL}>Sin dato</option>
              </select>
            </div>

            {/* Filtro por fecha */}
            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">Fecha</label>
              <select
                value={dateFilterType}
                onChange={(e) => setDateFilterType(e.target.value as "created" | "status_change")}
                className="w-full px-2 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 text-sm mb-1"
              >
                <option value="status_change">Últ. cambio</option>
                <option value="created">Creación</option>
              </select>
              <div className="flex space-x-1">
                <select value={selectedMonth} onChange={(e) => setSelectedMonth(e.target.value)}
                  className="flex-1 px-1 py-1 border border-gray-300 rounded text-xs">
                  <option value="">Mes</option>
                  <option value="01">Ene</option><option value="02">Feb</option><option value="03">Mar</option>
                  <option value="04">Abr</option><option value="05">May</option><option value="06">Jun</option>
                  <option value="07">Jul</option><option value="08">Ago</option><option value="09">Sep</option>
                  <option value="10">Oct</option><option value="11">Nov</option><option value="12">Dic</option>
                </select>
                <select value={selectedYear} onChange={(e) => setSelectedYear(e.target.value)}
                  className="w-16 px-1 py-1 border border-gray-300 rounded text-xs">
                  {aniosDisponibles.map((a) => <option key={a} value={a}>{a}</option>)}
                </select>
              </div>
            </div>

            {/* Filtro por día */}
            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">Día</label>
              <select
                value={selectedDayFilter}
                onChange={(e) => setSelectedDayFilter(e.target.value)}
                className="w-full px-2 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 text-sm"
              >
                <option value="">Todos</option>
                {Array.from({length: 31}, (_, i) => (i + 1).toString().padStart(2, '0')).map(d => (
                  <option key={d} value={d}>{parseInt(d)}</option>
                ))}
              </select>
            </div>
          </div>
        </div>
      )}
    </div>

    {/* Información de paginación y contador */}
    {(() => {
      const pagination = getPaginatedLeads();
      return (
        <div className="flex flex-wrap items-center justify-between gap-3 bg-white rounded-lg shadow px-4 py-3">
          <div className="text-sm text-gray-600">
            Mostrando <span className="font-semibold text-gray-900">{pagination.startIndex}</span> a{" "}
            <span className="font-semibold text-gray-900">{pagination.endIndex}</span> de{" "}
            <span className="font-semibold text-gray-900">{pagination.totalLeads}</span> leads
          </div>
          
          {/* Controles de paginación */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => setCurrentPage(1)}
              disabled={currentPage === 1}
              className={`px-3 py-1 rounded text-sm font-medium ${
                currentPage === 1
                  ? 'bg-gray-100 text-gray-400 cursor-not-allowed'
                  : 'bg-gray-200 text-gray-700 hover:bg-gray-300'
              }`}
            >
              ««
            </button>
            <button
              onClick={() => setCurrentPage(prev => Math.max(prev - 1, 1))}
              disabled={currentPage === 1}
              className={`px-3 py-1 rounded text-sm font-medium ${
                currentPage === 1
                  ? 'bg-gray-100 text-gray-400 cursor-not-allowed'
                  : 'bg-gray-200 text-gray-700 hover:bg-gray-300'
              }`}
            >
              «
            </button>
            
            {/* Números de página */}
            <div className="flex items-center space-x-1">
              {(() => {
                const pages = [];
                const totalPages = pagination.totalPages;
                let startPage = Math.max(1, currentPage - 2);
                let endPage = Math.min(totalPages, currentPage + 2);
                
                if (currentPage <= 3) {
                  endPage = Math.min(5, totalPages);
                }
                if (currentPage >= totalPages - 2) {
                  startPage = Math.max(1, totalPages - 4);
                }
                
                for (let i = startPage; i <= endPage; i++) {
                  pages.push(
                    <button
                      key={i}
                      onClick={() => setCurrentPage(i)}
                      className={`px-3 py-1 rounded text-sm font-medium ${
                        currentPage === i
                          ? 'bg-blue-600 text-white'
                          : 'bg-gray-200 text-gray-700 hover:bg-gray-300'
                      }`}
                    >
                      {i}
                    </button>
                  );
                }
                return pages;
              })()}
            </div>
            
            <button
              onClick={() => setCurrentPage(prev => Math.min(prev + 1, pagination.totalPages))}
              disabled={currentPage === pagination.totalPages}
              className={`px-3 py-1 rounded text-sm font-medium ${
                currentPage === pagination.totalPages
                  ? 'bg-gray-100 text-gray-400 cursor-not-allowed'
                  : 'bg-gray-200 text-gray-700 hover:bg-gray-300'
              }`}
            >
              »
            </button>
            <button
              onClick={() => setCurrentPage(pagination.totalPages)}
              disabled={currentPage === pagination.totalPages}
              className={`px-3 py-1 rounded text-sm font-medium ${
                currentPage === pagination.totalPages
                  ? 'bg-gray-100 text-gray-400 cursor-not-allowed'
                  : 'bg-gray-200 text-gray-700 hover:bg-gray-300'
              }`}
            >
              »»
            </button>
            
            {/* Ir a página específica */}
            <div className="flex items-center space-x-2 ml-4">
              <span className="text-sm text-gray-600">Ir a:</span>
              <input
                type="number"
                min={1}
                max={pagination.totalPages}
                value={currentPage}
                onChange={(e) => {
                  const page = parseInt(e.target.value);
                  if (page >= 1 && page <= pagination.totalPages) {
                    setCurrentPage(page);
                  }
                }}
                className="w-16 px-2 py-1 text-sm border border-gray-300 rounded focus:ring-2 focus:ring-blue-500"
              />
              <span className="text-sm text-gray-600">de {pagination.totalPages}</span>
            </div>
          </div>
        </div>
      );
    })()}

    {/* Tabla de leads con paginación */}
    <div className="bg-white rounded-xl shadow-lg overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full">
          <thead className="bg-gray-50">
            <tr>
              {(canManageUsers() || currentUser?.role === "supervisor") && (
                <th className="px-4 py-3 text-left">
                  <input
                    type="checkbox"
                    checked={(() => {
                      const paginatedIds = getPaginatedLeads().leads.map(l => l.id);
                      return paginatedIds.length > 0 && paginatedIds.every(id => selectedLeads.has(id));
                    })()}
                    onChange={() => {
                      const paginatedIds = getPaginatedLeads().leads.map(l => l.id);
                      const allSelected = paginatedIds.every(id => selectedLeads.has(id));
                      
                      if (allSelected) {
                        // Deseleccionar todos los de esta página
                        setSelectedLeads(prev => {
                          const newSet = new Set(prev);
                          paginatedIds.forEach(id => newSet.delete(id));
                          return newSet;
                        });
                      } else {
                        // Seleccionar todos los de esta página
                        setSelectedLeads(prev => {
                          const newSet = new Set(prev);
                          paginatedIds.forEach(id => newSet.add(id));
                          return newSet;
                        });
                      }
                    }}
                    className="rounded border-gray-300 text-blue-600 focus:ring-2 focus:ring-blue-500"
                  />
                </th>
              )}
              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                Cliente
              </th>
              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                Contacto
              </th>
              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                {voc('item')}
              </th>
              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                Estado
              </th>
              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                Fuente
              </th>
              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                Vendedor
              </th>
              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                Fecha
              </th>
              <th className="px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase">
                Acciones
              </th>
            </tr>
          </thead>
          <tbody className="bg-white divide-y divide-gray-200">
            {(() => {
              const pagination = getPaginatedLeads();
              
              if (pagination.leads.length === 0) {
                return (
                  <tr>
                    <td colSpan={9} className="px-4 py-8 text-center text-gray-500">
                      {searchText.trim() || selectedVendedorFilter !== null || selectedEstadoFilter || selectedFuenteFilter || selectedCanalFilter
                        ? "No se encontraron leads que coincidan con los filtros aplicados"
                        : "No hay leads para mostrar"}
                    </td>
                  </tr>
                );
              }
              
              return pagination.leads.map((lead) => {
                const vendedor = lead.vendedor ? userById.get(lead.vendedor) : null;
                const canReassign =
                  canManageUsers() ||
                  (currentUser?.role === "supervisor" &&
                    lead.vendedor &&
                    getVisibleUsers().some((u) => u.id === lead.vendedor));

                return (
                  <tr key={lead.id} onClick={(e) => clicEnFila(e, () => abrirFicha(lead.id))} className={`hover:bg-gray-50 ${FILA_CLICABLE} ${selectedLeads.has(lead.id) ? 'bg-blue-50' : ''}`}>
                    {(canManageUsers() || currentUser?.role === "supervisor") && (
                      // La celda va siempre (si no, la fila se corre una columna); el checkbox solo si lo puede reasignar
                      <td className="px-4 py-4">
                        {canReassign && (
                          <input
                            type="checkbox"
                            aria-label={`Seleccionar ${lead.nombre}`}
                            checked={selectedLeads.has(lead.id)}
                            onChange={() => toggleLeadSelection(lead.id)}
                            className="rounded border-gray-300 text-blue-600 focus:ring-2 focus:ring-blue-500"
                          />
                        )}
                      </td>
                    )}
                    <td className="px-4 py-4">
                      <button type="button" onClick={() => abrirFicha(lead.id)} className={NOMBRE_LINK}>{lead.nombre}</button>
                      <ParaAtender lead={lead} onAtendido={marcarAtendido} />
                      {lead.created_by && (
                        <div className="text-xs text-gray-500">
                          Creado por: {userById.get(lead.created_by)?.name || 'Usuario eliminado'}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-4">
                      <div className="flex items-center space-x-1">
                        <Phone size={12} className="text-gray-400" />
                        <span className="text-gray-700">{showPhone(lead.telefono)}</span>
                      </div>
                    </td>
                    <td className="px-4 py-4">
                      <div>
                        <div className="font-medium text-gray-900">{lead.modelo}</div>
                        <div className="text-xs text-gray-500">{lead.formaPago}</div>
                        {lead.infoUsado && (
                          <div className="text-xs text-orange-600">
                            Usado: {lead.infoUsado}
                          </div>
                        )}
<ResumenLead lead={lead} />
                      </div>
                    </td>
                    <td className="px-4 py-4">
                      <select
                        value={lead.estado}
                        onChange={(e) =>
                          handleUpdateLeadStatus(lead.id, e.target.value)
                        }
                        className={`text-xs font-medium rounded-full px-2 py-1 border-0 text-white ${estados[lead.estado]?.color || "bg-gray-500"}`}
                      >
                        {opcionesEstado(lead.estado).map(([key, estado]) => (
                          <option key={key} value={key} className="text-black">
                            {estado.label}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-4 py-4">
                      <div className="flex items-center space-x-1">
                        <span className="text-sm">
                          {fuentes[lead.fuente as string]?.icon || "❓"}
                        </span>
                        <span className="text-xs text-gray-600">
                          {fuentes[lead.fuente as string]?.label || String(lead.fuente)}
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-4 text-gray-700">
                      <div>
                        {vendedor?.name || "Sin asignar"}
                        {vendedor && !vendedor.active && (
                          <div className="text-xs text-red-600">
                            (Desactivado)
                          </div>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-4 text-gray-500 text-xs">
                      {lead.fecha ? String(lead.fecha).slice(0, 10) : "—"}
                    </td>
                    <td className="px-4 py-4 text-center">
                      <div className="flex items-center justify-center space-x-1">
                        {/* Plantilla WhatsApp */}
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setLeadParaWhatsApp(lead);
                            setShowPlantillasModal(true);
                          }}
                          className="px-2 py-1 text-xs rounded bg-green-100 text-green-700 hover:bg-green-200"
                          data-tip="Enviar WhatsApp con plantilla" aria-label="Enviar WhatsApp con plantilla"
                        >
                          💬
                        </button>

                        {/* Chat WhatsApp en vivo */}
                        {modulo("chat_whatsapp") && (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setLeadParaMiniChat(lead);
                          }}
                          className="px-2 py-1 text-xs rounded bg-green-600 text-white hover:bg-green-700"
                          data-tip="Chat de WhatsApp en vivo" aria-label="Chat de WhatsApp en vivo"
                        >
                          <MessageCircle size={12} />
                        </button>
                        )}

                        {/* Notas Internas */}
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            abrirNotas(lead);
                          }}
                          className="px-2 py-1 text-xs rounded bg-yellow-100 text-yellow-700 hover:bg-yellow-200"
                          data-tip="Notas internas del equipo" aria-label="Notas internas del equipo"
                        >
                          📝{cantNotas(lead) > 0 ? `(${cantNotas(lead)})` : ''}
                        </button>

                        {/* Recordatorios de seguimiento */}
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            abrirRecordatorios(lead);
                          }}
                          className="px-2 py-1 text-xs rounded bg-amber-100 text-amber-800 hover:bg-amber-200"
                          data-tip="Recordatorios de seguimiento"
                          aria-label={`Recordatorios de ${lead.nombre}`}
                        >
                          📅{(lead.recordatorios || []).filter((r) => !r.completado).length > 0 ? `(${(lead.recordatorios || []).filter((r) => !r.completado).length})` : ''}
                        </button>

                        {/* Cotizar */}
                        {modulo("presupuestos") && (
<button
                          onClick={(e) => {
                            e.stopPropagation();
                            setLeadParaCotizacion(lead);
                            setShowCotizadorModal(true);
                          }}
                          className="px-2 py-1 text-xs rounded bg-blue-100 text-blue-700 hover:bg-blue-200"
                          data-tip="Cotizar" aria-label="Cotizar"
                        >
                          💰
                        </button>
)}

                        {/* Observaciones */}
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setEditingLeadObservaciones(lead);
                            setShowObservacionesModal(true);
                          }}
                          className="px-2 py-1 text-xs rounded bg-blue-100 text-blue-700 hover:bg-blue-200"
                          data-tip="Ver o editar observaciones" aria-label="Ver o editar observaciones"
                        >
                          {lead.notas && lead.notas.length > 0 ? "Ver" : "Obs"}
                        </button>

                        {/* Reasignar */}
                        {canReassign && (
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              openReassignModal(lead);
                            }}
                            className="px-2 py-1 text-xs rounded bg-purple-100 text-purple-700 hover:bg-purple-200"
                            data-tip="Reasignar lead" aria-label="Reasignar lead"
                          >
                            ↗️
                          </button>
                        )}

                        {/* Eliminar */}
                        {canDeleteLeads() && (
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              openDeleteLeadConfirm(lead);
                            }}
                            className="px-2 py-1 text-xs rounded bg-red-100 text-red-700 hover:bg-red-200"
                            data-tip="Eliminar lead permanentemente" aria-label="Eliminar lead permanentemente"
                          >
                            <Trash2 size={12} />
                          </button>
                        )}

                        {/* Historial */}
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            openHistorialModal(lead);
                          }}
                          className="px-2 py-1 text-xs rounded bg-gray-100 text-gray-700 hover:bg-gray-200"
                          data-tip="Ver historial" aria-label="Ver historial"
                        >
                          📋
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              });
            })()}
          </tbody>
        </table>
      </div>
    </div>

    {/* Paginación inferior */}
    {(() => {
      const pagination = getPaginatedLeads();
      if (pagination.totalPages > 1) {
        return (
          <div className="flex items-center justify-center space-x-2 py-4">
            <button
              onClick={() => setCurrentPage(prev => Math.max(prev - 1, 1))}
              disabled={currentPage === 1}
              className={`px-4 py-2 rounded-lg font-medium ${
                currentPage === 1
                  ? 'bg-gray-100 text-gray-400 cursor-not-allowed'
                  : 'bg-blue-600 text-white hover:bg-blue-700'
              }`}
            >
              ← Anterior
            </button>
            
            <span className="px-4 py-2 text-gray-700">
              Página {currentPage} de {pagination.totalPages}
            </span>
            
            <button
              onClick={() => setCurrentPage(prev => Math.min(prev + 1, pagination.totalPages))}
              disabled={currentPage === pagination.totalPages}
              className={`px-4 py-2 rounded-lg font-medium ${
                currentPage === pagination.totalPages
                  ? 'bg-gray-100 text-gray-400 cursor-not-allowed'
                  : 'bg-blue-600 text-white hover:bg-blue-700'
              }`}
            >
              Siguiente →
            </button>
          </div>
        );
      }
      return null;
    })()}
  </div>
)}
        {/* Sección Calendario */}
        {activeSection === "calendar" && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-2xl sm:text-3xl font-bold text-gray-800">Agenda</h2>
              {visibleUsers.some((u) => u.id !== currentUser?.id) && (
                <select
                  aria-label="Agenda de"
                  value={selectedCalendarUserId ?? ""}
                  onChange={(e) => setSelectedCalendarUserId(e.target.value ? parseInt(e.target.value, 10) : null)}
                  className="px-3 py-2 border border-gray-300 rounded-lg"
                >
                  <option value="">Mi agenda</option>
                  {visibleUsers
                    .filter((u) => u.id !== currentUser?.id)
                    .map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.name} — {roles[u.role] || u.role}
                      </option>
                    ))}
                </select>
              )}
            </div>

            <div className="bg-white rounded-xl shadow-lg p-4 sm:p-6">
              <h3 className="text-lg font-semibold text-gray-800 mb-1">
                Recordatorios pendientes{selectedCalendarUserId ? ` de ${userById.get(selectedCalendarUserId)?.name || ""}` : ""}
              </h3>
              <p className="text-sm text-gray-500 mb-4">Se crean desde cada lead con el botón 📅 de la lista de leads.</p>

              {agenda.length === 0 ? (
                <p className="text-gray-500 text-center py-8">
                  No hay recordatorios pendientes. Abrí un lead y tocá 📅 para agendar un seguimiento.
                </p>
              ) : (
                <ul className="space-y-3">
                  {agenda.map(({ lead, rec }) => {
                    const vencido = new Date(`${rec.fecha}T${rec.hora}`).getTime() < Date.now();
                    return (
                      <li key={rec.id} onClick={(e) => clicEnFila(e, () => abrirFicha(lead.id))} className={`flex flex-wrap items-center justify-between gap-2 p-4 border rounded-lg ${FILA_CLICABLE} ${vencido ? "border-red-200 bg-red-50 hover:bg-red-100" : "border-gray-200 hover:bg-gray-50"}`}>
                        <div className="min-w-0">
                          <p className="font-medium text-gray-900 break-words">{rec.descripcion}</p>
                          <p className="text-sm text-gray-600">
                            {formatterEs.format(new Date(`${rec.fecha}T00:00:00`))} a las {rec.hora}
                            {vencido && <span className="ml-2 font-semibold text-red-700">Vencido</span>}
                          </p>
                          <button type="button" onClick={() => abrirFicha(lead.id)} className={`${NOMBRE_LINK} text-sm`}>{lead.nombre}{lead.modelo ? ` · ${lead.modelo}` : ""}</button>
                        </div>
                        <div className="flex gap-2">
                          <button onClick={() => abrirRecordatorios(lead)} data-tip="Ver y editar los recordatorios de este lead" className="px-3 py-1.5 text-sm border border-gray-300 rounded-lg hover:bg-gray-50">Recordatorios</button>
                          <button onClick={() => handleToggleRecordatorio(lead.id, rec.id)} className="px-3 py-1.5 text-sm bg-green-600 text-white rounded-lg hover:bg-green-700">Hecho</button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>
        )}

        {/* Sección Ranking */}
{activeSection === "ranking" && modulo("ranking") && (
  <Ranking miId={currentUser?.id} anios={aniosDisponibles} />
)}

        {activeSection === "alerts" && (
          <div className="space-y-6">
            <h2 className="text-2xl sm:text-3xl font-bold text-gray-800">
              Mis Alertas y Notificaciones
            </h2>
            
            {/* Componente de Push Notifications */}
            <div className="bg-white rounded-xl shadow-lg p-6">
              {/* <PushNotificationSettings /> */}
            </div>

            {/* Alertas del sistema */}
            <div className="bg-white rounded-xl shadow-lg p-6">
              <h3 className="text-xl font-semibold text-gray-800 mb-4 flex items-center justify-between">
                <span>📬 Alertas Recientes</span>
                {alerts.filter(a => a.userId === currentUser?.id && !a.read).length > 0 && (
                  <span className="text-sm bg-red-500 text-white px-3 py-1 rounded-full">
                    {alerts.filter(a => a.userId === currentUser?.id && !a.read).length} sin leer
                  </span>
                )}
              </h3>
              
              {alerts.filter(a => a.userId === currentUser?.id).length === 0 ? (
                <div className="text-center py-12 bg-gray-50 rounded-lg">
                  <Bell size={48} className="mx-auto text-gray-300 mb-3" />
                  <p className="text-gray-500">No tienes alertas en este momento</p>
                  <p className="text-sm text-gray-400 mt-2">
                    Aquí aparecerán notificaciones de nuevos leads, cambios de ranking y más
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {alerts
                    .filter(a => a.userId === currentUser?.id)
                    .sort((a, b) => new Date(b.ts).getTime() - new Date(a.ts).getTime())
                    .slice(0, 20)
                    .map((alert) => (
                      <div
                        key={alert.id}
                        onClick={alert.leadId ? (e) => clicEnFila(e, () => { if (!alert.read && alert.id > 0) marcarAlertaLeida(alert.id); abrirFicha(alert.leadId!); }) : undefined}
                        className={`p-4 border-l-4 rounded-lg transition-all ${alert.leadId ? `${FILA_CLICABLE} hover:shadow-md` : ""} ${
                          alert.read
                            ? "border-gray-300 bg-gray-50"
                            : "border-blue-500 bg-blue-50 shadow-sm"
                        }`}
                      >
                        <div className="flex items-start justify-between">
                          <div className="flex items-start space-x-3 flex-1">
                            <div className={`mt-1 ${
                              alert.type === "lead_assigned" ? "text-green-600"
                                : alert.type === "recordatorio" ? "text-blue-600"
                                : alert.type === "tarea" ? "text-purple-600"
                                : "text-orange-600"
                            }`}>
                              {alert.type === "lead_assigned" ? (
                                <UserCheck size={20} />
                              ) : alert.type === "recordatorio" ? (
                                <Calendar size={20} />
                              ) : alert.type === "tarea" ? (
                                <Bell size={20} />
                              ) : (
                                <Trophy size={20} />
                              )}
                            </div>
                            <div className="flex-1">
                              <p className={`text-sm ${
                                alert.read ? "text-gray-600" : "text-gray-900 font-medium"
                              }`}>
                                {alert.message}
                              </p>
                              {alert.leadNombre && !alert.message.includes(alert.leadNombre) && (
                                <p className="text-xs text-gray-600 mt-0.5">Lead: {alert.leadId ? <button type="button" onClick={() => { if (!alert.read && alert.id > 0) marcarAlertaLeida(alert.id); abrirFicha(alert.leadId!); }} className={NOMBRE_LINK}>{alert.leadNombre}</button> : alert.leadNombre}</p>
                              )}
                              <p className="text-xs text-gray-500 mt-1">
                                {new Date(alert.ts).toLocaleString("es-AR", {
                                  day: '2-digit',
                                  month: 'long',
                                  year: 'numeric',
                                  hour: '2-digit',
                                  minute: '2-digit'
                                })}
                              </p>
                            </div>
                          </div>
                          <div className="flex flex-wrap items-center justify-end gap-2 ml-3">
                            {!!alert.leadId && (
                              <button
                                onClick={() => { if (!alert.read && alert.id > 0) marcarAlertaLeida(alert.id); abrirFicha(alert.leadId!); }}
                                className="px-3 py-1 text-xs border border-gray-300 text-gray-800 rounded hover:bg-gray-50 transition-colors"
                              >
                                Ver lead
                              </button>
                            )}
                            {!alert.read && (
                              <button
                                onClick={() => marcarAlertaLeida(alert.id)}
                                className="px-3 py-1 text-xs bg-blue-600 text-white rounded hover:bg-blue-700 transition-colors"
                              >
                                ✓ Marcar leída
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    ))}
                </div>
              )}

              {/* Botón para marcar todas como leídas */}
              {alerts.filter(a => a.userId === currentUser?.id && !a.read).length > 0 && (
                <div className="mt-4 flex justify-end">
                  <button
                    onClick={marcarTodasLeidas}
                    className="px-4 py-2 text-sm border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50 transition-colors"
                  >
                    ✓ Marcar todas como leídas
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
        {/* Sección Mi Equipo */}
        {activeSection === "team" &&
          ["supervisor", "gerente", "director", "owner"].includes(rolActual) && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-2xl sm:text-3xl font-bold text-gray-800">Mi Equipo</h2>
                {["owner", "director"].includes(rolActual) && (
                  <select
                    value={selectedTeam}
                    onChange={(e) => setSelectedTeam(e.target.value)}
                    className="px-3 py-2 border border-gray-300 rounded-lg bg-white"
                  >
                    <option value="todos">Todos los equipos</option>
                    {users
                      .filter((u) => u.role === "gerente")
                      .map((gerente) => (
                        <option key={gerente.id} value={gerente.id.toString()}>
                          Equipo {gerente.name}
                        </option>
                      ))}
                  </select>
                )}
              </div>

              {/* Panel de Debug solo para Owner/Director */}
              {["owner", "director"].includes(rolActual) && (
                <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4">
                  <details>
                    <summary className="cursor-pointer font-semibold text-yellow-800 mb-2">
                      🔧 Panel de Depuración - Jerarquía
                    </summary>
                    <div className="text-xs space-y-2 mt-3">
                      <div>
                        <strong>Tu información:</strong>
                        <div className="ml-4">Nombre: {currentUser?.name}</div>
                        <div className="ml-4">Rol: {currentUser?.role}</div>
                        <div className="ml-4">IDs visibles: {visibleUserIds.join(', ')}</div>
                      </div>
                      <div className="border-t pt-2 mt-2">
                        <strong>Jerarquía completa:</strong>
                        {users.filter((u) => u.role === "gerente").map((gerente) => {
                          const gerenteChildren = childrenIndex.get(gerente.id) || [];
                          return (
                            <div key={gerente.id} className="ml-4 mt-2">
                              <div className="font-semibold">👔 {gerente.name} (Gerente)</div>
                              {gerenteChildren.map((supId: number) => {
                                const supervisor = userById.get(supId);
                                const supChildren = childrenIndex.get(supId) || [];
                                const supLeads = leads.filter(l => l.vendedor === supId || supChildren.includes(l.vendedor || 0));
                                return (
                                  <div key={supId} className="ml-4">
                                    <div>👨‍💼 {supervisor?.name} ({supervisor?.role}) - {supLeads.length} leads</div>
                                    {supChildren.map((vendId: number) => {
                                      const vendedor = userById.get(vendId);
                                      const vendLeads = leads.filter(l => l.vendedor === vendId);
                                      return (
                                        <div key={vendId} className="ml-4">
                                          👤 {vendedor?.name} ({vendedor?.role}) - {vendLeads.length} leads
                                        </div>
                                      );
                                    })}
                                  </div>
                                );
                              })}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </details>
                </div>
              )}

              {/* Distribución de Leads por Supervisor */}
              <LeadDistribution />

              {/* Estadísticas por estado tipo dashboard */}
              <div className="bg-white rounded-xl shadow-lg p-6">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-xl font-semibold text-gray-800">
                    Estados de Leads - Mi Equipo
                  </h3>
                  {selectedEstado && (
                    <button
                      onClick={() => setSelectedEstado(null)}
                      className="text-sm text-blue-600 hover:text-blue-800 flex items-center space-x-1"
                    >
                      <X size={16} />
                      <span>Cerrar filtro</span>
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
                  {Object.entries(estados).map(([key, estado]) => {
  const count = leadsMiEquipoDelPeriodo().filter((l) => l.estado === key).length;
                    return (
                      <button
                        key={key}
                        onClick={() => setSelectedEstado(selectedEstado === key ? null : key)}
                        className={`text-center transition-all duration-200 transform hover:scale-105 ${
                          selectedEstado === key ? "ring-4 ring-blue-300 ring-opacity-50" : ""
                        }`}
                        title={`Ver todos los leads en estado: ${estado.label}`}
                      >
                        <div className={`${estado.color} text-white rounded-lg p-4 mb-2 hover:opacity-90`}>
                          <div className="text-2xl font-bold">{count}</div>
                        </div>
                        <div className="text-sm text-gray-600">{estado.label}</div>
                      </button>
                    );
                  })}
                </div>

                {/* Lista filtrada de leads por estado en Mi Equipo */}
                {selectedEstado && (
                  <div className="mt-6 border-t pt-6">
                    <h4 className="text-lg font-semibold text-gray-800 mb-4">
                      Leads de mi equipo en estado:{" "}
                      <span
                        className={`px-3 py-1 rounded-full text-white text-sm ${
                          estados[selectedEstado]?.color || "bg-gray-500"
                        }`}
                      >
                        {estados[selectedEstado]?.label || "Desconocido"}
                      </span>
                    </h4>

                    {(() => {
                      // Mismo período que las tarjetas: el número coincide con la lista
                      const leadsFiltrados = leadsMiEquipoDelPeriodo().filter(
                        (l) => l.estado === selectedEstado
                      );

                      if (leadsFiltrados.length === 0) {
                        return (
                          <p className="text-gray-500 text-center py-8">
                            No hay leads de tu equipo en estado "
                            {estados[selectedEstado]?.label || "Desconocido"}"
                          </p>
                        );
                      }

                      return (
                        <div className="overflow-x-auto">
                          <table className="w-full text-sm">
                            <thead className="bg-gray-50">
                              <tr>
                                <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">
                                  Cliente
                                </th>
                                <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">
                                  Contacto
                                </th>
                                <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">
                                  {voc('item')}
                                </th>
                                <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">
                                  Estado
                                </th>
                                <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">
                                  Fuente
                                </th>
                                <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">
                                  Vendedor
                                </th>
                                <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">
                                  Fecha
                                </th>
                                <th className="px-4 py-2 text-center text-xs font-medium text-gray-500 uppercase">
                                  Acciones
                                </th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-200">
                              {leadsFiltrados.map((lead) => {
                                const vendedor = lead.vendedor
                                  ? userById.get(lead.vendedor)
                                  : null;
                                return (
                                  <tr key={lead.id} onClick={(e) => clicEnFila(e, () => abrirFicha(lead.id))} className={`hover:bg-gray-50 ${FILA_CLICABLE}`}>
                                    <td className="px-4 py-2">
                                      <button type="button" onClick={() => abrirFicha(lead.id)} className={NOMBRE_LINK}>
                                        {lead.nombre}
                                      </button>
                                    </td>
                                    <td className="px-4 py-2">
                                      <div className="flex items-center space-x-1">
                                        <Phone size={12} className="text-gray-400" />
                                        <span className="text-gray-700">{showPhone(lead.telefono)}</span>
                                      </div>
                                    </td>
                                    <td className="px-4 py-2">
                                      <div>
                                        <div className="font-medium text-gray-900">
                                          {lead.modelo}
                                        </div>
                                        <div className="text-xs text-gray-500">
                                          {lead.formaPago}
                                        </div>
                                        {lead.infoUsado && (
                                          <div className="text-xs text-orange-600">
                                            Usado: {lead.infoUsado}
                                          </div>
                                        )}
<ResumenLead lead={lead} />
                                      </div>
                                    </td>
                                    <td className="px-4 py-2">
                                      <select
                                        value={lead.estado}
                                        onChange={(e) =>
                                          handleUpdateLeadStatus(lead.id, e.target.value)
                                        }
                                        className={`text-xs font-medium rounded-full px-2 py-1 border-0 text-white ${estados[lead.estado]?.color || "bg-gray-500"}`}
                                      >
                                        {opcionesEstado(lead.estado).map(([key, estado]) => (
                                          <option key={key} value={key} className="text-black">
                                            {estado.label}
                                          </option>
                                        ))}
                                      </select>
                                    </td>
                                    <td className="px-4 py-2">
                                      <div className="flex items-center space-x-1">
                                        <span className="text-sm">
                                          {fuentes[lead.fuente as string]?.icon || "❓"}
                                        </span>
                                        <span className="text-xs text-gray-600">
                                          {fuentes[lead.fuente as string]?.label ||
                                            String(lead.fuente)}
                                        </span>
                                      </div>
                                    </td>
                                    <td className="px-4 py-2 text-gray-700">
                                      {vendedor?.name || "Sin asignar"}
                                    </td>
                                    <td className="px-4 py-2 text-gray-500 text-xs">
                                      {lead.fecha ? String(lead.fecha).slice(0, 10) : "—"}
                                    </td>
                                    <td className="px-4 py-2 text-center">
                                      <div className="flex items-center justify-center space-x-1">
                                        {/* Plantilla WhatsApp */}
<button
  onClick={(e) => {
    e.stopPropagation();
    setLeadParaWhatsApp(lead);
    setShowPlantillasModal(true);
  }}
  className="px-2 py-1 text-xs rounded bg-green-100 text-green-700 hover:bg-green-200 flex items-center space-x-1"
  data-tip="Enviar WhatsApp con plantilla" aria-label="Enviar WhatsApp con plantilla"
>
  <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor">
    <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893A11.821 11.821 0 0020.89 3.587"/>
  </svg>
  <span>💬</span>
</button>

{/* NUEVO: Botón de Notas Internas */}
<button
  onClick={(e) => {
    e.stopPropagation();
    abrirNotas(lead);
  }}
  className="px-2 py-1 text-xs rounded bg-yellow-100 text-yellow-700 hover:bg-yellow-200 flex items-center space-x-1"
  data-tip="Notas internas del equipo" aria-label="Notas internas del equipo"
>
  <span>📝</span>
  <span className="hidden sm:inline">
    {cantNotas(lead) > 0 ? `(${cantNotas(lead)})` : ''}
  </span>
</button>
 {modulo("presupuestos") && (
<button
      onClick={(e) => {
        e.stopPropagation();
        setLeadParaCotizacion(lead);
        setShowCotizadorModal(true);
      }}
      className="px-2 py-1 text-xs rounded bg-blue-100 text-blue-700 hover:bg-blue-200 flex items-center space-x-1"
      data-tip="Cotizar" aria-label="Cotizar"
    >
      <span>💰</span>
      <span>Cotiz</span>
    </button>
)}
    
    {modulo("presupuestos") && (
    <button
      onClick={(e) => {
        e.stopPropagation();
        abrirPresupuestoPersonalizado(lead);
      }}
      className="px-2 py-1 text-xs rounded bg-purple-100 text-purple-700 hover:bg-purple-200 flex items-center space-x-1"
      data-tip="Generar presupuesto personalizado" aria-label="Generar presupuesto personalizado"
    >
      <FileText size={12} />
      <span>Presup</span>
    </button>
    )}
    

                                        <button
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            setEditingLeadObservaciones(lead);
                                            setShowObservacionesModal(true);
                                          }}
                                          className="px-2 py-1 text-xs rounded bg-blue-100 text-blue-700 hover:bg-blue-200"
                                          data-tip="Ver o editar observaciones" aria-label="Ver o editar observaciones"
                                        >
                                          {lead.notas && lead.notas.length > 0 ? "Ver" : "Obs"}
                                        </button>
                                        {(canManageUsers() ||
                                          (currentUser?.role === "supervisor" &&
                                            lead.vendedor &&
                                            getVisibleUsers().some(
                                              (u) => u.id === lead.vendedor
                                            ))) && (
                                          <button
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              openReassignModal(lead);
                                            }}
                                            className="px-2 py-1 text-xs rounded bg-purple-100 text-purple-700 hover:bg-purple-200"
                                            data-tip="Reasignar lead" aria-label="Reasignar lead"
                                          >
                                            Reasignar
                                          </button>
                                        )}
                                        {canDeleteLeads() && (
                                          <button
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              openDeleteLeadConfirm(lead);
                                            }}
                                            className="px-2 py-1 text-xs rounded bg-red-100 text-red-700 hover:bg-red-200"
                                            data-tip="Eliminar lead permanentemente" aria-label="Eliminar lead permanentemente"
                                          >
                                            <Trash2 size={12} />
                                          </button>
                                        )}
                                        <button
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            abrirFicha(lead.id);
                                          }}
                                          className="px-2 py-1 text-xs rounded bg-gray-100 text-gray-700 hover:bg-gray-200"
                                          data-tip="Abrir la ficha del lead" aria-label="Abrir la ficha del lead"
                                        >
                                          Ver ficha
                                        </button>
                                      </div>
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      );
                    })()}
                  </div>
                )}
              </div>

              {/* Top vendedores en mi organización */}
              <div className="bg-white rounded-xl shadow-lg p-6">
                <h3 className="text-xl font-semibold text-gray-800 mb-4">
                  Top Vendedores en Mi Organización
                </h3>
                <div className="space-y-3">
                  {(() => {
                    const teamFilter = ["owner", "director"].includes(rolActual)
                      ? selectedTeam
                      : undefined;
                    const filteredLeads = getFilteredLeadsByTeam(teamFilter);
                    
                    const vendedoresEnScope = users.filter(
                      (u) => u.role === "vendedor" && visibleUserIds.includes(u.id)
                    );
                    
                    const ranking = vendedoresEnScope
                      .map((v) => {
                        const vendedorLeads = filteredLeads.filter((l) => l.vendedor === v.id);
                        const ventas = vendedorLeads.filter((l) => esGanada(l.estado)).length;
                        return {
                          id: v.id,
                          nombre: v.name,
                          ventas,
                          leadsAsignados: vendedorLeads.length,
                          team: `Equipo de ${userById.get(v.reportsTo)?.name || "—"}`,
                        };
                      })
                      .sort((a, b) => b.ventas - a.ventas);
                    
                    return ranking.map((vendedor, index) => (
                      <div
                        key={vendedor.id}
                        className="flex items-center justify-between p-4 border border-gray-200 rounded-lg hover:bg-gray-50"
                      >
                        <div className="flex items-center space-x-3">
                          <div
                            className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold text-white ${
                              index === 0
                                ? "bg-yellow-500"
                                : index === 1
                                ? "bg-gray-400"
                                : index === 2
                                ? "bg-orange-600"
                                : "bg-gray-300"
                            }`}
                          >
                            {index + 1}
                          </div>
                          <div>
                            <p className="font-medium text-gray-900">
                              {vendedor.nombre}
                            </p>
                            <p className="text-xs text-gray-500">{vendedor.team}</p>
                          </div>
                        </div>
                        <div className="text-right">
                          <p className="font-bold text-green-600">
                            {vendedor.ventas} ventas
                          </p>
                          <p className="text-xs text-gray-500">
                            {vendedor.leadsAsignados} leads •{" "}
                            {vendedor.leadsAsignados > 0
                              ? ((vendedor.ventas / vendedor.leadsAsignados) * 100).toFixed(0)
                              : 0}
                            %
                          </p>
                        </div>
                      </div>
                    ));
                  })()}
                </div>
                {(() => {
                  const vendedoresEnScope = users.filter(
                    (u) => u.role === "vendedor" && visibleUserIds.includes(u.id)
                  );
                  return vendedoresEnScope.length === 0 && (
                    <p className="text-gray-500 text-center py-8">
                      No hay vendedores en tu equipo
                    </p>
                  );
                })()}
              </div>
            </div>
          )}
        {/* Sección Asignar Tareas - Para Superiores */}
{activeSection === "asignar_tareas" && modulo("asignar_tareas") && (["supervisor", "gerente", "director", "owner"].includes(rolActual)) && (
  <div className="space-y-6">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h2 className="text-2xl sm:text-3xl font-bold text-gray-800">📋 Gestión de Tareas del Equipo</h2>
        <p className="text-gray-600 mt-1">
          Tareas que asignaste a tu equipo de vendedores
        </p>
      </div>
      
      {/* Botón para asignar nueva tarea */}
      <button
        onClick={() => {
          setShowSeleccionarLeadModal(true);
        }}
        className="flex items-center space-x-2 px-6 py-3 bg-gradient-to-r from-blue-600 to-purple-600 text-white rounded-lg hover:from-blue-700 hover:to-purple-700 shadow-lg font-medium transition-all"
      >
        <Plus size={20} />
        <span>Asignar Nueva Tarea</span>
      </button>
    </div>

    {/* Resumen */}
    <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
      {(() => {
        const tareasCreadas = tareasPendientes.filter(t => t.createdBy === currentUser?.id);
        const tareasActivas = tareasCreadas.filter(t => !t.completada);
        const tareasCompletadas = tareasCreadas.filter(t => t.completada);
        const tareasVencidas = tareasActivas.filter(t => new Date(t.fechaLimite) < new Date());

        return (
          <>
            <div className="bg-white rounded-xl shadow-lg p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-medium text-gray-600">Total Asignadas</p>
                  <p className="text-3xl font-bold text-blue-600">{tareasCreadas.length}</p>
                </div>
                <div className="bg-blue-500 p-3 rounded-full">
                  <Bell className="h-6 w-6 text-white" />
                </div>
              </div>
            </div>

            <div className="bg-white rounded-xl shadow-lg p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-medium text-gray-600">Pendientes</p>
                  <p className="text-3xl font-bold text-orange-600">{tareasActivas.length}</p>
                </div>
                <div className="bg-orange-500 p-3 rounded-full">
                  <Calendar className="h-6 w-6 text-white" />
                </div>
              </div>
            </div>

            <div className="bg-white rounded-xl shadow-lg p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-medium text-gray-600">Completadas</p>
                  <p className="text-3xl font-bold text-green-600">{tareasCompletadas.length}</p>
                </div>
                <div className="bg-green-500 p-3 rounded-full">
                  <Trophy className="h-6 w-6 text-white" />
                </div>
              </div>
            </div>

            <div className="bg-white rounded-xl shadow-lg p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-medium text-gray-600">Vencidas</p>
                  <p className="text-3xl font-bold text-red-600">{tareasVencidas.length}</p>
                </div>
                <div className="bg-red-500 p-3 rounded-full">
                  <X className="h-6 w-6 text-white" />
                </div>
              </div>
            </div>
          </>
        );
      })()}
    </div>

    {/* Mensaje si no hay tareas */}
    {tareasPendientes.filter(t => t.createdBy === currentUser?.id).length === 0 ? (
      <div className="bg-white rounded-xl shadow-lg p-12 text-center">
        <div className="mb-6">
          <Bell size={64} className="mx-auto text-gray-300" />
        </div>
        <h3 className="text-2xl font-bold text-gray-800 mb-2">
          No has asignado tareas aún
        </h3>
        <p className="text-gray-600 mb-6">
          Comienza asignando tareas a tu equipo para mejorar el seguimiento de leads
        </p>
        <button
          onClick={() => {
            setShowSeleccionarLeadModal(true);
          }}
          className="inline-flex items-center space-x-2 px-6 py-3 bg-gradient-to-r from-blue-600 to-purple-600 text-white rounded-lg hover:from-blue-700 hover:to-purple-700 shadow-lg font-medium transition-all"
        >
          <Plus size={20} />
          <span>Asignar Primera Tarea</span>
        </button>
      </div>
    ) : (
      /* Tabla de tareas asignadas */
      <div className="bg-white rounded-xl shadow-lg overflow-hidden">
        <div className="p-6 border-b border-gray-200">
          <h3 className="text-xl font-semibold text-gray-800">Tareas Asignadas por Ti</h3>
        </div>
        
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                  Estado
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                  Vendedor
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                  Lead
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                  Tarea
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                  Prioridad
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                  Vencimiento
                </th>
                <th className="px-6 py-3 text-center text-xs font-medium text-gray-500 uppercase">
                  Acciones
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {tareasPendientes
                .filter(t => t.createdBy === currentUser?.id)
                .sort((a, b) => {
                  // Ordenar: pendientes primero, luego por fecha
                  if (a.completada !== b.completada) return a.completada ? 1 : -1;
                  return new Date(a.fechaLimite).getTime() - new Date(b.fechaLimite).getTime();
                })
                .map(tarea => {
                  const vendedor = userById.get(tarea.asignadoA);
                  const fechaVencimiento = new Date(tarea.fechaLimite);
                  const ahora = new Date();
                  const esVencida = fechaVencimiento < ahora && !tarea.completada;
                  const esUrgente = (fechaVencimiento.getTime() - ahora.getTime()) < (24 * 60 * 60 * 1000) && !tarea.completada;

                  return (
                    <tr key={tarea.id} onClick={tarea.lead ? (e) => clicEnFila(e, () => abrirFicha(tarea.lead!.id)) : undefined} className={`${tarea.completada ? 'bg-gray-50 opacity-60' : ''} ${tarea.lead ? `${FILA_CLICABLE} hover:bg-gray-50` : ''}`}>
                      <td className="px-6 py-4">
                        {tarea.completada ? (
                          <span className="px-3 py-1 bg-green-100 text-green-800 rounded-full text-xs font-medium">
                            ✓ Completada
                          </span>
                        ) : esVencida ? (
                          <span className="px-3 py-1 bg-red-100 text-red-800 rounded-full text-xs font-medium">
                            ⏰ Vencida
                          </span>
                        ) : esUrgente ? (
                          <span className="px-3 py-1 bg-orange-100 text-orange-800 rounded-full text-xs font-medium">
                            ⚡ Urgente
                          </span>
                        ) : (
                          <span className="px-3 py-1 bg-blue-100 text-blue-800 rounded-full text-xs font-medium">
                            📋 Pendiente
                          </span>
                        )}
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex items-center space-x-2">
                          <div className="w-8 h-8 bg-gradient-to-br from-blue-500 to-purple-500 rounded-full flex items-center justify-center">
                            <span className="text-white font-bold text-xs">
                              {vendedor?.name.split(' ').map((n: string) => n[0]).join('').toUpperCase().substring(0, 2)}
                            </span>
                          </div>
                          <span className="font-medium text-gray-900">{vendedor?.name || 'Usuario eliminado'}</span>
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        {tarea.lead ? (
                          <div>
                            <button type="button" onClick={() => abrirFicha(tarea.lead!.id)} className={NOMBRE_LINK}>{tarea.lead.nombre}</button>
                            <p className="text-xs text-gray-500">{showPhone(tarea.lead.telefono)}</p>
                          </div>
                        ) : (
                          <span className="text-gray-400">Lead eliminado</span>
                        )}
                      </td>
                      <td className="px-6 py-4">
                        <p className={`text-sm ${tarea.completada ? 'line-through text-gray-500' : 'text-gray-900'}`}>
                          {tarea.descripcion}
                        </p>
                        <p className="text-xs text-gray-500 mt-1">
                          Tipo: {tarea.tipo.replace(/_/g, ' ')}
                        </p>
                      </td>
                      <td className="px-6 py-4">
                        <span className={`px-2 py-1 rounded text-xs font-medium ${
                          tarea.prioridad === 'alta' ? 'bg-red-100 text-red-800' :
                          tarea.prioridad === 'media' ? 'bg-yellow-100 text-yellow-800' :
                          'bg-blue-100 text-blue-800'
                        }`}>
                          {tarea.prioridad === 'alta' ? '🔴' : tarea.prioridad === 'media' ? '🟡' : '🔵'} {tarea.prioridad}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-sm text-gray-600">
                        {fechaVencimiento.toLocaleDateString('es-AR', {
                          day: '2-digit',
                          month: 'short',
                          hour: '2-digit',
                          minute: '2-digit'
                        })}
                      </td>
                      <td className="px-6 py-4 text-center">
                        <button
                          onClick={() => eliminarTareaAsignada(tarea.id)}
                          className="p-1 text-red-600 hover:text-red-800"
                          data-tip="Eliminar tarea" aria-label="Eliminar tarea"
                        >
                          <Trash2 size={16} />
                        </button>
                      </td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </div>
      </div>
    )}
  </div>
)}

        {/* Sección Análisis Diario - Owner / Director / Gerente (solo su equipo) */}
  {activeSection === "analytics" && modulo("analytics") && (isOwner() || currentUser?.role === "director" || currentUser?.role === "gerente") && (
  <div className="space-y-6">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 className="text-2xl sm:text-3xl font-bold text-gray-800">Reportes</h2>
    </div>

    {/* ===== Leads por Gerencia × Fuente (tabla pivote) ===== */}
    <div className="bg-white rounded-xl shadow-lg p-6">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div>
          <h3 className="text-xl font-semibold text-gray-800">
            Leads por {gerenciaReportNivel === 'gerencia' ? 'Gerencia' : 'Supervisor'} y Proveedor
          </h3>
          <p className="text-sm text-gray-500">
            Cuántos leads entró cada {gerenciaReportNivel === 'gerencia' ? 'gerencia' : 'supervisor'}, desglosado por fuente
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex bg-gray-100 rounded-lg p-1">
            {([
              { v: 'gerencia', label: 'Gerencia' },
              { v: 'supervisor', label: 'Supervisor' },
            ] as const).map((n) => (
              <button
                key={n.v}
                onClick={() => setGerenciaReportNivel(n.v)}
                className={`px-3 py-1.5 rounded-md text-sm font-medium transition-all ${
                  gerenciaReportNivel === n.v
                    ? 'bg-white text-indigo-700 shadow'
                    : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                {n.label}
              </button>
            ))}
          </div>
          <div className="flex bg-gray-100 rounded-lg p-1">
            {([
              { v: 'day', label: 'Hoy' },
              { v: 'week', label: 'Semana' },
              { v: 'month', label: 'Mes' },
            ] as const).map((p) => (
              <button
                key={p.v}
                onClick={() => setGerenciaReportPeriod(p.v)}
                className={`px-3 py-1.5 rounded-md text-sm font-medium transition-all ${
                  gerenciaReportPeriod === p.v
                    ? 'bg-white text-indigo-700 shadow'
                    : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
          <input
            type="date"
            value={gerenciaReportDate}
            onChange={(e) => setGerenciaReportDate(e.target.value)}
            className="px-3 py-1.5 border border-gray-300 rounded-lg text-sm"
          />
        </div>
      </div>

      {(() => {
        // ===== Cálculo del reporte =====
        // Rango de fechas según período
        const base = new Date(gerenciaReportDate + 'T00:00:00');
        let from: Date, to: Date;
        if (gerenciaReportPeriod === 'day') {
          from = new Date(base);
          to = new Date(base);
          to.setHours(23, 59, 59, 999);
        } else if (gerenciaReportPeriod === 'week') {
          const dow = (base.getDay() + 6) % 7;
          from = new Date(base);
          from.setDate(base.getDate() - dow);
          from.setHours(0, 0, 0, 0);
          to = new Date(from);
          to.setDate(from.getDate() + 6);
          to.setHours(23, 59, 59, 999);
        } else {
          from = new Date(base.getFullYear(), base.getMonth(), 1, 0, 0, 0, 0);
          to = new Date(base.getFullYear(), base.getMonth() + 1, 0, 23, 59, 59, 999);
        }
        const fromMs = from.getTime();
        const toMs = to.getTime();

        // Sube por la jerarquía hasta encontrar el rol pedido
        const subirHasta = (uid: number | null | undefined, rol: string): number | null => {
          if (!uid) return null;
          let u = userById.get(uid);
          let safety = 0;
          while (u && safety < 10) {
            if (u.role === rol) return u.id;
            if (!u.reportsTo) return null;
            u = userById.get(u.reportsTo);
            safety++;
          }
          return null;
        };
        const findGerenciaId = (uid: number | null | undefined) => subirHasta(uid, 'gerente');
        const findSupervisorId = (uid: number | null | undefined) => subirHasta(uid, 'supervisor');

        const porSupervisor = gerenciaReportNivel === 'supervisor';
        const rolNivel = porSupervisor ? 'supervisor' : 'gerente';
        const etiquetaNivel = porSupervisor ? 'Supervisor' : 'Gerencia';

        // Un gerente solo ve lo suyo; owner/director ven todo.
        // En modo supervisor, el gerente ve los supervisores que cuelgan de él.
        const esGerente = currentUser?.role === 'gerente';
        const gerentesVisibles = users.filter((u) => {
          if (u.role !== rolNivel) return false;
          if (!esGerente) return true;
          if (!porSupervisor) return u.id === currentUser?.id;
          return findGerenciaId(u.id) === currentUser?.id;
        });

        // Leads del período
        const leadsEnRango = leads.filter((l) => {
          const d = l.created_at || l.fecha;
          if (!d) return false;
          const t = new Date(d).getTime();
          return !isNaN(t) && t >= fromMs && t <= toMs;
        });

        // Acumular
        const acc = new Map<number, { total: number; porFuente: Record<string, number> }>();
        const sinGer = { total: 0, porFuente: {} as Record<string, number> };
        const fuentesUsadas = new Set<string>();

        for (const lead of leadsEnRango) {
          const origen = lead.vendedor;

          // La gerencia siempre se calcula, para el filtro de permisos
          const gerId: number | null = lead.vendedor ? findGerenciaId(lead.vendedor) : null;

          // Si es gerente, los leads de otras gerencias no se cuentan en ningún lado
          if (esGerente && gerId !== currentUser?.id) continue;

          // El agrupador cambia según el nivel elegido
          let gid: number | null = gerId;
          if (porSupervisor) {
            gid = origen ? findSupervisorId(origen) : null;
          }

          const fuente = lead.fuente || 'otro';
          fuentesUsadas.add(fuente);

          if (gid && gerentesVisibles.some((g) => g.id === gid)) {
            if (!acc.has(gid)) acc.set(gid, { total: 0, porFuente: {} });
            const row = acc.get(gid)!;
            row.total++;
            row.porFuente[fuente] = (row.porFuente[fuente] || 0) + 1;
          } else {
            sinGer.total++;
            sinGer.porFuente[fuente] = (sinGer.porFuente[fuente] || 0) + 1;
          }
        }

        const fuentesArr = Array.from(fuentesUsadas);
        const totalPorFuente: Record<string, number> = {};
        for (const f of fuentesArr) {
          let s = 0;
          acc.forEach((r) => (s += r.porFuente[f] || 0));
          s += sinGer.porFuente[f] || 0;
          totalPorFuente[f] = s;
        }
        fuentesArr.sort((a, b) => (totalPorFuente[b] || 0) - (totalPorFuente[a] || 0));

        const filas = gerentesVisibles
          .map((g) => ({
            id: g.id,
            name: g.name,
            active: g.active !== false,
            total: acc.get(g.id)?.total || 0,
            porFuente: acc.get(g.id)?.porFuente || {},
          }))
          .sort((a, b) => b.total - a.total);

        const showSinGer = sinGer.total > 0;
        const totalGeneral = filas.reduce((s, f) => s + f.total, 0) + (showSinGer ? sinGer.total : 0);

        const exportCSV = () => {
          const headers = [etiquetaNivel, 'Total', ...fuentesArr.map((f) => fuentes[f]?.label || f)];
          const rows: string[][] = [];
          for (const fila of filas) {
            rows.push([fila.name, String(fila.total), ...fuentesArr.map((f) => String(fila.porFuente[f] || 0))]);
          }
          if (showSinGer) {
            rows.push([`Sin ${etiquetaNivel.toLowerCase()}`, String(sinGer.total), ...fuentesArr.map((f) => String(sinGer.porFuente[f] || 0))]);
          }
          rows.push(['TOTAL', String(totalGeneral), ...fuentesArr.map((f) => String(totalPorFuente[f] || 0))]);
          const csv = [headers, ...rows]
            .map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(','))
            .join('\n');
          const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `leads_${gerenciaReportNivel}_proveedor_${gerenciaReportPeriod}_${gerenciaReportDate}.csv`;
          a.click();
          URL.revokeObjectURL(url);
        };

        if (totalGeneral === 0) {
          return (
            <div className="bg-gray-50 border border-gray-200 rounded-lg p-8 text-center">
              <p className="text-gray-500">No hay leads en el período seleccionado.</p>
              <p className="text-xs text-gray-400 mt-1">
                {from.toLocaleDateString('es-AR')} – {to.toLocaleDateString('es-AR')}
              </p>
            </div>
          );
        }

        return (
          <>
            <div className="flex items-center justify-between mb-3 text-sm">
              <span className="text-gray-600">
                Período: <strong>{from.toLocaleDateString('es-AR')}</strong> – <strong>{to.toLocaleDateString('es-AR')}</strong>
                <span className="ml-3 text-indigo-600 font-bold">{totalGeneral} leads totales</span>
              </span>
              <button
                onClick={exportCSV}
                className="inline-flex items-center gap-2 px-3 py-1.5 bg-indigo-600 text-white text-sm rounded-lg hover:bg-indigo-700"
              >
                <Download size={16} />
                Exportar CSV
              </button>
            </div>

            <div className="overflow-x-auto border rounded-lg">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-gray-50">
                    <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase sticky left-0 bg-gray-50 z-10">
                      {etiquetaNivel}
                    </th>
                    <th className="px-4 py-3 text-center text-xs font-semibold text-gray-600 uppercase">
                      Total
                    </th>
                    {fuentesArr.map((f) => (
                      <th
                        key={f}
                        className="px-3 py-3 text-center text-xs font-semibold text-gray-600 uppercase whitespace-nowrap"
                        title={fuentes[f]?.label || f}
                      >
                        <div className="flex flex-col items-center gap-1">
                          <span className="text-base">{fuentes[f]?.icon || '❓'}</span>
                          <span className="text-[10px] leading-tight max-w-[90px] truncate">
                            {fuentes[f]?.label || f}
                          </span>
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {filas.map((fila) => (
                    <tr key={fila.id} className="hover:bg-gray-50">
                      <td className="px-4 py-3 sticky left-0 bg-white hover:bg-gray-50 z-10">
                        <div className="flex items-center gap-2">
                          <div className="w-8 h-8 rounded-full bg-gradient-to-br from-indigo-400 to-purple-600 flex items-center justify-center font-bold text-white text-sm">
                            {fila.name.charAt(0).toUpperCase()}
                          </div>
                          <div>
                            <p className="font-medium text-gray-900">{fila.name}</p>
                            {!fila.active && <span className="text-[10px] text-gray-400">inactivo</span>}
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-center">
                        <span className="px-3 py-1 bg-indigo-100 text-indigo-700 rounded-full font-bold">
                          {fila.total}
                        </span>
                      </td>
                      {fuentesArr.map((f) => {
                        const n = fila.porFuente[f] || 0;
                        return (
                          <td key={f} className="px-3 py-3 text-center">
                            {n > 0 ? (
                              <span className="font-semibold text-gray-700">{n}</span>
                            ) : (
                              <span className="text-gray-300">·</span>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                  {showSinGer && (
                    <tr className="bg-orange-50 hover:bg-orange-100">
                      <td className="px-4 py-3 sticky left-0 bg-orange-50 z-10">
                        <div className="flex items-center gap-2">
                          <div className="w-8 h-8 rounded-full bg-orange-300 flex items-center justify-center text-white font-bold">
                            !
                          </div>
                          <div>
                            <p className="font-medium text-orange-800">Sin {etiquetaNivel.toLowerCase()}</p>
                            <span className="text-[10px] text-orange-600">leads no asignados</span>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-center">
                        <span className="px-3 py-1 bg-orange-200 text-orange-800 rounded-full font-bold">
                          {sinGer.total}
                        </span>
                      </td>
                      {fuentesArr.map((f) => {
                        const n = sinGer.porFuente[f] || 0;
                        return (
                          <td key={f} className="px-3 py-3 text-center">
                            {n > 0 ? (
                              <span className="font-semibold text-orange-700">{n}</span>
                            ) : (
                              <span className="text-orange-200">·</span>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  )}
                </tbody>
                <tfoot>
                  <tr className="bg-gray-100 font-bold">
                    <td className="px-4 py-3 sticky left-0 bg-gray-100 z-10 text-gray-800">TOTAL</td>
                    <td className="px-4 py-3 text-center text-indigo-700">{totalGeneral}</td>
                    {fuentesArr.map((f) => (
                      <td key={f} className="px-3 py-3 text-center text-gray-700">
                        {totalPorFuente[f] || 0}
                      </td>
                    ))}
                  </tr>
                </tfoot>
              </table>
            </div>
          </>
        );
      })()}
    </div>
  </div>
)}

        {/* Sección Usuarios con filtros mejorados */}
        {activeSection === "users" && canManageUsers() && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-2xl sm:text-3xl font-bold text-gray-800">Gestión de Usuarios</h2>
              {canCreateUsers() && (
                <button
                  onClick={openCreateUser}
                  className="flex items-center space-x-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
                >
                  <Plus size={20} />
                  <span>Nuevo Usuario</span>
                </button>
              )}
            </div>

            {/* Barra de búsqueda y filtros para usuarios */}
            <div className="bg-white rounded-xl shadow-lg p-6">
              <div className="flex flex-col lg:flex-row gap-4">
                {/* Búsqueda de texto */}
                <div className="flex-1">
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400" size={20} />
                    <input
                      type="text"
                      placeholder="Buscar por nombre, email, rol o equipo..."
                      value={userSearchText}
                      onChange={(e) => setUserSearchText(e.target.value)}
                      className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                    />
                  </div>
                </div>

                {/* Controles de ordenamiento y filtros */}
                <div className="flex flex-wrap items-center gap-3">
                  <div className="flex items-center space-x-2">
                    <span className="text-sm text-gray-600">Ordenar por:</span>
                    <select
                      value={userSortBy}
                      onChange={(e) => setUserSortBy(e.target.value as typeof userSortBy)}
                      className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500"
                    >
                      <option value="team">Equipo</option>
                      <option value="name">Nombre</option>
                      <option value="role">Rol</option>
                      <option value="performance">Performance</option>
                    </select>
                  </div>

                  <button
                    onClick={() => setShowUserFilters(!showUserFilters)}
                    className={`flex items-center space-x-2 px-4 py-2 rounded-lg border transition-colors ${
                      showUserFilters || getActiveUserFiltersCount() > 0
                        ? "bg-blue-100 border-blue-300 text-blue-700"
                        : "bg-gray-50 border-gray-300 text-gray-700 hover:bg-gray-100"
                    }`}
                  >
                    <Filter size={20} />
                    <span>Filtros</span>
                    {getActiveUserFiltersCount() > 0 && (
                      <span className="bg-blue-500 text-white text-xs rounded-full px-2 py-1 min-w-[20px] text-center">
                        {getActiveUserFiltersCount()}
                      </span>
                    )}
                    <ChevronDown size={16} className={`transition-transform ${showUserFilters ? 'rotate-180' : ''}`} />
                  </button>

                  {getActiveUserFiltersCount() > 0 && (
                    <button
                      onClick={clearUserFilters}
                      className="flex items-center space-x-2 px-4 py-2 bg-red-100 text-red-700 rounded-lg hover:bg-red-200"
                    >
                      <X size={16} />
                      <span>Limpiar</span>
                    </button>
                  )}

                  <div className="text-sm text-gray-600">
                    <span className="font-medium">{getFilteredAndSortedUsers().length}</span> usuarios
                  </div>
                </div>
              </div>

              {/* Panel de filtros expandible */}
              {showUserFilters && (
                <div className="mt-4 pt-4 border-t border-gray-200">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {/* Filtro por equipo/gerente */}
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        <Users size={16} className="inline mr-1" />
                        Equipo
                      </label>
                      <select
                        value={selectedTeamFilter}
                        onChange={(e) => setSelectedTeamFilter(e.target.value)}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                      >
                        <option value="todos">Todos los equipos</option>
                        <option value="sin_equipo">Sin equipo asignado</option>
                        {users
                          .filter((u) => u.role === "gerente" && getVisibleUsers().some((vu) => vu.id === u.id))
                          .map((gerente) => {
                            const teamCount = users.filter((u) => {
                              const teamUserIds = getTeamUserIds(gerente.id.toString());
                              return teamUserIds.includes(u.id) || u.id === gerente.id;
                            }).length;
                            return (
                              <option key={gerente.id} value={gerente.id.toString()}>
                                Equipo {gerente.name} ({teamCount} miembros)
                              </option>
                            );
                          })}
                      </select>
                    </div>

                    {/* Filtro por rol */}
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        <User size={16} className="inline mr-1" />
                        Rol
                      </label>
                      <select
                        value={selectedRoleFilter}
                        onChange={(e) => setSelectedRoleFilter(e.target.value)}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                      >
                        <option value="todos">Todos los roles</option>
                        {Object.entries(roles).map(([key, label]) => {
                          const roleCount = getVisibleUsers().filter((u) => u.role === key).length;
                          if (roleCount === 0) return null;
                          return (
                            <option key={key} value={key}>
                              {label} ({roleCount})
                            </option>
                          );
                        })}
                      </select>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Tabla de usuarios con filtros y ordenamiento */}
            <div className="bg-white rounded-xl shadow-lg overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                        Usuario
                      </th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                        Rol
                      </th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                        Equipo
                      </th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                        Estado
                      </th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                        Performance
                      </th>
                      <th className="px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase">
                        Acciones
                      </th>
                    </tr>
                  </thead>
                  <tbody className="bg-white divide-y divide-gray-200">
                    {getFilteredAndSortedUsers().length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-4 py-8 text-center text-gray-500">
                          {userSearchText.trim() || selectedTeamFilter !== "todos" || selectedRoleFilter !== "todos"
                            ? "No se encontraron usuarios que coincidan con los filtros aplicados"
                            : "No hay usuarios para mostrar"}
                        </td>
                      </tr>
                    ) : (
                      getFilteredAndSortedUsers().map((user) => {
                        const userLeads = leads.filter((l) => l.vendedor === user.id);
                        const userSales = userLeads.filter((l) => esGanada(l.estado)).length;
                        const manager = user.reportsTo ? userById.get(user.reportsTo) : null;

                        return (
                          <tr key={user.id} className="hover:bg-gray-50">
                            <td className="px-4 py-4">
                              <div>
                                <div className="font-medium text-gray-900">{user.name}</div>
                                <div className="text-sm text-gray-500">{user.email}</div>
                              </div>
                            </td>
                            <td className="px-4 py-4">
                              <span className="inline-flex px-2 py-1 text-xs font-semibold rounded-full bg-blue-100 text-blue-800">
                                {roles[user.role] || user.role}
                              </span>
                            </td>
                            <td className="px-4 py-4">
                              <div className="text-sm">
                                {manager ? (
                                  <div>
                                    <span className="font-medium text-gray-900">
                                      Equipo {manager.name}
                                    </span>
                                    <div className="text-xs text-gray-500">
                                      Reporta a: {manager.name} ({roles[manager.role] || manager.role})
                                    </div>
                                  </div>
                                ) : (
                                  <span className="text-gray-500">Sin equipo</span>
                                )}
                              </div>
                            </td>
                            <td className="px-4 py-4">
                              <div className="flex items-center space-x-2">
                                <span
                                  className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full ${
                                    user.active
                                      ? "bg-green-100 text-green-800"
                                      : "bg-red-100 text-red-800"
                                  }`}
                                >
                                  {user.active ? "Activo" : "Inactivo"}
                                </span>
                                <EstadoAcceso u={{ ...(user as UsuarioAcceso), active: true }} />
                                {user.role === "vendedor" && !Number(user.active) && (
                                  <button
                                    onClick={async () => {
                                      try {
                                        const updated = await apiUpdateUser(user.id, { ...user, active: 1 });
                                        setUsers((prev) =>
                                          prev.map((u) => (u.id === user.id ? updated : u))
                                        );
                                        avisar(`${user.name} está activo otra vez y vuelve a recibir leads`, "ok");
                                      } catch (e) {
                                        avisar(mensajeDeError(e, "No se pudo activar el usuario. Probá de nuevo."), "error");
                                      }
                                    }}
                                    className="px-2 py-1 text-xs rounded bg-green-100 text-green-700 hover:bg-green-200"
                                    title="Activar vendedor"
                                  >
                                    Activar
                                  </button>
                                )}
                              </div>
                              {user.role === "vendedor" && !user.active && (
                                <div className="text-xs text-orange-600 mt-1">
                                  No recibe leads nuevos
                                </div>
                              )}
                              {"ultimo_ingreso" in user && (
                                <div className="text-xs text-gray-500 mt-1">Último ingreso: {fechaHora((user as UsuarioAcceso).ultimo_ingreso)}</div>
                              )}
                            </td>
                            <td className="px-4 py-4">
                              {user.role === "vendedor" ? (
                                <div className="text-sm">
                                  <div className="flex items-center space-x-2">
                                    <span>{userLeads.length} leads</span>
                                    <span className="text-gray-400">•</span>
                                    <span className="text-green-600 font-medium">
                                      {userSales} ventas
                                    </span>
                                  </div>
                                  <div className="text-xs text-gray-500">
                                    {userLeads.length > 0
                                      ? `${((userSales / userLeads.length) * 100).toFixed(0)}% conversión`
                                      : "Sin conversión"}
                                  </div>
                                </div>
                              ) : (
                                <span className="text-gray-400">—</span>
                              )}
                            </td>
                            <td className="px-4 py-4">
                              <div className="flex items-center justify-center space-x-2">
                                <button
                                  onClick={() => openEditUser(user)}
                                  className="p-1 text-blue-600 hover:text-blue-800"
                                  title="Editar usuario"
                                >
                                  <Edit3 size={16} />
                                </button>
                                {canManageUsers() && user.id !== currentUser?.id && !["owner", "dueño"].includes(user.role) && !!user.active && (
                                  <button
                                    onClick={() => openDeleteConfirm(user)}
                                    className="p-1 text-red-600 hover:text-red-800"
                                    title="Dar de baja"
                                    aria-label={`Dar de baja a ${user.name}`}
                                  >
                                    <UserX size={16} />
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
    {/* WhatsApp Admin */}
{activeSection === "whatsapp_conexion" && !WHATSAPP_BOT_URL && modulo("whatsapp_bot") && (isOwner() || ["director", "gerente"].includes(rolActual)) && (
  <WhatsAppConexion />
)}
{activeSection === "whatsapp_admin" && !!WHATSAPP_BOT_URL && modulo("whatsapp_bot") && (isOwner() || ["director", "gerente"].includes(rolActual)) && (
  <div className="space-y-6">
    <WhatsAppAdmin
      botApiUrl={WHATSAPP_BOT_URL}
      title={`WhatsApp Admin — ${nombreMarca}`}
      modelos={/fiat/i.test(tenant.config?.marca_default || '') ? MODELOS_FIAT : undefined}
      marca={tenant.config?.marca_default}
    />
  </div>
)}
    {/* Mis Tareas */}
{activeSection === "tareas" && (
  <MisTareas
    tareas={tareasPendientes}
    currentUser={currentUser}
    nombreUsuario={(id: number) => userById.get(id)?.name || `Usuario #${id}`}
    estados={estados}
    onCompletarManual={completarTarea}
    onCompletarRecordatorio={handleToggleRecordatorio}
    onAbrirNotas={abrirNotas}
    onAbrirHistorial={openHistorialModal}
    onAbrirFicha={abrirFicha}
  />
)}
    {/* Configuración del CRM (rubro, etapas, campos, marca...) */}
{activeSection === "facturacion" && (isOwner() || currentUser?.role === "director") && <MiCuentaFacturacion />}
{activeSection === "llamador" && modulo("llamador") && (isOwner() || ["director", "gerente"].includes(rolActual)) && (
  <Suspense fallback={<div className="p-6 text-sm text-gray-500">Cargando…</div>}><LlamadorCRM /></Suspense>
)}
{activeSection === "turnos" && modulo("agenda") && (
  <Suspense fallback={<div className="p-6 text-sm text-gray-500">Cargando…</div>}><TurnosCRM /></Suspense>
)}
{activeSection === "configuracion" && (isOwner() || currentUser?.role === "director") && (
  <Configuracion onMarcaCambiada={recargarTenant} />
)}
    {/* Agente IA */}
{activeSection === "agente" && modulo("agente_ia") && (isOwner() || ["director", "gerente"].includes(rolActual)) && (
  <AgentInbox
    currentUser={currentUser}
    onAbrirLead={(id: number) => {
      const lead = leads.find((l) => l.id === id);
      if (!lead) return false;
      openHistorialModal(lead);
      return true;
    }}
  />
)}
{/* Sección Gestión de Metas */}
{activeSection === "metas" && modulo("metas") && (["supervisor", "gerente", "director", "owner"].includes(rolActual)) && (
  <div className="space-y-6">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 className="text-2xl sm:text-3xl font-bold text-gray-800">🎯 Gestión de Metas</h2>
      <div className="flex flex-wrap items-center gap-2">
        {/* Selector de equipo para owner/director */}
        {["owner", "director"].includes(rolActual) && (
          <select
            value={selectedTeam}
            onChange={(e) => setSelectedTeam(e.target.value)}
            className="px-4 py-2 border border-gray-300 rounded-lg bg-white focus:ring-2 focus:ring-purple-500"
          >
            <option value="todos">📊 Todos los equipos</option>
            {users
              .filter((u) => u.role === "gerente")
              .map((gerente) => (
                <option key={gerente.id} value={gerente.id.toString()}>
                  👔 Equipo {gerente.name}
                </option>
              ))}
          </select>
        )}
        {currentUser?.role === "owner" && (
          <button
            onClick={() => {
              setEditingMeta(null);
              setShowMetasModal(true);
            }}
            className="flex items-center space-x-2 px-4 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700"
          >
            <Plus size={20} />
            <span>Asignar Meta</span>
          </button>
        )}
      </div>
    </div>

    {/* Resumen general del mes actual */}
    <div className="bg-gradient-to-r from-purple-500 to-pink-500 text-white rounded-xl p-6">
      <h3 className="text-xl font-bold mb-4">
        📅 {new Date().toLocaleDateString('es-AR', { month: 'long', year: 'numeric' })}
        {selectedTeam !== "todos" && (
          <span className="text-base font-normal ml-2 opacity-90">
            - Equipo {users.find((u) => u.id.toString() === selectedTeam)?.name}
          </span>
        )}
      </h3>
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        {(() => {
          const mesActual = mesLocal();
          
          // Filtrar metas según el equipo seleccionado
          let metasDelMes = metas.filter(m => m.mes === mesActual);
          
          if (selectedTeam !== "todos") {
            const teamUserIds = getTeamUserIds(selectedTeam);
            metasDelMes = metasDelMes.filter(m => teamUserIds.includes(m.vendedor_id));
          } else if (currentUser?.role === "supervisor") {
            // Supervisor solo ve sus vendedores directos
            const misVendedores = users.filter((u) => 
              u.role === "vendedor" && u.reportsTo === currentUser.id
            ).map((u) => u.id);
            metasDelMes = metasDelMes.filter(m => misVendedores.includes(m.vendedor_id));
          } else if (currentUser?.role === "gerente") {
            // Gerente ve todo su equipo
            const visibleIds = getAccessibleUserIds(currentUser);
            metasDelMes = metasDelMes.filter(m => visibleIds.includes(m.vendedor_id));
          }
          
          const vendedoresConMeta = metasDelMes.length;
          const metasTotalesVentas = metasDelMes.reduce((sum, m) => sum + m.meta_ventas, 0);
          
          let ventasReales = 0;
          metasDelMes.forEach(meta => {
            const progreso = getProgresoMes(meta.vendedor_id);
            ventasReales += progreso.ventas;
          });
          
          const cumplimiento = metasTotalesVentas > 0 
            ? ((ventasReales / metasTotalesVentas) * 100).toFixed(1)
            : '0';

          return (
            <>
              <div className="bg-white bg-opacity-20 rounded-lg p-4">
                <p className="text-sm opacity-90">Vendedores con Meta</p>
                <p className="text-3xl font-bold">{vendedoresConMeta}</p>
              </div>
              <div className="bg-white bg-opacity-20 rounded-lg p-4">
                <p className="text-sm opacity-90">Meta Total Ventas</p>
                <p className="text-3xl font-bold">{metasTotalesVentas}</p>
              </div>
              <div className="bg-white bg-opacity-20 rounded-lg p-4">
                <p className="text-sm opacity-90">Ventas Reales</p>
                <p className="text-3xl font-bold">{ventasReales}</p>
              </div>
              <div className="bg-white bg-opacity-20 rounded-lg p-4">
                <p className="text-sm opacity-90">Cumplimiento</p>
                <p className="text-3xl font-bold">{cumplimiento}%</p>
              </div>
            </>
          );
        })()}
      </div>
    </div>

    {/* Metas organizadas por Gerencia */}
    {(() => {
      const mesActual = mesLocal();
      
      // Determinar qué gerentes mostrar
      let gerentesAMostrar: Usuario[] = [];
      
      if (["owner", "director"].includes(rolActual)) {
        if (selectedTeam === "todos") {
          gerentesAMostrar = users.filter((u) => u.role === "gerente");
        } else {
          const gerente = users.find((u) => u.id.toString() === selectedTeam);
          if (gerente) gerentesAMostrar = [gerente];
        }
      } else if (currentUser?.role === "gerente") {
        gerentesAMostrar = [currentUser];
      } else if (currentUser?.role === "supervisor") {
        // Supervisor solo ve su propia sección, no necesita ver gerentes
        // Se manejará abajo con una vista especial para supervisores
        gerentesAMostrar = [];
      }

      // Vista especial para supervisores (solo sus vendedores directos)
      if (currentUser?.role === "supervisor") {
        const misVendedores = users.filter((u) => 
          u.role === "vendedor" && u.reportsTo === currentUser.id
        );
        
        const metasDeMisVendedores = metas.filter(m => 
          m.mes === mesActual && 
          misVendedores.some((v) => v.id === m.vendedor_id)
        );
        
        const metaTotal = metasDeMisVendedores.reduce((sum, m) => sum + m.meta_ventas, 0);
        let ventasTotal = 0;
        metasDeMisVendedores.forEach(meta => {
          const progreso = getProgresoMes(meta.vendedor_id);
          ventasTotal += progreso.ventas;
        });
        const cumplimiento = metaTotal > 0 
          ? ((ventasTotal / metaTotal) * 100).toFixed(1)
          : '0';
        
        return (
          <div className="bg-white rounded-xl shadow-lg overflow-hidden">
            <div className="bg-gradient-to-r from-purple-600 to-pink-600 text-white p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center space-x-3">
                  <div className="w-12 h-12 bg-white bg-opacity-20 rounded-full flex items-center justify-center">
                    <span className="text-xl font-bold">
                      {currentUser.name.split(' ').map((n: string) => n[0]).join('').toUpperCase().substring(0, 2)}
                    </span>
                  </div>
                  <div>
                    <h3 className="text-xl font-bold">Mi Equipo</h3>
                    <p className="text-sm opacity-90">
                      {misVendedores.length} vendedor{misVendedores.length !== 1 ? 'es' : ''}
                    </p>
                  </div>
                </div>
                <div className="text-right">
                  <div className="flex items-center space-x-4">
                    <div>
                      <p className="text-sm opacity-90">Meta Total</p>
                      <p className="text-2xl font-bold">{ventasTotal}/{metaTotal}</p>
                    </div>
                    <div className={`w-16 h-16 rounded-full flex items-center justify-center ${
                      parseFloat(cumplimiento) >= 100 ? 'bg-green-400' :
                      parseFloat(cumplimiento) >= 70 ? 'bg-yellow-400' :
                      'bg-red-400'
                    }`}>
                      <span className="text-lg font-bold text-white">{cumplimiento}%</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
            
            <div className="p-4">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-gray-200">
                    <th className="text-left py-2 text-sm font-semibold text-gray-600">Vendedor</th>
                    <th className="text-center py-2 text-sm font-semibold text-gray-600">Meta</th>
                    <th className="text-center py-2 text-sm font-semibold text-gray-600">Ventas</th>
                    <th className="text-center py-2 text-sm font-semibold text-gray-600">%</th>
                    <th className="text-right py-2 text-sm font-semibold text-gray-600">Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {misVendedores.map((vendedor) => {
                    const meta = metas.find(m => 
                      m.vendedor_id === vendedor.id && m.mes === mesActual
                    );
                    const progreso = getProgresoMes(vendedor.id);
                    const porcentaje = meta?.meta_ventas 
                      ? ((progreso.ventas / meta.meta_ventas) * 100).toFixed(0)
                      : '0';
                    
                    return (
                      <tr key={vendedor.id} className="border-b border-gray-100 hover:bg-gray-50">
                        <td className="py-3">
                          <div className="flex items-center space-x-2">
                            <div className="w-8 h-8 bg-blue-500 rounded-full flex items-center justify-center">
                              <span className="text-white font-bold text-xs">
                                {vendedor.name.split(' ').map((n: string) => n[0]).join('').toUpperCase().substring(0, 2)}
                              </span>
                            </div>
                            <span className="font-medium">{vendedor.name}</span>
                          </div>
                        </td>
                        <td className="text-center py-3">
                          {meta ? (
                            <span className="font-bold text-purple-700">{meta.meta_ventas}</span>
                          ) : (
                            <span className="text-gray-400">Sin meta</span>
                          )}
                        </td>
                        <td className="text-center py-3 font-bold">{progreso.ventas}</td>
                        <td className="text-center py-3">
                          <span className={`px-2 py-1 rounded-full text-xs font-bold ${
                            parseInt(porcentaje) >= 100 ? 'bg-green-100 text-green-700' :
                            parseInt(porcentaje) >= 70 ? 'bg-yellow-100 text-yellow-700' :
                            'bg-red-100 text-red-700'
                          }`}>
                            {porcentaje}%
                          </span>
                        </td>
                        <td className="text-right py-3">
                          {/* El supervisor carga las metas de su equipo (el backend valida que sea de su equipo) */}
                          <button
                            onClick={() => {
                              setEditingMeta(meta || { id: 0, vendedor_id: vendedor.id, mes: mesActual, meta_ventas: 0, meta_leads: 0 });
                              setShowMetasModal(true);
                            }}
                            className="text-purple-600 hover:text-purple-800 text-sm"
                          >
                            {meta ? 'Editar' : 'Asignar'}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              
              {misVendedores.length === 0 && (
                <div className="text-center py-8 text-gray-500">
                  No tenés vendedores asignados
                </div>
              )}
            </div>
          </div>
        );
      }
      
      return gerentesAMostrar.map((gerente) => {
        // Obtener todos los vendedores de este gerente (incluyendo los de supervisores)
        const descendientes = getDescendantUserIds(gerente.id, childrenIndex);
        const vendedoresDelEquipo = users.filter((u) => 
          u.role === "vendedor" && descendientes.includes(u.id)
        );

        // Calcular estadísticas del equipo
        const metasDelEquipo = metas.filter(m => 
          m.mes === mesActual && 
          vendedoresDelEquipo.some((v) => v.id === m.vendedor_id)
        );
        
        const metaTotalEquipo = metasDelEquipo.reduce((sum, m) => sum + m.meta_ventas, 0);
        let ventasEquipo = 0;
        metasDelEquipo.forEach(meta => {
          const progreso = getProgresoMes(meta.vendedor_id);
          ventasEquipo += progreso.ventas;
        });
        const cumplimientoEquipo = metaTotalEquipo > 0 
          ? ((ventasEquipo / metaTotalEquipo) * 100).toFixed(1)
          : '0';

        // Agrupar vendedores por supervisor
        const supervisores = users.filter((u) => 
          u.role === "supervisor" && u.reportsTo === gerente.id
        );

        return (
          <div key={gerente.id} className="bg-white rounded-xl shadow-lg overflow-hidden mb-6">
            {/* Header del equipo */}
            <div className="bg-gradient-to-r from-blue-600 to-purple-600 text-white p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center space-x-3">
                  <div className="w-12 h-12 bg-white bg-opacity-20 rounded-full flex items-center justify-center">
                    <span className="text-xl font-bold">
                      {gerente.name.split(' ').map((n: string) => n[0]).join('').toUpperCase().substring(0, 2)}
                    </span>
                  </div>
                  <div>
                    <h3 className="text-xl font-bold">Equipo {gerente.name}</h3>
                    <p className="text-sm opacity-90">
                      {vendedoresDelEquipo.length} vendedor{vendedoresDelEquipo.length !== 1 ? 'es' : ''} • 
                      {supervisores.length} supervisor{supervisores.length !== 1 ? 'es' : ''}
                    </p>
                  </div>
                </div>
                <div className="text-right">
                  <div className="flex items-center space-x-4">
                    <div>
                      <p className="text-sm opacity-90">Meta del Equipo</p>
                      <p className="text-2xl font-bold">{ventasEquipo}/{metaTotalEquipo}</p>
                    </div>
                    <div className={`w-16 h-16 rounded-full flex items-center justify-center ${
                      parseFloat(cumplimientoEquipo) >= 100 ? 'bg-green-400' :
                      parseFloat(cumplimientoEquipo) >= 70 ? 'bg-yellow-400' :
                      'bg-red-400'
                    }`}>
                      <span className="text-lg font-bold text-white">{cumplimientoEquipo}%</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Contenido del equipo */}
            <div className="p-4">
              {/* Si hay supervisores, agrupar por supervisor */}
              {supervisores.length > 0 ? (
                <div className="space-y-4">
                  {supervisores.map((supervisor) => {
                    const vendedoresDelSupervisor = users.filter((u) => 
                      u.role === "vendedor" && u.reportsTo === supervisor.id
                    );

                    if (vendedoresDelSupervisor.length === 0) return null;

                    // Calcular estadísticas del supervisor
                    const metasDelSupervisor = metas.filter(m => 
                      m.mes === mesActual && 
                      vendedoresDelSupervisor.some((v) => v.id === m.vendedor_id)
                    );
                    const metaTotalSup = metasDelSupervisor.reduce((sum, m) => sum + m.meta_ventas, 0);
                    let ventasSup = 0;
                    metasDelSupervisor.forEach(meta => {
                      const progreso = getProgresoMes(meta.vendedor_id);
                      ventasSup += progreso.ventas;
                    });

                    return (
                      <div key={supervisor.id} className="border border-gray-200 rounded-lg overflow-hidden">
                        {/* Header del supervisor */}
                        <div className="bg-gray-100 px-4 py-3 flex items-center justify-between">
                          <div className="flex items-center space-x-2">
                            <div className="w-8 h-8 bg-purple-500 rounded-full flex items-center justify-center">
                              <span className="text-white font-bold text-xs">
                                {supervisor.name.split(' ').map((n: string) => n[0]).join('').toUpperCase().substring(0, 2)}
                              </span>
                            </div>
                            <div>
                              <p className="font-semibold text-gray-900">{supervisor.name}</p>
                              <p className="text-xs text-gray-600">Supervisor • {vendedoresDelSupervisor.length} vendedores</p>
                            </div>
                          </div>
                          <div className="text-right">
                            <p className="text-sm font-bold text-purple-700">
                              {ventasSup}/{metaTotalSup} ventas
                            </p>
                          </div>
                        </div>

                        {/* Tabla de vendedores del supervisor */}
                        <table className="w-full">
                          <thead className="bg-gray-50 text-xs">
                            <tr>
                              <th className="px-4 py-2 text-left font-medium text-gray-500">Vendedor</th>
                              <th className="px-4 py-2 text-center font-medium text-gray-500">Meta Ventas</th>
                              <th className="px-4 py-2 text-center font-medium text-gray-500">Ventas</th>
                              <th className="px-4 py-2 text-center font-medium text-gray-500">Progreso</th>
                              <th className="px-4 py-2 text-center font-medium text-gray-500">Meta Leads</th>
                              <th className="px-4 py-2 text-center font-medium text-gray-500">Leads</th>
                              <th className="px-4 py-2 text-center font-medium text-gray-500">Acciones</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-gray-100">
                            {vendedoresDelSupervisor.map((vendedor) => {
                              const meta = metas.find(m => m.vendedor_id === vendedor.id && m.mes === mesActual);
                              const progreso = getProgresoMes(vendedor.id);
                              const porcentajeVentas = meta && meta.meta_ventas > 0
                                ? Math.min((progreso.ventas / meta.meta_ventas) * 100, 100)
                                : 0;
                              const cumpleMeta = meta && progreso.ventas >= meta.meta_ventas;

                              return (
                                <tr key={vendedor.id} className={cumpleMeta ? 'bg-green-50' : ''}>
                                  <td className="px-4 py-3">
                                    <div className="flex items-center space-x-2">
                                      <div className={`w-2 h-2 rounded-full ${vendedor.active ? 'bg-green-500' : 'bg-red-500'}`}></div>
                                      <span className="font-medium text-gray-900">{vendedor.name}</span>
                                      {!vendedor.active && <span className="text-xs text-red-600">(Inactivo)</span>}
                                    </div>
                                  </td>
                                  <td className="px-4 py-3 text-center">
                                    {meta ? (
                                      <span className="text-lg font-bold text-purple-600">{meta.meta_ventas}</span>
                                    ) : (
                                      <span className="text-gray-400 text-sm">Sin meta</span>
                                    )}
                                  </td>
                                  <td className="px-4 py-3 text-center">
                                    <span className={`text-lg font-bold ${cumpleMeta ? 'text-green-600' : 'text-gray-900'}`}>
                                      {progreso.ventas}
                                    </span>
                                    {cumpleMeta && <span className="ml-1">✅</span>}
                                  </td>
                                  <td className="px-4 py-3">
                                    {meta ? (
                                      <div className="w-full">
                                        <div className="w-full bg-gray-200 rounded-full h-2 mb-1">
                                          <div
                                            className={`h-2 rounded-full transition-all ${
                                              cumpleMeta ? 'bg-green-500' : 'bg-purple-500'
                                            }`}
                                            style={{ width: `${porcentajeVentas}%` }}
                                          />
                                        </div>
                                        <p className="text-xs text-center text-gray-600">{porcentajeVentas.toFixed(0)}%</p>
                                      </div>
                                    ) : (
                                      <span className="text-gray-400 text-sm">-</span>
                                    )}
                                  </td>
                                  <td className="px-4 py-3 text-center">
                                    {meta ? (
                                      <span className="text-lg font-bold text-blue-600">{meta.meta_leads}</span>
                                    ) : (
                                      <span className="text-gray-400 text-sm">Sin meta</span>
                                    )}
                                  </td>
                                  <td className="px-4 py-3 text-center">
                                    <span className="text-lg font-bold text-gray-900">{progreso.leads}</span>
                                  </td>
                                  <td className="px-4 py-3 text-center">
                                    <div className="flex items-center justify-center space-x-1">
                                      <button
                                        onClick={() => {
                                          if (meta) {
                                            setEditingMeta(meta);
                                          } else {
                                            const nuevaMeta = {
                                              id: 0,
                                              vendedor_id: vendedor.id,
                                              mes: mesActual,
                                              meta_ventas: 0,
                                              meta_leads: 0,
                                            } as Meta;
                                            setEditingMeta(nuevaMeta);
                                          }
                                          setShowMetasModal(true);
                                        }}
                                        className={`px-2 py-1 text-xs rounded ${
                                          meta
                                            ? 'bg-blue-100 text-blue-700 hover:bg-blue-200'
                                            : 'bg-purple-100 text-purple-700 hover:bg-purple-200'
                                        }`}
                                      >
                                        {meta ? <><Edit3 size={10} className="inline mr-1" />Editar</> : <><Plus size={10} className="inline mr-1" />Asignar</>}
                                      </button>
                                      {meta && (
                                        <button
                                          onClick={async () => {
                                            if (!(await confirmar({ titulo: `¿Eliminar meta de ${vendedor.name}?`, confirmarTexto: 'Eliminar', peligro: true }))) return;
                                            try {
                                              await apiDeleteMeta(meta.id);
                                              setMetas(prev => prev.filter(m => m.id !== meta.id));
                                            } catch (error) {
                                              avisar(mensajeDeError(error, 'Error al eliminar'));
                                            }
                                          }}
                                          className="px-2 py-1 text-xs rounded bg-red-100 text-red-700 hover:bg-red-200"
                                        >
                                          <Trash2 size={10} />
                                        </button>
                                      )}
                                    </div>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    );
                  })}

                  {/* Vendedores que reportan directamente al gerente */}
                  {(() => {
                    const vendedoresDirectos = users.filter((u) => 
                      u.role === "vendedor" && u.reportsTo === gerente.id
                    );

                    if (vendedoresDirectos.length === 0) return null;

                    return (
                      <div className="border border-gray-200 rounded-lg overflow-hidden">
                        <div className="bg-gray-100 px-4 py-3">
                          <p className="font-semibold text-gray-900">Vendedores Directos del Gerente</p>
                          <p className="text-xs text-gray-600">{vendedoresDirectos.length} vendedores</p>
                        </div>
                        <table className="w-full">
                          <thead className="bg-gray-50 text-xs">
                            <tr>
                              <th className="px-4 py-2 text-left font-medium text-gray-500">Vendedor</th>
                              <th className="px-4 py-2 text-center font-medium text-gray-500">Meta Ventas</th>
                              <th className="px-4 py-2 text-center font-medium text-gray-500">Ventas</th>
                              <th className="px-4 py-2 text-center font-medium text-gray-500">Progreso</th>
                              <th className="px-4 py-2 text-center font-medium text-gray-500">Meta Leads</th>
                              <th className="px-4 py-2 text-center font-medium text-gray-500">Leads</th>
                              <th className="px-4 py-2 text-center font-medium text-gray-500">Acciones</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-gray-100">
                            {vendedoresDirectos.map((vendedor) => {
                              const meta = metas.find(m => m.vendedor_id === vendedor.id && m.mes === mesActual);
                              const progreso = getProgresoMes(vendedor.id);
                              const porcentajeVentas = meta && meta.meta_ventas > 0
                                ? Math.min((progreso.ventas / meta.meta_ventas) * 100, 100)
                                : 0;
                              const cumpleMeta = meta && progreso.ventas >= meta.meta_ventas;

                              return (
                                <tr key={vendedor.id} className={cumpleMeta ? 'bg-green-50' : ''}>
                                  <td className="px-4 py-3">
                                    <div className="flex items-center space-x-2">
                                      <div className={`w-2 h-2 rounded-full ${vendedor.active ? 'bg-green-500' : 'bg-red-500'}`}></div>
                                      <span className="font-medium text-gray-900">{vendedor.name}</span>
                                    </div>
                                  </td>
                                  <td className="px-4 py-3 text-center">
                                    {meta ? (
                                      <span className="text-lg font-bold text-purple-600">{meta.meta_ventas}</span>
                                    ) : (
                                      <span className="text-gray-400 text-sm">Sin meta</span>
                                    )}
                                  </td>
                                  <td className="px-4 py-3 text-center">
                                    <span className={`text-lg font-bold ${cumpleMeta ? 'text-green-600' : 'text-gray-900'}`}>
                                      {progreso.ventas}
                                    </span>
                                    {cumpleMeta && <span className="ml-1">✅</span>}
                                  </td>
                                  <td className="px-4 py-3">
                                    {meta ? (
                                      <div className="w-full">
                                        <div className="w-full bg-gray-200 rounded-full h-2 mb-1">
                                          <div
                                            className={`h-2 rounded-full transition-all ${
                                              cumpleMeta ? 'bg-green-500' : 'bg-purple-500'
                                            }`}
                                            style={{ width: `${porcentajeVentas}%` }}
                                          />
                                        </div>
                                        <p className="text-xs text-center text-gray-600">{porcentajeVentas.toFixed(0)}%</p>
                                      </div>
                                    ) : (
                                      <span className="text-gray-400 text-sm">-</span>
                                    )}
                                  </td>
                                  <td className="px-4 py-3 text-center">
                                    {meta ? (
                                      <span className="text-lg font-bold text-blue-600">{meta.meta_leads}</span>
                                    ) : (
                                      <span className="text-gray-400 text-sm">Sin meta</span>
                                    )}
                                  </td>
                                  <td className="px-4 py-3 text-center">
                                    <span className="text-lg font-bold text-gray-900">{progreso.leads}</span>
                                  </td>
                                  <td className="px-4 py-3 text-center">
                                    <div className="flex items-center justify-center space-x-1">
                                      <button
                                        onClick={() => {
                                          if (meta) {
                                            setEditingMeta(meta);
                                          } else {
                                            const nuevaMeta = {
                                              id: 0,
                                              vendedor_id: vendedor.id,
                                              mes: mesActual,
                                              meta_ventas: 0,
                                              meta_leads: 0,
                                            } as Meta;
                                            setEditingMeta(nuevaMeta);
                                          }
                                          setShowMetasModal(true);
                                        }}
                                        className={`px-2 py-1 text-xs rounded ${
                                          meta
                                            ? 'bg-blue-100 text-blue-700 hover:bg-blue-200'
                                            : 'bg-purple-100 text-purple-700 hover:bg-purple-200'
                                        }`}
                                      >
                                        {meta ? <><Edit3 size={10} className="inline mr-1" />Editar</> : <><Plus size={10} className="inline mr-1" />Asignar</>}
                                      </button>
                                      {meta && (
                                        <button
                                          onClick={async () => {
                                            if (!(await confirmar({ titulo: `¿Eliminar meta de ${vendedor.name}?`, confirmarTexto: 'Eliminar', peligro: true }))) return;
                                            try {
                                              await apiDeleteMeta(meta.id);
                                              setMetas(prev => prev.filter(m => m.id !== meta.id));
                                            } catch (error) {
                                              avisar(mensajeDeError(error, 'Error al eliminar'));
                                            }
                                          }}
                                          className="px-2 py-1 text-xs rounded bg-red-100 text-red-700 hover:bg-red-200"
                                        >
                                          <Trash2 size={10} />
                                        </button>
                                      )}
                                    </div>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    );
                  })()}
                </div>
              ) : (
                /* Si no hay supervisores, mostrar vendedores directos */
                <table className="w-full">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Vendedor</th>
                      <th className="px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase">Meta Ventas</th>
                      <th className="px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase">Ventas</th>
                      <th className="px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase">Progreso</th>
                      <th className="px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase">Meta Leads</th>
                      <th className="px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase">Leads</th>
                      <th className="px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase">Acciones</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-200">
                    {vendedoresDelEquipo.map((vendedor) => {
                      const meta = metas.find(m => m.vendedor_id === vendedor.id && m.mes === mesActual);
                      const progreso = getProgresoMes(vendedor.id);
                      const porcentajeVentas = meta && meta.meta_ventas > 0
                        ? Math.min((progreso.ventas / meta.meta_ventas) * 100, 100)
                        : 0;
                      const cumpleMeta = meta && progreso.ventas >= meta.meta_ventas;

                      return (
                        <tr key={vendedor.id} className={cumpleMeta ? 'bg-green-50' : ''}>
                          <td className="px-4 py-3">
                            <div className="flex items-center space-x-2">
                              <div className={`w-2 h-2 rounded-full ${vendedor.active ? 'bg-green-500' : 'bg-red-500'}`}></div>
                              <span className="font-medium text-gray-900">{vendedor.name}</span>
                            </div>
                          </td>
                          <td className="px-4 py-3 text-center">
                            {meta ? (
                              <span className="text-lg font-bold text-purple-600">{meta.meta_ventas}</span>
                            ) : (
                              <span className="text-gray-400 text-sm">Sin meta</span>
                            )}
                          </td>
                          <td className="px-4 py-3 text-center">
                            <span className={`text-lg font-bold ${cumpleMeta ? 'text-green-600' : 'text-gray-900'}`}>
                              {progreso.ventas}
                            </span>
                            {cumpleMeta && <span className="ml-1">✅</span>}
                          </td>
                          <td className="px-4 py-3">
                            {meta ? (
                              <div className="w-full">
                                <div className="w-full bg-gray-200 rounded-full h-2 mb-1">
                                  <div
                                    className={`h-2 rounded-full transition-all ${
                                      cumpleMeta ? 'bg-green-500' : 'bg-purple-500'
                                    }`}
                                    style={{ width: `${porcentajeVentas}%` }}
                                  />
                                </div>
                                <p className="text-xs text-center text-gray-600">{porcentajeVentas.toFixed(0)}%</p>
                              </div>
                            ) : (
                              <span className="text-gray-400 text-sm">-</span>
                            )}
                          </td>
                          <td className="px-4 py-3 text-center">
                            {meta ? (
                              <span className="text-lg font-bold text-blue-600">{meta.meta_leads}</span>
                            ) : (
                              <span className="text-gray-400 text-sm">Sin meta</span>
                            )}
                          </td>
                          <td className="px-4 py-3 text-center">
                            <span className="text-lg font-bold text-gray-900">{progreso.leads}</span>
                          </td>
                          <td className="px-4 py-3 text-center">
                            <div className="flex items-center justify-center space-x-1">
                              <button
                                onClick={() => {
                                  if (meta) {
                                    setEditingMeta(meta);
                                  } else {
                                    const nuevaMeta = {
                                      id: 0,
                                      vendedor_id: vendedor.id,
                                      mes: mesActual,
                                      meta_ventas: 0,
                                      meta_leads: 0,
                                    } as Meta;
                                    setEditingMeta(nuevaMeta);
                                  }
                                  setShowMetasModal(true);
                                }}
                                className={`px-2 py-1 text-xs rounded ${
                                  meta
                                    ? 'bg-blue-100 text-blue-700 hover:bg-blue-200'
                                    : 'bg-purple-100 text-purple-700 hover:bg-purple-200'
                                }`}
                              >
                                {meta ? <><Edit3 size={10} className="inline mr-1" />Editar</> : <><Plus size={10} className="inline mr-1" />Asignar</>}
                              </button>
                              {meta && (
                                <button
                                  onClick={async () => {
                                    if (!(await confirmar({ titulo: `¿Eliminar meta de ${vendedor.name}?`, confirmarTexto: 'Eliminar', peligro: true }))) return;
                                    try {
                                      await apiDeleteMeta(meta.id);
                                      setMetas(prev => prev.filter(m => m.id !== meta.id));
                                    } catch (error) {
                                      avisar(mensajeDeError(error, 'Error al eliminar'));
                                    }
                                  }}
                                  className="px-2 py-1 text-xs rounded bg-red-100 text-red-700 hover:bg-red-200"
                                >
                                  <Trash2 size={10} />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}

              {vendedoresDelEquipo.length === 0 && (
                <div className="text-center py-8 text-gray-500">
                  No hay vendedores en este equipo
                </div>
              )}
            </div>
          </div>
        );
      });
    })()}

    {/* Histórico de meses anteriores */}
    <div className="bg-white rounded-xl shadow-lg p-6">
      <h3 className="text-xl font-semibold text-gray-800 mb-4">
        📊 Histórico de Cumplimiento por Equipo
      </h3>
      
      <div className="space-y-4">
        {(() => {
          const mesesAnteriores = [];
          for (let i = 1; i <= 3; i++) {
            const fecha = new Date();
            fecha.setMonth(fecha.getMonth() - i);
            mesesAnteriores.push(mesLocal(fecha));
          }
          
          return mesesAnteriores.map(mes => {
            // Filtrar según permisos
            let metasDelMes = metas.filter(m => m.mes === mes);
            
            if (selectedTeam !== "todos") {
              const teamUserIds = getTeamUserIds(selectedTeam);
              metasDelMes = metasDelMes.filter(m => teamUserIds.includes(m.vendedor_id));
            } else if (!["owner", "director"].includes(rolActual)) {
              const visibleIds = getAccessibleUserIds(currentUser);
              metasDelMes = metasDelMes.filter(m => visibleIds.includes(m.vendedor_id));
            }
            
            if (metasDelMes.length === 0) return null;
            
            const vendedoresQueCumplieron = metasDelMes.filter(meta => {
              return getProgresoMes(meta.vendedor_id, mes).ventas >= meta.meta_ventas;
            }).length;
            
            const porcentajeCumplimiento = metasDelMes.length > 0
              ? ((vendedoresQueCumplieron / metasDelMes.length) * 100).toFixed(0)
              : '0';
            
            return (
              <div key={mes} className="border border-gray-200 rounded-lg p-4">
                <div className="flex items-center justify-between mb-2">
                  <h4 className="font-semibold text-gray-900">
                    {new Date(mes + '-01').toLocaleDateString('es-AR', { 
                      month: 'long', 
                      year: 'numeric' 
                    })}
                  </h4>
                  <span className={`px-3 py-1 rounded-full text-sm font-medium ${
                    parseInt(porcentajeCumplimiento) >= 80
                      ? 'bg-green-100 text-green-800'
                      : parseInt(porcentajeCumplimiento) >= 50
                      ? 'bg-yellow-100 text-yellow-800'
                      : 'bg-red-100 text-red-800'
                  }`}>
                    {porcentajeCumplimiento}% cumplimiento
                  </span>
                </div>
                <p className="text-sm text-gray-600">
                  {vendedoresQueCumplieron} de {metasDelMes.length} vendedores cumplieron su meta
                </p>
              </div>
            );
          });
        })()}
      </div>
    </div>
  </div>
)}

         {/* MODALES */}
        
        {/* Modal de Confirmación para Eliminar Lead */}
        {showDeleteLeadConfirmModal && leadToDelete && (
          <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
            <Dialogo onClose={() => setShowDeleteLeadConfirmModal(false)} etiqueta="Eliminar lead" className="bg-white rounded-xl p-6 w-full max-w-md">
              <div className="flex items-center mb-6">
                <div className="bg-red-100 p-3 rounded-full mr-4">
                  <Trash2 className="h-6 w-6 text-red-600" />
                </div>
                <div>
                  <h3 className="text-lg font-semibold text-gray-800">
                    Eliminar Lead
                  </h3>
                  <p className="text-sm text-gray-600">
                    Esta acción no se puede deshacer
                  </p>
                </div>
              </div>

              <div className="bg-gray-50 rounded-lg p-4 mb-6">
                <h4 className="font-medium text-gray-800 mb-2">Lead a eliminar:</h4>
                <div className="text-sm space-y-1">
                  <div><strong>Cliente:</strong> {leadToDelete.nombre}</div>
                  <div><strong>Teléfono:</strong> {showPhone(leadToDelete.telefono)}</div>
                  <div><strong>{voc('item')}:</strong> {leadToDelete.modelo}</div>
                  <div><strong>Estado:</strong> {estados[leadToDelete.estado]?.label || leadToDelete.estado}</div>
                  <div><strong>Vendedor:</strong> {leadToDelete.vendedor ? userById.get(leadToDelete.vendedor)?.name : 'Sin asignar'}</div>
                  {leadToDelete.created_by && (
                    <div><strong>Creado por:</strong> {userById.get(leadToDelete.created_by)?.name || 'Usuario eliminado'}</div>
                  )}
                </div>
              </div>

              <div className="bg-red-50 border border-red-200 rounded-lg p-4 mb-6">
                <div className="flex">
                  <div className="flex-shrink-0">
                    <Bell className="h-5 w-5 text-red-400" />
                  </div>
                  <div className="ml-3">
                    <h4 className="text-sm font-medium text-red-800">
                      Atención - Eliminación Permanente
                    </h4>
                    <div className="mt-2 text-sm text-red-700">
                      <ul className="list-disc pl-5 space-y-1">
                        <li>El lead se eliminará permanentemente del sistema</li>
                        <li>Se perderán todos los datos y el historial</li>
                        <li>Esta acción no se puede revertir</li>
                        <li>El vendedor asignado perderá el acceso al lead</li>
                      </ul>
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex space-x-3">
                <button
                  onClick={confirmDeleteLead}
                  className="flex-1 px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 font-medium"
                >
                  Sí, Eliminar Lead
                </button>
                <button
                  onClick={() => {
                    setShowDeleteLeadConfirmModal(false);
                    setLeadToDelete(null);
                  }}
                  className="flex-1 px-4 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50"
                >
                  Cancelar
                </button>
              </div>
            </Dialogo>
          </div>
        )}

        {/* Dar de baja un usuario: muestra qué pasa con sus leads y su equipo antes de confirmar */}
        {showDeleteConfirmModal && userToDelete && (
          <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4" onClick={cerrarBaja}>
            <Dialogo onClose={cerrarBaja} etiqueta="Dar de baja" aria-labelledby="baja-titulo" className="bg-white rounded-xl p-6 w-full max-w-md" onClick={(e) => e.stopPropagation()}>
              <div className="flex items-center mb-4">
                <div className="bg-red-100 p-3 rounded-full mr-4">
                  <UserX className="h-6 w-6 text-red-600" />
                </div>
                <div>
                  <h3 id="baja-titulo" className="text-lg font-semibold text-gray-800">Dar de baja a {userToDelete.name}</h3>
                  <p className="text-sm text-gray-600">{roles[userToDelete.role] || userToDelete.role} · {userToDelete.email}</p>
                </div>
              </div>

              {!bajaPrevia ? (
                <p className="text-sm text-gray-500 py-6 text-center">Revisando sus leads y su equipo…</p>
              ) : (
                <ul className="bg-gray-50 rounded-lg p-4 mb-5 text-sm text-gray-700 space-y-2 list-disc pl-8">
                  <li>No va a poder entrar más y se cierra su sesión abierta.</li>
                  <li>
                    {bajaPrevia.leads_abiertos
                      ? `Sus ${bajaPrevia.leads_abiertos} ${bajaPrevia.leads_abiertos === 1 ? "lead abierto se pasa" : "leads abiertos se reparten"} automáticamente entre los vendedores disponibles, y a cada uno le llega un aviso.`
                      : "No tiene leads abiertos para repartir."}
                  </li>
                  {bajaPrevia.leads_cerrados > 0 && (
                    <li>Sus {bajaPrevia.leads_cerrados} leads cerrados (ventas y perdidos) quedan a su nombre para los reportes.</li>
                  )}
                  {bajaPrevia.subordinados > 0 && (
                    <li>Las {bajaPrevia.subordinados} personas a su cargo pasan a reportarle a su jefe.</li>
                  )}
                  <li>Se puede reactivar después desde "Editar usuario".</li>
                </ul>
              )}

              <div className="flex flex-col-reverse sm:flex-row gap-3">
                <button
                  onClick={cerrarBaja}
                  disabled={dandoDeBaja}
                  className="flex-1 px-4 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50 disabled:opacity-50"
                >
                  Cancelar
                </button>
                <button
                  onClick={confirmDeleteUser}
                  disabled={!bajaPrevia || dandoDeBaja}
                  className="flex-1 px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 font-medium disabled:opacity-50"
                >
                  {dandoDeBaja ? "Dando de baja…" : "Dar de baja"}
                </button>
              </div>
            </Dialogo>
          </div>
        )}

        {/* Modal: Reasignación de Lead */}
        {showReassignModal && leadToReassign && (
          <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
            <Dialogo onClose={() => setShowReassignModal(false)} etiqueta="Reasignar lead" className="bg-white rounded-xl p-6 w-full max-w-2xl">
              <div className="flex justify-between items-center mb-6">
                <h3 className="text-xl font-semibold text-gray-800">
                  Reasignar Lead - {leadToReassign.nombre}
                </h3>
                <button
                  onClick={() => {
                    setShowReassignModal(false);
                    setLeadToReassign(null);
                    setSelectedVendorForReassign(null);
                  }}
                >
                  <X size={24} className="text-gray-600" />
                </button>
              </div>

              <div className="mb-6">
                <div className="bg-gray-50 rounded-lg p-4 mb-4">
                  <h4 className="font-medium text-gray-800 mb-2">Información del Lead</h4>
                  <div className="grid grid-cols-2 gap-4 text-sm">
                    <div>
                      <span className="font-medium text-gray-600">Cliente:</span>{" "}
                      {leadToReassign.nombre}
                    </div>
                    <div>
                      <span className="font-medium text-gray-600">Teléfono:</span>{" "}
                      {showPhone(leadToReassign.telefono)}
                    </div>
                    <div>
                      <span className="font-medium text-gray-600">{voc('item')}:</span>{" "}
                      {leadToReassign.modelo}
                    </div>
                    <div>
                      <span className="font-medium text-gray-600">Estado:</span>
                      <span
                        className={`ml-2 px-2 py-1 rounded-full text-xs font-medium text-white ${estados[leadToReassign.estado]?.color || "bg-gray-500"}`}
                      >
                        {estados[leadToReassign.estado]?.label || "Desconocido"}
                      </span>
                    </div>
                    <div>
                      <span className="font-medium text-gray-600">Fuente:</span>
                      <span className="ml-2">
                        {fuentes[leadToReassign.fuente as string]?.icon || "❓"}{" "}
                        {fuentes[leadToReassign.fuente as string]?.label ||
                          String(leadToReassign.fuente)}
                      </span>
                    </div>
                    <div>
                      <span className="font-medium text-gray-600">Vendedor actual:</span>{" "}
                      {leadToReassign.vendedor
                        ? userById.get(leadToReassign.vendedor)?.name
                        : "Sin asignar"}
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-3">
                    Seleccionar nuevo vendedor (solo vendedores activos)
                  </label>
                  <div className="space-y-2 max-h-64 overflow-y-auto">
                    {/* Opción para no asignar */}
                    <div
                      onClick={() => setSelectedVendorForReassign(null)}
                      className={`p-3 border rounded-lg cursor-pointer transition-colors ${
                        selectedVendorForReassign === null
                          ? "border-blue-500 bg-blue-50"
                          : "border-gray-200 hover:bg-gray-50"
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center space-x-3">
                          <div className="w-10 h-10 bg-gray-400 rounded-full flex items-center justify-center">
                            <span className="text-white font-medium text-sm">--</span>
                          </div>
                          <div>
                            <p className="font-medium text-gray-900">Sin asignar</p>
                            <p className="text-sm text-gray-500">
                              Dejar el lead sin vendedor asignado
                            </p>
                          </div>
                        </div>
                        {selectedVendorForReassign === null && (
                          <div className="w-4 h-4 bg-blue-500 rounded-full flex items-center justify-center">
                            <div className="w-2 h-2 bg-white rounded-full"></div>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Lista de vendedores disponibles */}
                    {getAvailableVendorsForReassign().map((vendedor) => {
                      const vendedorLeads = leads.filter((l) => l.vendedor === vendedor.id);
                      const vendedorVentas = vendedorLeads.filter(
                        (l) => esGanada(l.estado)
                      ).length;
                      const conversion =
                        vendedorLeads.length > 0
                          ? ((vendedorVentas / vendedorLeads.length) * 100).toFixed(0)
                          : "0";

                      return (
                        <div
                          key={vendedor.id}
                          onClick={() => setSelectedVendorForReassign(vendedor.id)}
                          className={`p-3 border rounded-lg cursor-pointer transition-colors ${
                            selectedVendorForReassign === vendedor.id
                              ? "border-blue-500 bg-blue-50"
                              : "border-gray-200 hover:bg-gray-50"
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-3">
                            <div className="flex items-center space-x-3">
                              <div className="w-10 h-10 bg-blue-500 rounded-full flex items-center justify-center">
                                <span className="text-white font-medium text-sm">
                                  {vendedor.name
                                    .split(" ")
                                    .map((n: string) => n[0])
                                    .join("")
                                    .toUpperCase()
                                    .substring(0, 2)}
                                </span>
                              </div>
                              <div>
                                <p className="font-medium text-gray-900">{vendedor.name}</p>
                                <p className="text-sm text-gray-500">
                                  {vendedorLeads.length} leads • {vendedorVentas} ventas •{" "}
                                  {conversion}% conversión
                                </p>
                                <p className="text-xs text-gray-400">
                                  Equipo de {userById.get(vendedor.reportsTo)?.name || "—"}
                                </p>
                                <p className="text-xs text-green-600 font-medium">
                                  ✓ Activo - Recibe leads nuevos
                                </p>
                              </div>
                            </div>
                            {selectedVendorForReassign === vendedor.id && (
                              <div className="w-4 h-4 bg-blue-500 rounded-full flex items-center justify-center">
                                <div className="w-2 h-2 bg-white rounded-full"></div>
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {getAvailableVendorsForReassign().length === 0 && (
                    <div className="text-center py-8 bg-gray-50 rounded-lg border">
                      <p className="text-gray-500">
                        No hay vendedores activos disponibles en tu scope para reasignar
                      </p>
                    </div>
                  )}
                </div>
              </div>

              <div className="flex space-x-3">
                <button
                  onClick={handleReassignLead}
                  disabled={selectedVendorForReassign === leadToReassign.vendedor}
                  className={`flex-1 px-4 py-2 rounded-lg font-medium ${
                    selectedVendorForReassign === leadToReassign.vendedor
                      ? "bg-gray-300 text-gray-500 cursor-not-allowed"
                      : "bg-blue-600 text-white hover:bg-blue-700"
                  }`}
                >
                  {selectedVendorForReassign === leadToReassign.vendedor
                    ? "Ya está asignado a este vendedor"
                    : "Reasignar Lead"}
                </button>
                <button
                  onClick={() => {
                    setShowReassignModal(false);
                    setLeadToReassign(null);
                    setSelectedVendorForReassign(null);
                  }}
                  className="flex-1 px-4 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50"
                >
                  Cancelar
                </button>
              </div>
            </Dialogo>
          </div>
        )}
{/* Modal: Reasignación Masiva */}
{showBulkReassignModal && (
  <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
    <Dialogo onClose={() => setShowBulkReassignModal(false)} etiqueta="Reasignar leads seleccionados" className="bg-white rounded-xl p-6 w-full max-w-2xl max-h-[80vh] overflow-y-auto">
      <div className="flex justify-between items-center mb-6">
        <h3 className="text-xl font-semibold text-gray-800">
          Reasignación Masiva de Leads
        </h3>
        <button
          onClick={() => {
            setShowBulkReassignModal(false);
            setBulkReassignVendorId(null);
          }}
        >
          <X size={24} className="text-gray-600" />
        </button>
      </div>

      <div className="mb-6">
        <div className="bg-blue-50 rounded-lg p-4 mb-4">
          <h4 className="font-medium text-blue-900 mb-2">
            📊 Resumen de la operación
          </h4>
          <div className="grid grid-cols-2 gap-4 text-sm">
            <div>
              <span className="font-medium text-gray-600">Leads seleccionados:</span>{" "}
              <span className="font-bold text-blue-700">{selectedLeads.size}</span>
            </div>
            <div>
              <span className="font-medium text-gray-600">Vendedores únicos afectados:</span>{" "}
              <span className="font-bold text-blue-700">
                {new Set(
                  Array.from(selectedLeads)
                    .map(id => leads.find(l => l.id === id)?.vendedor)
                    .filter(Boolean)
                ).size}
              </span>
            </div>
          </div>
        </div>

        {/* Preview de leads seleccionados */}
        <div className="bg-gray-50 rounded-lg p-4 mb-4 max-h-40 overflow-y-auto">
          <h4 className="font-medium text-gray-800 mb-2 text-sm">Leads a reasignar:</h4>
          <div className="space-y-1">
            {Array.from(selectedLeads).slice(0, 5).map(leadId => {
              const lead = leads.find(l => l.id === leadId);
              if (!lead) return null;
              return (
                <div key={leadId} className="text-xs text-gray-600 flex items-center justify-between">
                  <span>{lead.nombre} - {lead.modelo}</span>
                  <span className="text-gray-400">
                    {lead.vendedor ? userById.get(lead.vendedor)?.name : 'Sin asignar'}
                  </span>
                </div>
              );
            })}
            {selectedLeads.size > 5 && (
              <div className="text-xs text-gray-500 italic">
                ... y {selectedLeads.size - 5} más
              </div>
            )}
          </div>
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-3">
            Seleccionar nuevo vendedor para todos los leads seleccionados
          </label>
          <div className="space-y-2 max-h-64 overflow-y-auto">
            {/* Opción para desasignar */}
            <div
              onClick={() => setBulkReassignVendorId(null)}
              className={`p-3 border rounded-lg cursor-pointer transition-colors ${
                bulkReassignVendorId === null
                  ? "border-blue-500 bg-blue-50"
                  : "border-gray-200 hover:bg-gray-50"
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center space-x-3">
                  <div className="w-10 h-10 bg-gray-400 rounded-full flex items-center justify-center">
                    <span className="text-white font-medium text-sm">--</span>
                  </div>
                  <div>
                    <p className="font-medium text-gray-900">Sin asignar</p>
                    <p className="text-sm text-gray-500">
                      Quitar asignación de todos los leads seleccionados
                    </p>
                  </div>
                </div>
                {bulkReassignVendorId === null && (
                  <div className="w-4 h-4 bg-blue-500 rounded-full flex items-center justify-center">
                    <div className="w-2 h-2 bg-white rounded-full"></div>
                  </div>
                )}
              </div>
            </div>

            {/* Lista de vendedores disponibles */}
            {getAvailableVendorsForReassign().map((vendedor) => {
              const vendedorLeads = leads.filter((l) => l.vendedor === vendedor.id);
              const vendedorVentas = vendedorLeads.filter(
                (l) => esGanada(l.estado)
              ).length;
              const conversion =
                vendedorLeads.length > 0
                  ? ((vendedorVentas / vendedorLeads.length) * 100).toFixed(0)
                  : "0";

              return (
                <div
                  key={vendedor.id}
                  onClick={() => setBulkReassignVendorId(vendedor.id)}
                  className={`p-3 border rounded-lg cursor-pointer transition-colors ${
                    bulkReassignVendorId === vendedor.id
                      ? "border-blue-500 bg-blue-50"
                      : "border-gray-200 hover:bg-gray-50"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center space-x-3">
                      <div className="w-10 h-10 bg-blue-500 rounded-full flex items-center justify-center">
                        <span className="text-white font-medium text-sm">
                          {vendedor.name
                            .split(" ")
                            .map((n: string) => n[0])
                            .join("")
                            .toUpperCase()
                            .substring(0, 2)}
                        </span>
                      </div>
                      <div>
                        <p className="font-medium text-gray-900">{vendedor.name}</p>
                        <p className="text-sm text-gray-500">
                          {vendedorLeads.length} leads • {vendedorVentas} ventas •{" "}
                          {conversion}% conversión
                        </p>
                        <p className="text-xs text-gray-400">
                          Equipo de {userById.get(vendedor.reportsTo)?.name || "—"}
                        </p>
                        <p className="text-xs text-green-600 font-medium">
                          ✓ Activo - Recibe leads nuevos
                        </p>
                      </div>
                    </div>
                    {bulkReassignVendorId === vendedor.id && (
                      <div className="w-4 h-4 bg-blue-500 rounded-full flex items-center justify-center">
                        <div className="w-2 h-2 bg-white rounded-full"></div>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {getAvailableVendorsForReassign().length === 0 && (
            <div className="text-center py-8 bg-gray-50 rounded-lg border">
              <p className="text-gray-500">
                No hay vendedores activos disponibles en tu scope para reasignar
              </p>
            </div>
          )}
        </div>
      </div>

      <div className="flex space-x-3">
        <button
          onClick={handleBulkReassign}
          className="flex-1 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 font-medium"
        >
          Reasignar {selectedLeads.size} Leads
        </button>
        <button
          onClick={() => {
            setShowBulkReassignModal(false);
            setBulkReassignVendorId(null);
          }}
          className="flex-1 px-4 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50"
        >
          Cancelar
        </button>
      </div>
    </Dialogo>
  </div>
)}
        {/* Modal: Observaciones del Lead */}
        {showObservacionesModal && editingLeadObservaciones && (
          <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
            <Dialogo onClose={() => setShowObservacionesModal(false)} etiqueta="Observaciones del lead" className="bg-white rounded-xl p-6 w-full max-w-2xl">
              <div className="flex justify-between items-center mb-6">
                <h3 className="text-xl font-semibold text-gray-800">
                  Observaciones - {editingLeadObservaciones.nombre}
                </h3>
                <button
                  onClick={() => {
                    setShowObservacionesModal(false);
                    setEditingLeadObservaciones(null);
                  }}
                >
                  <X size={24} className="text-gray-600" />
                </button>
              </div>

              <div className="mb-4">
                <p className="text-sm text-gray-600 mb-2">
                  <span className="font-medium">Cliente:</span>{" "}
                  {editingLeadObservaciones.nombre} |{" "}
                  <span className="font-medium ml-2">Teléfono:</span>{" "}
                  {showPhone(editingLeadObservaciones.telefono)} |{" "}
                  <span className="font-medium ml-2">{voc('item')}:</span>{" "}
                  {editingLeadObservaciones.modelo}
                </p>
                <p className="text-sm text-gray-600">
                  <span className="font-medium">Estado actual:</span>
                  <span
                    className={`ml-2 px-2 py-1 rounded-full text-xs font-medium text-white ${estados[editingLeadObservaciones.estado]?.color || "bg-gray-500"}`}
                  >
                    {estados[editingLeadObservaciones.estado]?.label || "Desconocido"}
                  </span>
                </p>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Observaciones
                </label>
                <textarea
                  id="observaciones-textarea"
                  defaultValue={editingLeadObservaciones.notas || ""}
                  placeholder="Agregar observaciones sobre el cliente, llamadas realizadas, intereses, objeciones, etc..."
                  className="w-full h-32 px-3 py-2 border border-gray-300 rounded-lg resize-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                />
              </div>

              <div className="flex space-x-3 pt-6">
                <button
                  onClick={() => {
                    const textarea = document.getElementById(
                      "observaciones-textarea"
                    ) as HTMLTextAreaElement;
                    if (textarea && editingLeadObservaciones) {
                      handleUpdateObservaciones(
                        editingLeadObservaciones.id,
                        textarea.value
                      );
                    }
                  }}
                  className="flex-1 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
                >
                  Guardar Observaciones
                </button>
                <button
                  onClick={() => {
                    setShowObservacionesModal(false);
                    setEditingLeadObservaciones(null);
                  }}
                  className="flex-1 px-4 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50"
                >
                  Cancelar
                </button>
              </div>
            </Dialogo>
          </div>
        )}

        {/* Modal: Historial del Lead */}
        {showHistorialModal && viewingLeadHistorial && (
          <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
            <Dialogo onClose={() => setShowHistorialModal(false)} etiqueta="Historial del lead" className="bg-white rounded-xl p-6 w-full max-w-2xl">
              <div className="flex justify-between items-center mb-6">
                <h3 className="text-xl font-semibold text-gray-800">
                  Historial - {viewingLeadHistorial.nombre}
                </h3>
                <button
                  onClick={() => {
                    setShowHistorialModal(false);
                    setViewingLeadHistorial(null);
                  }}
                >
                  <X size={24} className="text-gray-600" />
                </button>
              </div>

              <div className="mb-4">
                <p className="text-sm text-gray-600 mb-2">
                  <span className="font-medium">Cliente:</span>{" "}
                  {viewingLeadHistorial.nombre} |{" "}
                  <span className="font-medium ml-2">Teléfono:</span>{" "}
                  {showPhone(viewingLeadHistorial.telefono)} |{" "}
                  <span className="font-medium ml-2">{voc('item')}:</span>{" "}
                  {viewingLeadHistorial.modelo}
                </p>
              </div>

              <div className="max-h-96 overflow-y-auto">
                {historialLoading ? (
                  <p className="text-gray-500 text-center py-8">Cargando historial...</p>
                ) : historialData.length === 0 ? (
                  <p className="text-gray-500 text-center py-8">
                    No hay historial disponible para este lead
                  </p>
                ) : (
                  <div className="space-y-3">
                    {historialData.map((entry, index) => (
                      <div key={index} className={`border-l-4 ${entry.action === 'creacion' ? 'border-green-500' : 'border-blue-500'} pl-4 py-2`}>
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <span className={`px-2 py-1 rounded-full text-xs font-medium text-white ${entry.action === 'creacion' ? 'bg-green-500' : entry.field_name === 'Estado' ? (estados[entry.new_value ?? '']?.color || 'bg-blue-500') : 'bg-blue-500'}`}>
                            {entry.action === 'creacion' ? '\u2728 Lead Creado' : entry.field_name || 'Cambio'}
                          </span>
                          <span className="text-xs text-gray-500">
                            {new Date(entry.created_at).toLocaleDateString("es-AR")}{" "}
                            {new Date(entry.created_at).toLocaleTimeString("es-AR")}
                          </span>
                        </div>
                        {entry.action === 'cambio' && (
                          <div className="text-sm text-gray-700 mt-1">
                            <span className="text-red-500 line-through">{entry.old_value || '(vac\u00edo)'}</span>
                            {" \u2192 "}
                            <span className="text-green-600 font-medium">{entry.field_name === 'Estado' ? (estados[entry.new_value ?? '']?.label || entry.new_value) : (entry.new_value || '(vac\u00edo)')}</span>
                          </div>
                        )}
                        <p className="text-xs text-gray-500 mt-1">
                          Por: {entry.user_name || 'Sistema'}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex justify-end pt-6">
                <button
                  onClick={() => {
                    setShowHistorialModal(false);
                    setViewingLeadHistorial(null);
                  }}
                  className="px-4 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50"
                >
                  Cerrar
                </button>
              </div>
            </Dialogo>
          </div>
        )}

        {/* Modal: Nuevo Lead */}
        {showNewLeadModal && (
          <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
            <Dialogo onClose={() => setShowNewLeadModal(false)} etiqueta="Nuevo lead" className="bg-white rounded-xl p-6 w-full max-w-3xl">
              <div className="flex justify-between items-center mb-6">
                <h3 className="text-xl font-semibold text-gray-800">Nuevo {voc('lead')}</h3>
                <button onClick={() => setShowNewLeadModal(false)}>
                  <X size={24} className="text-gray-600" />
                </button>
              </div>
              <div className="grid grid-cols-2 gap-4 max-h-[70vh] overflow-y-auto pr-1">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Nombre *
                  </label>
                  <input
                    type="text"
                    id="new-nombre"
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Teléfono *
                  </label>
                  <input
                    type="text"
                    id="new-telefono"
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                {campoColumna('modelo') && (
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    {campoColumna('modelo')?.label}{campoColumna('modelo')?.requerido ? ' *' : ''}
                  </label>
                  <input
                    type="text"
                    id="new-modelo"
                    placeholder={campoColumna('modelo')?.placeholder}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                )}
                {campoColumna('formaPago') && (
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    {campoColumna('formaPago')?.label}
                  </label>
                  <select
                    id="new-formaPago"
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                  >
                    {(campoColumna('formaPago')?.opciones?.length ? campoColumna('formaPago')!.opciones! : ['Contado', 'Financiado']).map((o) => (
                      <option key={o} value={o}>{o}</option>
                    ))}
                  </select>
                </div>
                )}
                {campoColumna('infoUsado') && (
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    {campoColumna('infoUsado')?.label}
                  </label>
                  <input
                    type="text"
                    id="new-infoUsado"
                    placeholder={campoColumna('infoUsado')?.placeholder || "Marca Modelo Año"}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                )}
                <CamposNuevoLead />
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Fecha
                  </label>
                  <input
                    type="date"
                    id="new-fecha"
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                {campoColumna('entrega') && (
                <div className="col-span-2 flex items-center space-x-3">
                  <input
                    type="checkbox"
                    id="new-entrega"
                    className="rounded border-gray-300 text-blue-600 focus:ring-2 focus:ring-blue-500"
                  />
                  <span className="text-sm text-gray-700">
                    {campoColumna('entrega')?.label}
                  </span>
                </div>
                )}
                <div className="col-span-2 flex items-center space-x-3">
                  <input
                    type="checkbox"
                    id="new-autoassign"
                    defaultChecked
                    className="rounded border-gray-300 text-blue-600 focus:ring-2 focus:ring-blue-500"
                  />
                  <span className="text-sm text-gray-700">
                    Asignación automática y equitativa a vendedores activos de mi equipo
                  </span>
                </div>
                <div className="col-span-2">
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Asignar a vendedor específico (opcional)
                  </label>
                  <select
                    id="new-vendedor"
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="">Sin asignar</option>
                    {getAvailableVendorsForAssignment().map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.name} - {userById.get(u.reportsTo)?.name ? `Equipo ${userById.get(u.reportsTo)?.name}` : 'Sin equipo'} ✓ Activo
                      </option>
                    ))}
                  </select>
                  <p className="text-xs text-gray-500 mt-1">
                    Si está activada la "Asignación automática", se ignorará esta selección.
                    Solo puedes asignar a vendedores activos de tu equipo.
                  </p>
                </div>

                {getAvailableVendorsForAssignment().length === 0 && (
                  <div className="col-span-2 bg-yellow-50 border border-yellow-200 rounded-lg p-3">
                    <p className="text-sm text-yellow-700">
                      <strong>Atención:</strong> No hay vendedores activos disponibles en tu equipo. 
                      El lead se creará sin asignar.
                    </p>
                  </div>
                )}


                <div className="col-span-2">
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Fuente
                  </label>
                  <select
                    id="new-fuente"
                    defaultValue="creado_por"
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="creado_por">👤 Creado por vendedor</option>
                    {Object.entries(fuentes).filter(([k]) => k !== 'creado_por').map(([k, f]) => (
                      <option key={k} value={k}>{f.icon} {f.label}</option>
                    ))}
                  </select>
                </div>
                <div className="col-span-2 bg-blue-50 border border-blue-200 rounded-lg p-3">
                  <h4 className="text-sm font-medium text-blue-800 mb-2">
                    Información sobre la creación de leads:
                  </h4>
                  <ul className="text-xs text-blue-700 space-y-1">
                    <li>• Este lead aparecerá marcado como "Creado por {currentUser?.name}"</li>
                    <li>• Solo puedes asignar a vendedores activos de tu scope/equipo</li>
                    {currentUser?.role === "vendedor" && (
                      <li>• Como vendedor, puedes crear leads pero solo asignártelos a ti mismo</li>
                    )}
                  </ul>
                </div>
              </div>

              <div className="flex space-x-3 pt-6">
                <button
                  onClick={handleCreateLead}
                  disabled={creatingLead}
                  className={`flex-1 px-4 py-2 rounded-lg font-medium ${creatingLead ? 'bg-gray-400 cursor-not-allowed text-white' : 'bg-blue-600 text-white hover:bg-blue-700'}`}
                >
                  {creatingLead ? 'Creando...' : 'Crear Lead'}
                </button>
                <button
                  onClick={() => setShowNewLeadModal(false)}
                  className="flex-1 px-4 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50"
                >
                  Cancelar
                </button>
              </div>
            </Dialogo>
          </div>
        )}


        {/* Modal: Usuario */}
        {showUserModal && (
          <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
            <Dialogo onClose={() => setShowUserModal(false)} etiqueta="Usuario" className="bg-white rounded-xl p-6 w-full max-w-lg">
              <div className="flex justify-between items-center mb-6">
                <h3 className="text-xl font-semibold text-gray-800">
                  {editingUser ? "Editar Usuario" : "Nuevo Usuario"}
                </h3>
                <button onClick={() => setShowUserModal(false)}>
                  <X size={24} className="text-gray-600" />
                </button>
              </div>

              <div className="space-y-4">
                <div>
                  <label htmlFor="u-name" className="block text-sm font-medium text-gray-700 mb-1">
                    Nombre *
                  </label>
                  <input
                    type="text"
                    id="u-name"
                    defaultValue={editingUser?.name || ""}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label htmlFor="u-email" className="block text-sm font-medium text-gray-700 mb-1">
                    Email *
                  </label>
                  <input
                    type="email"
                    id="u-email"
                    defaultValue={editingUser?.email || ""}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label htmlFor="u-pass" className="block text-sm font-medium text-gray-700 mb-1">
                    Contraseña {editingUser ? "(dejar vacío para mantener actual)" : "(opcional)"}
                  </label>
                  <input
                    type="password"
                    id="u-pass"
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                    placeholder={
                      editingUser ? "Nueva contraseña (opcional)" : "Vacía = le mandamos una invitación"
                    }
                  />
                  {!editingUser && (
                    <p className="text-xs text-gray-500 mt-1">
                      Si la dejás vacía, le llega un email para que elija su contraseña (mínimo 8 caracteres).
                    </p>
                  )}
                  {editingUser && (
                    <button type="button" className="text-xs text-blue-600 hover:underline mt-1"
                      onClick={async () => {
                        try {
                          const { data } = await api.post(`/users/${editingUser.id}/invitar`);
                          if (!data.enviada && data.link) mostrarLinkCopiable({ titulo: 'Link de invitación', mensaje: `No pudimos mandarle el email a ${editingUser.email}. Pasale este link para que elija su contraseña:`, link: data.link, ayuda: AYUDA_INVITACION });
                          else avisar(data.enviada ? `Le mandamos a ${editingUser.email} un link para elegir su contraseña.` : 'No se pudo mandar el email.');
                        } catch (e) {
                          avisar(mensajeDeError(e, 'No se pudo mandar el email'));
                        }
                      }}>
                      Mandarle un link para elegir contraseña
                    </button>
                  )}
                </div>
                {editingUser && (
                  <div className="rounded-lg border border-gray-200 p-3 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm font-medium text-gray-700">Accesos</p>
                      <EstadoAcceso u={editingUser as UsuarioAcceso} />
                    </div>
                    <p className="text-xs text-gray-500">
                      Las contraseñas no se ven nunca. Si no puede entrar, mandale un link (sirve una vez, vence en 24 h).
                      {"ultimo_ingreso" in editingUser ? ` Último ingreso: ${fechaHora((editingUser as UsuarioAcceso).ultimo_ingreso)}.` : ""}
                    </p>
                    <AccesosUsuario
                      u={editingUser as UsuarioAcceso}
                      propio={editingUser.id === currentUser?.id}
                      llamar={async (sufijo, body, metodo = "post") => (await api[metodo](`/users/${editingUser.id}${sufijo}`, body || {})).data}
                      avisar={(m, tipo) => avisar(m, tipo === "error" ? "error" : "ok")}
                      onCambio={(nu) => {
                        if (editingUser.id === currentUser?.id && !nu) return;
                        listUsers().then((uu) => {
                          setUsers(uu || []);
                          const fresco = (uu || []).find((x) => x.id === editingUser.id);
                          if (fresco) setEditingUser(fresco);
                        }).catch(() => {});
                      }}
                      compacto
                    />
                  </div>
                )}
                <div>
                  <label htmlFor="u-role" className="block text-sm font-medium text-gray-700 mb-1">
                    Rol
                  </label>
                  <select
                    id="u-role"
                    value={modalRole}
                    disabled={editingUser?.id === currentUser?.id}
                    onChange={(e) => {
                      const newRole = e.target.value as typeof modalRole;
                      setModalRole(newRole);
                      const validManagers = validManagersByRole(newRole);
                      setModalReportsTo(validManagers[0]?.id ?? null);
                    }}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                  >
                    {rolesParaModal(editingUser).map((role: string) => (
                      <option key={role} value={role}>
                        {roles[role] || role}
                      </option>
                    ))}
                  </select>
                </div>
                {modalRole !== "owner" && (
                  <div>
                    <label htmlFor="u-reports" className="block text-sm font-medium text-gray-700 mb-1">
                      Reporta a *
                    </label>
                    <select
                      id="u-reports"
                      value={jefeDelModal() ?? ""}
                      onChange={(e) =>
                        setModalReportsTo(
                          e.target.value ? parseInt(e.target.value, 10) : null
                        )
                      }
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                    >
                      {validManagersByRole(modalRole).map((manager) => (
                        <option key={manager.id} value={manager.id}>
                          {manager.name} ({roles[manager.role] || manager.role})
                        </option>
                      ))}
                    </select>
                  </div>
                )}
                <div className="flex items-center space-x-2">
                  <input
                    type="checkbox"
                    id="u-active"
                    defaultChecked={editingUser ? !!Number(editingUser.active ?? 1) : true}
                    disabled={editingUser?.id === currentUser?.id}
                    className="rounded border-gray-300 text-blue-600 focus:ring-2 focus:ring-blue-500"
                  />
                  <label htmlFor="u-active" className="text-sm text-gray-700">
                    Usuario activo
                  </label>
                </div>
                <p className="text-xs text-gray-500 -mt-2">
                  Un usuario inactivo no puede entrar ni recibe leads; al desactivarlo, sus leads abiertos se reparten.
                </p>

                <div className="bg-gray-50 border border-gray-200 rounded-lg p-3">
                  <h4 className="text-sm font-medium text-gray-800 mb-2">
                    Permisos del rol {roles[modalRole] || modalRole}:
                  </h4>
                  <ul className="text-xs text-gray-600 space-y-1">
                    {modalRole === "owner" && (
                      <>
                        <li>• Acceso completo al sistema</li>
                        <li>• Gestión total de usuarios y equipos</li>
                        <li>• Visualización de todos los datos</li>
                        <li>• Puede eliminar leads</li>
                      </>
                    )}
                    {modalRole === "director" && (
                      <>
                        <li>• Gestión de gerentes, supervisores y vendedores</li>
                        <li>• Visualización de todos los equipos</li>
                        <li>• Creación y asignación de leads</li>
                        <li>• Puede eliminar leads</li>
                      </>
                    )}
                    {modalRole === "gerente" && (
                      <>
                        <li>• Gestión de supervisores y vendedores de su equipo</li>
                        <li>• Visualización de su equipo completo</li>
                        <li>• Creación y asignación de leads a su equipo</li>
                      </>
                    )}
                    {modalRole === "supervisor" && (
                      <>
                        <li>• Gestión de vendedores directos</li>
                        <li>• Visualización de su equipo directo</li>
                        <li>• Creación y asignación de leads a su equipo</li>
                      </>
                    )}
                    {modalRole === "vendedor" && (
                      <>
                        <li>• Gestión de sus propios leads</li>
                        <li>• Creación de leads (autoasignados)</li>
                        <li>• Visualización de su propio ranking</li>
                      </>
                    )}
                  </ul>
                </div>
              </div>

              <div className="flex space-x-3 pt-6">
                <button
                  onClick={saveUser}
                  disabled={guardandoUsuario}
                  className="flex-1 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 font-medium disabled:opacity-50"
                >
                  {guardandoUsuario ? "Guardando…" : `${editingUser ? "Guardar" : "Crear"} usuario`}
                </button>
                <button
                  onClick={() => setShowUserModal(false)}
                  className="flex-1 px-4 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50"
                >
                  Cancelar
                </button>
              </div>
            </Dialogo>
          </div>
        )}
{/* Modal: Presupuesto Personalizado */}
{showPresupuestoPersonalizadoModal && leadParaPresupuesto && (
  <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
    <Dialogo onClose={() => setShowPresupuestoPersonalizadoModal(false)} etiqueta="Presupuesto" className="bg-white rounded-xl w-full max-w-5xl max-h-[95vh] overflow-y-auto m-4">
      {/* Header con fondo rosa/rojo */}
      <div className="bg-gradient-to-r from-pink-500 to-red-500 text-white text-center py-4 rounded-t-xl">
        <p className="font-bold text-base px-4">
          ESTÁS A UN SOLO PASO DE TENER TU PRÓXIMO 0KM!!! FELICITACIONES!!!
        </p>
      </div>

      <div className="p-6">
        {/* Header del modal */}
        <div className="flex justify-between items-start mb-6">
          <div>
            <h3 className="text-lg font-semibold text-gray-800">
              Generar Presupuesto para {leadParaPresupuesto.nombre}
            </h3>
            <p className="text-sm text-gray-600">
              Tel: {showPhone(leadParaPresupuesto.telefono)}
            </p>
          </div>
          <button
            onClick={() => {
              setShowPresupuestoPersonalizadoModal(false);
              setLeadParaPresupuesto(null);
            }}
            className="text-gray-400 hover:text-gray-600"
          >
            <X size={24} />
          </button>
        </div>

        {/* Grid de 3 columnas */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          
          {/* COLUMNA 1: Sube tus Imágenes (0KM) */}
          <div className="space-y-4">
            <div className="bg-blue-100 rounded-lg p-3">
              <h4 className="font-bold text-blue-900 text-center text-sm">
                📸 Sube tus Imágenes (0KM)
              </h4>
            </div>
            
            {[1, 2, 3].map((num) => (
              <div key={num} className="relative">
                <input
                  type="file"
                  id={`imagen-${num}`}
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) {
                      const reader = new FileReader();
                      reader.onload = (event) => {
                        const container = document.getElementById(`upload-container-${num}`);
                        const img = document.getElementById(`preview-${num}`) as HTMLImageElement;
                        if (img && event.target?.result && container) {
                          img.src = event.target.result as string;
                          container.classList.add('hidden');
                          img.classList.remove('hidden');
                        }
                      };
                      reader.readAsDataURL(file);
                    }
                  }}
                />
                <label 
                  htmlFor={`imagen-${num}`} 
                  className="block border-2 border-dashed border-gray-300 rounded-lg p-8 text-center hover:border-blue-400 cursor-pointer bg-gray-50 transition-colors min-h-[150px] flex items-center justify-center"
                >
                  <div id={`upload-container-${num}`} className="text-center">
                    <p className="text-gray-400 text-sm mb-1">Click para subir</p>
                    <p className="text-gray-400 text-xs">Imagen {num}</p>
                  </div>
                  <img
                    id={`preview-${num}`}
                    className="hidden w-full h-full object-cover rounded"
                    alt={`Preview ${num}`}
                  />
                </label>
              </div>
            ))}
          </div>

          {/* COLUMNA 2: Financiación Exclusiva */}
          <div className="space-y-4">
            <div className="bg-blue-100 rounded-lg p-3 border-l-4 border-blue-500">
              <h4 className="font-bold text-blue-900 text-center text-sm flex items-center justify-center">
                <span className="mr-2">💰</span>
                Financiación Exclusiva
              </h4>
            </div>

            <div>
              <label className="block text-sm font-bold text-gray-700 mb-1">
                Nombre del Vehículo:
              </label>
              <input
                type="text"
                id="plan-pensado"
                defaultValue={leadParaPresupuesto.modelo}
                placeholder="Ej: Modelo 1.3 GSE"
                className="w-full px-3 py-2 text-sm border border-gray-300 rounded-md focus:ring-1 focus:ring-blue-500 focus:border-blue-500"
              />
            </div>

            <div>
              <label className="block text-sm font-bold text-gray-700 mb-1">
                Valor Móvil:
              </label>
              <input
                type="text"
                id="valor-plan"
                placeholder="$ 0.000.000"
                className="w-full px-3 py-2 text-sm border border-gray-300 rounded-md focus:ring-1 focus:ring-blue-500 focus:border-blue-500"
              />
            </div>

            <div>
              <label className="block text-sm font-bold text-gray-700 mb-1">
                Anticipo / Alicuota Extraordinaria:
              </label>
              <input
                type="text"
                id="anticipo"
                placeholder="$ 0.000.000"
                className="w-full px-3 py-2 text-sm border border-gray-300 rounded-md focus:ring-1 focus:ring-blue-500 focus:border-blue-500"
              />
            </div>

            <div>
              <label className="block text-sm font-bold text-gray-700 mb-1">
                Suscripción y Cuota 1:
              </label>
              <input
                type="text"
                id="cuota-1-valor"
                placeholder="$ 0.000"
                className="w-full px-3 py-2 text-sm border border-gray-300 rounded-md focus:ring-1 focus:ring-blue-500 focus:border-blue-500"
              />
            </div>

            {/* Cuotas dinámicas con formato correcto */}
            
<div>
  <label className="block text-sm font-bold text-gray-700 mb-1">
    Cuota 2 a la 12:
  </label>
  <input
    type="text"
    id="cuota-2-12"
    placeholder="$ 0.000"
    className="w-full px-3 py-2 text-sm border border-gray-300 rounded-md focus:ring-1 focus:ring-blue-500"
  />
</div>

<div>
  <label className="block text-sm font-bold text-gray-700 mb-1">
    Cuota 13 a la 84:
  </label>
  <input
    type="text"
    id="cuota-13-84"
    placeholder="$ 0.000"
    className="w-full px-3 py-2 text-sm border border-gray-300 rounded-md focus:ring-1 focus:ring-blue-500"
  />
</div>

            <div>
              <label className="block text-sm font-bold text-gray-700 mb-1">
                Adjudicación Asegurada:
              </label>
              <input
                type="text"
                id="adjudicacion"
                defaultValue="De la 2 a la 24"
                className="w-full px-3 py-2 text-sm border border-gray-300 rounded-md focus:ring-1 focus:ring-blue-500 focus:border-blue-500"
              />
            </div>
          </div>

          {/* COLUMNA 3: Cotización del Usado */}
          <div className="space-y-4">
            <div className="bg-purple-100 rounded-lg p-3 border-l-4 border-purple-500">
              <h4 className="font-bold text-purple-900 text-center text-sm flex items-center justify-center">
                <span className="mr-2">📊</span>
                Cotizador de Usados
              </h4>
            </div>

            <div className="relative">
              <input
                type="file"
                id="imagen-cotizador"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) {
                    const reader = new FileReader();
                    reader.onload = (event) => {
                      const container = document.getElementById('upload-container-cotizador');
                      const img = document.getElementById('preview-cotizador') as HTMLImageElement;
                      if (img && event.target?.result && container) {
                        img.src = event.target.result as string;
                        container.classList.add('hidden');
                        img.classList.remove('hidden');
                      }
                    };
                    reader.readAsDataURL(file);
                  }
                }}
              />
              <label 
                htmlFor="imagen-cotizador" 
                className="block border-2 border-dashed border-purple-300 rounded-lg p-12 text-center hover:border-purple-400 cursor-pointer bg-purple-50 transition-colors min-h-[200px] flex items-center justify-center"
              >
                <div id="upload-container-cotizador" className="text-center">
                  <p className="text-purple-600 text-base mb-2 font-semibold">Click para subir cotizador</p>
                  <p className="text-purple-500 text-sm">Captura de pantalla del cotizador</p>
                </div>
                <img
                  id="preview-cotizador"
                  className="hidden w-full h-full object-contain rounded"
                  alt="Preview cotizador"
                />
              </label>
            </div>

            <div className="bg-blue-100 rounded-lg p-3 border-l-4 border-blue-500 mt-6">
              <h4 className="font-bold text-blue-900 text-center text-sm flex items-center justify-center">
                <span className="mr-2">🚗</span>
                Cotización del Usado
              </h4>
            </div>

            <div>
              <label className="block text-sm font-bold text-gray-700 mb-1">
                Marca y Modelo:
              </label>
              <input
                type="text"
                id="modelo-usado"
                defaultValue={leadParaPresupuesto.infoUsado || ''}
                placeholder="Ej: Modelo"
                className="w-full px-3 py-2 text-sm border border-gray-300 rounded-md focus:ring-1 focus:ring-blue-500 focus:border-blue-500"
              />
            </div>

            <div>
              <label className="block text-sm font-bold text-gray-700 mb-1">
                Año:
              </label>
              <input
                type="text"
                id="anio-usado"
                placeholder="2020"
                className="w-full px-3 py-2 text-sm border border-gray-300 rounded-md focus:ring-1 focus:ring-blue-500 focus:border-blue-500"
              />
            </div>

            <div>
              <label className="block text-sm font-bold text-gray-700 mb-1">
                Kilómetros:
              </label>
              <input
                type="text"
                id="kilometros"
                placeholder="50.000 km"
                className="w-full px-3 py-2 text-sm border border-gray-300 rounded-md focus:ring-1 focus:ring-blue-500 focus:border-blue-500"
              />
            </div>

            <div>
              <label className="block text-sm font-bold text-gray-700 mb-1">
                Valor Estimado:
              </label>
              <input
                type="text"
                id="valor-estimado"
                placeholder="$ 0.000.000"
                className="w-full px-3 py-2 text-sm border border-gray-300 rounded-md focus:ring-1 focus:ring-blue-500 focus:border-blue-500"
              />
            </div>
          </div>
        </div>

        {/* Observaciones */}
        <div className="mt-6">
          <label className="block text-sm font-bold text-gray-700 mb-2">
            Observaciones / Notas adicionales:
          </label>
          <textarea
            id="observaciones"
            rows={3}
            className="w-full px-3 py-2 text-sm border border-gray-300 rounded-md resize-none focus:ring-1 focus:ring-blue-500 focus:border-blue-500"
            placeholder="Información adicional..."
          />
        </div>

        {/* Advertencias amarillas */}
        <div className="mt-4 space-y-3">
          <div className="bg-yellow-50 border-l-4 border-yellow-500 p-4 rounded">
            <div className="flex items-start">
              <span className="text-yellow-600 mr-2">⚠️</span>
              <div>
                <p className="text-sm font-bold text-yellow-900">
                  PROMOCIÓN VÁLIDA POR 72HS:
                </p>
                <p className="text-sm text-yellow-800 mt-1">
                  Todas las bonificaciones especiales tendrán una vigencia de 72 horas a partir de que te haya llegado este presupuesto.
                </p>
              </div>
            </div>
          </div>
          
          <div className="bg-yellow-50 border-l-4 border-yellow-500 p-4 rounded">
            <div className="flex items-start">
              <span className="text-purple-600 mr-2">🚗</span>
              <div>
                <p className="text-sm font-bold text-yellow-900">
                  IMPORTANTE:
                </p>
                <p className="text-sm text-yellow-800 mt-1">
                  Si tenés un usado, por favor pedí que te lo coticen y lo incluyan en este presupuesto, ya que si no está incluido NO se tomará para la entrega del 0KM.
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Botones */}
        <div className="mt-6 flex gap-3">
          <button
            onClick={() => {
              setShowPresupuestoPersonalizadoModal(false);
              setLeadParaPresupuesto(null);
            }}
            className="flex-1 px-4 py-3 text-sm font-medium border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50 transition-colors"
          >
            Cancelar
          </button>
          <button
            onClick={handleGenerarPresupuestoPDF}
            disabled={generandoPdf}
            className="flex-1 px-4 py-3 text-sm font-bold bg-gradient-to-r from-green-500 to-blue-500 text-white rounded-lg hover:from-green-600 hover:to-blue-600 transition-all shadow-md hover:shadow-lg disabled:opacity-60"
          >
            {generandoPdf ? 'Generando PDF…' : '✅ Generar este PDF'}
          </button>
        </div>
      </div>
    </Dialogo>
  </div>
)}
{/* Modal: Recordatorios del Lead */}
{showRecordatoriosModal && leadParaRecordatorios && (
  <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
    <Dialogo onClose={() => setShowRecordatoriosModal(false)} etiqueta="Recordatorios del lead" className="bg-white rounded-xl p-6 w-full max-w-3xl max-h-[90vh] overflow-y-auto">
      <div className="flex justify-between items-center mb-6">
        <div>
          <h3 className="text-xl font-semibold text-gray-800">
            📅 Recordatorios - {leadParaRecordatorios.nombre}
          </h3>
          <p className="text-sm text-gray-600">
            {showPhone(leadParaRecordatorios.telefono)} | {leadParaRecordatorios.modelo}
          </p>
        </div>
        <button
          onClick={() => {
            setShowRecordatoriosModal(false);
            setLeadParaRecordatorios(null);
          }}
        >
          <X size={24} className="text-gray-600" />
        </button>
      </div>

      <button
        onClick={() => setShowAddRecordatorioModal(true)}
        className="w-full mb-4 px-4 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 flex items-center justify-center space-x-2"
      >
        <Plus size={20} />
        <span>Agregar Nuevo Recordatorio</span>
      </button>

      <div className="space-y-3">
        {(!leadParaRecordatorios.recordatorios || leadParaRecordatorios.recordatorios.length === 0) ? (
          <div className="text-center py-12 bg-gray-50 rounded-lg">
            <Calendar size={48} className="mx-auto text-gray-300 mb-3" />
            <p className="text-gray-500">No hay recordatorios para este lead</p>
            <p className="text-sm text-gray-400 mt-2">
              Agrega recordatorios para hacer seguimiento
            </p>
          </div>
        ) : (
          leadParaRecordatorios.recordatorios
            .sort((a, b) => {
              const fechaA = new Date(`${a.fecha}T${a.hora}`);
              const fechaB = new Date(`${b.fecha}T${b.hora}`);
              return fechaB.getTime() - fechaA.getTime();
            })
            .map((recordatorio) => {
              const fechaHora = new Date(`${recordatorio.fecha}T${recordatorio.hora}`);
              const ahora = new Date();
              const esPasado = fechaHora < ahora;
              const esHoy = recordatorio.fecha === diaLocal(ahora);
              
              return (
                <div
                  key={recordatorio.id}
                  className={`border-l-4 p-4 rounded-lg ${
                    recordatorio.completado
                      ? "border-green-500 bg-green-50"
                      : esPasado
                      ? "border-red-500 bg-red-50"
                      : esHoy
                      ? "border-yellow-500 bg-yellow-50"
                      : "border-blue-500 bg-blue-50"
                  }`}
                >
                  <div className="flex items-start justify-between">
                    <div className="flex items-start space-x-3 flex-1">
                      <input
                        type="checkbox"
                        checked={recordatorio.completado}
                        onChange={() =>
                          handleToggleRecordatorio(leadParaRecordatorios.id, recordatorio.id)
                        }
                        className="mt-1 rounded border-gray-300 text-blue-600 focus:ring-2 focus:ring-blue-500"
                      />
                      <div className="flex-1">
                        <div className="flex items-center space-x-2 mb-1">
                          <span className={`font-medium ${recordatorio.completado ? "line-through text-gray-500" : "text-gray-900"}`}>
                            {new Date(`${recordatorio.fecha}T12:00:00`).toLocaleDateString("es-AR", {
                              weekday: "long",
                              day: "2-digit",
                              month: "long",
                              year: "numeric",
                            })}
                          </span>
                          <span className={`text-sm ${recordatorio.completado ? "text-gray-400" : "text-gray-600"}`}>
                            {recordatorio.hora}
                          </span>
                          {esHoy && !recordatorio.completado && (
                            <span className="px-2 py-0.5 bg-yellow-200 text-yellow-800 text-xs font-medium rounded-full">
                              HOY
                            </span>
                          )}
                          {esPasado && !recordatorio.completado && (
                            <span className="px-2 py-0.5 bg-red-200 text-red-800 text-xs font-medium rounded-full">
                              VENCIDO
                            </span>
                          )}
                          {recordatorio.completado && (
                            <span className="px-2 py-0.5 bg-green-200 text-green-800 text-xs font-medium rounded-full">
                              ✓ COMPLETADO
                            </span>
                          )}
                        </div>
                        <p className={`text-sm ${recordatorio.completado ? "text-gray-500" : "text-gray-700"}`}>
                          {recordatorio.descripcion}
                        </p>
                      </div>
                    </div>
                    <button
                      onClick={() =>
                        handleEliminarRecordatorio(leadParaRecordatorios.id, recordatorio.id)
                      }
                      className="ml-2 p-1 text-red-600 hover:text-red-800"
                      title="Eliminar recordatorio"
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                </div>
              );
            })
        )}
      </div>

      <div className="mt-6 flex justify-end">
        <button
          onClick={() => {
            setShowRecordatoriosModal(false);
            setLeadParaRecordatorios(null);
          }}
          className="px-4 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50"
        >
          Cerrar
        </button>
      </div>
    </Dialogo>
  </div>
)}

{/* Modal: Agregar Recordatorio */}
{showAddRecordatorioModal && leadParaRecordatorios && (
  <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
    <Dialogo onClose={() => setShowAddRecordatorioModal(false)} etiqueta="Nuevo recordatorio" className="bg-white rounded-xl p-6 w-full max-w-lg">
      <div className="flex justify-between items-center mb-6">
        <h3 className="text-xl font-semibold text-gray-800">
          ➕ Nuevo Recordatorio
        </h3>
        <button onClick={() => setShowAddRecordatorioModal(false)}>
          <X size={24} className="text-gray-600" />
        </button>
      </div>

      <div className="space-y-4">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Fecha *
          </label>
          <input
            type="date"
            id="recordatorio-fecha"
            min={diaLocal()}
            className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Hora *
          </label>
          <input
            type="time"
            id="recordatorio-hora"
            className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Descripción *
          </label>
          <textarea
            id="recordatorio-desc"
            rows={3}
            className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 resize-none"
            placeholder="ej: Llamar para seguimiento, Enviar cotización, etc."
          />
        </div>

        <div className="bg-blue-50 border border-blue-200 rounded-lg p-3">
          <p className="text-sm text-blue-700">
            💡 <strong>Tip:</strong> Recibirás una alerta cuando llegue la fecha y hora del recordatorio
          </p>
        </div>
      </div>

      <div className="flex space-x-3 pt-6">
        <button
          onClick={handleAgregarRecordatorio}
          className="flex-1 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 font-medium"
        >
          Guardar Recordatorio
        </button>
        <button
          onClick={() => setShowAddRecordatorioModal(false)}
          className="flex-1 px-4 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50"
        >
          Cancelar
        </button>
      </div>
    </Dialogo>
  </div>
)}
{/* Modal: Cotizador Integrado */}
{showCotizadorModal && leadParaCotizacion && (
  <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
    <Dialogo onClose={() => setShowCotizadorModal(false)} etiqueta="Cotizador" className="bg-white rounded-xl w-full max-w-6xl max-h-[95vh] overflow-y-auto m-4">
      <div className="bg-gradient-to-r from-blue-500 to-purple-500 text-white px-6 py-4 rounded-t-xl">
        <div className="flex justify-between items-center">
          <div>
            <h3 className="text-xl font-bold">💰 Cotizador Inteligente</h3>
            <p className="text-sm opacity-90">
              {leadParaCotizacion.nombre} - {leadParaCotizacion.modelo}
            </p>
          </div>
          <button
            onClick={() => {
              setShowCotizadorModal(false);
              setLeadParaCotizacion(null);
              setCotizacionActual({});
            }}
            className="text-white hover:bg-white hover:bg-opacity-20 rounded-full p-2"
          >
            <X size={24} />
          </button>
        </div>
      </div>

      <div className="p-6">
        {/* Datos del vehículo */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Vehículo
            </label>
            <input
              type="text"
              value={leadParaCotizacion.modelo}
              disabled
              className="w-full px-3 py-2 border border-gray-300 rounded-lg bg-gray-50"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Precio Contado *
            </label>
            <input
              type="number"
              id="cotiz-precio"
              placeholder="25000000"
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
              onChange={(e) => {
                setCotizacionActual(prev => ({
                  ...prev,
                  precioContado: Number(e.target.value)
                }));
              }}
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Anticipo
            </label>
            <input
              type="number"
              id="cotiz-anticipo"
              placeholder="7500000"
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
              onChange={(e) => {
                setCotizacionActual(prev => ({
                  ...prev,
                  anticipo: Number(e.target.value)
                }));
              }}
            />
          </div>
        </div>

        {/* Usado en parte de pago */}
        <div className="bg-orange-50 border border-orange-200 rounded-lg p-4 mb-6">
          <h4 className="font-semibold text-orange-900 mb-3 flex items-center">
            <span className="mr-2">🚗</span>
            Vehículo Usado como Parte de Pago
          </h4>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Descripción del Usado
              </label>
              <input
                type="text"
                defaultValue={leadParaCotizacion.infoUsado || ''}
                placeholder="Ej: Modelo 2020"
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-orange-500"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Valor Estimado del Usado
              </label>
              <input
                type="number"
                id="cotiz-usado"
                placeholder="8000000"
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-orange-500"
                onChange={(e) => {
                  setCotizacionActual(prev => ({
                    ...prev,
                    valorUsado: Number(e.target.value)
                  }));
                }}
              />
            </div>
          </div>
        </div>

        {/* Botón para calcular */}
        <button
          onClick={() => {
            const precio = cotizacionActual.precioContado || 0;
            const anticipo = cotizacionActual.anticipo || 0;
            const usado = cotizacionActual.valorUsado || 0;

            if (precio === 0) {
              avisar('Ingresa el precio del vehículo');
              return;
            }

            const planes = generarPlanesCotizacion(precio, anticipo, usado);
            setCotizacionActual(prev => ({
              ...prev,
              planes
            }));
          }}
          className="w-full mb-6 px-6 py-3 bg-gradient-to-r from-blue-600 to-purple-600 text-white font-bold rounded-lg hover:from-blue-700 hover:to-purple-700 transition-all shadow-lg"
        >
          🧮 Calcular Planes de Financiación
        </button>

        {/* Resultados de planes */}
        {cotizacionActual.planes && cotizacionActual.planes.length > 0 && (
          <div className="space-y-4">
            <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
              <h4 className="font-bold text-blue-900 mb-2">📊 Resumen Financiero</h4>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
                <div>
                  <p className="text-gray-600">Precio Contado</p>
                  <p className="font-bold text-blue-900">
                    ${cotizacionActual.precioContado?.toLocaleString('es-AR')}
                  </p>
                </div>
                <div>
                  <p className="text-gray-600">Anticipo</p>
                  <p className="font-bold text-green-700">
                    ${cotizacionActual.anticipo?.toLocaleString('es-AR') || 0}
                  </p>
                </div>
                <div>
                  <p className="text-gray-600">Valor Usado</p>
                  <p className="font-bold text-orange-700">
                    ${cotizacionActual.valorUsado?.toLocaleString('es-AR') || 0}
                  </p>
                </div>
                <div>
                  <p className="text-gray-600">A Financiar</p>
                  <p className="font-bold text-purple-700">
                    ${cotizacionActual.planes[0]?.totalFinanciado.toLocaleString('es-AR')}
                  </p>
                </div>
              </div>
            </div>

            <div className="bg-gradient-to-br from-purple-50 to-blue-50 rounded-xl p-6">
              <h4 className="font-bold text-gray-900 mb-4 text-lg">
                💳 Planes de Financiación Disponibles
              </h4>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {cotizacionActual.planes.map((plan, index) => (
                  <div
                    key={index}
                    className={`bg-white rounded-lg p-4 border-2 transition-all hover:shadow-lg cursor-pointer ${
                      index === 1 ? 'border-blue-500 shadow-md' : 'border-gray-200'
                    }`}
                  >
                    {index === 1 && (
                      <div className="bg-blue-500 text-white text-xs font-bold px-2 py-1 rounded-full inline-block mb-2">
                        ⭐ MÁS POPULAR
                      </div>
                    )}
                    <div className="text-center mb-3">
                      <p className="text-3xl font-bold text-gray-900">
                        {plan.cuotas}
                      </p>
                      <p className="text-sm text-gray-600">cuotas</p>
                    </div>
                    <div className="text-center mb-3 p-3 bg-gradient-to-r from-blue-50 to-purple-50 rounded-lg">
                      <p className="text-2xl font-bold text-blue-700">
                        ${plan.valorCuota.toLocaleString('es-AR')}
                      </p>
                      <p className="text-xs text-gray-600">por mes</p>
                    </div>
                    <div className="space-y-2 text-sm">
                      <div className="flex justify-between">
                        <span className="text-gray-600">Tasa:</span>
                        <span className="font-semibold">{plan.tasaInteres}% anual</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-gray-600">Total a pagar:</span>
                        <span className="font-semibold text-purple-700">
                          ${(plan.valorCuota * plan.cuotas).toLocaleString('es-AR')}
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Bonificaciones y notas */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  🎁 Bonificaciones Especiales
                </label>
                <textarea
                  id="cotiz-bonif"
                  rows={3}
                  placeholder="Ej: Bonificación por pago contado, descuento por mes de la patria..."
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg resize-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  📝 Notas Adicionales
                </label>
                <textarea
                  id="cotiz-notas"
                  rows={3}
                  placeholder="Información adicional para el cliente..."
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg resize-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>

            {/* Botón para enviar por WhatsApp */}
            <button
              onClick={() => {
                if (!cotizacionActual.planes) return;

                const lead = leadParaCotizacion;
                let mensaje = `Hola ${lead.nombre}! 👋\n\n`;
                mensaje += `Te envío la cotización detallada del *${lead.modelo}*\n\n`;
                
                mensaje += `💰 *PRECIO CONTADO:* $${cotizacionActual.precioContado?.toLocaleString('es-AR')}\n\n`;
                
                if (cotizacionActual.anticipo) {
                  mensaje += `💵 *ANTICIPO:* $${cotizacionActual.anticipo.toLocaleString('es-AR')}\n`;
                }
                
                if (cotizacionActual.valorUsado) {
                  mensaje += `🚗 *TU USADO:* $${cotizacionActual.valorUsado.toLocaleString('es-AR')}\n`;
                }
                
                mensaje += `\n💳 *PLANES DE FINANCIACIÓN:*\n\n`;
                
                cotizacionActual.planes.forEach((plan, idx) => {
                  mensaje += `${idx === 1 ? '⭐ ' : ''}*${plan.cuotas} cuotas* de $${plan.valorCuota.toLocaleString('es-AR')}\n`;
mensaje += `   Total: $${(plan.valorCuota * plan.cuotas).toLocaleString('es-AR')}\n\n`;
                });

                const bonif = (document.getElementById('cotiz-bonif') as HTMLTextAreaElement)?.value;
                if (bonif) {
                  mensaje += `\n🎁 *BONIFICACIONES:*\n${bonif}\n`;
                }

                const notas = (document.getElementById('cotiz-notas') as HTMLTextAreaElement)?.value;
                if (notas) {
                  mensaje += `\n📝 ${notas}\n`;
                }
                
                mensaje += `\n¿Te gustaría coordinar una visita al showroom para verlo personalmente?\n\n`;
                mensaje += `Saludos! 😊`;
                
                const phoneNumber = telefonoInternacional(lead.telefono);
                const whatsappUrl = `https://wa.me/${phoneNumber}?text=${encodeURIComponent(mensaje)}`;
                window.open(whatsappUrl, '_blank');
                
                // Marcar tarea como completada si existe
                const tareaRelacionada = tareasPendientes.find(
                  t => t.leadId === lead.id && t.tipo === 'cotizar' && !t.completada
                );
                if (tareaRelacionada) {
                  completarTarea(tareaRelacionada.id);
                }
                
                setShowCotizadorModal(false);
                setLeadParaCotizacion(null);
                setCotizacionActual({});
              }}
              className="w-full px-6 py-4 bg-gradient-to-r from-green-500 to-blue-500 text-white font-bold rounded-lg hover:from-green-600 hover:to-blue-600 transition-all shadow-lg text-lg"
            >
              💬 Enviar Cotización por WhatsApp
            </button>
          </div>
        )}
      </div>
    </Dialogo>
  </div>
)}
{/* Modal: Plantillas WhatsApp */}
{showPlantillasModal && leadParaWhatsApp && (
  <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
    <Dialogo onClose={() => setShowPlantillasModal(false)} etiqueta="Plantillas de WhatsApp" className="bg-white rounded-xl p-6 w-full max-w-2xl max-h-[90vh] overflow-y-auto">
      <div className="flex justify-between items-center mb-6">
        <div>
          <h3 className="text-xl font-semibold text-gray-800">
            💬 Plantillas de WhatsApp
          </h3>
          <p className="text-sm text-gray-600">
            {leadParaWhatsApp.nombre}
          </p>
        </div>
        <button
          onClick={() => {
            setShowPlantillasModal(false);
            setLeadParaWhatsApp(null);
          }}
        >
          <X size={24} className="text-gray-600" />
        </button>
      </div>

      <div className="space-y-3">
        {Object.entries(plantillasWhatsApp).map(([key, plantilla]) => {
          const mensaje = plantilla.plantilla(
            leadParaWhatsApp.nombre,
            leadParaWhatsApp.modelo,
            currentUser?.name || 'Vendedor'
          );
          
          return (
            <button
              key={key}
              onClick={() => {
                const phoneNumber = telefonoInternacional(leadParaWhatsApp.telefono);
                const whatsappUrl = `https://wa.me/${phoneNumber}?text=${encodeURIComponent(mensaje)}`;
                window.open(whatsappUrl, '_blank');
                
                // Nota interna automática (se guarda en el backend)
                guardarNotaAuto(leadParaWhatsApp.id, `Envió plantilla "${plantilla.nombre}" por WhatsApp`);
                
                setShowPlantillasModal(false);
                setLeadParaWhatsApp(null);
              }}
              className="w-full p-4 border-2 border-gray-200 rounded-lg text-left hover:border-green-500 hover:bg-green-50 transition-all group"
            >
              <div className="flex items-start justify-between">
                <div className="flex-1">
                  <div className="flex items-center space-x-2 mb-2">
                    <span className="text-2xl">{plantilla.emoji}</span>
                    <p className="font-semibold text-gray-900 group-hover:text-green-700">
                      {plantilla.nombre}
                    </p>
                  </div>
                  <p className="text-sm text-gray-600 line-clamp-3 whitespace-pre-wrap">
                    {mensaje}
                  </p>
                </div>
                <div className="ml-3 opacity-0 group-hover:opacity-100 transition-opacity">
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor" className="text-green-600">
                    <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893A11.821 11.821 0 0020.89 3.587"/>
                  </svg>
                </div>
              </div>
            </button>
          );
        })}
        
        {/* Opción de mensaje personalizado */}
        <button
          onClick={() => {
            const phoneNumber = telefonoInternacional(leadParaWhatsApp.telefono);
            const mensaje = `Hola ${leadParaWhatsApp.nombre}! Soy ${currentUser?.name} de ${nombreMarca}. `;
            const whatsappUrl = `https://wa.me/${phoneNumber}?text=${encodeURIComponent(mensaje)}`;
            window.open(whatsappUrl, '_blank');
            setShowPlantillasModal(false);
            setLeadParaWhatsApp(null);
          }}
          className="w-full p-4 border-2 border-dashed border-gray-300 rounded-lg text-left hover:border-blue-500 hover:bg-blue-50 transition-all"
        >
          <div className="flex items-center space-x-2">
            <span className="text-2xl">✍️</span>
            <div>
              <p className="font-semibold text-gray-900">Mensaje Personalizado</p>
              <p className="text-sm text-gray-600">Escribir mensaje desde cero</p>
            </div>
          </div>
        </button>
      </div>
    </Dialogo>
  </div>
)}
{/* Modal: Notas Internas */}
{showNotasModal && leadParaNotas && (
  <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
    <Dialogo onClose={() => setShowNotasModal(false)} etiqueta="Notas internas" className="bg-white rounded-xl p-6 w-full max-w-3xl max-h-[90vh] overflow-y-auto">
      <div className="flex justify-between items-center mb-6">
        <div>
          <h3 className="text-xl font-semibold text-gray-800 flex items-center">
            <span className="mr-2">📝</span>
            Notas Internas del Equipo
          </h3>
          <p className="text-sm text-gray-600 mt-1">
            {leadParaNotas.nombre} - {showPhone(leadParaNotas.telefono)} | {leadParaNotas.modelo}
          </p>
          <p className="text-xs text-gray-500 mt-1">
            💡 Estas notas son privadas y solo las ve el equipo interno
          </p>
        </div>
        <button
          onClick={() => {
            setShowNotasModal(false);
            setLeadParaNotas(null);
          }}
        >
          <X size={24} className="text-gray-600" />
        </button>
      </div>

      {/* Datos del rubro: temperatura y campos personalizados */}
      {(etiquetasCrm().length > 0 || camposExtra().length > 0) && (
        <div className="mb-6 space-y-3">
          {etiquetasCrm().length > 0 && (
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-sm font-medium text-gray-700">Temperatura:</span>
              <EtiquetaSelector
                etiqueta={leadParaNotas.etiqueta}
                onChange={(et) => guardarDatosLead(leadParaNotas.id, { etiqueta: et })}
              />
            </div>
          )}
          <CamposFicha
            campos={leadParaNotas.campos}
            onGuardar={(campos) => guardarDatosLead(leadParaNotas.id, { campos })}
          />
        </div>
      )}

      {/* Timeline de notas */}
      <div className="space-y-3 mb-6 max-h-96 overflow-y-auto">
        {(!leadParaNotas.notasInternas || leadParaNotas.notasInternas.length === 0) ? (
          <div className="text-center py-12 bg-gray-50 rounded-lg border-2 border-dashed border-gray-300">
            <span className="text-4xl mb-3 block">📋</span>
            <p className="text-gray-500">No hay notas internas para este lead</p>
            <p className="text-sm text-gray-400 mt-2">
              Agrega la primera nota para comenzar el seguimiento
            </p>
          </div>
        ) : (
          leadParaNotas.notasInternas
            .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
            .map((nota) => {
              const esNotaPropia = nota.userId === currentUser?.id;
              
              return (
                <div
                  key={nota.id}
                  className={`border-l-4 p-4 rounded-lg ${
                    esNotaPropia 
                      ? "border-blue-500 bg-blue-50" 
                      : "border-gray-300 bg-gray-50"
                  }`}
                >
                  <div className="flex items-start justify-between">
                    <div className="flex-1">
                      <div className="flex items-center space-x-2 mb-1">
                        <span className="font-semibold text-gray-900">
                          {nota.usuario}
                        </span>
                        {esNotaPropia && (
                          <span className="px-2 py-0.5 bg-blue-500 text-white text-xs rounded-full">
                            Tú
                          </span>
                        )}
                        <span className="text-xs text-gray-500">
                          {new Date(nota.timestamp).toLocaleDateString("es-AR", {
                            day: '2-digit',
                            month: 'short',
                            year: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit'
                          })}
                        </span>
                      </div>
                      <p className="text-sm text-gray-700 whitespace-pre-wrap">
                        {nota.texto}
                      </p>
                    </div>
                    {(esNotaPropia || canManageUsers()) && (
                      <button
                        onClick={() => handleEliminarNota(leadParaNotas.id, nota.id)}
                        className="ml-2 p-1 text-red-600 hover:text-red-800"
                        title="Eliminar nota"
                      >
                        <Trash2 size={16} />
                      </button>
                    )}
                  </div>
                </div>
              );
            })
        )}
      </div>

      {/* Agregar nueva nota */}
      <div className="border-t pt-4">
        <label className="block text-sm font-medium text-gray-700 mb-2">
          ✍️ Agregar nueva nota interna
        </label>
        <textarea
          id="nueva-nota-interna"
          placeholder="Ej: Cliente pidió descuento, esperando aprobación de gerencia..."
          className="w-full px-3 py-2 border border-gray-300 rounded-lg resize-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
          rows={3}
        />
        <div className="flex space-x-3 mt-3">
          <button
            onClick={handleAgregarNota}
            className="flex-1 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 font-medium"
          >
            Agregar Nota
          </button>
          <button
            onClick={() => {
              setShowNotasModal(false);
              setLeadParaNotas(null);
            }}
            className="flex-1 px-4 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50"
          >
            Cerrar
          </button>
        </div>
      </div>
    </Dialogo>
  </div>
)}
{/* Modal: Asignar/Editar Meta */}
{showMetasModal && (
  <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
    <Dialogo onClose={() => setShowMetasModal(false)} etiqueta="Meta del vendedor" className="bg-white rounded-xl p-6 w-full max-w-lg">
      <div className="flex justify-between items-center mb-6">
        <h3 className="text-xl font-semibold text-gray-800">
          {editingMeta && editingMeta.id ? '✏️ Editar Meta' : '🎯 Asignar Nueva Meta'}
        </h3>
        <button
          onClick={() => {
            setShowMetasModal(false);
            setEditingMeta(null);
          }}
        >
          <X size={24} className="text-gray-600" />
        </button>
      </div>

      <div className="space-y-4">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">
            Vendedor *
          </label>
          <select
            id="meta-vendedor"
            defaultValue={editingMeta?.vendedor_id || ''}
            disabled={editingMeta && editingMeta.id ? true : false}
            className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500"
          >
            <option value="">Seleccionar vendedor</option>
            {getVisibleUsers()
              .filter((u) => u.role === "vendedor" && u.active)
              .map((vendedor) => (
                <option key={vendedor.id} value={vendedor.id}>
                  {vendedor.name} - {userById.get(vendedor.reportsTo)?.name || 'Sin supervisor'}
                </option>
              ))}
          </select>
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">
            Mes *
          </label>
          <input
            type="month"
            id="meta-mes"
            defaultValue={editingMeta?.mes || mesLocal()}
            disabled={editingMeta && editingMeta.id ? true : false}
            className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">
            Meta de Ventas *
          </label>
          <input
            type="number"
            id="meta-ventas"
            defaultValue={editingMeta?.meta_ventas || ''}
            min="0"
            placeholder="Ej: 5"
            className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500"
          />
          <p className="text-xs text-gray-500 mt-1">
            Cantidad de ventas (leads en estado "Vendido") que debe lograr
          </p>
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">
            Meta de Leads Gestionados *
          </label>
          <input
            type="number"
            id="meta-leads"
            defaultValue={editingMeta?.meta_leads || ''}
            min="0"
            placeholder="Ej: 25"
            className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500"
          />
          <p className="text-xs text-gray-500 mt-1">
            Cantidad total de leads que debe gestionar en el mes
          </p>
        </div>

        <div className="bg-purple-50 border border-purple-200 rounded-lg p-4">
          <p className="text-sm text-purple-800">
            💡 <strong>Consejo:</strong> Las metas realistas motivan mejor. 
            Analiza el desempeño histórico antes de asignar.
          </p>
        </div>
      </div>

      <div className="flex space-x-3 pt-6">
        <button
  onClick={async () => {
    const vendedor_id = parseInt(
      (document.getElementById('meta-vendedor') as HTMLSelectElement).value
    );
    const mes = (document.getElementById('meta-mes') as HTMLInputElement).value;
    const meta_ventas = parseInt(
      (document.getElementById('meta-ventas') as HTMLInputElement).value
    );
    const meta_leads = parseInt(
      (document.getElementById('meta-leads') as HTMLInputElement).value
    );

    if (!vendedor_id || !mes || !meta_ventas || !meta_leads) {
      avisar('Por favor completa todos los campos');
      return;
    }

    try {
      if (editingMeta && editingMeta.id) {
        // Actualizar meta existente
        const metaActualizada = await apiUpdateMeta(editingMeta.id, {
          meta_ventas: meta_ventas,
          meta_leads: meta_leads,
        });
        setMetas(prev => prev.map(m => m.id === editingMeta.id ? metaActualizada : m));
      } else {
        // Crear nueva meta
        const nuevaMeta = await apiCreateMeta({
          vendedor_id: vendedor_id,
          mes,
          meta_ventas: meta_ventas,
          meta_leads: meta_leads,
        });
        setMetas(prev => [...prev, nuevaMeta]);
      }

      setShowMetasModal(false);
      setEditingMeta(null);
      avisar('Meta guardada exitosamente');
    } catch (error) {
      avisar(mensajeDeError(error, 'Error al guardar la meta'));
    }
  }}
          className="flex-1 px-4 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 font-medium"
        >
          {editingMeta && editingMeta.id ? 'Actualizar Meta' : 'Asignar Meta'}
        </button>
        <button
          onClick={() => {
            setShowMetasModal(false);
            setEditingMeta(null);
          }}
          className="flex-1 px-4 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50"
        >
          Cancelar
        </button>
      </div>
    </Dialogo>
  </div>
)}
{/* Modal: Asignar Tarea a Vendedor */}
{showAsignarTareaModal && leadParaAsignarTarea && (
  <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
    <Dialogo onClose={() => setShowAsignarTareaModal(false)} etiqueta="Asignar tarea" className="bg-white rounded-xl p-6 w-full max-w-2xl max-h-[90vh] overflow-y-auto">
      <div className="flex justify-between items-center mb-6">
        <div>
          <h3 className="text-xl font-semibold text-gray-800">
            📋 Asignar Tarea a Vendedor
          </h3>
          <p className="text-sm text-gray-600 mt-1">
            Lead: {leadParaAsignarTarea.nombre} - {showPhone(leadParaAsignarTarea.telefono)}
          </p>
        </div>
        <button
          onClick={() => {
            setShowAsignarTareaModal(false);
            setLeadParaAsignarTarea(null);
            setVendedorSeleccionadoTarea(null);
          }}
        >
          <X size={24} className="text-gray-600" />
        </button>
      </div>

      {/* Información del lead */}
      <div className="bg-gradient-to-r from-blue-50 to-purple-50 rounded-lg p-4 mb-4 border-l-4 border-blue-500">
        <div className="grid grid-cols-2 gap-3 text-sm">
          <div>
            <span className="font-medium text-gray-700">Cliente:</span>{" "}
            <span className="text-gray-900 font-semibold">{leadParaAsignarTarea.nombre}</span>
          </div>
          <div>
            <span className="font-medium text-gray-700">Teléfono:</span>{" "}
            <span className="text-gray-900">{showPhone(leadParaAsignarTarea.telefono)}</span>
          </div>
          <div>
            <span className="font-medium text-gray-700">{voc('item')}:</span>{" "}
            <span className="text-gray-900">{leadParaAsignarTarea.modelo}</span>
          </div>
          <div>
            <span className="font-medium text-gray-700">Estado:</span>{" "}
            <span className={`px-2 py-0.5 rounded-full text-xs font-medium text-white ${estados[leadParaAsignarTarea.estado]?.color || "bg-gray-500"}`}>
              {estados[leadParaAsignarTarea.estado]?.label || "Desconocido"}
            </span>
          </div>
        </div>
      </div>

      <div className="space-y-4">
        {/* Seleccionar vendedor */}
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">
            Asignar Tarea A: *
          </label>
          <div className="space-y-2 max-h-48 overflow-y-auto border border-gray-200 rounded-lg p-3">
            {getVisibleUsers()
              .filter((u) => u.role === "vendedor" && u.active)
              .map((vendedor) => {
                const tareasActuales = tareasPendientes.filter(
                  t => t.asignadoA === vendedor.id && !t.completada
                ).length;

                return (
                  <div
                    key={vendedor.id}
                    onClick={() => setVendedorSeleccionadoTarea(vendedor.id)}
                    className={`p-3 border-2 rounded-lg cursor-pointer transition-all ${
                      vendedorSeleccionadoTarea === vendedor.id
                        ? "border-blue-500 bg-blue-50"
                        : "border-gray-200 hover:bg-gray-50"
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center space-x-3">
                        <div className="w-10 h-10 bg-gradient-to-br from-blue-500 to-purple-500 rounded-full flex items-center justify-center">
                          <span className="text-white font-bold text-sm">
                            {vendedor.name.split(' ').map((n: string) => n[0]).join('').toUpperCase().substring(0, 2)}
                          </span>
                        </div>
                        <div>
                          <p className="font-medium text-gray-900">{vendedor.name}</p>
                          <p className="text-xs text-gray-500">
                            {userById.get(vendedor.reportsTo)?.name || 'Sin supervisor'}
                          </p>
                        </div>
                      </div>
                      <div className="text-right">
                        <p className="text-xs text-gray-500">Tareas pendientes</p>
                        <p className={`font-bold ${
                          tareasActuales === 0 ? 'text-green-600' :
                          tareasActuales < 3 ? 'text-yellow-600' :
                          'text-red-600'
                        }`}>
                          {tareasActuales}
                        </p>
                      </div>
                    </div>
                  </div>
                );
              })}
          </div>
          <p className="text-xs text-gray-500 mt-2">
            💡 Se muestra la carga actual de tareas de cada vendedor
          </p>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Tipo de Tarea *
            </label>
            <select
              id="tarea-tipo"
              defaultValue="llamar"
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
            >
              <option value="llamar">📞 Llamar al Cliente</option>
              <option value="whatsapp">💬 Enviar WhatsApp</option>
              <option value="email">📧 Enviar Email</option>
              <option value="cotizar">💰 Preparar Cotización</option>
              <option value="seguimiento">👁️ Hacer Seguimiento</option>
              {leadParaAsignarTarea.estado === 'perdido' && (
                <option value="recuperar_perdido">🔄 Intentar Recuperar Lead</option>
              )}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Prioridad *
            </label>
            <select
              id="tarea-prioridad"
              defaultValue="media"
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
            >
              <option value="alta">🔴 Alta - Urgente</option>
              <option value="media">🟡 Media - Normal</option>
              <option value="baja">🔵 Baja - Cuando pueda</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Fecha Límite *
            </label>
            <input
              type="date"
              id="tarea-fecha"
              min={diaLocal()}
              defaultValue={diaLocal()}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Hora Límite
            </label>
            <input
              type="time"
              id="tarea-hora"
              defaultValue="18:00"
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
            />
          </div>
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">
            Instrucciones para el Vendedor *
          </label>
          <textarea
            id="tarea-descripcion"
            rows={4}
            placeholder="Ej: Llamar al cliente para ofrecerle descuento del 10% si cierra esta semana..."
            className="w-full px-3 py-2 border border-gray-300 rounded-lg resize-none focus:ring-2 focus:ring-blue-500"
          />
        </div>

        {/* Plantillas rápidas */}
        <div className="bg-purple-50 border border-purple-200 rounded-lg p-4">
          <p className="text-sm font-medium text-purple-900 mb-3">
            ⚡ Plantillas Rápidas:
          </p>
          <div className="grid grid-cols-2 gap-2">
            <button
              onClick={() => {
                (document.getElementById('tarea-descripcion') as HTMLTextAreaElement).value = 
                  `Llamar a ${leadParaAsignarTarea.nombre} para hacer seguimiento del ${leadParaAsignarTarea.modelo}. Verificar interés y ofrecerle test drive.`;
              }}
              className="px-3 py-2 text-xs bg-white border border-purple-300 text-purple-700 rounded hover:bg-purple-100 text-left"
            >
              📞 Seguimiento + Test Drive
            </button>
            <button
              onClick={() => {
                (document.getElementById('tarea-descripcion') as HTMLTextAreaElement).value = 
                  `Enviar cotización actualizada del ${leadParaAsignarTarea.modelo} con descuentos vigentes. Incluir comparativa de planes de financiación.`;
              }}
              className="px-3 py-2 text-xs bg-white border border-purple-300 text-purple-700 rounded hover:bg-purple-100 text-left"
            >
              💰 Cotización con descuentos
            </button>
            <button
              onClick={() => {
                (document.getElementById('tarea-descripcion') as HTMLTextAreaElement).value = 
                  `Contactar a ${leadParaAsignarTarea.nombre} por WhatsApp para resolver dudas sobre el ${leadParaAsignarTarea.modelo}. Ser proactivo y ofrecer ayuda.`;
              }}
              className="px-3 py-2 text-xs bg-white border border-purple-300 text-purple-700 rounded hover:bg-purple-100 text-left"
            >
              💬 Contacto por WhatsApp
            </button>
            {leadParaAsignarTarea.estado === 'perdido' && (
              <button
                onClick={() => {
                  (document.getElementById('tarea-descripcion') as HTMLTextAreaElement).value = 
                    `RECUPERAR LEAD PERDIDO: Contactar a ${leadParaAsignarTarea.nombre} con nueva oferta especial para ${leadParaAsignarTarea.modelo}. Intentar reactivar interés.`;
                  (document.getElementById('tarea-prioridad') as HTMLSelectElement).value = 'alta';
                }}
                className="px-3 py-2 text-xs bg-white border border-orange-300 text-orange-700 rounded hover:bg-orange-100 text-left"
              >
                🔄 Recuperar Lead Perdido
              </button>
            )}
          </div>
        </div>

        {/* Preview de la tarea */}
        {vendedorSeleccionadoTarea && (
          <div className="bg-green-50 border border-green-200 rounded-lg p-4">
            <p className="text-sm font-medium text-green-900 mb-2">
              ✅ Vista Previa de la Asignación:
            </p>
            <p className="text-sm text-green-800">
              <strong>{userById.get(vendedorSeleccionadoTarea)?.name}</strong> recibirá una alerta 
              y verá esta tarea en su sección "Mis Tareas" con la prioridad seleccionada.
            </p>
          </div>
        )}
      </div>

      <div className="flex space-x-3 pt-6">
        <button
          onClick={handleAsignarTareaAVendedor}
          disabled={!vendedorSeleccionadoTarea}
          className={`flex-1 px-4 py-3 rounded-lg font-medium transition-all ${
            vendedorSeleccionadoTarea
              ? 'bg-gradient-to-r from-blue-600 to-purple-600 text-white hover:from-blue-700 hover:to-purple-700 shadow-lg'
              : 'bg-gray-300 text-gray-500 cursor-not-allowed'
          }`}
        >
          {vendedorSeleccionadoTarea
            ? `✅ Asignar Tarea a ${userById.get(vendedorSeleccionadoTarea)?.name}`
            : '⚠️ Selecciona un Vendedor'}
        </button>
        <button
          onClick={() => {
            setShowAsignarTareaModal(false);
            setLeadParaAsignarTarea(null);
            setVendedorSeleccionadoTarea(null);
          }}
          className="px-6 py-3 border-2 border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50 font-medium"
        >
          Cancelar
        </button>
      </div>
    </Dialogo>
  </div>
)}
{/* Modal: Seleccionar Lead para Asignar Tarea */}
{showSeleccionarLeadModal && (
  <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
    <Dialogo onClose={() => setShowSeleccionarLeadModal(false)} etiqueta="Elegir lead" className="bg-white rounded-xl p-6 w-full max-w-4xl max-h-[90vh] overflow-y-auto">
      <div className="flex justify-between items-center mb-6">
        <h3 className="text-xl font-semibold text-gray-800">
          Seleccionar Lead para Asignar Tarea
        </h3>
        <button
          onClick={() => {
            setShowSeleccionarLeadModal(false);
          }}
        >
          <X size={24} className="text-gray-600" />
        </button>
      </div>

      {/* Buscador */}
      <div className="mb-4">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400" size={20} />
          <input
            type="text"
            placeholder="Buscar por nombre, teléfono o modelo..."
            id="buscar-lead-tarea"
            aria-label="Buscar lead"
            value={busquedaLeadTarea}
            onChange={(e) => setBusquedaLeadTarea(e.target.value)}
            className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
          />
        </div>
      </div>

      {/* Lista de leads */}
      <div className="space-y-2 max-h-96 overflow-y-auto">
        {(() => {
          const searchTerm = busquedaLeadTarea.trim().toLowerCase();
          const candidatos = getFilteredLeads()
            .filter(l =>
              estados[l.estado]?.tipo === 'abierta' &&
              l.vendedor &&
              (searchTerm === '' ||
               String(l.nombre || '').toLowerCase().includes(searchTerm) ||
               String(l.telefono || '').includes(searchTerm) ||
               String(l.modelo || '').toLowerCase().includes(searchTerm))
            );
          if (!candidatos.length) {
            return <p className="py-6 text-center text-sm text-gray-500">{searchTerm ? 'Ningún lead abierto coincide con la búsqueda.' : 'No hay leads abiertos asignados para darles una tarea.'}</p>;
          }
          return candidatos
            .slice(0, 100)
            .map(lead => {
              const vendedor = lead.vendedor ? userById.get(lead.vendedor) : null;
              
              return (
                <div
                  key={lead.id}
                  onClick={() => {
                    setLeadParaAsignarTarea(lead);
                    setVendedorSeleccionadoTarea(lead.vendedor);
                    setShowSeleccionarLeadModal(false);
                    setShowAsignarTareaModal(true);
                  }}
                  className="border-2 border-gray-200 rounded-lg p-4 hover:border-blue-500 hover:bg-blue-50 cursor-pointer transition-all"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex-1">
                      <div className="flex items-center space-x-3">
                        <div className="flex-shrink-0">
                          <div className={`w-3 h-3 rounded-full ${estados[lead.estado]?.color || "bg-gray-500"}`}></div>
                        </div>
                        <div>
                          <p className="font-semibold text-gray-900">{lead.nombre}</p>
                          <p className="text-sm text-gray-600">{showPhone(lead.telefono)} • {lead.modelo}</p>
                          <div className="flex items-center space-x-2 mt-1">
                            <span className={`px-2 py-0.5 rounded-full text-xs font-medium text-white ${estados[lead.estado]?.color || "bg-gray-500"}`}>
                              {estados[lead.estado]?.label || "Desconocido"}
                            </span>
                            <span className="text-xs text-gray-500">
                              {fuentes[lead.fuente]?.icon} {fuentes[lead.fuente]?.label}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                    <div className="text-right ml-4">
                      <p className="text-sm font-medium text-gray-700">
                        {vendedor?.name || 'Sin vendedor'}
                      </p>
                      <p className="text-xs text-gray-500">
                        {lead.fecha ? new Date(lead.fecha).toLocaleDateString('es-AR') : 'Sin fecha'}
                      </p>
                    </div>
                  </div>
                </div>
              );
            });
        })()}
      </div>

      {(() => {
        const leadsDisponibles = getFilteredLeads().filter(l => 
          !esGanada(l.estado) && 
          l.estado !== 'numero_invalido' &&
          l.vendedor
        );

        if (leadsDisponibles.length === 0) {
          return (
            <div className="text-center py-12 bg-gray-50 rounded-lg border-2 border-dashed border-gray-300">
              <p className="text-gray-500">No hay leads activos con vendedores asignados</p>
              <p className="text-sm text-gray-400 mt-2">
                Asigna vendedores a los leads primero
              </p>
            </div>
          );
        }
        return null;
      })()}

      <div className="mt-6 flex justify-end">
        <button
          onClick={() => {
            setShowSeleccionarLeadModal(false);
          }}
          className="px-4 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50"
        >
          Cancelar
        </button>
      </div>
    </Dialogo>
  </div>
)}
{/* Modal: Reasignación Masiva */}
{showReasignacionMasivaModal && (
  <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
    <Dialogo onClose={() => setShowReasignacionMasivaModal(false)} etiqueta="Reasignación masiva" className="bg-white rounded-xl p-8 w-full max-w-2xl">
      <div className="flex justify-between items-center mb-6">
        <h3 className="text-2xl font-bold text-gray-800">
          🔄 Reasignación Masiva de Leads
        </h3>
        <button onClick={() => setShowReasignacionMasivaModal(false)}>
          <X size={24} className="text-gray-600" />
        </button>
      </div>

      <div className="bg-blue-50 border-l-4 border-blue-500 p-4 mb-6">
        <p className="text-sm text-blue-800">
          <strong>📊 Leads seleccionados:</strong> {selectedLeads.size}
        </p>
        <p className="text-xs text-blue-600 mt-1">
          Los leads serán reasignados equitativamente entre los vendedores del gerente/supervisor seleccionado
        </p>
      </div>

      <div className="space-y-4">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">
            Seleccionar Gerente/Supervisor
          </label>
          <select
            value={equipoDestinoReasignacion}
            onChange={(e) => setEquipoDestinoReasignacion(e.target.value)}
            className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
          >
            <option value="">-- Selecciona un gerente/supervisor --</option>
            {/* Filtrar solo gerentes y supervisores activos */}
            {users
              .filter(u => (u.role === 'gerente' || u.role === 'supervisor') && u.active !== false)
              .map(gerente => {
                const cantidadVendedores = getVendedoresBajoLider(gerente.id).length;
                
                return (
                  <option key={gerente.id} value={gerente.id}>
                    {gerente.name} ({roles[gerente.role]}) - {cantidadVendedores} vendedor{cantidadVendedores !== 1 ? 'es' : ''}
                  </option>
                );
              })}
          </select>
        </div>

        {equipoDestinoReasignacion && (
          <div className="bg-green-50 border border-green-200 rounded-lg p-4">
            <p className="text-sm font-medium text-green-900 mb-2">
              👥 Vendedores bajo {users.find(u => u.id === parseInt(equipoDestinoReasignacion))?.name}:
            </p>
            <div className="flex flex-wrap gap-2">
              {getVendedoresBajoLider(parseInt(equipoDestinoReasignacion))
                .map(v => (
                  <span key={v.id} className="px-3 py-1 bg-white border border-green-300 rounded-full text-sm text-green-800">
                    {v.name}
                  </span>
                ))}
            </div>
            <p className="text-xs text-green-700 mt-3">
              ✅ Cada vendedor recibirá aproximadamente {Math.ceil(
                selectedLeads.size /
                Math.max(1, getVendedoresBajoLider(parseInt(equipoDestinoReasignacion)).length)
              )} leads
            </p>
          </div>
        )}

        <div className="bg-yellow-50 border-l-4 border-yellow-500 p-4">
          <p className="text-sm font-medium text-yellow-800">
            🔁 Los leads reasignados pasarán como RELLAMADOS:
          </p>
          <ul className="text-xs text-yellow-700 mt-2 space-y-1 ml-4">
            <li>• Estado: <strong>Rellamado</strong></li>
            <li>• Fecha: <strong>Hoy</strong></li>
            <li>• Observaciones: <strong>Se mantienen las notas previas</strong></li>
          </ul>
        </div>
      </div>

      <div className="flex space-x-3 pt-6">
        <button
          onClick={handleReasignacionMasiva}
          disabled={!equipoDestinoReasignacion}
          className={`flex-1 px-6 py-3 rounded-lg font-medium transition-all ${
            equipoDestinoReasignacion
              ? 'bg-gradient-to-r from-green-600 to-blue-600 text-white hover:from-green-700 hover:to-blue-700 shadow-lg'
              : 'bg-gray-300 text-gray-500 cursor-not-allowed'
          }`}
        >
          {equipoDestinoReasignacion
            ? `✅ Reasignar ${selectedLeads.size} Leads`
            : '⚠️ Selecciona un Gerente/Supervisor'}
        </button>
        <button
          onClick={() => setShowReasignacionMasivaModal(false)}
          className="px-6 py-3 border-2 border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50 font-medium"
        >
          Cancelar
        </button>
      </div>
    </Dialogo>
  </div>
)}
        </>)}
      </div>

{/* WhatsApp Chat Panel */}
{leadParaMiniChat && currentUser && (
  <WhatsAppPanel
    lead={{
      id: leadParaMiniChat.id,
      nombre: leadParaMiniChat.nombre,
      telefono: leadParaMiniChat.telefono,
      modelo: leadParaMiniChat.modelo
    }}
    onClose={() => setLeadParaMiniChat(null)}
    waApiUrl={WHATSAPP_BOT_URL}
  />
)}

    </div>
  );
}