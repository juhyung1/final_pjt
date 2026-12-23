<script setup lang="ts">
import { computed } from 'vue'
import { ratioText } from '@/api/postings'
import BaseStatus from '@/components/common/BaseStatus.vue'
import BaseTextButton from '@/components/common/BaseTextButton.vue'
import type { GapItem } from '@/types/posting'
import { cn } from '@/utils/cn'

// S-22 역량 한 줄(12/23): 이름 · 있음/아직 없음 · 비율 막대 · "공고 N건 · %"(그 역량의 공고 목록) · 오른쪽 글자 버튼.
// 근거가 없으면 "실험 제안 받기", 있으면 "내 기록 N건"이다. 막대 너비는 서버가 준 비율(0~100)이다.
interface Props {
  item: GapItem
  kind: 'gap' | 'evidenced'
  jobRoleId: string
}

const { item, kind, jobRoleId } = defineProps<Props>()
defineEmits<{ (e: 'fill', item: GapItem): void }>()

// 공고 검색(S-19)에 직무 + 그 역량(competencyId)을 넘긴다.
// 공백 분석의 건수가 마감 공고를 포함하므로 includeExpired 도 켜서 두 화면의 건수가 맞게 한다.
// competencyName 은 검색 화면 칩에 보여 줄 이름일 뿐이다(표시 전용).
const postingsTo = computed(() => ({
  name: 'PostingList',
  query: {
    jobRoleId,
    competencyId: String(item.competencyId),
    competencyName: item.name,
    includeExpired: 'true',
  },
}))

// "내 기록 N건"은 가장 최근 기록(experienceIds[0]) 하나로 연결한다.
const experienceTo = computed(() => ({
  name: 'ExperienceDetail',
  params: { id: String(item.experienceIds[0]) },
}))
const percent = computed(() => Math.max(0, Math.min(100, item.ratio ?? 0)))
const LINK = 'text-label font-semibold text-primary-600'
</script>

<template>
  <li class="flex flex-wrap items-center gap-x-5 gap-y-2 py-3.5">
    <span class="min-w-0 flex-1 basis-40 text-body-md wrap-anywhere text-ink">{{ item.name }}</span>
    <BaseStatus class="w-24 shrink-0" :mark="kind === 'gap' ? 'todo' : 'done'">
      {{ kind === 'gap' ? '아직 없음' : '근거 있음' }}
    </BaseStatus>
    <span class="h-2 w-full overflow-hidden rounded-full bg-neutral-100 md:w-40" aria-hidden="true">
      <span
        :class="cn('block h-full rounded-full', kind === 'gap' ? 'bg-ink-muted' : 'bg-primary-600')"
        :style="{ width: `${percent}%` }"
      />
    </span>
    <RouterLink
      class="text-sm text-ink underline-offset-2 hover:underline md:w-36"
      :to="postingsTo"
    >
      공고 {{ item.postingCount }}건<template v-if="item.ratio !== null">
        · {{ ratioText(item.ratio) }}</template
      >
    </RouterLink>
    <span class="ml-auto flex justify-end md:w-28">
      <BaseTextButton v-if="kind === 'gap'" @click="$emit('fill', item)"
        >실험 제안 받기</BaseTextButton
      >
      <RouterLink v-else-if="item.experienceIds.length" :class="LINK" :to="experienceTo">
        내 기록 {{ item.experienceIds.length }}건
      </RouterLink>
    </span>
  </li>
</template>
