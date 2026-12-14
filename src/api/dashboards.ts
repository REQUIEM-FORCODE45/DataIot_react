import axios from "axios";
import type { PersistedLayout } from "@/Dashboard/hooks/useDashboardLayout";
import type { ActuatorConfig } from "@/types/entidad";

export type DashboardDomain = "temp" | "energy" | "ambiente" | "actuator";

export interface DashboardSensor {
  id: string;
  label: string;
  domain: DashboardDomain;
  areaName: string;
  sedeName: string;
  actuatorConfig?: ActuatorConfig;
}

export interface DashboardDto {
  id: string;
  name: string;
  gridVersion: number;
  sensors: DashboardSensor[];
  sensorOrder: string[];
  widgetConfig: Record<string, string[]>;
  layout: PersistedLayout;
  limits: Record<string, { min: number; max: number; low: number; high: number }>;
  updatedAt: string;
  createdAt: string;
}

export interface DashboardPayload {
  name: string;
  gridVersion?: number;
  sensors?: DashboardSensor[];
  sensorOrder?: string[];
  widgetConfig?: Record<string, string[]>;
  layout?: PersistedLayout;
  limits?: DashboardDto["limits"];
  updatedAt?: string;
}

export interface ShareInfo {
  _id?: string;
  id?: string;
  name: string;
  prefix: string;
  token?: string | null;
  expires_at: string;
  protected?: boolean;
  last_used_at?: string | null;
  is_active?: boolean;
  createdAt?: string;
}

/**
 * app_auth.js monta /dashboards (junto a /auth, /user, /entidad).
 * Las bases existentes YA incluyen el prefijo del servicio (ej: /auth), por eso
 * NO se pueden reutilizar tal cual: el servicio de dashboards vive en la misma
 * app que /auth, así que se deriva quitándole su sufijo.
 *
 * Prioridad:
 * 1. VITE_DASHBOARDS_BASE_URL (explícita; la que se ajusta al desplegar).
 * 2. Derivada de VITE_AUTH_BASE_URL quitando el sufijo '/auth'
 *    (local: http://localhost:5000/auth -> http://localhost:5000;
 *     prod:  https://host/api/auth       -> https://host/api).
 * 3. Cadena vacía = mismo origen (último recurso; nunca rompe el import).
 */
const stripSuffix = (base: string, suffix: string): string => {
  const trimmed = base.replace(/\/+$/, "");
  return trimmed.endsWith(suffix) ? trimmed.slice(0, -suffix.length) : trimmed;
};

const deriveDashboardsBase = (): string => {
  const explicit = import.meta.env.VITE_DASHBOARDS_BASE_URL;
  if (explicit) return String(explicit).replace(/\/+$/, "");

  const authBase = import.meta.env.VITE_AUTH_BASE_URL;
  if (authBase) return stripSuffix(String(authBase), "/auth");

  const entidadBase = import.meta.env.VITE_ENTIDAD_BASE_URL;
  if (entidadBase) return stripSuffix(String(entidadBase), "/entidad");

  return "";
};

const dashboardsBaseUrl = deriveDashboardsBase();

const dashboardsApi = axios.create({
  baseURL: dashboardsBaseUrl,
  withCredentials: true,
});

if (!dashboardsBaseUrl) {
  console.warn(
    "[dashboards] Sin base URL: define VITE_DASHBOARDS_BASE_URL o VITE_AUTH_BASE_URL. Se usará el mismo origen."
  );
}

dashboardsApi.interceptors.request.use((config) => {
  config.headers = config.headers || {};
  config.headers["x-token"] = localStorage.getItem("token") || "";
  return config;
});

export const apiDashboards = {
  list: async (): Promise<{ ok: boolean; count: number; dashboards: DashboardDto[] }> => {
    const response = await dashboardsApi.get("/dashboards");
    return response.data;
  },

  create: async (payload: DashboardPayload): Promise<{ ok: boolean; dashboard: DashboardDto }> => {
    const response = await dashboardsApi.post("/dashboards", payload);
    return response.data;
  },

  get: async (id: string): Promise<{ ok: boolean; dashboard: DashboardDto }> => {
    const response = await dashboardsApi.get(`/dashboards/${id}`);
    return response.data;
  },

  update: async (
    id: string,
    payload: DashboardPayload
  ): Promise<{ ok: boolean; dashboard: DashboardDto }> => {
    const response = await dashboardsApi.put(`/dashboards/${id}`, payload);
    return response.data;
  },

  remove: async (id: string): Promise<{ ok: boolean; message: string }> => {
    const response = await dashboardsApi.delete(`/dashboards/${id}`);
    return response.data;
  },

  createShare: async (
    id: string,
    body: { expires_at: string; password?: string; name?: string }
  ): Promise<{
    ok: boolean;
    message: string;
    share: ShareInfo;
    token: string;
  }> => {
    const response = await dashboardsApi.post(`/dashboards/${id}/share`, body);
    return response.data;
  },

  listShares: async (
    id: string
  ): Promise<{ ok: boolean; count: number; shares: ShareInfo[] }> => {
    const response = await dashboardsApi.get(`/dashboards/${id}/shares`);
    return response.data;
  },

  revokeShare: async (
    id: string,
    shareId: string
  ): Promise<{ ok: boolean; message: string; share: ShareInfo }> => {
    const response = await dashboardsApi.delete(`/dashboards/${id}/shares/${shareId}`);
    return response.data;
  },
};

export default dashboardsApi;
