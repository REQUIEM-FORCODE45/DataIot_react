import { useEffect, useMemo, useRef } from "react";
import uPlot from "uplot";
import type { AlignedData, Band, Options, Series } from "uplot";
import "uplot/dist/uPlot.min.css";

export interface TimeSeriesData {
  timestamps: number[];
  values: number[];
  mins?: (number | null)[];
  maxs?: (number | null)[];
}

interface UPlotTimeSeriesChartProps {
  seriesData: TimeSeriesData;
  label: string;
  height?: number;
  hasBands?: boolean;
  onZoomRange?: (minSec: number, maxSec: number) => void;
  onResetZoom?: () => void;
}

const formatAxisTick = (sec: number, spanSec: number): string => {
  const d = new Date(sec * 1000);
  if (Number.isNaN(d.getTime())) return "";

  if (spanSec <= 2 * 86400) {
    return new Intl.DateTimeFormat("es-CO", {
      timeZone: "UTC",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(d);
  }

  if (spanSec <= 35 * 86400) {
    return new Intl.DateTimeFormat("es-CO", {
      timeZone: "UTC",
      day: "2-digit",
      month: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(d);
  }

  return new Intl.DateTimeFormat("es-CO", {
    timeZone: "UTC",
    day: "2-digit",
    month: "2-digit",
    year: "2-digit",
  }).format(d);
};

const formatTooltipDate = (sec: number): string => {
  const d = new Date(sec * 1000);
  if (Number.isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat("es-CO", {
    timeZone: "UTC",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).format(d);
};

const formatNum = (val: number | null | undefined): string => {
  if (val === null || val === undefined || !Number.isFinite(val)) return "—";
  return Number.isInteger(val) ? String(val) : val.toFixed(2);
};

export default function UPlotTimeSeriesChart({
  seriesData,
  label,
  height = 250,
  hasBands = false,
  onZoomRange,
  onResetZoom,
}: UPlotTimeSeriesChartProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const tooltipRef = useRef<HTMLDivElement | null>(null);
  const plotRef = useRef<uPlot | null>(null);

  const onZoomRangeRef = useRef(onZoomRange);
  const onResetZoomRef = useRef(onResetZoom);
  useEffect(() => {
    onZoomRangeRef.current = onZoomRange;
  }, [onZoomRange]);
  useEffect(() => {
    onResetZoomRef.current = onResetZoom;
  }, [onResetZoom]);

  const alignedData = useMemo<AlignedData>(() => {
    if (hasBands && seriesData.mins && seriesData.maxs) {
      return [
        seriesData.timestamps,
        seriesData.values,
        seriesData.mins,
        seriesData.maxs,
      ];
    }
    return [seriesData.timestamps, seriesData.values];
  }, [seriesData, hasBands]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const series: Series[] = [
      { label: "Tiempo" },
      {
        label,
        stroke: "#00554f",
        width: 2,
        fill: hasBands ? undefined : "rgba(0, 85, 79, 0.09)",
        points: { show: false },
      },
    ];

    const bands: Band[] = [];
    if (hasBands) {
      series.push(
        {
          label: "Mín",
          stroke: "rgba(0, 85, 79, 0.35)",
          width: 1,
          dash: [3, 3],
          points: { show: false },
        },
        {
          label: "Máx",
          stroke: "rgba(0, 85, 79, 0.35)",
          width: 1,
          dash: [3, 3],
          points: { show: false },
        }
      );
      bands.push({
        series: [3, 2],
        fill: "rgba(0, 85, 79, 0.14)",
      });
    }

    const options: Options = {
      width: Math.max(280, container.clientWidth || 640),
      height,
      scales: {
        x: { time: true },
        y: {
          auto: true,
          range: (_u, min, max) => {
            if (!Number.isFinite(min) || !Number.isFinite(max)) return [0, 1];
            const span = max - min;
            const pad = span > 0 ? span * 0.1 : Math.max(Math.abs(min) * 0.1, 1);
            return [min - pad, max + pad];
          },
        },
      },
      series,
      bands: bands.length > 0 ? bands : undefined,
      axes: [
        {
          stroke: "#64748b",
          font: "10px sans-serif",
          grid: { show: false },
          ticks: { stroke: "#e2e8f0", width: 1 },
          size: 36,
          space: 72,
          values: (u, vals) => {
            const min = u.scales.x.min ?? vals[0] ?? 0;
            const max = u.scales.x.max ?? vals[vals.length - 1] ?? 0;
            const span = Math.max(1, max - min);
            return vals.map((v) => formatAxisTick(v, span));
          },
        },
        {
          stroke: "#64748b",
          font: "10px sans-serif",
          grid: { stroke: "#f1f5f9", width: 1 },
          ticks: { stroke: "#e2e8f0", width: 1 },
          size: 48,
        },
      ],
      legend: { show: false },
      cursor: {
        x: true,
        y: false,
        drag: {
          x: true,
          y: false,
          setScale: true,
          dist: 10,
        },
      },
      hooks: {
        setSelect: [
          (u) => {
            if (u.select.width < 10) return;
            const minSec = u.posToVal(u.select.left, "x");
            const maxSec = u.posToVal(u.select.left + u.select.width, "x");
            if (
              Number.isFinite(minSec) &&
              Number.isFinite(maxSec) &&
              maxSec - minSec >= 60
            ) {
              onZoomRangeRef.current?.(minSec, maxSec);
            }
          },
        ],
        setCursor: [
          (u) => {
            const tip = tooltipRef.current;
            if (!tip) return;
            const idx = u.cursor.idx;
            if (idx === null || idx === undefined || idx < 0) {
              tip.style.display = "none";
              return;
            }
            const ts = u.data[0]?.[idx];
            const val = u.data[1]?.[idx];
            if (ts === undefined || val === undefined) {
              tip.style.display = "none";
              return;
            }

            const dateStr = formatTooltipDate(ts);
            if (hasBands) {
              const minVal = u.data[2]?.[idx];
              const maxVal = u.data[3]?.[idx];
              tip.textContent = `${dateStr}  ·  Prom: ${formatNum(val)}  |  Mín: ${formatNum(minVal)}  |  Máx: ${formatNum(maxVal)}`;
            } else {
              tip.textContent = `${dateStr}  ·  ${label}: ${formatNum(val)}`;
            }
            tip.style.display = "block";
          },
        ],
      },
    };

    const initialData: AlignedData = hasBands ? [[], [], [], []] : [[], []];
    const plot = new uPlot(options, initialData, container);
    plotRef.current = plot;

    const handleDblClick = () => {
      onResetZoomRef.current?.();
    };
    const overEl = plot.over;
    overEl.addEventListener("dblclick", handleDblClick);

    let raf = 0;
    const ro = new ResizeObserver((entries) => {
      const nextWidth = entries[0]?.contentRect?.width;
      if (!nextWidth || nextWidth < 100) return;
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        plotRef.current?.setSize({ width: Math.floor(nextWidth), height });
      });
    });
    ro.observe(container);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      overEl.removeEventListener("dblclick", handleDblClick);
      plot.destroy();
      if (plotRef.current === plot) {
        plotRef.current = null;
      }
    };
  }, [hasBands, height, label]);

  useEffect(() => {
    if (!plotRef.current) return;
    plotRef.current.setData(alignedData, true);
  }, [alignedData]);

  return (
    <div className="relative w-full select-none">
      <div
        ref={tooltipRef}
        style={{ display: "none" }}
        className="pointer-events-none mb-1 rounded bg-[#0f172a]/90 px-2.5 py-1 text-[11px] font-medium text-white shadow-sm w-fit"
      />
      <div ref={containerRef} className="w-full" style={{ minHeight: `${height}px` }} />
      <p className="mt-1 text-[10px] text-[#94a3b8]">
        Arrastra sobre la gráfica para hacer zoom y ver el detalle · Doble clic para restaurar la vista
      </p>
    </div>
  );
}
