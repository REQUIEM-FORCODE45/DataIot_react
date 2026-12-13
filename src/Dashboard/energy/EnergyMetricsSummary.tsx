import { StatCard } from "../components/StatCard"
import type { EnergyData } from "../hooks/useEnergySocket"

interface EnergyMetricsSummaryProps {
  data: EnergyData
}

export const EnergyMetricsSummary = ({ data }: EnergyMetricsSummaryProps) => {
  return (
    <div className="h-full grid grid-cols-1 @sm:grid-cols-2 @lg:grid-cols-4 gap-3 content-center">
      <StatCard label="Potencia Aparente (ST)" value={`${data.st.toFixed(1)} VA`} className="h-full justify-center" />
      <StatCard label="Potencia Activa (PT)" value={`${data.pt.toFixed(1)} W`} className="h-full justify-center" />
      <StatCard label="Potencia Reactiva (QT)" value={`${data.qt.toFixed(1)} VAR`} className="h-full justify-center" />
      <StatCard
        label="Factor de Potencia"
        value={data.fpt.toFixed(2)}
        className="h-full justify-center"
        trend={{
          direction: data.fpt >= 0.92 ? "up" : "down",
          value: "Total",
          color: data.fpt >= 0.92 ? "text-[var(--state-ok)]" : "text-[var(--state-warn)]",
        }}
      />
    </div>
  )
}
