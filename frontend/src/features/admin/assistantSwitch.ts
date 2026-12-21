// A-05 AI 챗봇 스위치 카드의 문구·활성 규칙. 화면 상태 없이 값만 다루는 순수 함수다.
import type { AssistantSwitch } from '@/types/admin'

export interface AssistantSwitchView {
  /** 스위치 모양(aria-checked)에 쓰는 켜짐 여부 */
  checked: boolean
  /** 켜짐/꺼짐 글자 */
  statusLabel: string
  /** 스위치를 누를 수 없는 경우(키가 없거나 저장 중) */
  disabled: boolean
  /** 스위치 아래 안내 한 줄. 없으면 빈 문자열 */
  note: string
}

export const KEY_MISSING_NOTE =
  '서버에 AI 키(AI_API_KEY)가 설정되지 않아 켤 수 없어요. 키를 설정한 뒤 다시 열어 주세요.'
export const INACTIVE_NOTE =
  '스위치는 켜져 있지만 서버 설정(AI_ASSISTANT_ENABLED=false)으로 챗봇이 닫혀 있어요.'
export const ACTIVE_NOTE = '회원에게 챗봇이 열려 있어요.'
export const OFF_NOTE = '끄면 챗봇은 회원에게 "준비 중"으로 보여요.'

export function assistantSwitchView(
  state: AssistantSwitch | null,
  isSaving: boolean,
): AssistantSwitchView {
  if (!state) return { checked: false, statusLabel: '확인 중', disabled: true, note: '' }
  const checked = state.enabled
  const statusLabel = checked ? '켜짐' : '꺼짐'
  if (!state.keyConfigured) {
    return { checked, statusLabel, disabled: true, note: KEY_MISSING_NOTE }
  }
  let note = OFF_NOTE
  if (checked) note = state.active ? ACTIVE_NOTE : INACTIVE_NOTE
  return { checked, statusLabel, disabled: isSaving, note }
}
