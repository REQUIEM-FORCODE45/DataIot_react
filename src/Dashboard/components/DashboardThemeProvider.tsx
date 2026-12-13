import { useMemo, type ReactNode } from "react"
import { DashboardThemeContext } from "../contexts/DashboardThemeContext"
import {
  appearanceToPalette,
  DEFAULT_APPEARANCE,
  type SharedAppearance,
} from "@/types/shared-appearance"

interface DashboardThemeProviderProps {
  appearance?: SharedAppearance | null
  children: ReactNode
}

/**
 * Provee la paleta resuelta (hex/rgba) a Plotly, SVG y controles nativos.
 * Para el HTML normal se usan las variables CSS `--widget-*`, definidas en
 * `index.css` y sobrescritas en el contenedor de la vista compartida.
 */
export const DashboardThemeProvider = ({
  appearance,
  children,
}: DashboardThemeProviderProps) => {
  const palette = useMemo(
    () => appearanceToPalette(appearance ?? DEFAULT_APPEARANCE),
    [appearance]
  )

  return (
    <DashboardThemeContext.Provider value={palette}>
      {children}
    </DashboardThemeContext.Provider>
  )
}
