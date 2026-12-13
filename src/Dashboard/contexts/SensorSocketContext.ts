import { createContext, useContext } from "react"
import type { SensorRealtimePayload } from "@/hooks/useSensorSocket"

type UpdateCallback = (payload: SensorRealtimePayload) => void

export interface ShareAuthContext {
  token: string
  shareToken?: string | null
}

export interface SensorSocketContextValue {
  isConnected: boolean
  subscribe: (callback: UpdateCallback) => () => void
  shareAuth?: ShareAuthContext | null
}

export const SensorSocketCtx = createContext<SensorSocketContextValue | null>(null)

export const useSharedSocket = () => useContext(SensorSocketCtx)
