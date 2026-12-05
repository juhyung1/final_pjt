<script setup lang="ts">
import { useRouter } from 'vue-router'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseChip from '@/components/common/BaseChip.vue'
import BaseConfirm from '@/components/common/BaseConfirm.vue'
import BaseSpinner from '@/components/common/BaseSpinner.vue'
import LoadError from '@/components/record/LoadError.vue'
import GithubLinksCard from '@/components/github/GithubLinksCard.vue'
import ExperienceTeamCard from '@/components/team/ExperienceTeamCard.vue'
import CheckinModal from '@/features/experience/components/CheckinModal.vue'
import CheckinPanel from '@/features/experience/components/CheckinPanel.vue'
import ExperienceSummaryCard from '@/features/experience/components/ExperienceSummaryCard.vue'
import ExperienceTagsCard from '@/features/experience/components/ExperienceTagsCard.vue'
import { useCheckinActions } from '@/features/experience/composables/useCheckinActions'
import { useExperienceDetail } from '@/features/experience/composables/useExperienceDetail'

// S-08 경험 기록 상세. 기록·역량 태그·체크인을 보여 주고 수정·삭제로 이어 준다.
// 불러오기·삭제는 useExperienceDetail, 체크인 동작은 useCheckinActions 가 맡는다.
const router = useRouter()

// 체크인 동작이 상세 불러오기를, 상세 불러오기가 체크인 모달 열기를 서로 부르므로 함수로 늦게 이어 준다.
const checkins = useCheckinActions(() => detail.load())
const detail = useExperienceDetail(() => checkins.openModal())
const { record, loading, error, showUpdatedNotice, safeLink } = detail
</script>

<template>
  <div class="flex flex-col gap-6">
    <nav aria-label="이동">
      <RouterLink
        class="inline-flex h-8 items-center pr-2 pl-1 text-body-sm font-semibold text-primary no-underline"
        :to="{ name: 'ExperienceList' }"
      >
        ‹ 경험 기록 목록
      </RouterLink>
    </nav>

    <div v-if="loading && !record" class="flex justify-center p-10"><BaseSpinner size="lg" /></div>

    <LoadError
      v-else-if="error"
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
        <div class="flex min-w-0 flex-1 flex-col gap-1.5">
          <p class="text-caption font-semibold text-primary">경험 기록 · 상세</p>
          <h1
            class="line-clamp-2 font-heading text-display font-bold text-ink"
            :title="record.task"
          >
            {{ record.task }}
          </h1>
        </div>
        <div class="flex gap-2">
          <BaseButton
            variant="secondary"
            @click="router.push({ name: 'ExperienceEdit', params: { id: record.id } })"
          >
            수정
          </BaseButton>
          <BaseButton variant="danger" @click="detail.askDelete">삭제</BaseButton>
        </div>
      </header>

      <div
        v-if="showUpdatedNotice"
        class="flex flex-wrap items-center gap-2.5 rounded-row border border-notice-line bg-notice-soft p-3.5 text-body-sm font-semibold text-notice-ink"
        role="status"
      >
        <BaseChip>안내</BaseChip>
        <span>기록이 바뀌어 분석이 오래됐어요.</span>
        <RouterLink
          class="ml-auto rounded-control border border-line-card bg-white px-3 py-2 text-label font-semibold text-primary no-underline"
          :to="{ name: 'Analysis' }"
        >
          직무 분석 보기
        </RouterLink>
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

    <CheckinModal
      v-if="record"
      v-model="checkins.modalOpen.value"
      :experience-id="record.id"
      :done-date="record.doneDate"
      :checkin="checkins.selected.value"
      @saved="checkins.onSaved"
    />
    <BaseConfirm
      v-model="checkins.deleteOpen.value"
      title="체크인을 삭제할까요?"
      message="관련 분석이 오래되거나 무효화될 수 있어요."
      confirm-label="삭제"
      danger
      :loading="checkins.deleting.value"
      :error="checkins.deleteError.value"
      @confirm="checkins.onDelete"
    />

    <BaseConfirm
      v-model="detail.confirmOpen.value"
      title="이 기록을 삭제할까요?"
      message="삭제하면 되돌릴 수 없어요.&#10;관련 AI 결과는 숨겨져요."
      confirm-label="삭제"
      danger
      :loading="detail.deleting.value"
      :error="detail.deleteError.value"
      @confirm="detail.onDelete"
    />
  </div>
</template>
