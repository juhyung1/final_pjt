import { computed, onMounted, ref } from 'vue'
import { listCompetencies } from '@/api/experiences'
import { listJobRoles } from '@/api/jobRoles'
import type { JobRoleOption } from '@/types/experience'
import type { RoleCompetencies } from '@/utils/competencyGroups'
import { competencyLegend, competencyMarks } from '../competencyMarks'

/**
 * 직무 고르기 선택지와 역량 칩의 직무별 색. 직무와 직무별 역량(GET /job-roles, /competencies?jobRoleId=)을 한 번 읽는다.
 * 목록 응답에는 직무 정보가 없다. 실패해도 목록은 그대로 쓰게 조용히 둔다(칩은 한 색, 범례 없음).
 */
export function useCompetencyMarks() {
  const roles = ref<JobRoleOption[]>([])
  const rolesLoading = ref(true)
  // 색·범례까지 다 읽을 때까지. 범례 자리를 잡아 둬서 늦게 와도 목록이 밀리지 않게 한다.
  const marksLoading = ref(true)
  const roleCompetencies = ref<RoleCompetencies[]>([])

  onMounted(async () => {
    try {
      roles.value = await listJobRoles()
      rolesLoading.value = false
      roleCompetencies.value = await Promise.all(
        roles.value.map(async ({ id, name }) => ({
          id,
          name,
          competencyIds: new Set((await listCompetencies({ jobRoleId: id })).map((c) => c.id)),
        })),
      )
    } catch {
      rolesLoading.value = false
    } finally {
      marksLoading.value = false
    }
  })

  return {
    roles,
    rolesLoading,
    marksLoading,
    marks: computed(() => competencyMarks(roleCompetencies.value)),
    legend: computed(() => competencyLegend(roleCompetencies.value)),
  }
}
