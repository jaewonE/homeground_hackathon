import { useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from './api'

export const useVehicles = () =>
  useQuery({ queryKey: ['vehicles'], queryFn: api.vehicles }).data ?? []
export const useTrips = () =>
  useQuery({ queryKey: ['trips'], queryFn: api.trips }).data ?? []
export const useReservations = () =>
  useQuery({ queryKey: ['reservations'], queryFn: api.reservations }).data ?? []
export const useMaintPlans = () =>
  useQuery({ queryKey: ['maintPlans'], queryFn: api.maintPlans }).data ?? []
export const useMaintLogs = () =>
  useQuery({ queryKey: ['maintLogs'], queryFn: api.maintLogs }).data ?? []
export const useSettings = () =>
  useQuery({ queryKey: ['settings'], queryFn: api.settings }).data ?? {
    unitPrice: 190,
  }

/** 어떤 데이터가 바뀌었든 전부 다시 읽는다(목업 저장소라 가볍다) */
export const useRefresh = () => {
  const qc = useQueryClient()
  return () => qc.invalidateQueries()
}
