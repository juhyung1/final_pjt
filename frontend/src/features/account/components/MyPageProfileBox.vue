<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import BaseTooltip from '@/components/common/BaseTooltip.vue'
import AccountInitial from '@/components/layout/AccountInitial.vue'
import { useAuthStore } from '@/stores/auth'
import { useActivitySummary, type ActivitySummary } from '../composables/useActivitySummary'
import { useMyPageSummary } from '../composables/useMyPageSummary'

// 마이페이지 왼쪽 "내 정보" 상자(목업 mypage.html, 12/23): 이름 첫 글자 원·이름·이메일·관심 직무·숫자 넷.
// 휴대폰(768 미만)에는 보이지 않는다(AppLayout). 이름과 원을 누르면 설정으로 간다. 올리거나 초점이 가면 "계정 관리" 말풍선이 뜬다.
const auth = useAuthStore()
const nickname = computed(() => auth.user?.nickname ?? '')
const { email, interestRoles, loaded } = useMyPageSummary()
const { summary } = useActivitySummary()
const LABELS: [keyof ActivitySummary, string][] = [
  ['experiences', '경험 기록'],
  ['checkins', '체크아웃'],
  ['completedExperiments', '완료한 실험'],
  ['scraps', '관심 공고'],
]
</script>

<template>
  <aside
    aria-label="내 정보"
    class="flex flex-col gap-4 rounded-lg border border-line-card bg-surface p-5 print:hidden"
  >
    <BaseTooltip v-slot="{ describedby }" text="계정 관리">
      <RouterLink
        :to="{ name: 'Settings' }"
        :aria-describedby="describedby"
        class="flex items-center gap-3 rounded-md no-underline min-[1100px]:flex-col min-[1100px]:text-center"
      >
        <AccountInitial :name="nickname" class="size-14 text-title-sm" />
        <span class="flex min-w-0 flex-col gap-0.5 min-[1100px]:w-full">
          <strong class="truncate text-title-sm font-semibold text-ink">{{ nickname }}</strong>
          <span class="min-h-4.5 truncate text-xs text-ink-soft">{{ email }}</span>
        </span>
      </RouterLink>
    </BaseTooltip>
    <p class="min-h-5 text-label text-ink-soft min-[1100px]:text-center">
      <span class="sr-only">관심 직무 </span>
      <RouterLink
        v-if="loaded && !interestRoles.length"
        class="font-semibold text-primary-600"
        :to="{ name: 'MyPage', query: { tab: 'roles' } }"
        >관심 직무 고르기</RouterLink
      >
      <template v-else>{{ interestRoles.join(' · ') }}</template>
    </p>
    <dl
      class="grid grid-cols-4 gap-y-4 border-t border-line-soft pt-4 text-center min-[1100px]:grid-cols-2"
    >
      <div v-for="[key, label] in LABELS" :key="key" class="flex flex-col-reverse gap-0.5">
        <dt class="text-xs text-ink-soft">{{ label }}</dt>
        <dd class="font-component text-title-sm font-bold text-ink tabular-nums">
          {{ summary[key] ?? '-' }}
        </dd>
      </div>
    </dl>
  </aside>
</template>
