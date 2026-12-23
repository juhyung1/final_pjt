<script setup lang="ts">
import { computed } from 'vue'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import BaseDonut from '@/components/common/BaseDonut.vue'
import BaseSkeleton from '@/components/common/BaseSkeleton.vue'
import BaseSkeletonArea from '@/components/common/BaseSkeletonArea.vue'
import BaseStatus from '@/components/common/BaseStatus.vue'
import LoadError from '@/components/record/LoadError.vue'
import { usePostingMatch } from '@/features/posting/composables/usePostingMatch'
import { matchRows } from '@/features/posting/postingMatch'
import type { Posting } from '@/types/posting'

// S-20 오른쪽 맨 위 "내 기록 일치"(12/23): 요구 역량 중 내 경험 기록에 있는 수를 도넛으로, 역량마다 있음/아직 없음.
// 점수가 아니라 있고 없음만 센다. 비회원이거나 셀 수 있는 역량이 없으면 안내만 보인다.
interface Props {
  posting: Posting
}

const { posting } = defineProps<Props>()
const { auth, loading, error, hasCountable, rows, matched, load } = usePostingMatch(() => posting)

// 역량 이름은 공고에 이미 있어 불러오는 동안에도 보이고, 있음/아직 없음 자리만 비워 둔다.
const pendingRows = computed(() => matchRows(posting.requirements, { evidenced: [] }))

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
    <BaseSkeletonArea v-else-if="loading" class="flex flex-col gap-4">
      <div class="flex items-center gap-4">
        <BaseSkeleton shape="circle" size-class="size-18 shrink-0" />
        <BaseSkeleton size-class="h-5 flex-1" />
      </div>
      <ul class="divide-y divide-line-soft">
        <li
          v-for="row in pendingRows"
          :key="row.competencyId"
          class="flex items-center justify-between gap-3 py-2"
        >
          <span class="min-w-0 text-sm wrap-anywhere text-ink">{{ row.name }}</span>
          <BaseSkeleton size-class="h-4 w-18 shrink-0" />
        </li>
      </ul>
      <p class="text-xs text-ink-muted">내 경험 기록 기준</p>
    </BaseSkeletonArea>
    <LoadError v-else-if="error" :message="error.message" :request-id="error.requestId">
      <BaseButton variant="secondary" size="sm" @click="load">다시 시도</BaseButton>
    </LoadError>
    <template v-else-if="rows.length">
      <div class="flex items-center gap-4">
        <BaseDonut
          :segments="[{ value: matched, color: 'stroke-primary-600' }]"
          :total="rows.length"
        />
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
