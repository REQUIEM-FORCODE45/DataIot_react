import axios from "axios";
import type { DashboardDto } from "./dashboards";
import type { SharedAppearance } from "@/types/shared-appearance";

export interface SharedPayload {
  success: boolean;
  name: string;
  gridVersion: number;
  sensors: DashboardDto["sensors"];
  sensorOrder: string[];
  widgetConfig: Record<string, string[]>;
  layout: DashboardDto["layout"];
  limits: DashboardDto["limits"];
  updatedAt: string;
  appearance?: SharedAppearance | null;
  share: {
    prefix: string;
    expires_at: string;
    protected: boolean;
  };
  shareToken?: string;
}

/**
 * app.js monta /api/shared (misma app que sirve el socket y /command).
 * La base de sensores apunta a OTRA app (app_auth), por eso no se reutiliza.
 *
 * Prioridad:
 * 1. VITE_SHARED_BASE_URL (explícita; la que se ajusta al desplegar).
 * 2. Derivada de VITE_SOCKET_BASE_URL (mismo host/puerto que /api/shared),
 *    sin el slash final (local: http://localhost:3000; prod: https://host/).
 * 3. Cadena vacía = mismo origen (último recurso; nunca rompe el import).
 */
const deriveSharedBase = (): string => {
  const explicit = import.meta.env.VITE_SHARED_BASE_URL;
  if (explicit) return String(explicit).replace(/\/+$/, "");

  const socketBase = import.meta.env.VITE_SOCKET_BASE_URL;
  if (socketBase) return String(socketBase).replace(/\/+$/, "");

  return "";
};

const sharedBaseUrl = deriveSharedBase();
const commandBaseUrl = import.meta.env.VITE_COMMAND_BASE_URL
  ? String(import.meta.env.VITE_COMMAND_BASE_URL).replace(/\/+$/, "")
  : "";

const sharedApi = axios.create({
  baseURL: sharedBaseUrl,
  withCredentials: true,
});

const sharedCommandApi = axios.create({
  baseURL: commandBaseUrl || sharedBaseUrl,
  withCredentials: true,
});

if (!sharedBaseUrl) {
  console.warn(
    "[shared] Sin base URL: define VITE_SHARED_BASE_URL o VITE_SOCKET_BASE_URL. Se usará el mismo origen."
  );
}

const shareHeaders = (shareToken?: string | null) => {
  const headers: Record<string, string> = {};
  if (shareToken) headers["x-share-token"] = shareToken;
  return headers;
};

export const apiShared = {
  get: async (token: string, shareToken?: string | null): Promise<SharedPayload> => {
    const response = await sharedApi.get(`/api/shared/${token}`, {
      headers: shareHeaders(shareToken),
    });
    return response.data;
  },

  unlock: async (token: string, password: string): Promise<SharedPayload> => {
    const response = await sharedApi.post(`/api/shared/${token}/unlock`, { password });
    return response.data;
  },

  getAppearance: async (
    token: string
  ): Promise<{ success: boolean; name?: string; appearance: SharedAppearance | null }> => {
    const response = await sharedApi.get(`/api/shared/${token}/appearance`);
    return response.data;
  },

  updateAppearance: async (
    token: string,
    appearance: SharedAppearance,
    shareToken?: string | null
  ): Promise<{ success: boolean; appearance: SharedAppearance }> => {
    const response = await sharedApi.put(
      `/api/shared/${token}/appearance`,
      { appearance },
      { headers: shareHeaders(shareToken) }
    );
    return response.data;
  },

  resetAppearance: async (
    token: string,
    shareToken?: string | null
  ): Promise<{ success: boolean; appearance: null }> => {
    const response = await sharedApi.delete(`/api/shared/${token}/appearance`, {
      headers: shareHeaders(shareToken),
    });
    return response.data;
  },

  recent: async (
    token: string,
    sensorId: string,
    limit = 100,
    shareToken?: string | null
  ): Promise<{ success: boolean; sensor: string; count: number; data: unknown[] }> => {
    const path = commandBaseUrl
      ? `/shared/${token}/sensors/${encodeURIComponent(sensorId)}/recent`
      : `/api/shared/${token}/sensors/${encodeURIComponent(sensorId)}/recent`;
    const response = await sharedCommandApi.get(path, {
      params: { limit },
      headers: shareHeaders(shareToken),
    });
    return response.data;
  },

  sendActuatorCommand: async (
    token: string,
    actuatorId: string,
    body: { action?: "press"; state?: boolean; value?: number },
    shareToken?: string | null
  ): Promise<{
    success: boolean;
    id_modulo: string;
    topic: string;
    payload: Record<string, unknown>;
    record?: Record<string, unknown>;
    msg?: string;
  }> => {
    const path = commandBaseUrl
      ? `/shared/${token}/actuators/${encodeURIComponent(actuatorId)}/command`
      : `/api/shared/${token}/actuators/${encodeURIComponent(actuatorId)}/command`;
    const response = await sharedCommandApi.post(path, body, {
      headers: shareHeaders(shareToken),
    });
    return response.data;
  },
};

export default sharedApi;
