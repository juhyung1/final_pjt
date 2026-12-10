<script setup lang="ts">
import { computed } from 'vue'
import { ratioText } from '@/api/postings'
import BaseButton from '@/components/common/BaseButton.vue'
import type { GapItem } from '@/types/posting'
import { cn } from '@/utils/cn'

// S-22 역량 한 줄: 이름 · 공고 건수 · 비율 막대와 % · 오른쪽 버튼. gap(기록 없음)은 주황 막대 + "이 역량이 필요한 공고"·"이 역량 채우기",
// evidenced(근거 있음)는 파랑 막대 + "내 기록 N건"·"내 기록 보기"를 보여 준다. 막대 너비는 서버가 준 비율(0~100)이다.
interface Props {
  item: GapItem
  kind: 'gap' | 'evidenced'
  jobRoleId: string
}

const { item, kind, jobRoleId } = defineProps<Props>()
defineEmits<{ (e: 'fill', item: GapItem): void }>()

// "이 역량이 필요한 공고 보기": 공고 검색(S-19)에 직무 + 그 역량(competencyId)을 넘긴다.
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

// 근거 있는 역량의 "내 기록 보기"는 가장 최근 기록(experienceIds[0]) 하나로만 연결한다. 여러 건이면 건수만 보여 준다.
const experienceTo = computed(() => ({
  name: 'ExperienceDetail',
  params: { id: String(item.experienceIds[0]) },
}))
const percent = computed(() => Math.max(0, Math.min(100, item.ratio ?? 0)))
</script>

<template>
  <li
    class="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-line-soft py-3.5 first:border-t-0"
  >
    <span class="w-36 min-w-0 text-sm font-bold break-words text-ink">{{ item.name }}</span>
    <span class="w-10 text-sm text-text-muted">{{ item.postingCount }}건</span>
    <span class="h-1.5 w-40 overflow-hidden rounded-full bg-neutral-100" aria-hidden="true">
      <span
        :class="cn('block h-full rounded-full', kind === 'gap' ? 'bg-coral-500' : 'bg-primary-600')"
        :style="{ width: `${percent}%` }"
      />
    </span>
    <span
      :class="cn('w-12 text-sm font-bold', kind === 'gap' ? 'text-danger-600' : 'text-primary-600')"
    >
      {{ ratioText(item.ratio) }}
    </span>
    <div class="ml-auto flex flex-wrap items-center gap-2">
      <template v-if="kind === 'gap'">
        <BaseButton variant="secondary" size="sm" :to="postingsTo"
          >이 역량이 필요한 공고</BaseButton
        >
        <BaseButton size="sm" @click="$emit('fill', item)">이 역량 채우기</BaseButton>
      </template>
      <template v-else-if="item.experienceIds.length">
        <span class="text-xs text-text-muted">내 기록 {{ item.experienceIds.length }}건</span>
        <BaseButton variant="secondary" size="sm" :to="experienceTo">내 기록 보기</BaseButton>
      </template>
    </div>
  </li>
</template>
