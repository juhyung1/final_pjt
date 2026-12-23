<script setup lang="ts">
import { ref } from 'vue'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseStatus from '@/components/common/BaseStatus.vue'
import { shareLook } from '@/utils/statusMark'
import {
  EXPIRY_DAYS,
  EXTEND_HINT,
  REISSUE_HINT,
  dateTimeText,
  expiryLabel,
  maskedLinkText,
  shareActions,
  shareFlagLabels,
  shareStatusOf,
} from '@/api/shareRules'
import type { ShareItem } from '@/types/share'

// 공유 목록 한 줄(S-31): 직무·상태·기한·가린 링크·공개 범위·열람 수와 복사·연장·회수·링크 다시 만들기 버튼.
// 링크는 끝 4글자만 보이고, 복사 버튼이 서버에서 주소를 받아 클립보드로만 보낸다.
interface Props {
  item: ShareItem
  /** 이 화면에서 요청 중인 링크 id(복사·연장). 같은 링크만 버튼이 잠긴다. */
  busyId?: number | null
  /** 복사에 실패해 주소를 받아 둔 링크 id. 그 카드의 복사 버튼이 "다시 눌러 복사"로 바뀐다. */
  retryCopyId?: number | null
}

const { item, busyId = null, retryCopyId = null } = defineProps<Props>()
const emit = defineEmits<{
  (e: 'revoke', item: ShareItem): void
  (e: 'renew', item: ShareItem): void
  (e: 'copy', item: ShareItem): void
  (e: 'extend', item: ShareItem, days: number): void
}>()

// 연장 기간 고르기는 카드 안에서 펼친다(확인창을 따로 열지 않는다).
const isExtendOpen = ref(false)

function pickExtend(days: number) {
  isExtendOpen.value = false
  emit('extend', item, days)
}

function statusText(share: ShareItem): string {
  if (share.status === 'OPEN') return `${dateTimeText(share.expiresAt)}까지`
  if (share.status === 'EXPIRED') return `${dateTimeText(share.expiresAt)}에 만료됐어요`
  return '회수한 링크예요'
}

function viewText(share: ShareItem): string {
  return share.viewCount > 0
    ? `${share.viewCount}번 열렸어요 (마지막 ${dateTimeText(share.lastViewedAt)})`
    : '아직 열어 본 사람이 없어요'
}
</script>

<template>
  <li class="flex flex-col gap-3 py-4">
    <div class="flex flex-wrap items-center gap-x-5 gap-y-3">
      <div class="flex min-w-0 flex-1 basis-60 flex-col gap-1">
        <h2 class="text-body-md font-semibold wrap-anywhere text-ink">{{ item.jobRole.name }}</h2>
        <p
          v-if="item.status !== 'REVOKED'"
          class="text-xs wrap-anywhere text-ink-muted"
          aria-label="가려진 공유 링크"
        >
          {{ maskedLinkText(item) }}
          <span v-if="shareActions(item).needsReissue" class="font-semibold text-primary-600">
            ({{ REISSUE_HINT }})
          </span>
        </p>
        <p class="text-xs wrap-anywhere text-ink-muted">
          {{ shareFlagLabels(item).join(' · ') }} · {{ viewText(item) }}
        </p>
      </div>
      <div class="flex flex-col gap-1 md:w-44">
        <BaseStatus v-bind="shareLook(item.status)">{{
          shareStatusOf(item.status).label
        }}</BaseStatus>
        <p class="text-xs text-ink-muted">{{ statusText(item) }}</p>
      </div>
      <div class="flex flex-wrap items-center gap-2 md:w-72 md:justify-end">
        <BaseButton
          v-if="shareActions(item).canCopy"
          size="sm"
          variant="secondary"
          :disabled="busyId === item.id"
          @click="$emit('copy', item)"
        >
          {{ retryCopyId === item.id ? '다시 눌러 복사' : '복사' }}
        </BaseButton>
        <BaseButton
          v-if="shareActions(item).canExtend"
          size="sm"
          variant="secondary"
          :disabled="busyId === item.id"
          :aria-expanded="isExtendOpen"
          @click="isExtendOpen = !isExtendOpen"
        >
          연장
        </BaseButton>
        <BaseButton
          v-if="shareActions(item).canRevoke"
          size="sm"
          variant="danger"
          @click="$emit('revoke', item)"
        >
          회수
        </BaseButton>
        <BaseButton size="sm" variant="secondary" @click="$emit('renew', item)">
          {{ shareActions(item).needsReissue ? '재발급' : '링크 다시 만들기' }}
        </BaseButton>
      </div>
    </div>
    <div
      v-if="isExtendOpen && shareActions(item).canExtend"
      class="flex flex-wrap items-center gap-2 rounded-row bg-primary-50 px-3 py-2"
      role="group"
      :aria-label="`${item.jobRole.name} 링크 연장 기간`"
    >
      <span class="text-sm text-ink">얼마나 늘릴까요?</span>
      <BaseButton
        v-for="days in EXPIRY_DAYS"
        :key="days"
        size="sm"
        variant="secondary"
        :disabled="busyId === item.id"
        @click="pickExtend(days)"
      >
        {{ expiryLabel(days) }}
      </BaseButton>
      <span class="basis-full text-xs text-ink-muted">{{ EXTEND_HINT }}</span>
    </div>
  </li>
</template>
