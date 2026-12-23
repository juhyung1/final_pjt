import { ref, watch } from 'vue'
import { getEvidence } from '@/api/analyses'
import { skillNames } from '../roleSkills'

/**
 * 카드에 넣을 역량 칩: 고른 직무마다 근거 목록을 읽어 이름만 남긴다. 분석이 바뀌면 처음부터 다시 읽는다.
 * 칩은 덧붙이는 정보라 못 읽으면 칩만 빼고 카드는 그대로 만든다.
 */
export function useRoleSkills(analysisId: () => number | null, roleIds: () => number[]) {
  const skills = ref<Record<number, string[]>>({})
  const loading = ref(false)
  let loadedFor: number | null = null
  let requestSeq = 0

  watch(
    () => [analysisId(), ...roleIds()],
    async () => {
      const seq = ++requestSeq
      const id = analysisId()
      if (id !== loadedFor) skills.value = {}
      loadedFor = id
      const missing = roleIds().filter((roleId) => !(roleId in skills.value))
      loading.value = id !== null && missing.length > 0
      if (id === null || missing.length === 0) return
      const results = await Promise.allSettled(missing.map((roleId) => getEvidence(id, roleId)))
      if (seq !== requestSeq) return
      const next = { ...skills.value }
      results.forEach((result, index) => {
        const roleId = missing[index]
        if (roleId !== undefined && result.status === 'fulfilled')
          next[roleId] = skillNames(result.value.items)
      })
      skills.value = next
      loading.value = false
    },
    { immediate: true },
  )

  return { skills, loading }
}
