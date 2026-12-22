import { ref } from 'vue'
import { listExperiences, typeLabel } from '@/api/experiences'
import { listExperiments, statusInfo } from '@/api/experiments'
import { toApiError } from '@/api/http'
import type { PageResponse } from '@/types/api'
import { buildBackupCsv } from '../recordBackup'

const PAGE_SIZE = 50

/** 모든 쪽을 차례로 받는다. */
async function loadAll<T>(load: (page: number) => Promise<PageResponse<T>>): Promise<T[]> {
  const items: T[] = []
  for (let page = 0; ; page += 1) {
    const { content, totalElements } = await load(page)
    items.push(...content)
    if (content.length < PAGE_SIZE || items.length >= totalElements) return items
  }
}

/** 마이페이지 "기록 백업": 내 경험 기록과 실험을 모두 받아 CSV 파일 하나로 내려받는다. 서버에 새로 저장하는 것은 없다. */
export function useRecordBackup(today: string) {
  const saving = ref(false)
  const done = ref(false)
  const error = ref('')

  async function download() {
    if (saving.value) return
    saving.value = true
    done.value = false
    error.value = ''
    try {
      const [experiences, experiments] = await Promise.all([
        loadAll((page) => listExperiences({ page, size: PAGE_SIZE })),
        loadAll((page) => listExperiments({ page, size: PAGE_SIZE })),
      ])
      const csv = buildBackupCsv(experiences, experiments, {
        type: typeLabel,
        status: (value) => statusInfo(value).label,
      })
      // 맨 앞의 BOM 이 있어야 엑셀이 한글을 깨뜨리지 않는다.
      const url = URL.createObjectURL(new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' }))
      const link = document.createElement('a')
      link.href = url
      link.download = `fitroute-backup-${today}.csv`
      link.click()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
      done.value = true
    } catch (e) {
      error.value = toApiError(e).message
    } finally {
      saving.value = false
    }
  }

  return { saving, done, error, download }
}
