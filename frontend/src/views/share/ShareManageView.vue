<script setup>
import { computed, onMounted, reactive, ref, toRefs } from 'vue'
import { toApiError } from '@/api/http'
import {
  DEFAULT_EXPIRY_DAYS,
  EXPIRY_DAYS,
  LOST_LINK_GUIDE,
  MAX_OPEN_SHARES,
  RENEW_CONFIRM,
  SHARE_PAGE_SIZE,
  buildShareUrl,
  dateTimeText,
  emptyListState,
  expiryLabel,
  hasMoreShares,
  listMyShares,
  renewShare,
  revokeShare,
  runLoad,
  runLoadMore,
  shareActions,
  shareErrorMessage,
  shareFlagLabels,
  shareStatusOf,
} from '@/api/shares'
import BaseButton from '@/components/base/BaseButton.vue'
import BaseCard from '@/components/base/BaseCard.vue'
import BaseConfirm from '@/components/base/BaseConfirm.vue'
import BaseEmpty from '@/components/base/BaseEmpty.vue'
import BaseSelect from '@/components/base/BaseSelect.vue'
import BaseSpinner from '@/components/base/BaseSpinner.vue'
import LoadError from '@/components/record/LoadError.vue'
import ShareLinkReveal from '@/components/share/ShareLinkReveal.vue'

// S-31 공유 관리 (JL15, 회원). 내가 만든 멘토 공유 링크를 보고, 회수하고, 다시 만든다.
// 서버에는 토큰의 해시만 있어서 만든 링크를 다시 보여 줄 수 없다. 다시 만들기가 옛 링크를 닫고 새 링크를 한 번 보여 준다.
// 목록 상태와 "겹친 요청" 규칙(전체 새로고침이 진행 중이던 더 보기를 버리고 상태를 되돌린다)은 shareFlows.js 에 있다.
const state = reactive(emptyListState())
const { loading, loadError, paging, moreLoading, moreError } = toRefs(state)
const items = computed(() => paging.value.items)
const hasMore = computed(() => hasMoreShares(paging.value, SHARE_PAGE_SIZE))
// 열린 개수는 받은 항목을 세지 않고 서버가 주는 전체 기준 값을 쓴다(50건을 넘으면 열린 링크가 다음 쪽에 있을 수 있다).
const openCount = computed(() => paging.value.openCount)

// 다시 만들어서 방금 받은 새 링크. 화면 상태에만 두고 닫거나 떠나면 사라진다.
const revealed = ref(null) // { url, expiresAt }

const fetchPage = (page) => listMyShares({ page, size: SHARE_PAGE_SIZE })
const load = () => runLoad(state, fetchPage, toApiError)
const loadMore = () => runLoadMore(state, fetchPage, toApiError)

// ---- 회수 ----
const revokeTarget = ref(null)
const revokeOpen = computed({
  get: () => revokeTarget.value !== null,
  set: (value) => {
    if (!value) revokeTarget.value = null
  },
})
const revoking = ref(false)
const revokeError = ref('')

function askRevoke(item) {
  revokeError.value = ''
  revokeTarget.value = item
}

async function onRevoke() {
  if (revoking.value || !revokeTarget.value) return
  revoking.value = true
  revokeError.value = ''
  try {
    await revokeShare(revokeTarget.value.id)
    revokeTarget.value = null
    await load()
  } catch (e) {
    const err = toApiError(e)
    revokeError.value = shareErrorMessage(err)
    // 이미 지워졌다면 목록이 낡은 것이다
    if (err.code === 'SHARE_NOT_FOUND') load()
  } finally {
    revoking.value = false
  }
}

// ---- 다시 만들기 ----
const renewTarget = ref(null)
const renewOpen = computed({
  get: () => renewTarget.value !== null,
  set: (value) => {
    if (!value) renewTarget.value = null
  },
})
const renewDays = ref(DEFAULT_EXPIRY_DAYS)
const renewing = ref(false)
const renewError = ref('')

function askRenew(item) {
  renewError.value = ''
  renewDays.value = DEFAULT_EXPIRY_DAYS
  renewTarget.value = item
}

async function onRenew() {
  if (renewing.value || !renewTarget.value) return
  renewing.value = true
  renewError.value = ''
  try {
    const result = await renewShare(renewTarget.value.id, renewDays.value)
    revealed.value = {
      url: buildShareUrl(result.sharePath, window.location.origin),
      expiresAt: result.expiresAt,
    }
    renewTarget.value = null
    await load()
  } catch (e) {
    const err = toApiError(e)
    renewError.value = shareErrorMessage(err)
    if (err.code === 'SHARE_NOT_FOUND') load()
  } finally {
    renewing.value = false
  }
}

const statusText = (item) => {
  if (item.status === 'OPEN') return `${dateTimeText(item.expiresAt)}까지`
  if (item.status === 'EXPIRED') return `${dateTimeText(item.expiresAt)}에 만료됐어요`
  return '회수한 링크예요'
}
const viewText = (item) =>
  item.viewCount > 0
    ? `${item.viewCount}번 열렸어요 (마지막 ${dateTimeText(item.lastViewedAt)})`
    : '아직 열어 본 사람이 없어요'

onMounted(load)
</script>

<template>
  <div class="page">
    <header class="page__head">
      <h1>공유 관리</h1>
      <p class="page__lead">멘토에게 보낸 읽기 전용 링크를 확인하고 닫아요.</p>
    </header>

    <p class="guide" role="note">{{ LOST_LINK_GUIDE }}</p>

    <ShareLinkReveal
      v-if="revealed"
      :url="revealed.url"
      :expires-at="revealed.expiresAt"
      title="새 링크를 만들었어요"
    />
    <div v-if="revealed" class="reveal-close">
      <BaseButton size="sm" variant="secondary" @click="revealed = null">링크 닫기</BaseButton>
    </div>

    <div v-if="loading" class="page__center"><BaseSpinner size="lg" /></div>

    <LoadError
      v-else-if="loadError"
      :message="shareErrorMessage(loadError)"
      :request-id="loadError.requestId"
    >
      <BaseButton variant="secondary" @click="load">다시 시도</BaseButton>
    </LoadError>

    <BaseCard v-else-if="items.length === 0">
      <BaseEmpty
        message="아직 만든 공유 링크가 없어요. 직무 분석 화면에서 '멘토에게 공유'로 만들어요."
      >
        <RouterLink :to="{ name: 'Analysis' }">직무 분석으로 가기</RouterLink>
      </BaseEmpty>
    </BaseCard>

    <template v-else>
      <p v-if="openCount !== null" class="count" role="status">
        열려 있는 링크 {{ openCount }}개 (최대 {{ MAX_OPEN_SHARES }}개)
      </p>

      <ul class="list">
        <li v-for="item in items" :key="item.id" class="item">
          <div class="item__head">
            <h2 class="item__role">{{ item.jobRole.name }}</h2>
            <span class="status" :class="`status--${shareStatusOf(item.status).tone}`">
              {{ shareStatusOf(item.status).label }}
            </span>
          </div>
          <p class="item__line">{{ statusText(item) }}</p>
          <p class="item__line item__line--muted">
            {{ shareFlagLabels(item).join(' · ') }} · 만든 때 {{ dateTimeText(item.createdAt) }}
          </p>
          <p class="item__line item__line--muted">{{ viewText(item) }}</p>
          <div class="item__actions">
            <BaseButton
              v-if="shareActions(item).canRevoke"
              size="sm"
              variant="danger"
              @click="askRevoke(item)"
            >
              회수
            </BaseButton>
            <BaseButton size="sm" variant="secondary" @click="askRenew(item)"
              >링크 다시 만들기</BaseButton
            >
          </div>
        </li>
      </ul>

      <LoadError
        v-if="moreError"
        :message="shareErrorMessage(moreError)"
        :request-id="moreError.requestId"
      >
        <BaseButton variant="secondary" size="sm" @click="loadMore">다시 시도</BaseButton>
      </LoadError>
      <div v-if="moreLoading" class="page__center"><BaseSpinner /></div>
      <BaseButton v-else-if="hasMore && !moreError" variant="secondary" size="sm" @click="loadMore">
        더 보기
      </BaseButton>
    </template>

    <BaseConfirm
      v-model="revokeOpen"
      title="링크를 회수할까요?"
      message="회수하면 이 링크로는 바로 볼 수 없어요. 다시 열려면 '링크 다시 만들기'로 새 링크를 만들어요."
      confirm-label="회수"
      danger
      :loading="revoking"
      :error="revokeError"
      @confirm="onRevoke"
    />

    <BaseConfirm
      v-model="renewOpen"
      title="링크를 다시 만들까요?"
      :message="RENEW_CONFIRM"
      confirm-label="링크 다시 만들기"
      :loading="renewing"
      :error="renewError"
      @confirm="onRenew"
    >
      <div class="renew-field">
        <BaseSelect v-model="renewDays" label="새 링크 유지 기간" :disabled="renewing">
          <option v-for="days in EXPIRY_DAYS" :key="days" :value="days">
            {{ expiryLabel(days) }}
          </option>
        </BaseSelect>
      </div>
    </BaseConfirm>
  </div>
</template>

<style scoped>
.page {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
  max-width: 720px;
  width: 100%;
  margin-inline: auto;
}

.page__lead {
  margin: var(--space-1) 0 0;
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
}

.page__center {
  display: flex;
  justify-content: center;
  padding: var(--space-10);
}

.renew-field {
  margin-top: var(--space-3);
}

.guide {
  margin: 0;
  padding: var(--space-3) var(--space-4);
  border-radius: var(--radius-md);
  background: var(--color-primary-50);
  font-size: var(--font-size-sm);
  color: var(--color-primary-700);
}

.reveal-close {
  display: flex;
  justify-content: flex-end;
}

.count {
  margin: 0;
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
}

.list {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  margin: 0;
  padding: 0;
  list-style: none;
}

.item {
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
  padding: var(--space-4);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  background: var(--color-surface);
  box-shadow: var(--shadow-sm);
}

.item__head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-2);
}

.item__role {
  margin: 0;
  font-size: var(--font-size-md);
}

.item__line {
  margin: 0;
  font-size: var(--font-size-sm);
  overflow-wrap: anywhere;
}

.item__line--muted {
  color: var(--color-text-muted);
}

.item__actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
  margin-top: var(--space-2);
}

.status {
  padding: 2px var(--space-2);
  border-radius: var(--radius-full);
  font-size: var(--font-size-xs);
  font-weight: var(--font-weight-medium);
}

.status--success {
  background: var(--color-success-50);
  color: var(--color-success-600);
}

.status--neutral {
  background: var(--color-neutral-100);
  color: var(--color-neutral-700);
}
</style>
