<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import BaseBackLink from '@/components/common/BaseBackLink.vue'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import BaseEmpty from '@/components/common/BaseEmpty.vue'
import BaseClampText from '@/components/common/BaseClampText.vue'
import BaseConfirm from '@/components/common/BaseConfirm.vue'
import BaseHighlightText from '@/components/common/BaseHighlightText.vue'
import BaseSkeletonList from '@/components/common/BaseSkeletonList.vue'
import LoadingSwap from '@/components/common/LoadingSwap.vue'
import MyApplicationPanel from '@/components/posting/MyApplicationPanel.vue'
import PostingActions from '@/components/posting/PostingActions.vue'
import PostingAiHelper from '@/components/posting/PostingAiHelper.vue'
import PostingHeader from '@/components/posting/PostingHeader.vue'
import PostingTabBar, { type PostingTabItem } from '@/components/posting/PostingTabBar.vue'
import PostingRequirements from '@/components/posting/PostingRequirements.vue'
import ScrapModal from '@/components/posting/ScrapModal.vue'
import ScrapSavedToast from '@/components/posting/ScrapSavedToast.vue'
import LoadError from '@/components/record/LoadError.vue'
import { usePostingDetail } from '@/features/posting/composables/usePostingDetail'
import { useScrapCancel } from '@/features/posting/composables/useScrapCancel'
import { useScrapForm } from '@/features/posting/composables/useScrapForm'
import { aiJobIdParam } from '@/features/posting/aiJobEntry'
import { cn } from '@/utils/cn'
import { requirementTerms } from '@/utils/highlightTerms'
import { initialPostingTab, visibleSelection } from '@/utils/tabKeys'

// S-20 공고 상세(왼쪽 본문 + 오른쪽 360 사이드). 공개 화면이라 비회원도 본다.
// 불러오기는 usePostingDetail, 관심 공고 저장은 useScrapForm, 취소는 useScrapCancel 이 맡는다.
const router = useRouter()
const route = useRoute()
const detail = usePostingDetail()
const { id, posting, loading, error } = detail
const scrap = useScrapForm(posting, id, detail.load)
const unsave = useScrapCancel(scrap.scrapId, scrap.markCancelled)
const { auth } = scrap
// 탭(점진적 공개): 한 번에 한 구역만 보여 긴 세로 페이지를 줄인다. 데이터·API 는 그대로다.
// 'manage' 탭(내 공고 관리·AI 도우미)은 사이드가 따로 보이지 않는 좁은 화면에서만 탭으로 나온다.
const TABS: PostingTabItem[] = [
  { value: 'body', label: '상세 요강' },
  { value: 'requirements', label: '요구 역량' },
  { value: 'manage', label: '내 공고·AI 도우미', mobileOnly: true },
]
// 알림(?aiJobId=)으로 들어오면 좁은 화면에서도 AI 결과가 보이게 manage 탭을 연다(이미 열린 화면에서 쿼리가 바뀌어도).
const aiJobId = computed(() => aiJobIdParam(route.query.aiJobId))
// 넓은 화면(lg)에서는 manage 탭 버튼이 숨겨지므로, 탭 줄에는 보이는 탭만 선택으로 넘긴다(창 크기를 바꿔도 맞춘다).
const desktopQuery = window.matchMedia('(min-width: 1024px)')
const isDesktop = ref(desktopQuery.matches)
const syncDesktop = () => {
  isDesktop.value = desktopQuery.matches
}
desktopQuery.addEventListener('change', syncDesktop)
onBeforeUnmount(() => desktopQuery.removeEventListener('change', syncDesktop))
const tab = ref<string>(initialPostingTab(aiJobId.value, isDesktop.value))
const shownTab = computed({
  get: () => visibleSelection(tab.value, isDesktop.value),
  set: (value: string) => {
    tab.value = value
  },
})
watch(aiJobId, (value) => {
  if (value) tab.value = isDesktop.value ? 'body' : 'manage'
})
// 본문에서 굵게 할 이름: 이 공고의 요구 역량 이름(기술명·역량명).
const bodyTerms = computed(() => requirementTerms(posting.value?.requirements ?? []))
const subtitle = computed(() =>
  posting.value ? `${posting.value.title} · ${posting.value.company}` : '',
)
</script>

<template>
  <div class="flex w-full flex-col gap-4.5">
    <BaseBackLink :to="{ name: 'PostingList' }">공고 검색</BaseBackLink>

    <LoadingSwap :loading="loading && !posting" class="flex w-full flex-col gap-4.5">
      <template #skeleton><BaseSkeletonList :count="2" item-class="h-40" /></template>

      <LoadError
        v-if="error"
        :message="error.status === 404 ? '공고를 찾을 수 없어요.' : error.message"
        :request-id="error.requestId"
      >
        <BaseButton v-if="error.status !== 404" variant="secondary" @click="detail.load">
          다시 시도
        </BaseButton>
        <BaseButton variant="secondary" @click="router.push({ name: 'PostingList' })">
          공고 검색으로
        </BaseButton>
      </LoadError>

      <!-- 좁은 화면에서는 왼쪽 열을 contents 로 풀어, 탭 줄(sticky)의 부모가 사이드(aside)까지 감싸게 한다 -->
      <div v-else-if="posting" class="flex flex-col gap-6 lg:flex-row lg:items-start lg:gap-8">
        <div class="flex min-w-0 flex-1 flex-col gap-6 max-lg:contents">
          <div class="flex flex-col gap-3.5">
            <PostingHeader :posting="posting" />
            <PostingActions
              :posting="posting"
              :is-saved="scrap.isSaved.value"
              :can-cancel="scrap.scrapId.value !== null"
              :link="detail.link.value"
              @save="scrap.ask"
              @cancel="unsave.ask"
            />
            <p v-if="!auth.isLoggedIn" class="text-sm text-ink-muted">
              로그인하면 자소서를 쓰고 관심 공고로 저장할 수 있어요.
            </p>
          </div>

          <PostingTabBar v-model="shownTab" :tabs="TABS" id-prefix="posting" />

          <div
            id="posting-panel-body"
            role="tabpanel"
            aria-labelledby="posting-tab-body"
            tabindex="0"
            :class="tab === 'body' ? '' : tab === 'manage' ? 'max-lg:hidden' : 'hidden'"
          >
            <BaseCard v-if="posting.body" title="주요 업무" padding="lg">
              <BaseClampText
                class="text-sm leading-relaxed break-words text-ink"
                :text="posting.body"
                preserve-lines
              >
                <BaseHighlightText :text="posting.body" :terms="bodyTerms" />
              </BaseClampText>
            </BaseCard>
            <BaseEmpty v-else message="등록된 상세 요강이 없어요. 원문 보기에서 확인해 주세요." />
          </div>

          <div
            id="posting-panel-requirements"
            role="tabpanel"
            aria-labelledby="posting-tab-requirements"
            tabindex="0"
            :class="tab === 'requirements' ? '' : 'hidden'"
          >
            <PostingRequirements
              :groups="detail.groups.value"
              :has-requirements="detail.hasRequirements.value"
              :company="posting.company"
              :collected-at="posting.publishedAt"
            />
          </div>
        </div>

        <aside
          id="posting-panel-manage"
          role="tabpanel"
          aria-labelledby="posting-tab-manage"
          :class="
            cn(
              'flex w-full min-w-0 flex-col gap-6 lg:sticky lg:top-[calc(var(--header-height)+1rem)] lg:max-h-[calc(100vh-var(--header-height)-2rem)] lg:w-90 lg:shrink-0 lg:overflow-y-auto',
              tab === 'manage' ? '' : 'max-lg:hidden',
            )
          "
          aria-label="공고 도우미"
        >
          <MyApplicationPanel
            :key="posting.id"
            :posting-id="posting.id"
            :posting-title="posting.title"
          />
          <PostingAiHelper :posting-id="posting.id" :ready="detail.hasRequirements.value" />
        </aside>
      </div>
    </LoadingSwap>

    <ScrapModal
      v-model="scrap.isOpen.value"
      v-model:reason="scrap.form.reason"
      v-model:note="scrap.form.note"
      :subtitle="subtitle"
      :is-saving="scrap.isSaving.value"
      :error="scrap.error.value"
      :request-id="scrap.requestId.value"
      :field-errors="scrap.fieldErrors.value"
      @save="scrap.save"
    />
    <BaseConfirm
      v-model="unsave.isOpen.value"
      title="관심 공고 취소"
      :message="`이 공고를 관심 공고에서 지울까요?\n저장 이유와 메모만 지워져요. 지원 상태·지원 메모와 내 일정은 그대로 남아요.`"
      confirm-label="관심 공고 취소"
      cancel-label="닫기"
      danger
      :loading="unsave.isCancelling.value"
      loading-text="취소 중…"
      :error="unsave.error.value"
      @confirm="unsave.confirm"
    />
    <ScrapSavedToast :result="scrap.result.value" />
  </div>
</template>
