<script setup lang="ts">
import { computed } from 'vue'
import { ratioText } from '@/api/postings'
import BaseButton from '@/components/common/BaseButton.vue'
import type { GapItem } from '@/types/posting'

// S-22 역량 한 줄. gap(기록 없음)은 "이 역량 채우기" 를, evidenced(근거 있음)는 내 기록 링크를 함께 보여 준다.
interface Props {
  item: GapItem
  kind: 'gap' | 'evidenced'
  jobRoleId: string
}

const { item, kind, jobRoleId } = defineProps<Props>()
defineEmits<{ (e: 'fill'): void }>()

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

// 근거 있는 역량의 "보기"는 가장 최근 기록(experienceIds[0]) 하나로만 연결한다. 여러 건이면 건수만 보여 준다.
const experienceTo = computed(() => ({
  name: 'ExperienceDetail',
  params: { id: String(item.experienceIds[0]) },
}))
</script>

<template>
  <li
    class="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 rounded-row border border-line px-3 py-2"
  >
    <div class="flex min-w-0 flex-1 basis-48 flex-col gap-1">
      <span class="font-semibold break-words text-ink">{{ item.name }}</span>
      <span class="text-body-sm text-ink-muted">
        {{ item.postingCount }}건
        <template v-if="ratioText(item.ratio)"> · {{ ratioText(item.ratio) }}</template>
        <template v-if="item.requiredPostingCount > 0">
          · 필수 {{ item.requiredPostingCount }}건
        </template>
      </span>
    </div>
    <p v-if="kind === 'evidenced' && item.experienceIds.length" class="text-body-sm text-ink-muted">
      내 기록 {{ item.experienceIds.length }}건
      <RouterLink class="text-primary" :to="experienceTo">(보기)</RouterLink>
    </p>
    <div class="flex flex-wrap items-center gap-x-3 gap-y-2">
      <BaseButton v-if="kind === 'gap'" size="sm" @click="$emit('fill')">이 역량 채우기</BaseButton>
      <RouterLink class="text-body-sm text-primary" :to="postingsTo">
        이 역량이 필요한 공고 보기
      </RouterLink>
    </div>
  </li>
</template>
