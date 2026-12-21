<script setup lang="ts">
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import {
  COMPARE_HOW,
  COMPARE_INTRO,
  COMPARE_SIZE,
  compareDisabledReason,
  type CompareButtonState,
  type SelectedJob,
} from '@/features/jobCompare/jobCompareRules'

// S-17 목록 위의 "직무 비교" 막대(고정하지 않고 목록 위에 둔다): 고른 직무 이름 + 빼기, 안내 한 줄, "직무 비교" 버튼.
// 칩 줄은 선택 전에도 높이를 잡아 둬서(min-h-8, 칩 한 줄 높이) 고르는 순간 목록이 밀리지 않는다.
// 비회원은 버튼이 꺼지고 "로그인하면 쓸 수 있어요"와 로그인 링크를 보인다.
interface Props {
  selected: SelectedJob[]
  state: CompareButtonState
  loginTo: { path: string; query: Record<string, string> }
}

const props = defineProps<Props>()
defineEmits<{ (e: 'remove', id: number): void; (e: 'compare'): void }>()
</script>

<template>
  <BaseCard padding="xs" gap="tight" aria-label="직무 비교 고르기">
    <div class="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
      <!-- 모바일은 안내가 한 줄 폭을 다 쓰고 버튼은 아래 줄에 둔다 -->
      <div class="flex min-w-0 flex-1 flex-col gap-2 max-md:basis-full">
        <p class="text-sm font-semibold text-ink">
          직무 비교 <span class="text-ink-soft">{{ selected.length }}/{{ COMPARE_SIZE }}</span>
        </p>
        <!-- 칩 줄 자리를 항상 잡아 둔다: 첫 직무를 골라도 막대가 커져 아래 카드가 밀리지 않는다 -->
        <ul
          class="flex min-h-8 flex-wrap items-center gap-2"
          aria-label="고른 직무"
          :aria-hidden="selected.length === 0"
        >
          <li
            v-for="job in selected"
            :key="job.id"
            class="inline-flex max-w-full items-center gap-1 rounded-chip bg-primary-50 py-1 pr-1 pl-2.5 text-xs font-semibold text-primary-800"
          >
            <span class="min-w-0 break-words">{{ job.name }}</span>
            <button
              type="button"
              class="flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-full hover:bg-primary-100 focus-visible:outline-2 focus-visible:outline-focus"
              :aria-label="`${job.name} 빼기`"
              @click="$emit('remove', job.id)"
            >
              <span aria-hidden="true">×</span>
            </button>
          </li>
        </ul>
        <p class="text-xs text-ink-muted">
          {{ COMPARE_INTRO }}
          {{ props.selected.length < COMPARE_SIZE ? COMPARE_HOW : '두 직무를 골랐어요.' }}
          <RouterLink v-if="state === 'LOGIN'" class="text-primary-600" :to="loginTo">
            로그인하기
          </RouterLink>
        </p>
      </div>
      <BaseButton
        :disabled="state !== 'READY'"
        :disabled-reason="compareDisabledReason(state)"
        @click="$emit('compare')"
      >
        직무 비교
      </BaseButton>
    </div>
  </BaseCard>
</template>
