import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { apiCommands } from "@/api/Commands";
import { apiEntidades } from "@/api/Sedes";
import { normalizeMongoColombiaTs } from "@/Dashboard/hooks/useColombiaTimestamp";
import type { TimeSeriesData } from "@/components/UPlotTimeSeriesChart";
import type { Entidad, Modulo } from "@/types/entidad";
import type { SensorHistoryGroup, SensorHistoryRecord } from "@/types/sensor";
import { usePermissions } from "@/hooks/usePermissions";
import { Building2, Cpu, Layers, LineChart, RefreshCw, ChevronDown, Download } from "lucide-react";

const UPlotTimeSeriesChart = lazy(() => import("@/components/UPlotTimeSeriesChart"));

const CHART_MAX_POINTS = 1200;

const QUICK_RANGES = [
  { label: "24h", hours: 24 },
  { label: "7 días", days: 7 },
  { label: "30 días", days: 30 },
  { label: "3 meses", days: 90 },
  { label: "1 año", days: 365 },
] as const;

type SensorOption = {
  id: string;
  label: string;
  areaName?: string;
  sedeName?: string;
  module: Modulo;
};

type SensorGroup = {
  groupId: string;
  areaName: string;
  sedeName?: string;
  sensors: SensorOption[];
};

type ChartViewState = {
  initDate: string;
  endDate: string;
  records: SensorHistoryRecord[];
  downsampled: boolean;
  totalRawCount?: number;
  bucketMs?: number;
};

type ChartItem = ChartViewState & {
  id: string;
  sensorId: string;
  sensorLabel: string;
  valueKey: string;
  originalView: ChartViewState;
  isZoomed: boolean;
  isRefetching: boolean;
  zoomError?: string | null;
};

const COMMON_VALUE_KEYS = ["value1", "value2", "value3", "value4", "temp"] as const;

const VALUE_KEY_LABELS: Record<string, string> = {
  value1: "CO2",
  value2: "Temperatura",
  value3: "Temp-CO2",
  value4: "Humedad",
  temp: "Temperatura",
};

const getValueLabel = (valueKey: string): string => VALUE_KEY_LABELS[valueKey] ?? valueKey;

const detectAvailableValueKeys = (records: SensorHistoryRecord[]): string[] => {
  const valueKeysSet = new Set<string>();
  
  for (const record of records) {
    for (const key of Object.keys(record)) {
      if (key === "createAt" || key === "createdAt") continue;
      const value = record[key];
      if (typeof value === "number" || (!isNaN(Number(value)) && value !== null && value !== "")) {
        valueKeysSet.add(key);
      }
    }
  }
  
  return Array.from(valueKeysSet).sort((a, b) => {
    const aIdx = COMMON_VALUE_KEYS.indexOf(a as typeof COMMON_VALUE_KEYS[number]);
    const bIdx = COMMON_VALUE_KEYS.indexOf(b as typeof COMMON_VALUE_KEYS[number]);
    if (aIdx !== -1 && bIdx !== -1) return aIdx - bIdx;
    if (aIdx !== -1) return -1;
    if (bIdx !== -1) return 1;
    return a.localeCompare(b);
  });
};

const getModuleId = (module: Modulo, groupId: string, idx: number): string =>
  module.id_modulo ?? module._id ?? module.modulo ?? `${groupId}-${idx}`;

const toLocalInputValue = (date: Date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  const hours = String(date.getHours()).padStart(2, "0");
  const minutes = String(date.getMinutes()).padStart(2, "0");
  return `${year}-${month}-${day}T${hours}:${minutes}`;
};

const toApiDate = (localValue: string) => {
  if (!localValue) return "";
  const [datePart, timePart] = localValue.split("T");
  if (!datePart || !timePart) return localValue;
  return `${datePart} ${timePart}:00`;
};

const formatTimestamp = (value?: string) => {
  if (!value) return "Sin registro";
  const match = value.match(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/);
  return match ? match[0].replace("T", " ") : value;
};

const parseWallTimeSeconds = (raw?: string): number | null => {
  if (!raw) return null;
  const normalized = normalizeMongoColombiaTs(raw);
  if (!normalized) return null;
  const match = normalized.match(/^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d+))?)?/);
  if (match) {
    const [, y, m, d, hh, mm, ss = "0", msStr = "0"] = match;
    const ms = Number(msStr.slice(0, 3).padEnd(3, "0"));
    return Date.UTC(Number(y), Number(m) - 1, Number(d), Number(hh), Number(mm), Number(ss), ms) / 1000;
  }
  const parsed = Date.parse(raw);
  return Number.isNaN(parsed) ? null : parsed / 1000;
};

const formatUtcToApiDate = (sec: number): string => {
  const d = new Date(sec * 1000);
  const year = d.getUTCFullYear();
  const month = String(d.getUTCMonth() + 1).padStart(2, "0");
  const day = String(d.getUTCDate()).padStart(2, "0");
  const hours = String(d.getUTCHours()).padStart(2, "0");
  const minutes = String(d.getUTCMinutes()).padStart(2, "0");
  const seconds = String(d.getUTCSeconds()).padStart(2, "0");
  return `${year}-${month}-${day} ${hours}:${minutes}:${seconds}`;
};

const formatBucketDuration = (bucketMs?: number): string => {
  if (!bucketMs || bucketMs <= 0) return "";
  const totalSec = Math.round(bucketMs / 1000);
  if (totalSec < 60) return `${totalSec}s`;
  const totalMin = totalSec / 60;
  if (totalMin < 60) return `${Math.round(totalMin)} min`;
  const totalHours = totalMin / 60;
  if (totalHours < 24) return `${totalHours.toFixed(1)}h`;
  return `${(totalHours / 24).toFixed(1)}d`;
};

const fetchSensorRangeJob = async (
  sensorId: string,
  apiInit: string,
  apiEnd: string,
  options?: { maxPoints?: number; fields?: string[] },
  onProgress?: (label: string) => void,
  shouldAbort?: () => boolean
): Promise<SensorHistoryGroup> => {
  const jobResponse = await apiCommands.getSensorsRangeAsync([sensorId], apiInit, apiEnd, options);
  const jobId = jobResponse.data?.jobId;
  if (!jobId) {
    throw new Error("No se pudo iniciar el procesamiento.");
  }

  onProgress?.("Procesando...");
  const startTime = Date.now();
  const TIMEOUT = 2 * 60 * 1000;
  const INTERVAL = 1200;

  while (true) {
    await new Promise((resolve) => setTimeout(resolve, INTERVAL));
    if (shouldAbort?.()) {
      throw new Error("ABORTED");
    }

    const statusResponse = await apiCommands.getJobStatus(jobId);
    const status = statusResponse.data?.status;

    if (status === "completed") {
      return statusResponse.data?.result?.[sensorId] ?? { data: [] };
    }
    if (status === "failed") {
      throw new Error(statusResponse.data?.error ?? "Error en el procesamiento.");
    }
    if (Date.now() - startTime > TIMEOUT) {
      throw new Error("Tiempo de espera agotado. Intenta con un rango menor.");
    }

    onProgress?.(`Procesando... ${Math.round((Date.now() - startTime) / 1000)}s`);
  }
};

const saveBlob = (blob: Blob, filename: string): void => {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
};

const generateCSV = (
  records: SensorHistoryRecord[],
  valueKeys: string[]
): string => {
  const headers = ["fecha", ...valueKeys.map(getValueLabel)];
  const rows = records.map((record) => {
    const fecha = record.createAt ?? record.createdAt ?? "";
    const values = valueKeys.map((key) => {
      const val = record[key as keyof SensorHistoryRecord];
      return typeof val === "number" ? val : "";
    });
    return [fecha, ...values].join(",");
  });
  return [headers.join(","), ...rows].join("\n");
};

const downloadCSV = (csv: string, filename: string): void => {
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  saveBlob(blob, filename);
};

const ChartSkeleton = () => (
  <div className="w-full h-[250px] rounded-lg animate-pulse bg-[#f1f5f9]" />
);

const SensorValueChart = ({
  sensorId,
  sensorLabel,
  valueKey,
  initDate,
  endDate,
  records,
  downsampled,
  totalRawCount,
  bucketMs,
  isZoomed,
  isRefetching,
  zoomError,
  onRemove,
  onDownload,
  onZoomRange,
  onResetZoom,
}: ChartItem & {
  onRemove: () => void;
  onDownload: () => void;
  onZoomRange: (minSec: number, maxSec: number) => void;
  onResetZoom: () => void;
}) => {
  const { seriesData, hasBands, lastRawIso } = useMemo(() => {
    const minKey = `${valueKey}_min`;
    const maxKey = `${valueKey}_max`;
    const parsed: { ts: number; val: number; min: number | null; max: number | null; rawIso: string }[] = [];

    for (const record of records) {
      const rawIso = record.createAt ?? record.createdAt;
      const val = record[valueKey as keyof SensorHistoryRecord];
      if (typeof val !== "number" || Number.isNaN(val) || typeof rawIso !== "string") continue;
      const ts = parseWallTimeSeconds(rawIso);
      if (ts === null) continue;

      const rawMin = record[minKey as keyof SensorHistoryRecord];
      const rawMax = record[maxKey as keyof SensorHistoryRecord];
      parsed.push({
        ts,
        val,
        min: typeof rawMin === "number" && !Number.isNaN(rawMin) ? rawMin : null,
        max: typeof rawMax === "number" && !Number.isNaN(rawMax) ? rawMax : null,
        rawIso,
      });
    }

    parsed.sort((a, b) => a.ts - b.ts);

    const timestamps: number[] = [];
    const values: number[] = [];
    const mins: (number | null)[] = [];
    const maxs: (number | null)[] = [];
    let anyBand = false;

    for (const item of parsed) {
      timestamps.push(item.ts);
      values.push(item.val);
      mins.push(item.min);
      maxs.push(item.max);
      if (item.min !== null && item.max !== null) {
        anyBand = true;
      }
    }

    const data: TimeSeriesData = anyBand
      ? { timestamps, values, mins, maxs }
      : { timestamps, values };

    return {
      seriesData: data,
      hasBands: Boolean(downsampled && anyBand),
      lastRawIso: parsed[parsed.length - 1]?.rawIso,
    };
  }, [records, valueKey, downsampled]);

  const bucketText = formatBucketDuration(bucketMs);

  return (
    <Card className="min-h-[300px] border border-border bg-card/90 shadow-sm transition hover:shadow-md">
      <CardHeader className="space-y-1 pb-2">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-xs uppercase tracking-[0.3em] text-muted-foreground">Sensor</p>
            <CardTitle className="text-lg leading-tight">{sensorId}</CardTitle>
          </div>
          <div className="flex flex-wrap items-center justify-end gap-2">
            {isRefetching && (
              <span className="rounded-full bg-[#00554f]/10 px-2 py-0.5 text-[11px] font-medium text-[#00554f] animate-pulse">
                Cargando detalle...
              </span>
            )}
            {isZoomed && !isRefetching && (
              <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-medium text-amber-800">
                Zoom activo (doble clic para salir)
              </span>
            )}
            <span className="rounded-full border border-border/70 px-2 py-1 text-xs font-semibold text-[#1e293b]">
              {getValueLabel(valueKey)}
            </span>
            <Button size="sm" variant="ghost" onClick={onDownload} title="Descargar CSV" className="text-[#003d3a] hover:bg-[#003d3a]/10">
              <Download size={14} />
            </Button>
            <Button size="sm" variant="ghost" onClick={onRemove} className="text-[#003d3a] hover:bg-[#003d3a]/10">
              Eliminar
            </Button>
          </div>
        </div>
        <p className="text-xs text-muted-foreground">{sensorLabel}</p>
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-medium text-[#475569]">
          <p>
            <span className="font-semibold text-[#1e293b]">{initDate}</span> → <span className="font-semibold text-[#1e293b]">{endDate}</span>
          </p>
          {downsampled && (
            <span className="text-[11px] text-[#00554f]">
              {seriesData.timestamps.length.toLocaleString("es-CO")} intervalos{bucketText ? ` (~${bucketText})` : ""} ·{" "}
              {totalRawCount?.toLocaleString("es-CO") ?? ""} lecturas · Prom + Mín/Máx
            </span>
          )}
        </div>
        {zoomError && <p className="text-xs text-amber-600">{zoomError}</p>}
      </CardHeader>
      <CardContent className="space-y-3 pt-0">
        {seriesData.timestamps.length >= 2 ? (
          <Suspense fallback={<ChartSkeleton />}>
            <UPlotTimeSeriesChart
              seriesData={seriesData}
              label={getValueLabel(valueKey)}
              height={250}
              hasBands={hasBands}
              onZoomRange={onZoomRange}
              onResetZoom={onResetZoom}
            />
          </Suspense>
        ) : (
          <p className="text-sm text-muted-foreground">
            {seriesData.timestamps.length === 0 ? "Sin lecturas" : "Sin suficientes lecturas"}
          </p>
        )}
        <p className="text-xs font-medium text-[#64748b]">
          {lastRawIso ? `Última lectura: ${formatTimestamp(lastRawIso)}` : "Sin fecha de lectura"}
        </p>
      </CardContent>
    </Card>
  );
};

export const EntityCharts = () => {
  const [entities, setEntities] = useState<Entidad[]>([]);
  const [loadingEntities, setLoadingEntities] = useState(false);
  const [selectedEntityId, setSelectedEntityId] = useState<string>("");
  const [selectedSensorId, setSelectedSensorId] = useState<string | null>(null);
  const [selectedValues, setSelectedValues] = useState<Set<string>>(new Set());
  const [chartItems, setChartItems] = useState<ChartItem[]>([]);
  const [openGroups, setOpenGroups] = useState<Set<string>>(new Set());
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [detectedValueKeys, setDetectedValueKeys] = useState<string[]>([]);
  const [detectingValues, setDetectingValues] = useState(false);
  const [pollingStatus, setPollingStatus] = useState<string | null>(null);
  const [exportingCsv, setExportingCsv] = useState(false);
  const zoomSeqRef = useRef<Record<string, number>>({});
  const chartItemsRef = useRef<ChartItem[]>([]);
  const { filterEntitiesByAccess } = usePermissions();

  useEffect(() => {
    chartItemsRef.current = chartItems;
  }, [chartItems]);

  const now = useMemo(() => new Date(), []);
  const [initDate, setInitDate] = useState(() => {
    const start = new Date(now);
    start.setHours(start.getHours() - 24);
    return toLocalInputValue(start);
  });
  const [endDate, setEndDate] = useState(() => toLocalInputValue(now));

  const selectedEntity = useMemo(
    () => entities.find((entity) => entity._id === selectedEntityId) ?? null,
    [entities, selectedEntityId]
  );

  const sensorsByArea = useMemo<SensorGroup[]>(() => {
    if (!selectedEntity) return [];
    const grouped: SensorGroup[] = [];
    selectedEntity.sedes?.forEach((sede) => {
      sede.areas?.forEach((area) => {
        const sensors = area.modulos.map((module, idx) => ({
          id: getModuleId(module, `${sede._id ?? sede.name}-${area._id ?? area.name}`, idx),
          label: module.modulo ?? module.id_modulo ?? "Sensor",
          areaName: area.name,
          sedeName: sede.name,
          module,
        }));
        grouped.push({
          groupId: `${sede._id ?? sede.name}-${area._id ?? area.name}`,
          areaName: area.name,
          sedeName: sede.name,
          sensors,
        });
      });
    });
    return grouped;
  }, [selectedEntity]);

  const allSensors = useMemo(
    () => sensorsByArea.flatMap((group) => group.sensors),
    [sensorsByArea]
  );

  const sensorMap = useMemo(() => {
    const map = new Map<string, SensorOption>();
    allSensors.forEach((sensor) => map.set(sensor.id, sensor));
    return map;
  }, [allSensors]);

  useEffect(() => {
    const fetchEntities = async () => {
      setLoadingEntities(true);
      try {
        const data = await apiEntidades.getAll();
        const filtered = filterEntitiesByAccess(data);
        setEntities(filtered);
        if (filtered.length > 0 && !selectedEntityId) {
          setSelectedEntityId(filtered[0]._id);
        }
      } finally {
        setLoadingEntities(false);
      }
    };

    fetchEntities();
  }, [selectedEntityId]);

  useEffect(() => {
    setSelectedSensorId(null);
    setSelectedValues(new Set());
    setDetectedValueKeys([]);
  }, [selectedEntityId]);

  useEffect(() => {
    setOpenGroups(new Set());
  }, [sensorsByArea]);

  const selectSensor = useCallback((sensorId: string) => {
    setSelectedSensorId((prev) => (prev === sensorId ? null : sensorId));
  }, []);

  const toggleValue = useCallback((valueKey: string) => {
    setSelectedValues((prev) => {
      const next = new Set(prev);
      if (next.has(valueKey)) {
        next.delete(valueKey);
      } else {
        next.add(valueKey);
      }
      return next;
    });
  }, []);

  const invertSelection = useCallback(() => {
    const allKeys = detectedValueKeys.length > 0 ? detectedValueKeys : Array.from(COMMON_VALUE_KEYS);
    setSelectedValues((prev) => {
      const next = new Set<string>();
      allKeys.forEach((key) => {
        if (!prev.has(key)) {
          next.add(key);
        }
      });
      return next;
    });
  }, [detectedValueKeys]);

  const toggleGroup = useCallback((groupId: string) => {
    setOpenGroups((prev) => {
      const next = new Set(prev);
      if (next.has(groupId)) {
        next.delete(groupId);
      } else {
        next.add(groupId);
      }
      return next;
    });
  }, []);

  const detectAndSetValues = useCallback(async (sensorId: string) => {
    if (!sensorId) {
      return;
    }
    setDetectingValues(true);
    setHistoryError(null);
    try {
      const response = await apiCommands.getSensorHistory(sensorId, 0);
      const records = response.data?.data ?? [];
      const availableKeys = detectAvailableValueKeys(records);
      
      if (availableKeys.length === 0) {
        setHistoryError("No se encontraron variables con datos.");
      } else {
        setDetectedValueKeys(availableKeys);
        setSelectedValues(new Set(availableKeys));
      }
    } catch {
      setHistoryError("No fue posible detectar las variables.");
    } finally {
      setDetectingValues(false);
    }
  }, []);

  useEffect(() => {
    if (selectedSensorId) {
      detectAndSetValues(selectedSensorId);
    } else {
      setDetectedValueKeys([]);
      setSelectedValues(new Set());
    }
  }, [selectedSensorId, detectAndSetValues]);

  const applyQuickRange = useCallback((preset: { hours?: number; days?: number }) => {
    const end = new Date();
    const start = new Date(end);
    if (preset.hours) {
      start.setHours(start.getHours() - preset.hours);
    } else if (preset.days) {
      start.setDate(start.getDate() - preset.days);
    }
    setInitDate(toLocalInputValue(start));
    setEndDate(toLocalInputValue(end));
  }, []);

  const addCharts = useCallback(async () => {
    if (!selectedSensorId || selectedValues.size === 0 || !initDate || !endDate) {
      setHistoryError("Selecciona sensor y variables.");
      return;
    }
    setLoadingHistory(true);
    setHistoryError(null);
    setPollingStatus("Creando job...");
    try {
      const sensorId = selectedSensorId;
      const sensor = sensorMap.get(sensorId);
      if (!sensor) {
        setLoadingHistory(false);
        return;
      }

      const apiInit = toApiDate(initDate);
      const apiEnd = toApiDate(endDate);
      const selectedKeys = Array.from(selectedValues);

      const groupResult = await fetchSensorRangeJob(
        sensorId,
        apiInit,
        apiEnd,
        { maxPoints: CHART_MAX_POINTS, fields: selectedKeys },
        (statusText) => setPollingStatus(statusText)
      );

      const additions: ChartItem[] = [];
      const records = groupResult.data ?? [];
      const downsampled = Boolean(groupResult.downsampled);

      selectedValues.forEach((valueKey) => {
        const validRecords = records.filter((r: SensorHistoryRecord) => {
          const val = r[valueKey as keyof SensorHistoryRecord];
          return typeof val === "number" && !isNaN(val);
        });
        if (validRecords.length > 0) {
          const viewState: ChartViewState = {
            initDate: apiInit,
            endDate: apiEnd,
            records: validRecords,
            downsampled,
            totalRawCount: groupResult.totalRawCount,
            bucketMs: groupResult.bucketMs,
          };
          additions.push({
            ...viewState,
            id: `${sensorId}-${valueKey}-${apiInit}-${apiEnd}-${Date.now()}-${Math.random().toString(36).slice(2)}`,
            sensorId,
            sensorLabel: sensor.label,
            valueKey,
            originalView: viewState,
            isZoomed: false,
            isRefetching: false,
            zoomError: null,
          });
        }
      });

      if (additions.length === 0) {
        setHistoryError("No se encontraron datos para las variables seleccionadas.");
      } else {
        setChartItems((prev) => [...prev, ...additions]);
      }
    } catch (err) {
      setHistoryError(err instanceof Error ? err.message : "No fue posible cargar el histórico.");
    } finally {
      setLoadingHistory(false);
      setPollingStatus(null);
    }
  }, [selectedSensorId, selectedValues, initDate, endDate, sensorMap]);

  const handleZoomRange = useCallback(async (chartId: string, minSec: number, maxSec: number) => {
    const targetItem = chartItemsRef.current.find((c) => c.id === chartId);
    if (!targetItem) return;

    const seq = (zoomSeqRef.current[chartId] ?? 0) + 1;
    zoomSeqRef.current[chartId] = seq;

    const newInit = formatUtcToApiDate(minSec);
    const newEnd = formatUtcToApiDate(maxSec);

    setChartItems((prev) =>
      prev.map((item) =>
        item.id === chartId
          ? { ...item, isRefetching: true, isZoomed: true, zoomError: null }
          : item
      )
    );

    try {
      const groupResult = await fetchSensorRangeJob(
        targetItem.sensorId,
        newInit,
        newEnd,
        { maxPoints: CHART_MAX_POINTS, fields: [targetItem.valueKey] },
        undefined,
        () => zoomSeqRef.current[chartId] !== seq
      );

      if (zoomSeqRef.current[chartId] !== seq) return;

      const validRecords = (groupResult.data ?? []).filter((r: SensorHistoryRecord) => {
        const val = r[targetItem.valueKey as keyof SensorHistoryRecord];
        return typeof val === "number" && !isNaN(val);
      });

      if (validRecords.length < 2) {
        setChartItems((prev) =>
          prev.map((item) =>
            item.id === chartId
              ? {
                  ...item,
                  isRefetching: false,
                  zoomError: "Sin suficientes lecturas en este sub-rango (doble clic para restaurar).",
                }
              : item
          )
        );
        return;
      }

      setChartItems((prev) =>
        prev.map((item) =>
          item.id === chartId
            ? {
                ...item,
                initDate: newInit,
                endDate: newEnd,
                records: validRecords,
                downsampled: Boolean(groupResult.downsampled),
                totalRawCount: groupResult.totalRawCount,
                bucketMs: groupResult.bucketMs,
                isZoomed: true,
                isRefetching: false,
                zoomError: null,
              }
            : item
        )
      );
    } catch (err) {
      if (err instanceof Error && err.message === "ABORTED") return;
      if (zoomSeqRef.current[chartId] !== seq) return;
      setChartItems((prev) =>
        prev.map((item) =>
          item.id === chartId
            ? {
                ...item,
                isRefetching: false,
                zoomError: "No se pudo cargar el detalle del rango seleccionado.",
              }
            : item
        )
      );
    }
  }, []);

  const handleResetZoom = useCallback((chartId: string) => {
    zoomSeqRef.current[chartId] = (zoomSeqRef.current[chartId] ?? 0) + 1;
    setChartItems((prev) =>
      prev.map((item) =>
        item.id === chartId
          ? {
              ...item,
              ...item.originalView,
              isZoomed: false,
              isRefetching: false,
              zoomError: null,
            }
          : item
      )
    );
  }, []);

  const removeChart = useCallback((id: string) => {
    zoomSeqRef.current[id] = (zoomSeqRef.current[id] ?? 0) + 1;
    setChartItems((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const clearCharts = useCallback(() => {
    setChartItems([]);
  }, []);

  const downloadSingleCSV = useCallback(async (item: ChartItem) => {
    const filename = `${item.sensorId}_${item.valueKey}_${item.initDate.replace(/[:\sT]/g, "-")}_${item.endDate.replace(/[:\sT]/g, "-")}.csv`;
    if (!item.downsampled) {
      const csv = generateCSV(item.records, [item.valueKey]);
      downloadCSV(csv, filename);
      return;
    }

    setExportingCsv(true);
    setHistoryError(null);
    try {
      const response = await apiCommands.exportSensorsCsv(
        [item.sensorId],
        item.initDate,
        item.endDate,
        [item.valueKey]
      );
      saveBlob(response.data, filename);
    } catch {
      setHistoryError("No se pudo descargar el CSV completo; intenta con un rango menor.");
    } finally {
      setExportingCsv(false);
    }
  }, []);

  const downloadAllCSV = useCallback(async () => {
    const valueKeys = [...new Set(chartItems.map((item) => item.valueKey))];
    const hasDownsampled = chartItems.some((item) => item.downsampled);

    if (hasDownsampled) {
      const sensorIds = [...new Set(chartItems.map((item) => item.sensorId))];
      const apiInit = toApiDate(initDate);
      const apiEnd = toApiDate(endDate);
      const filename = `historico_${selectedEntityId}_${apiInit.replace(/[:\sT]/g, "-")}_${apiEnd.replace(/[:\sT]/g, "-")}.csv`;

      setExportingCsv(true);
      setHistoryError(null);
      try {
        const response = await apiCommands.exportSensorsCsv(sensorIds, apiInit, apiEnd, valueKeys);
        saveBlob(response.data, filename);
      } catch {
        setHistoryError("No se pudo exportar el CSV completo.");
      } finally {
        setExportingCsv(false);
      }
      return;
    }

    const allRecords = chartItems.flatMap((item) => item.records);
    allRecords.sort((a, b) => {
      const dateA = a.createAt ?? a.createdAt ?? "";
      const dateB = b.createAt ?? b.createdAt ?? "";
      return dateA.localeCompare(dateB);
    });
    const uniqueRecords = allRecords.filter((record, idx, arr) => {
      const date = record.createAt ?? record.createdAt;
      return idx === 0 || (arr[idx - 1].createAt ?? arr[idx - 1].createdAt) !== date;
    });
    const csv = generateCSV(uniqueRecords, valueKeys);
    const filename = `historico_${selectedEntityId}_${initDate.replace(/\s|T/g, "-")}_${endDate.replace(/\s|T/g, "-")}.csv`;
    downloadCSV(csv, filename);
  }, [chartItems, selectedEntityId, initDate, endDate]);

  const totalSedes = selectedEntity?.sedes?.length ?? 0;
  const totalAreas = sensorsByArea.length;
  const totalSensors = allSensors.length;

  return (
    <div className="w-full max-w-[1400px] mx-auto px-2 min-w-0 space-y-6">
      <div className="flex items-center gap-3">
        <LineChart size={22} className="text-[#00554f]" />
        <div>
          <p className="text-xs uppercase tracking-[0.3em] text-[#64748b]">Gráficas</p>
          <h1 className="text-xl font-semibold text-[#1e293b]">Histórico por entidad</h1>
        </div>
      </div>

      <div className="rounded-[12px] border border-black/10 bg-[#e7ecf2] px-6 py-4 shadow-sm">
        <div className="grid gap-4 sm:grid-cols-3">
          <article className="rounded-[12px] border border-black/10 bg-white px-4 py-3">
            <p className="text-xs uppercase tracking-[0.3em] text-[#64748b]">Sedes</p>
            <div className="flex items-center gap-2 text-2xl font-semibold text-[#00554f]">
              <Building2 size={20} />
              <span>{totalSedes}</span>
            </div>
          </article>
          <article className="rounded-[12px] border border-black/10 bg-white px-4 py-3">
            <p className="text-xs uppercase tracking-[0.3em] text-[#64748b]">Áreas</p>
            <div className="flex items-center gap-2 text-2xl font-semibold text-[#00554f]">
              <Layers size={20} />
              <span>{totalAreas}</span>
            </div>
          </article>
          <article className="rounded-[12px] border border-black/10 bg-white px-4 py-3">
            <p className="text-xs uppercase tracking-[0.3em] text-[#64748b]">Sensores</p>
            <div className="flex items-center gap-2 text-2xl font-semibold text-[#00554f]">
              <Cpu size={20} />
              <span>{totalSensors}</span>
            </div>
          </article>
        </div>
      </div>

      <Card className="rounded-[12px] border border-black/10">
        <CardHeader className="space-y-2">
          <CardTitle className="text-base text-[#1e293b]">Filtros</CardTitle>
          <p className="text-xs text-[#64748b]">Selecciona entidad, sensores y variables para comparar.</p>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 md:grid-cols-3">
            <div className="space-y-2">
              <label className="text-[11px] uppercase tracking-[0.3em] text-[#64748b]">Entidad</label>
              <select
                value={selectedEntityId}
                onChange={(event) => setSelectedEntityId(event.target.value)}
                className="w-full rounded-md border border-border bg-muted/50 px-3 py-2 text-sm"
              >
                {loadingEntities && <option>Cargando...</option>}
                {!loadingEntities && entities.length === 0 && <option>Sin entidades</option>}
                {!loadingEntities &&
                  entities.map((entity) => (
                    <option key={entity._id} value={entity._id}>
                      {entity.name}
                    </option>
                  ))}
              </select>
            </div>
            <div className="space-y-2">
              <label className="text-[11px] uppercase tracking-[0.3em] text-[#64748b]">Inicio</label>
              <Input
                type="datetime-local"
                value={initDate}
                onChange={(event) => setInitDate(event.target.value)}
                className="text-sm"
              />
            </div>
            <div className="space-y-2">
              <label className="text-[11px] uppercase tracking-[0.3em] text-[#64748b]">Fin</label>
              <Input
                type="datetime-local"
                value={endDate}
                onChange={(event) => setEndDate(event.target.value)}
                className="text-sm"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] uppercase tracking-[0.3em] text-[#64748b]">Rangos rápidos</span>
            {QUICK_RANGES.map((preset) => (
              <Button
                key={preset.label}
                type="button"
                variant="outline"
                size="sm"
                onClick={() => applyQuickRange(preset)}
                className="h-7 text-xs border-[#003d3a]/30 text-[#003d3a] hover:bg-[#003d3a] hover:text-white"
              >
                {preset.label}
              </Button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <span className="text-[11px] uppercase tracking-[0.3em] text-[#64748b]">Variables</span>
            {detectedValueKeys.length > 0 ? (
              detectedValueKeys.map((valueKey) => (
                <label key={valueKey} className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={selectedValues.has(valueKey)}
                    onChange={() => toggleValue(valueKey)}
                    className="h-4 w-4 accent-[#00554f]"
                  />
                  <span className="font-medium">{getValueLabel(valueKey)}</span>
                </label>
              ))
            ) : (
              <>
                {Array.from(COMMON_VALUE_KEYS).map((valueKey) => (
                  <label key={valueKey} className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={selectedValues.has(valueKey)}
                      onChange={() => toggleValue(valueKey)}
                      className="h-4 w-4 accent-[#00554f]"
                    />
<span className="font-medium">{getValueLabel(valueKey)}</span>
                  </label>
                ))}
              </>
            )}
            <Button type="button" variant="outline" size="sm" onClick={invertSelection} className="h-7 text-xs border-[#003d3a] text-[#003d3a] hover:bg-[#003d3a] hover:text-white">
              Alternar
            </Button>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {detectingValues && (
              <span className="text-xs text-[#64748b]">Detectando variables...</span>
            )}
            {pollingStatus && (
              <span className="text-xs text-[#00554f] animate-pulse">{pollingStatus}</span>
            )}
            <Button type="button" onClick={addCharts} disabled={!selectedSensorId || selectedValues.size === 0 || !!pollingStatus} className="bg-[#003d3a] hover:bg-[#002f2d] text-white gap-2">
              <RefreshCw size={16} />
              Agregar gráfica
            </Button>
            {loadingHistory && <span className="text-xs text-[#64748b]">Cargando histórico...</span>}
            {historyError && <span className="text-xs text-red-500">{historyError}</span>}
          </div>
        </CardContent>
      </Card>

      {loadingEntities ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[...Array(3)].map((_, i) => (
            <Skeleton key={i} className="h-56 rounded-[12px]" />
          ))}
        </div>
      ) : sensorsByArea.length === 0 ? (
        <Card className="rounded-[12px] border border-dashed border-black/10 p-8 text-center text-[#64748b]">
          No hay sensores registrados para esta entidad.
        </Card>
      ) : (
        <div className="space-y-6">
          <div className="space-y-4">
            {sensorsByArea.map((group) => (
              <section key={group.groupId} className="rounded-[12px] border border-black/10 bg-white p-4">
                <div 
                  className="flex items-center justify-between gap-4 cursor-pointer hover:bg-[#f8fafc] rounded-lg -mx-2 px-2 py-1 transition-colors"
                  onClick={() => toggleGroup(group.groupId)}
                  role="button"
                  tabIndex={0}
                >
                  <div>
                    <p className="text-xs uppercase tracking-[0.3em] text-[#64748b]">Área</p>
                    <h3 className="text-base font-semibold text-[#1e293b] line-clamp-1" title={group.areaName}>
                      {group.areaName}
                    </h3>
                    {group.sedeName && (
                      <p className="text-[11px] text-[#94a3b8]">Sede: {group.sedeName}</p>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-[#64748b]">{group.sensors.length} sensores</span>
                    <ChevronDown
                      size={16}
                      className={openGroups.has(group.groupId) ? "rotate-180 transition-transform" : "transition-transform"}
                    />
                  </div>
                </div>
                {openGroups.has(group.groupId) && (
                  <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                    {group.sensors.map((sensor) => (
                      <label
                        key={sensor.id}
                        className={`flex items-center gap-2 rounded-md border border-black/5 px-3 py-2 text-sm cursor-pointer transition ${
                          selectedSensorId === sensor.id 
                            ? "bg-[#00554f]/10 border-[#00554f]/30" 
                            : "bg-[#f8fafc] hover:bg-[#f1f5f9]"
                        }`}
                      >
                        <input
                          type="radio"
                          name="sensor-select"
                          checked={selectedSensorId === sensor.id}
                          onChange={() => selectSensor(sensor.id)}
                          className="h-4 w-4 accent-[#00554f]"
                        />
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-[#1e293b]">{sensor.id}</p>
                          <p className="text-[11px] text-[#64748b] truncate font-medium">{sensor.label}</p>
                        </div>
                      </label>
                    ))}
                  </div>
                )}
              </section>
            ))}
          </div>

          <div>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-base font-semibold text-[#1e293b]">Gráficas seleccionadas</h2>
              <div className="flex items-center gap-2">
                {chartItems.length > 0 && (
                  <>
                    <Button size="sm" variant="outline" disabled={exportingCsv} onClick={downloadAllCSV} className="h-7 text-xs border-[#003d3a] text-[#003d3a] hover:bg-[#003d3a] hover:text-white gap-1">
                      <Download size={14} />
                      {exportingCsv ? "Exportando..." : "CSV"}
                    </Button>
                    <Button size="sm" variant="outline" onClick={clearCharts} className="h-7 text-xs border-red-600 text-red-600 hover:bg-red-600 hover:text-white gap-1">
                      Eliminar todo
                    </Button>
                  </>
                )}
                <span className="text-xs text-[#64748b]">{chartItems.length} gráficas</span>
              </div>
            </div>
            {chartItems.length === 0 ? (
              <Card className="rounded-[12px] border border-dashed border-black/10 p-8 text-center text-[#64748b]">
                Selecciona sensores y variables para ver gráficas.
              </Card>
            ) : (
              <div className="grid gap-4">
                {chartItems.map((item) => (
                  <SensorValueChart
                    key={item.id}
                    {...item}
                    onRemove={() => removeChart(item.id)}
                    onDownload={() => downloadSingleCSV(item)}
                    onZoomRange={(minSec, maxSec) => handleZoomRange(item.id, minSec, maxSec)}
                    onResetZoom={() => handleResetZoom(item.id)}
                  />
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
