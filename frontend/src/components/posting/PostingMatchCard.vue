<script setup lang="ts">
import { computed } from 'vue'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import BaseSkeletonList from '@/components/common/BaseSkeletonList.vue'
import BaseStatus from '@/components/common/BaseStatus.vue'
import LoadError from '@/components/record/LoadError.vue'
import { usePostingMatch } from '@/features/posting/composables/usePostingMatch'
import type { Posting } from '@/types/posting'

// S-20 오른쪽 맨 위 "내 기록 일치"(12/23): 요구 역량 중 내 경험 기록에 있는 수를 도넛으로, 역량마다 있음/아직 없음.
// 점수가 아니라 있고 없음만 센다. 비회원이거나 셀 수 있는 역량이 없으면 안내만 보인다.
interface Props {
  posting: Posting
}

const { posting } = defineProps<Props>()
const { auth, loading, error, hasCountable, rows, matched, load } = usePostingMatch(() => posting)

const RING = 2 * Math.PI * 30
const dash = computed(() => `${(RING * matched.value) / Math.max(1, rows.value.length)} ${RING}`)
const loginTarget = computed(() => ({
  name: 'Login',
  query: { redirect: `/postings/${posting.id}` },
}))
</script>

<template>
  <BaseCard title="내 기록 일치" gap="md">
    <p v-if="!hasCountable" class="text-sm text-ink-muted">
      요구 역량이 정리되면 내 기록과 견줘 보여 드려요.
    </p>
    <p v-else-if="!auth.isLoggedIn" class="text-sm text-ink-muted">
      로그인하면 이 공고의 요구 역량이 내 기록에 있는지 보여요.
      <RouterLink class="font-semibold text-primary-600" :to="loginTarget">로그인하기</RouterLink>
    </p>
    <BaseSkeletonList v-else-if="loading" :count="1" item-class="h-40" />
    <LoadError v-else-if="error" :message="error.message" :request-id="error.requestId">
      <BaseButton variant="secondary" size="sm" @click="load">다시 시도</BaseButton>
    </LoadError>
    <template v-else-if="rows.length">
      <div class="flex items-center gap-4">
        <svg viewBox="0 0 72 72" class="size-18 shrink-0" aria-hidden="true" fill="none">
          <circle cx="36" cy="36" r="30" stroke-width="8" class="stroke-line-soft" />
          <circle
            v-if="matched"
            cx="36"
            cy="36"
            r="30"
            stroke-width="8"
            class="stroke-primary-600"
            :stroke-dasharray="dash"
            transform="rotate(-90 36 36)"
          />
        </svg>
        <p class="text-body-md text-ink">
          요구 역량 {{ rows.length }}개 중
          <strong class="font-semibold text-primary-600">{{ matched }}개</strong>가 내 기록에 있어요
        </p>
      </div>
      <ul class="divide-y divide-line-soft" aria-label="요구 역량별 내 기록">
        <li
          v-for="row in rows"
          :key="row.competencyId"
          class="flex items-center justify-between gap-3 py-2"
        >
          <span class="min-w-0 text-sm wrap-anywhere text-ink">{{ row.name }}</span>
          <BaseStatus class="shrink-0" :mark="row.matched ? 'done' : 'todo'">{{
            row.matched ? '있음' : '아직 없음'
          }}</BaseStatus>
        </li>
      </ul>
      <p class="text-xs text-ink-muted">내 경험 기록 기준</p>
    </template>
    <RouterLink
      v-if="posting.jobRoleId"
      class="text-sm font-semibold text-primary-600"
      :to="{
        name: 'JobGap',
        params: { id: posting.jobRoleId },
        query: { fromPosting: String(posting.id) },
      }"
      >직무 전체 경험 공백 보기</RouterLink
    >
  </BaseCard>
</template>
