<script setup lang="ts">
import BaseButton from '@/components/common/BaseButton.vue'
import BaseStatus from '@/components/common/BaseStatus.vue'
import BasePager from '@/components/common/BasePager.vue'
import BaseEmpty from '@/components/common/BaseEmpty.vue'
import BaseSegmentedControl from '@/components/common/BaseSegmentedControl.vue'
import BaseSkeletonList from '@/components/common/BaseSkeletonList.vue'
import BaseTextarea from '@/components/common/BaseTextarea.vue'
import type { Option } from '@/types/common'
import type { MentorApplicationStatus } from '@/types/mentor'
import { joinedAt } from '../adminUserText'
import {
  MENTOR_REJECT_REASON_MAX,
  useAdminMentorApplications,
} from '../composables/useAdminMentorApplications'

// A-04 회원 권한의 "멘토 신청" 구역(WT-07). 대기 중인 신청을 승인하거나, 사유를 적어(선택) 반려한다.
const emit = defineEmits<{ (e: 'approved', userId: number): void }>()
const a = useAdminMentorApplications({ onApproved: (userId) => emit('approved', userId) })

const STATUS_OPTIONS: Option<MentorApplicationStatus>[] = [
  { value: 'PENDING', label: '대기 중' },
  { value: 'APPROVED', label: '승인' },
  { value: 'REJECTED', label: '반려' },
]
const STATUS_LABEL = { PENDING: '대기 중', APPROVED: '승인', REJECTED: '반려' } as const
const STATUS_MARK = { PENDING: 'waiting', APPROVED: 'done', REJECTED: 'failed' } as const
</script>

<template>
  <section class="flex flex-col gap-3" aria-labelledby="mentor-applications-title">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <h2 id="mentor-applications-title" class="font-heading text-lg text-ink">멘토 신청</h2>
      <BaseSegmentedControl
        :options="STATUS_OPTIONS"
        :model-value="a.status.value"
        label="멘토 신청 상태"
        @select="a.setStatus"
      />
    </div>

    <p v-if="a.notice.value" class="text-success-600" role="status">{{ a.notice.value }}</p>
    <p v-if="a.failure.value" class="text-danger-ink" role="alert">{{ a.failure.value }}</p>

    <BaseSkeletonList
      v-if="a.loading.value && !a.items.value.length"
      :count="1"
      item-class="h-38.5"
    />
    <p v-else-if="a.loadFailed.value" class="text-label text-danger-ink" role="alert">
      멘토 신청을 불러오지 못했어요.
      <button type="button" class="font-bold underline" @click="a.load">다시 시도</button>
    </p>
    <BaseEmpty v-else-if="!a.items.value.length" message="해당하는 멘토 신청이 없어요." />
    <ul
      v-else
      class="flex flex-col divide-y divide-line-card overflow-hidden rounded-lg border border-line-card bg-surface"
    >
      <li v-for="item in a.items.value" :key="item.id" class="flex flex-col gap-2 px-5 py-4">
        <div class="flex flex-wrap items-center gap-2">
          <RouterLink
            class="text-body-md font-semibold text-primary-600 no-underline hover:underline"
            :to="{ name: 'UserProfile', params: { id: item.userId } }"
          >
            {{ item.nickname }}
          </RouterLink>
          <span class="text-xs text-text-muted"
            >{{ item.loginId }} · 신청 {{ joinedAt(item.createdAt) }}</span
          >
          <BaseStatus :mark="STATUS_MARK[item.status]">{{ STATUS_LABEL[item.status] }}</BaseStatus>
        </div>
        <p class="text-label text-ink">
          <span class="font-semibold">{{ item.field }}</span> · {{ item.career }}
        </p>
        <p class="text-label whitespace-pre-line text-ink-soft">{{ item.intro }}</p>
        <p
          v-if="item.status === 'REJECTED' && item.rejectReason"
          class="text-label text-danger-ink"
        >
          반려 사유: {{ item.rejectReason }}
        </p>

        <template v-if="item.status === 'PENDING'">
          <div v-if="a.rejectingId.value === item.id" class="flex flex-col gap-2">
            <BaseTextarea
              v-model="a.reason.value"
              label="반려 사유 (선택)"
              rows="2"
              :counter="MENTOR_REJECT_REASON_MAX"
              :error="
                a.reasonTooLong.value
                  ? `사유는 ${MENTOR_REJECT_REASON_MAX}자까지 적을 수 있어요.`
                  : ''
              "
            />
            <div class="flex justify-end gap-2">
              <BaseButton
                size="sm"
                variant="secondary"
                :disabled="a.busyId.value !== null"
                @click="a.cancelReject"
                >취소</BaseButton
              >
              <BaseButton
                size="sm"
                variant="danger"
                :disabled="a.reasonTooLong.value"
                :loading="a.busyId.value === item.id"
                loading-text="반려 중…"
                @click="a.confirmReject(item)"
              >
                반려하기
              </BaseButton>
            </div>
          </div>
          <div v-else class="flex justify-end gap-2">
            <BaseButton
              size="sm"
              variant="secondary"
              :disabled="a.busyId.value !== null"
              @click="a.startReject(item.id)"
              >반려</BaseButton
            >
            <BaseButton
              size="sm"
              :loading="a.busyId.value === item.id"
              loading-text="승인 중…"
              :disabled="a.busyId.value !== null"
              @click="a.approve(item)"
            >
              승인
            </BaseButton>
          </div>
        </template>
      </li>
    </ul>
    <BasePager
      v-if="a.totalPages.value > 1"
      :page="a.page.value"
      :total-pages="a.totalPages.value"
      @change="a.movePage"
    />
  </section>
</template>
