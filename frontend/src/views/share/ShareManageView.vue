<script setup lang="ts">
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import BaseConfirm from '@/components/common/BaseConfirm.vue'
import BaseEmpty from '@/components/common/BaseEmpty.vue'
import BasePageHeader from '@/components/common/BasePageHeader.vue'
import BaseSelect from '@/components/common/BaseSelect.vue'
import BaseSkeletonList from '@/components/common/BaseSkeletonList.vue'
import BaseSkeleton from '@/components/common/BaseSkeleton.vue'
import BaseSkeletonArea from '@/components/common/BaseSkeletonArea.vue'
import LoadError from '@/components/record/LoadError.vue'
import ShareLinkReveal from '@/components/share/ShareLinkReveal.vue'
import ShareItemCard from '@/features/share/components/ShareItemCard.vue'
import { useShareList } from '@/features/share/composables/useShareList'
import {
  EXPIRY_DAYS,
  LOST_LINK_GUIDE,
  MAX_OPEN_SHARES,
  RENEW_CONFIRM,
  expiryLabel,
  shareErrorMessage,
} from '@/api/shares'

// S-31 공유 관리 (JL15, 회원). 내가 만든 멘토 공유 링크를 보고, 회수하고, 다시 만든다.
// 상태와 요청은 useShareList 가 맡고 이 파일은 화면을 조립한다.
const page = useShareList()
const { revokeOpen, renewOpen, renewDays, revealed } = page
</script>

<template>
  <div class="mx-auto flex w-full max-w-180 flex-col gap-6">
    <BasePageHeader title="공유 관리" />

    <p class="rounded-row bg-primary-50 px-4 py-3 text-sm text-primary-800" role="note">
      {{ LOST_LINK_GUIDE }}
    </p>

    <ShareLinkReveal
      v-if="revealed"
      :url="revealed.url"
      :expires-at="revealed.expiresAt ?? undefined"
      title="새 링크를 만들었어요"
    />
    <div v-if="revealed" class="flex justify-end">
      <BaseButton size="sm" variant="secondary" @click="revealed = null">링크 닫기</BaseButton>
    </div>

    <BaseSkeletonArea v-if="page.loading.value" class="flex flex-col gap-6">
      <BaseSkeleton size-class="h-5.5 w-48" />
      <div class="flex flex-col gap-3">
        <BaseSkeleton shape="block" size-class="h-73 md:h-63.5" />
        <BaseSkeleton shape="block" size-class="h-73 md:h-63.5" />
      </div>
    </BaseSkeletonArea>

    <LoadError
      v-else-if="page.loadError.value"
      :message="shareErrorMessage(page.loadError.value)"
      :request-id="page.loadError.value.requestId"
    >
      <BaseButton variant="secondary" @click="page.load">다시 시도</BaseButton>
    </LoadError>

    <BaseCard v-else-if="page.items.value.length === 0" radius="lg">
      <BaseEmpty
        message="아직 만든 공유 링크가 없어요. 직무 분석 화면에서 '멘토에게 공유'로 만들어요."
      >
        <RouterLink class="text-sm font-semibold text-primary-600" :to="{ name: 'Analysis' }">
          직무 분석으로 가기
        </RouterLink>
      </BaseEmpty>
    </BaseCard>

    <template v-else>
      <p v-if="page.openCount.value !== null" class="text-sm text-ink-muted" role="status">
        열려 있는 링크 {{ page.openCount.value }}개 (최대 {{ MAX_OPEN_SHARES }}개)
      </p>

      <LoadError
        v-if="page.refreshError.value"
        :message="`목록을 새로 받지 못했어요. ${shareErrorMessage(page.refreshError.value)}`"
        :request-id="page.refreshError.value.requestId"
      >
        <BaseButton variant="secondary" size="sm" @click="page.refresh">다시 시도</BaseButton>
      </LoadError>

      <ul class="flex flex-col gap-3">
        <li v-for="item in page.items.value" :key="item.id">
          <ShareItemCard
            :item="item"
            :busy-id="page.busyId.value"
            :retry-copy-id="page.retryCopyId.value"
            @copy="page.onCopy"
            @extend="page.onExtend"
            @revoke="page.askRevoke"
            @renew="page.askRenew"
          />
        </li>
      </ul>

      <LoadError
        v-if="page.moreError.value"
        :message="shareErrorMessage(page.moreError.value)"
        :request-id="page.moreError.value.requestId"
      >
        <BaseButton variant="secondary" size="sm" @click="page.loadMore">다시 시도</BaseButton>
      </LoadError>
      <BaseSkeletonList
        v-if="page.moreLoading.value"
        :count="2"
        item-class="h-73 md:h-63.5"
        gap-class="gap-3"
      />
      <BaseButton
        v-else-if="page.hasMore.value && !page.moreError.value"
        variant="secondary"
        size="sm"
        @click="page.loadMore"
      >
        더 보기
      </BaseButton>
    </template>

    <BaseConfirm
      v-model="revokeOpen"
      title="링크를 회수할까요?"
      message="회수하면 이 링크로는 바로 볼 수 없어요. 다시 열려면 '링크 다시 만들기'로 새 링크를 만들어요."
      confirm-label="회수"
      danger
      :loading="page.revoking.value"
      loading-text="회수 중…"
      :error="page.revokeError.value"
      @confirm="page.onRevoke"
    />

    <BaseConfirm
      v-model="renewOpen"
      title="링크를 다시 만들까요?"
      :message="RENEW_CONFIRM"
      confirm-label="링크 다시 만들기"
      :loading="page.renewing.value"
      loading-text="만드는 중…"
      :error="page.renewError.value"
      @confirm="page.onRenew"
    >
      <BaseSelect v-model="renewDays" label="새 링크 유지 기간" :disabled="page.renewing.value">
        <option v-for="days in EXPIRY_DAYS" :key="days" :value="days">
          {{ expiryLabel(days) }}
        </option>
      </BaseSelect>
    </BaseConfirm>
  </div>
</template>
