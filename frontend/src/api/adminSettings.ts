// 운영자 설정 API. 응답 모양은 백엔드 AssistantSettingService.Status 를 따른다(types/admin.ts).
import http from './http'
import type { AssistantSwitch } from '@/types/admin'

// AI 챗봇 스위치 조회. 행이 없으면 enabled false(기본 OFF). 키 값은 오지 않고 keyConfigured 만 온다.
export async function getAssistantSwitch(): Promise<AssistantSwitch> {
  return (await http.get<AssistantSwitch>('/admin/settings/assistant')).data
}

// AI 챗봇 스위치 변경. 키가 없어도 저장은 되지만 active 는 false 로 온다.
export async function putAssistantSwitch(enabled: boolean): Promise<AssistantSwitch> {
  return (await http.put<AssistantSwitch>('/admin/settings/assistant', { enabled })).data
}
