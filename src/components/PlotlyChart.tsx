import { useEffect, useRef } from "react";
import Plotly from "plotly.js-dist";
import type { Data, Layout, Config } from "plotly.js";

interface PlotlyChartProps {
  data: Data[];
  layout: Partial<Layout>;
  config?: Partial<Config>;
  style?: React.CSSProperties;
}

export default function PlotlyChartComponent({ data, layout, config, style }: PlotlyChartProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!containerRef.current) return;
    Plotly.react(containerRef.current, data, layout, config);
  }, [data, layout, config]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    let raf = 0;
    const ro = new ResizeObserver(() => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        try { Plotly.Plots.resize(el); } catch { /* ignore */ }
      });
    });
    ro.observe(el);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, []);

  useEffect(() => {
    const el = containerRef.current;
    return () => {
      try { if (el) Plotly.purge(el); } catch { /* ignore */ }
    };
  }, []);

  return <div ref={containerRef} style={style} />;
}
