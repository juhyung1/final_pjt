<script setup lang="ts">
import { useRouter } from 'vue-router'
import BaseBackLink from '@/components/common/BaseBackLink.vue'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseConfirm from '@/components/common/BaseConfirm.vue'
import BaseSkeleton from '@/components/common/BaseSkeleton.vue'
import BaseSkeletonArea from '@/components/common/BaseSkeletonArea.vue'
import LoadingSwap from '@/components/common/LoadingSwap.vue'
import LoadError from '@/components/record/LoadError.vue'
import GithubLinksCard from '@/components/github/GithubLinksCard.vue'
import ExperienceTeamCard from '@/components/team/ExperienceTeamCard.vue'
import CheckinModal from '@/features/experience/components/CheckinModal.vue'
import CheckinPanel from '@/features/experience/components/CheckinPanel.vue'
import ExperienceSummaryCard from '@/features/experience/components/ExperienceSummaryCard.vue'
import ExperienceTagsCard from '@/features/experience/components/ExperienceTagsCard.vue'
import { useCheckinActions } from '@/features/experience/composables/useCheckinActions'
import { useExperienceDetail } from '@/features/experience/composables/useExperienceDetail'
import { experienceTitle } from '@/utils/experienceTitle'

// S-08 경험 기록 상세. 기록·역량 태그·체크아웃을 보여 주고 수정·삭제로 이어 준다.
// 불러오기·삭제는 useExperienceDetail, 체크아웃 동작은 useCheckinActions 가 맡는다.
const router = useRouter()

// 체크아웃 동작이 상세 불러오기를, 상세 불러오기가 체크아웃 모달 열기를 서로 부르므로 함수로 늦게 이어 준다.
const checkins = useCheckinActions(() => detail.load())
const detail = useExperienceDetail(() => checkins.openModal())
const { record, loading, error, showUpdatedNotice, fromAnalysis, safeLink } = detail
</script>

<template>
  <div class="flex flex-col gap-6">
    <nav aria-label="이동">
      <BaseBackLink :to="{ name: 'ExperienceList' }">경험 기록 목록</BaseBackLink>
    </nav>

    <LoadingSwap :loading="loading && !record" class="flex flex-col gap-6">
      <template #skeleton>
        <BaseSkeletonArea class="flex flex-col gap-6">
          <div class="flex flex-col gap-4">
            <BaseSkeleton size-class="h-14 w-2/3 min-[380px]:h-7 md:h-11" />
            <BaseSkeleton size-class="h-11 w-40 md:hidden" />
          </div>
          <div class="flex flex-col items-start gap-6 lg:flex-row">
            <div class="flex w-full min-w-0 flex-1 flex-col gap-6">
              <BaseSkeleton shape="block" size-class="h-68 min-[380px]:h-62 md:h-56 lg:h-62" />
              <BaseSkeleton shape="block" size-class="h-46 min-[380px]:h-36.5" />
            </div>
            <BaseSkeleton shape="block" size-class="h-46 md:h-41 lg:h-46 lg:w-100 lg:shrink-0" />
          </div>
          <BaseSkeleton shape="block" size-class="h-78 md:h-72" />
          <BaseSkeleton shape="block" size-class="h-95 md:h-85 lg:h-80" />
        </BaseSkeletonArea>
      </template>

      <LoadError
        v-if="error"
        :message="error.status === 404 ? '기록을 찾을 수 없어요.' : error.message"
        :request-id="error.requestId"
      >
        <BaseButton v-if="error.status !== 404" variant="secondary" @click="detail.load">
          다시 시도
        </BaseButton>
        <BaseButton variant="secondary" @click="router.push({ name: 'ExperienceList' })">
          목록으로
        </BaseButton>
      </LoadError>

      <template v-else-if="record">
        <header class="flex flex-wrap items-end justify-between gap-4">
          <!-- 모바일은 제목이 한 줄 폭을 다 쓰고 수정·삭제는 아래 줄로 내린다(나란히 두면 제목이 몇 글자만 보인다) -->
          <div class="flex min-w-0 flex-1 flex-col gap-1.5 max-md:basis-full">
            <h1
              class="line-clamp-4 font-heading text-display text-ink md:line-clamp-2"
              :title="experienceTitle(record)"
            >
              {{ experienceTitle(record) }}
            </h1>
          </div>
          <div class="flex items-center gap-4">
            <BaseButton
              variant="secondary"
              :to="{ name: 'ExperienceEdit', params: { id: record.id } }"
            >
              수정
            </BaseButton>
            <BaseButton variant="danger" @click="detail.askDelete"> 삭제 </BaseButton>
          </div>
        </header>

        <div
          v-if="showUpdatedNotice"
          class="flex flex-wrap items-center gap-2.5 rounded-row border border-notice-line bg-warning-50 p-3.5 text-sm font-semibold text-warning-600"
          role="status"
        >
          <span>기록이 바뀌어서 다시 분석해야 해요.</span>
          <span class="ml-auto text-xs font-normal">수정해서 저장하면 보여요</span>
          <BaseButton variant="secondary" size="sm" :to="{ name: 'Analysis' }">
            직무 분석 보기
          </BaseButton>
        </div>

        <div class="flex flex-col items-start gap-6 lg:flex-row">
          <div class="flex w-full min-w-0 flex-1 flex-col gap-6">
            <ExperienceSummaryCard :record="record" :safe-link="safeLink" />
            <ExperienceTagsCard :tags="record.competencies" />
          </div>
          <div class="w-full lg:w-100 lg:shrink-0">
            <CheckinPanel
              :checkins="record.checkins"
              :saved="checkins.saved.value"
              :is-new="checkins.isNewCheckin"
              :from-analysis="fromAnalysis"
              @add="checkins.openModal()"
              @edit="checkins.openModal"
              @delete="checkins.askDelete"
            />
          </div>
        </div>

        <!-- JL11 팀 공유·피드백. 기록이 바뀌면 카드를 새로 만들어 이전 기록의 피드백이 남지 않게 한다 -->
        <ExperienceTeamCard :key="record.id" :experience-id="record.id" />

        <!-- JL16a GitHub 근거 링크. 표시만 하고 점수·AI 에는 쓰지 않는다. 기록이 바뀌면 카드를 새로 만들어 이전 기록의 링크가 남지 않게 한다 -->
        <GithubLinksCard :key="record.id" :experience-id="record.id" />
      </template>
    </LoadingSwap>

    <CheckinModal
      v-if="record"
      v-model="checkins.modalOpen.value"
      :experience-id="record.id"
      :checkin="checkins.selected.value"
      @saved="checkins.onSaved"
    />
    <BaseConfirm
      v-model="checkins.deleteOpen.value"
      title="체크아웃을 삭제할까요?"
      :message="checkins.deleteMessage.value"
      confirm-label="삭제"
      danger
      :loading="checkins.deleting.value"
      loading-text="삭제 중…"
      :error="checkins.deleteError.value"
      @confirm="checkins.onDelete"
    />

    <BaseConfirm
      v-model="detail.confirmOpen.value"
      title="이 기록을 지울까요?"
      :message="detail.deleteMessage.value"
      confirm-label="삭제"
      danger
      :loading="detail.deleting.value"
      loading-text="삭제 중…"
      :error="detail.deleteError.value"
      @confirm="detail.onDelete"
    />
  </div>
</template>
