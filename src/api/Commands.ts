import axios from "axios";

import type { ModuleReading, MultiSensorHistoryResponse, SensorHistoryResponse, AsyncJobResponse, JobStatusResponse } from "@/types/sensor";

const commandBaseUrl = import.meta.env.VITE_COMMAND_BASE_URL;

if (!commandBaseUrl) {
  throw new Error("Missing VITE_COMMAND_BASE_URL in environment");
}

const commandApi = axios.create({
  baseURL: commandBaseUrl,
  withCredentials: true,
});

commandApi.interceptors.request.use((config) => {
  config.headers = config.headers || {};
  config.headers["x-token"] = localStorage.getItem("token") || "";
  return config;
});

type CommandModulesResponse = { success: boolean } &
  ({ data: ModuleReading[] } | { data?: ModuleReading[] });

export interface SensorConfig {
  id: string;
  value: string;
  minimo: number;
  maximo: number;
  alert: boolean;
  observacion?: string;
}

export interface SensorConfigResponse {
  success: boolean;
  data: SensorConfig[];
}

export interface SetConfigBody {
  id_sensor: string;
  maximo: number;
  minimo: number;
  alert: boolean;
  value: string;
  observacion?: string;
}

export interface AlertHistoryItem {
  id_sensor: string;
  configValue: string;
  value: number;
  limit: number;
  alertType: "maximo" | "minimo";
  createAt: string;
  detectedAt: string;
}

export interface AlertHistoryResponse {
  success: boolean;
  count: number;
  data: AlertHistoryItem[];
}

export interface TrackingDataPayload {
  id_sensor: string;
  lat: number;
  lng: number;
  speed?: number;
  altitude?: number;
}

export interface TrackingPoint {
  _id: string;
  lat: number;
  lng: number;
  speed?: number;
  altitude?: number;
  createAt: string;
}

export interface TrackingLastResponse {
  data: TrackingPoint[];
  config: unknown[];
}

export interface TrackingHistoryResponse {
  data: TrackingPoint[];
}

export interface ActuatorCommandPayload {
  action?: "press";
  state?: boolean;
  value?: number;
}

export interface ActuatorCommandResponse {
  success: boolean;
  id_modulo: string;
  topic: string;
  payload: Record<string, unknown>;
  record?: Record<string, unknown>;
  msg?: string;
}

export const apiCommands = {
  getLastModules: () => commandApi.get<CommandModulesResponse>("/modules/last-data"),
  getLastModulesFast: () => commandApi.get<CommandModulesResponse>("/modules/last-data-fast"),
  getSensorHistory: (id_sensor: string, length = 28) => commandApi.get<SensorHistoryResponse>(`/get/${id_sensor}/${length}/data`),
  getSensorConfig: (id_sensor: string) => commandApi.get(`/get/${id_sensor}/config`),
  getSensorsRange: (sensorIds: string[], init: string, end: string) => {
    const sensorsParam = encodeURIComponent(sensorIds.join(","));
    const initParam = encodeURIComponent(init);
    const endParam = encodeURIComponent(end);
    return commandApi.get<MultiSensorHistoryResponse>(`/gets/${sensorsParam}/${initParam}/${endParam}/data`);
  },
  getSensorsRangeAsync: (
    sensorIds: string[],
    init: string,
    end: string,
    options?: { maxPoints?: number; fields?: string[] }
  ) => {
    const sensorsParam = encodeURIComponent(sensorIds.join(","));
    const initParam = encodeURIComponent(init);
    const endParam = encodeURIComponent(end);
    const params: Record<string, string | number> = {};
    if (options?.maxPoints) params.maxPoints = options.maxPoints;
    if (options?.fields?.length) params.fields = options.fields.join(",");
    return commandApi.get<AsyncJobResponse>(`/gets/async/${sensorsParam}/${initParam}/${endParam}/data`, {
      params: Object.keys(params).length ? params : undefined,
    });
  },
  exportSensorsCsv: (
    sensorIds: string[],
    init: string,
    end: string,
    fields?: string[]
  ) => {
    const sensorsParam = encodeURIComponent(sensorIds.join(","));
    const initParam = encodeURIComponent(init);
    const endParam = encodeURIComponent(end);
    return commandApi.get<Blob>(`/export/csv/${sensorsParam}/${initParam}/${endParam}`, {
      params: fields?.length ? { fields: fields.join(",") } : undefined,
      responseType: "blob",
      timeout: 180000,
    });
  },
  getJobStatus: (jobId: string) => {
    return commandApi.get<JobStatusResponse>(`/job/${jobId}`);
  },
  getSensorConfigs: (moduloId: string) => commandApi.get<SensorConfigResponse>(`/configs/module/${moduloId}`),
  setSensorConfig: (data: SetConfigBody) => commandApi.post("/setConfig", data),
  getAlertHistory: (id_sensor?: string, limit = 50) => {
    const path = id_sensor ? `/alerts/${id_sensor}` : "/alerts";
    return commandApi.get<AlertHistoryResponse>(`${path}?limit=${limit}`);
  },
  getAllAlerts: (limit = 10) => {
    return commandApi.get<AlertHistoryResponse>(`/alerts?limit=${limit}`);
  },

  addDataTracking: (data: TrackingDataPayload) =>
    commandApi.post<{ response: string }>("/addDataTracking", data),

  getLastTracking: (id_sensor: string) =>
    commandApi.get<TrackingLastResponse>(`/get/${id_sensor}/last`),

  getTrackingData: (id_sensor: string, cantidad: number) =>
    commandApi.get<TrackingHistoryResponse>(`/get/${id_sensor}/${cantidad}/data`),

  getTrackingTimeRange: (id_sensor: string, inicio: string, fin: string) =>
    commandApi.get<TrackingHistoryResponse>(`/getTime/${id_sensor}/${encodeURIComponent(inicio)}/${encodeURIComponent(fin)}/data`),

  getTrackingHistory: (id_sensor: string, opcion: 0 | 1 | 3) =>
    commandApi.get<TrackingHistoryResponse>(`/get/${id_sensor}/historico/${opcion}`),

  sendActuatorCommand: (id_modulo: string, body: ActuatorCommandPayload) =>
    commandApi.post<ActuatorCommandResponse>(`/actuator/${encodeURIComponent(id_modulo)}`, body),
};
