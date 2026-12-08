import axios from 'axios';
import { API_BASE, getTenantSlug, avisarSuspendido } from './tenant/store';
import { prefijoTenant } from './tenant/rutas';

/** sessionStorage: motivo por el que se cerró la sesión, para mostrarlo en el login. */
export const AVISO_LOGIN = 'pa_aviso_login';

// URL base del API: VITE_API_URL (con /api al final), ver .env.example.
const API_URL = API_BASE;

// Crear instancia de axios
export const api = axios.create({
  baseURL: API_URL,
  timeout: 10000,
  withCredentials: true,
});

// Interceptor: token + tenant (X-Tenant) en cada request
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    const slug = getTenantSlug();
    if (slug) {
      config.headers['X-Tenant'] = slug;
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// Interceptor para manejar respuestas
api.interceptors.response.use(
  (response) => {
    return response;
  },
  (error) => {
    if (error.response?.status === 423) {
      // Cuenta en solo lectura por un pago vencido: el banner de cobranza se actualiza
      window.dispatchEvent(new Event('pymeatenta:solo-lectura'));
    } else if (error.response?.status === 403 && error.response?.data?.codigo === 'debe_cambiar_clave') {
      // Tiene que elegir otra contraseña antes de seguir: el CRM muestra esa pantalla
      window.dispatchEvent(new Event('pymeatenta:cambiar-clave'));
    } else if (error.response?.status === 402) {
      // Cuenta suspendida: la app muestra la pantalla de cuenta suspendida
      avisarSuspendido(error.response?.data?.error);
    } else if (error.response?.status === 401 && !String(error.config?.url || '').includes('/auth/login')) {
      // Token expirado o inválido. Un login con credenciales malas también da
      // 401, pero ahí no se recarga: el error lo muestra la pantalla de login.
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      // El login muestra el motivo ("tu sesión venció", "tu usuario fue dado de baja")
      sessionStorage.setItem(AVISO_LOGIN, error.response?.data?.error || 'Tu sesión venció, volvé a iniciar sesión');
      window.location.href = `${prefijoTenant()}/`;
    }
    return Promise.reject(error);
  }
);

export default api;
