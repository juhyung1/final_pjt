<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'
import { useRouter } from 'vue-router'
import BaseBackLink from '@/components/common/BaseBackLink.vue'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseSkeletonList from '@/components/common/BaseSkeletonList.vue'
import LoadingSwap from '@/components/common/LoadingSwap.vue'
import LiveApplicationLogin from '@/components/posting/LiveApplicationLogin.vue'
import LiveNotice from '@/components/posting/LiveNotice.vue'
import LivePostingBody from '@/components/posting/LivePostingBody.vue'
import LivePostingHeader from '@/components/posting/LivePostingHeader.vue'
import LivePostingRequirements from '@/components/posting/LivePostingRequirements.vue'
import MyApplicationPanel from '@/components/posting/MyApplicationPanel.vue'
import PostingTabBar, { type PostingTabItem } from '@/components/posting/PostingTabBar.vue'
import ScrapSavedToast from '@/components/posting/ScrapSavedToast.vue'
import LoadError from '@/components/record/LoadError.vue'
import { useLivePostingDetail } from '@/features/posting/composables/useLivePostingDetail'
import { useAuthStore } from '@/stores/auth'
import { cn } from '@/utils/cn'
import { visibleSelection } from '@/utils/tabKeys'

// 실시간 공공기관 공고 상세(/postings/live/:id). 등록 공고 상세(S-20)와 같은 틀이다: 왼쪽 본문 + 오른쪽 360 사이드, 탭 줄,
// 하트·저장 토스트·지원 현황. 공공데이터에는 뽑아서 검수한 요구 역량이 없어 "지원 요건" 탭은 공고에 적힌 원문만 보여 준다.
const router = useRouter()
const detail = useLivePostingDetail()
const { posting, loading, error } = detail
const auth = useAuthStore()

const LIST = { name: 'PostingList', query: { tab: 'live' } }
// 'manage' 탭(지원 현황)은 사이드가 따로 보이지 않는 좁은 화면에서만 탭으로 나온다.
const TABS: PostingTabItem[] = [
  { value: 'body', label: '상세 요강' },
  { value: 'requirements', label: '지원 요건' },
  { value: 'manage', label: '지원 현황', mobileOnly: true },
]
// 넓은 화면(lg)에서는 manage 탭 버튼이 숨겨지므로, 탭 줄에는 보이는 탭만 선택으로 넘긴다(창 크기를 바꿔도 맞춘다).
const desktopQuery = window.matchMedia('(min-width: 1024px)')
const isDesktop = ref(desktopQuery.matches)
const syncDesktop = () => {
  isDesktop.value = desktopQuery.matches
}
desktopQuery.addEventListener('change', syncDesktop)
onBeforeUnmount(() => desktopQuery.removeEventListener('change', syncDesktop))
const tab = ref<string>('body')
const shownTab = computed({
  get: () => visibleSelection(tab.value, isDesktop.value),
  set: (value: string) => {
    tab.value = value
  },
})
</script>

<template>
  <div class="flex w-full flex-col gap-4.5">
    <BaseBackLink :to="LIST">공고 검색</BaseBackLink>

    <LoadingSwap :loading="loading && !posting" class="flex w-full flex-col gap-4.5">
      <template #skeleton><BaseSkeletonList :count="2" item-class="h-40" /></template>

      <LoadError v-if="error" :message="error.message" :request-id="error.requestId">
        <BaseButton v-if="error.status !== 404" variant="secondary" @click="detail.load">
          다시 시도
        </BaseButton>
        <BaseButton variant="secondary" @click="router.push(LIST)">실시간 공고 목록으로</BaseButton>
      </LoadError>

      <!-- 등록 공고 상세와 같다: 좁은 화면에서는 왼쪽 열을 contents 로 풀어, 탭 줄(sticky)의 부모가 사이드(aside)까지 감싸게 한다 -->
      <div
        v-else-if="posting"
        class="flex flex-col gap-6 lg:flex-row lg:items-start lg:gap-8 xl:gap-12 xl:px-8 2xl:px-16"
      >
        <div class="flex min-w-0 flex-1 flex-col gap-6 max-lg:contents">
          <div class="flex flex-col gap-3.5">
            <LivePostingHeader :posting="posting" />
            <p v-if="!auth.isLoggedIn" class="text-sm text-ink-muted">
              로그인하면 지원 현황을 남기고 관심 공고로 저장할 수 있어요.
            </p>
            <LiveNotice v-if="posting.fromSavedCopy">
              지금은 채용 목록에 없는 공고예요. 마감됐거나 내려갔을 수 있어요. 저장해 둔 내용을 보여
              드려요.
            </LiveNotice>
            <LiveNotice v-else-if="posting.stale">
              최신이 아닐 수 있어요. 새로 받아 오지 못해서 마지막으로 받은 내용을 보여 드려요.
            </LiveNotice>
          </div>

          <PostingTabBar v-model="shownTab" :tabs="TABS" id-prefix="posting" />

          <div
            id="posting-panel-body"
            role="tabpanel"
            aria-labelledby="posting-tab-body"
            tabindex="0"
            :class="tab === 'body' ? '' : tab === 'manage' ? 'max-lg:hidden' : 'hidden'"
          >
            <LivePostingBody :posting="posting" />
          </div>

          <div
            id="posting-panel-requirements"
            role="tabpanel"
            aria-labelledby="posting-tab-requirements"
            tabindex="0"
            :class="tab === 'requirements' ? '' : 'hidden'"
          >
            <LivePostingRequirements :posting="posting" />
          </div>
        </div>

        <aside
          id="posting-panel-manage"
          role="tabpanel"
          aria-labelledby="posting-tab-manage"
          :class="
            cn(
              'flex w-full min-w-0 flex-col gap-6 lg:w-90 lg:shrink-0',
              tab === 'manage' ? '' : 'max-lg:hidden',
            )
          "
          aria-label="지원 현황"
        >
          <MyApplicationPanel
            v-if="auth.isLoggedIn"
            :key="posting.id"
            :live-posting-id="posting.id"
            :posting-title="posting.title"
            :last-copy="posting.fromSavedCopy"
          />
          <LiveApplicationLogin v-else />
        </aside>
      </div>
    </LoadingSwap>

    <ScrapSavedToast />
  </div>
</template>
