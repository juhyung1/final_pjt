import { onMounted, reactive, ref } from 'vue'
import { toApiError } from '@/api/http'
import { listCompetencies } from '@/api/experiences'
import { listRequirements, reviewRequirement } from '@/api/requirements'
import { useToast } from '@/features/notification/composables/useToast'
import type { CompetencyOption } from '@/types/experience'
import type { ReviewEditForm, ReviewItem, ReviewPayload } from '@/types/requirement'
import { reviewToastMessage } from '../requirementReviewToast'
import { REQUIREMENT_PAGE_SIZE, type useRequirementList } from './useRequirementList'

type RequirementList = ReturnType<typeof useRequirementList>

/**
 * A-02 추출 검수의 카드 처리: AI 가 뽑은 요구 역량을 승인·수정·제외한다. 운영자 전용.
 * 목록 상태는 useRequirementList 에서 받아 처리한 카드를 빼고, 빈자리를 한 건씩 채운다.
 */
export function useRequirementReview(list: RequirementList) {
  // --- 역량 선택지 (수정할 때만 쓴다) ---
  const competencies = ref<CompetencyOption[]>([])
  const competencyError = ref('')

  async function loadCompetencies() {
    try {
      competencies.value = await listCompetencies()
      competencyError.value = ''
    } catch {
      competencyError.value = '역량 목록을 불러오지 못했어요. 기술로 고르거나 새로고침해 주세요.'
    }
  }
  onMounted(loadCompetencies)

  const { showToast } = useToast()

  // --- 카드 처리 ---
  const busyId = ref<number | null>(null)
  const cardErrors = reactive<Record<number, string>>({}) // id → 문구
  const editingId = ref<number | null>(null)
  const form = reactive<ReviewEditForm>({ skill: null, competencyId: '', requirementType: '' })

  function startEdit(item: ReviewItem) {
    editingId.value = item.id
    form.skill = item.skillId ? { id: item.skillId, name: item.skillName } : null
    form.competencyId = item.competencyId ?? ''
    form.requirementType = item.requirementType
    delete cardErrors[item.id]
  }

  function cancelEdit() {
    editingId.value = null
  }

  // 기술이 있으면 기술만 보낸다(역량은 서버가 기술의 역량으로 맞춘다). 기술을 지우면 역량을 보낸다.
  function editPayload(item: ReviewItem): { payload?: ReviewPayload; error?: string } {
    const payload: ReviewPayload = { reviewStatus: 'APPROVED' }
    if (form.skill) {
      if (form.skill.id !== item.skillId) payload.skillId = form.skill.id
    } else {
      if (!form.competencyId) return { error: '기술이 없으면 역량을 골라 주세요.' }
      if (item.skillId || Number(form.competencyId) !== item.competencyId) {
        payload.competencyId = Number(form.competencyId)
      }
    }
    if (form.requirementType !== item.requirementType)
      payload.requirementType = form.requirementType
    return { payload }
  }

  // 서버는 offset 쪽 나누기라 카드를 빼기만 하면 다음 쪽 첫 항목을 건너뛴다.
  // 그래서 뺀 만큼 이 쪽 바로 뒤 항목을 한 건씩 채운다 (size=1 이면 page 가 곧 offset).
  async function refill(seq: number) {
    const { items, total, page, status, postingId } = list
    const offset = page.value * REQUIREMENT_PAGE_SIZE + items.value.length
    if (items.value.length >= REQUIREMENT_PAGE_SIZE || offset >= total.value) return
    const result = await listRequirements({
      reviewStatus: status.value,
      postingId: postingId.value,
      page: offset,
      size: 1,
    })
    if (seq !== list.currentSeq()) return
    const next = result.items[0]
    if (next && !items.value.some((i) => i.id === next.id)) items.value.push(next)
    total.value = result.total
  }

  async function submit(item: ReviewItem, payload: ReviewPayload) {
    // 요청 중에 탭·필터·쪽을 바꾸거나 목록을 다시 불러왔으면 응답으로 지금 목록을 고치지 않는다.
    // 처리는 한 번에 하나만 한다 (busyId 를 같이 쓰고, 겹치면 건수가 두 번 줄 수 있다).
    if (busyId.value !== null) return
    const seq = list.currentSeq()
    busyId.value = item.id
    delete cardErrors[item.id]
    try {
      const saved = await reviewRequirement(item.id, payload)
      // 목록이 바뀌었어도 처리는 끝났으니 결과는 알린다
      showToast({
        ...reviewToastMessage(saved.reviewStatus, item.skillName || item.competencyName || ''),
        icon: 'ai-success',
      })
      if (seq !== list.currentSeq()) return
      // 다른 카드를 처리했을 때는 열어 둔 수정 폼을 닫지 않는다.
      if (editingId.value === item.id) editingId.value = null
      if (saved.reviewStatus !== list.status.value) {
        list.items.value = list.items.value.filter((i) => i.id !== item.id)
        list.total.value = Math.max(0, list.total.value - 1)
        try {
          await refill(seq)
        } catch {
          // 채우기 실패는 다음 쪽 이동·새로고침 때 맞춰진다.
        }
        // 마지막 쪽을 다 처리했으면 앞 쪽으로 간다.
        if (seq === list.currentSeq() && !list.items.value.length && list.total.value > 0) {
          list.setQuery({ page: list.lastPage.value })
        }
      } else {
        list.items.value = list.items.value.map((i) => (i.id === item.id ? saved : i))
      }
    } catch (error) {
      if (seq !== list.currentSeq()) return
      const e = toApiError(error)
      cardErrors[item.id] =
        e.status === 404 ? '이미 지워진 항목이에요. 목록을 새로고침해 주세요.' : e.message
    } finally {
      busyId.value = null
    }
  }

  const approve = (item: ReviewItem) => submit(item, { reviewStatus: 'APPROVED' })
  const exclude = (item: ReviewItem) => submit(item, { reviewStatus: 'EXCLUDED' })

  function saveEdit(item: ReviewItem) {
    const { payload, error } = editPayload(item)
    if (error || !payload) {
      cardErrors[item.id] = error ?? ''
      return
    }
    submit(item, payload)
  }

  return {
    competencies,
    competencyError,
    busyId,
    cardErrors,
    editingId,
    form,
    startEdit,
    cancelEdit,
    approve,
    exclude,
    saveEdit,
  }
}
