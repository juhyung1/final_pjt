<script setup lang="ts">
import { nextTick, onMounted, watch } from 'vue'
import { useRoute } from 'vue-router'
import { teamErrorMessage } from '@/api/teams'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCollapse from '@/components/common/BaseCollapse.vue'
import BaseConfirm from '@/components/common/BaseConfirm.vue'
import BaseSkeletonList from '@/components/common/BaseSkeletonList.vue'
import CompetencyTagList from '@/components/record/CompetencyTagList.vue'
import ExperienceTypeBadge from '@/components/record/ExperienceTypeBadge.vue'
import LoadError from '@/components/record/LoadError.vue'
import { useSharedFeedback } from '@/features/team/composables/useSharedFeedback'
import type { TeamShare } from '@/types/team'
import SharedFeedbackList from './SharedFeedbackList.vue'
import SharedFeedbackWriter from './SharedFeedbackWriter.vue'

// S-30 공유된 작업 한 줄. 펼치면 피드백 목록과 "피드백 작성하기" 버튼이 보인다(펼치기는 버튼이라 Tab·Enter 로 연다).
// 옆의 "피드백 N"은 개수만 알리는 글자다. 버튼이 아니라 누르거나 Tab 으로 닿지 않는다(12/21 QA 2차 3번).
// 팀원에게는 한 일·날짜·종류·역량 태그만 보인다. 체크아웃·결과물 링크는 서버가 보내지 않는다.
// 내 작업에는 피드백을 쓸 수 없다(서버 403 OWN_EXPERIENCE). 대신 안내를 보이고 채택은 S-08 에서 한다.
// 상태와 요청은 useSharedFeedback 이 맡는다. 내 피드백 고치기(12/21 QA)는 SharedFeedbackList 가 맡는다.
interface Props {
  share: TeamShare
}

const props = defineProps<Props>()
const emit = defineEmits<{
  (e: 'count-changed', experienceId: number, count: number): void
}>()

const f = useSharedFeedback(
  () => props.share,
  (experienceId, count) => emit('count-changed', experienceId, count),
)
const { open, draft, removeOpen } = f

// 알림에서 `/team#shared-{경험 id}` 로 오면 그 줄을 펼쳐 피드백(채택됨 배지 포함)이 바로 보이게 하고 화면에 맞춘다.
// 이미 /team 에 있는 채로 알림을 열면 화면이 새로 만들어지지 않으므로 해시가 바뀔 때도 같은 일을 한다.
// 먼저 펼쳐 불러온 피드백은 채택 전 상태일 수 있어, 알림으로 들어올 때는 다시 받는다.
const route = useRoute()
const anchorId = `shared-${props.share.experienceId}`
async function revealIfTargeted() {
  if (route.hash !== `#${anchorId}`) return
  f.openAndRefresh()
  await nextTick()
  document.getElementById(anchorId)?.scrollIntoView({ block: 'start' })
}
onMounted(revealIfTargeted)
watch(() => route.hash, revealIfTargeted)
</script>

<template>
  <li
    :id="anchorId"
    class="flex scroll-mt-24 flex-col gap-2.5 py-5 first:pt-1 last:pb-1"
  >
    <div class="flex flex-col gap-2">
      <p class="flex flex-wrap items-center gap-2 text-label text-ink-muted">
        <span v-if="share.mine || share.owner.id === null" class="text-ink">{{
          share.mine ? '나' : share.owner.nickname
        }}</span>
        <RouterLink
          v-else
          class="text-ink no-underline hover:underline"
          :to="{ name: 'UserProfile', params: { id: String(share.owner.id) } }"
          >{{ share.owner.nickname }}</RouterLink
        >
        <time :datetime="share.doneDate">{{ share.doneDate }}</time>
        <ExperienceTypeBadge v-if="share.type" :type="share.type" />
      </p>
      <p class="text-body-md font-medium wrap-anywhere whitespace-pre-wrap text-ink">
        {{ share.task }}
      </p>
      <CompetencyTagList :tags="share.competencies" />
    </div>

    <div class="flex items-center gap-3 self-start text-label">
      <button
        type="button"
        class="min-h-8 cursor-pointer font-semibold text-primary-600"
        :aria-expanded="open"
        :aria-controls="f.panelId"
        @click="f.toggle"
      >
        {{ open ? '접기' : '펼치기' }}
      </button>
      <span class="text-ink-muted">피드백 {{ f.count.value }}</span>
    </div>

    <BaseCollapse :open="open" :id="f.panelId" class="-mt-3">
      <div class="mt-3 flex flex-col gap-3 rounded-lg bg-surface-soft p-4">
        <BaseSkeletonList
          v-if="f.loading.value && f.items.value === null"
          :count="2"
          item-class="h-12"
        />
        <LoadError
          v-else-if="f.loadError.value"
          :message="
            f.loadError.value.status === 404
              ? teamErrorMessage(f.loadError.value)
              : f.loadError.value.message
          "
          :request-id="f.loadError.value.requestId"
        >
          <BaseButton variant="secondary" size="sm" @click="f.load">다시 시도</BaseButton>
        </LoadError>
        <template v-else-if="f.items.value !== null">
          <p v-if="f.items.value.length === 0" class="text-sm text-ink-muted">
            아직 피드백이 없어요.
          </p>
          <SharedFeedbackList
            v-else
            :items="f.items.value"
            @delete="f.askRemove"
            @updated="f.replaceItem"
            @stale="f.load"
          />

          <SharedFeedbackWriter
            v-if="f.writable.value"
            v-model="draft"
            :is-open="f.composing.value"
            :error="f.draftError.value"
            :saving="f.saving.value"
            @open="f.openComposer"
            @cancel="f.closeComposer"
            @submit="f.onSubmit"
          />
          <p v-else class="text-sm text-ink-muted">
            내가 공유한 기록이에요. 팀원이 피드백을 남기면,
            <RouterLink
              class="text-primary-600"
              :to="{ name: 'ExperienceDetail', params: { id: share.experienceId } }"
              >내 경험 기록</RouterLink
            >에서 채택할 수 있어요.
          </p>
        </template>
      </div>
    </BaseCollapse>

    <BaseConfirm
      v-model="removeOpen"
      title="피드백을 지울까요?"
      message="지운 피드백은 되돌릴 수 없어요. 채택된 피드백이면 채택도 함께 사라져요."
      confirm-label="삭제"
      danger
      :loading="f.removing.value"
      loading-text="삭제 중…"
      :error="f.removeError.value"
      @confirm="f.onRemove"
    />
  </li>
</template>
