import { StatCard } from "../components/StatCard"

interface EnvMetricsSummaryProps {
  minCo2: number
  avgCo2: number
  maxCo2: number
  temperature: number
}

export const EnvMetricsSummary = ({ minCo2, avgCo2, maxCo2, temperature }: EnvMetricsSummaryProps) => {
  return (
    <div className="h-full grid grid-cols-1 @sm:grid-cols-2 @lg:grid-cols-4 gap-3 content-center">
      <StatCard label="CO₂ Min" value={`${minCo2} ppm`} className="h-full justify-center" />
      <StatCard label="CO₂ Promedio" value={`${avgCo2} ppm`} className="h-full justify-center" />
      <StatCard label="CO₂ Máx" value={`${maxCo2} ppm`} className="h-full justify-center" />
      <StatCard label="Temp. Ambiente" value={`${temperature.toFixed(1)} °C`} className="h-full justify-center" />
    </div>
  )
}
