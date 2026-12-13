import { createContext, useContext } from "react"
import {
  appearanceToPalette,
  DEFAULT_APPEARANCE,
  type DashboardThemePalette,
} from "@/types/shared-appearance"

/**
 * Paleta por defecto: exactamente el look DataIoT actual. Las vistas privadas
 * no montan el provider y consumen esta paleta; la vista compartida la
 * sobrescribe con la apariencia guardada en el enlace.
 */
export const DEFAULT_THEME_PALETTE: DashboardThemePalette =
  appearanceToPalette(DEFAULT_APPEARANCE)

export const DashboardThemeContext =
  createContext<DashboardThemePalette>(DEFAULT_THEME_PALETTE)

export const useDashboardTheme = (): DashboardThemePalette =>
  useContext(DashboardThemeContext)
