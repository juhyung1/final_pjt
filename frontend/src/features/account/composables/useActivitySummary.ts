import { onMounted, ref } from 'vue'
import { listCheckins } from '@/api/checkins'
import { listExperiences } from '@/api/experiences'
import { listExperiments } from '@/api/experiments'
import { listScraps } from '@/api/scraps'

/** 마이페이지 "활동 요약"의 숫자 넷. 못 불러온 칸은 null(화면에서 "-")이고 다른 칸에 영향을 주지 않는다. */
export interface ActivitySummary {
  experiences: number | null
  checkins: number | null
  completedExperiments: number | null
  scraps: number | null
}

/**
 * 기록·체크아웃·완료한 실험·관심 공고 개수. 한 번에 주는 API 가 아직 없어(백엔드 필요: GET /users/me/summary 제안)
 * 각 목록의 건수(totalElements)를 따로 읽는다. 체크아웃은 건수만 주는 곳이 없어 최대 200건까지 센다.
 */
export function useActivitySummary() {
  const summary = ref<ActivitySummary>({
    experiences: null,
    checkins: null,
    completedExperiments: null,
    scraps: null,
  })

  onMounted(() => {
    const set = (key: keyof ActivitySummary, load: () => Promise<number>) =>
      load()
        .then((count) => {
          summary.value[key] = count
        })
        .catch(() => undefined)
    set('experiences', async () => (await listExperiences({ size: 1 })).totalElements)
    set('checkins', async () => (await listCheckins()).length)
    set(
      'completedExperiments',
      async () => (await listExperiments({ status: 'COMPLETED', size: 1 })).totalElements,
    )
    set('scraps', async () => (await listScraps(0)).totalElements)
  })

  return { summary }
}
