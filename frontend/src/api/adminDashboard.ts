// 운영자 대시보드 API (WT-07). 운영자 전용, 읽기 전용. 응답은 백엔드 AdminDashboardDtos.Dashboard 와 같다(types/admin.ts).
import http from './http'
import type { AdminDashboard } from '@/types/admin'

export async function getAdminDashboard(): Promise<AdminDashboard> {
  return (await http.get<AdminDashboard>('/admin/dashboard')).data
}
