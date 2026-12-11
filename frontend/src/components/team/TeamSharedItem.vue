<script setup lang="ts">
import { nextTick, onMounted, watch } from 'vue'
import { useRoute } from 'vue-router'
import { teamErrorMessage } from '@/api/teams'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCollapse from '@/components/common/BaseCollapse.vue'
import BaseConfirm from '@/components/common/BaseConfirm.vue'
import BaseSpinner from '@/components/common/BaseSpinner.vue'
import BaseTextarea from '@/components/common/BaseTextarea.vue'
import CompetencyTagList from '@/components/record/CompetencyTagList.vue'
import ExperienceTypeBadge from '@/components/record/ExperienceTypeBadge.vue'
import LoadError from '@/components/record/LoadError.vue'
import { useSharedFeedback } from '@/features/team/composables/useSharedFeedback'
import type { TeamShare } from '@/types/team'
import FeedbackList from './FeedbackList.vue'

// S-30 공유된 작업 한 줄. 펼치면 피드백 목록과 입력이 보인다(펼치기는 버튼이라 Tab·Enter 로 연다).
// 팀원에게는 한 일·날짜·종류·역량 태그만 보인다. 체크인·결과물 링크는 서버가 보내지 않는다.
// 내 작업에는 피드백을 쓸 수 없다(서버 403 OWN_EXPERIENCE). 대신 안내를 보이고 채택은 S-08 에서 한다.
// 상태와 요청은 useSharedFeedback 이 맡는다.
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
    class="flex scroll-mt-24 flex-col gap-3 rounded-modal border border-line bg-surface p-5"
  >
    <div class="flex flex-col gap-2">
      <p class="flex flex-wrap items-center gap-2 text-label text-ink-muted">
        <span class="font-bold text-ink">{{ share.mine ? '나' : share.owner.nickname }}</span>
        <time :datetime="share.doneDate">{{ share.doneDate }}</time>
        <ExperienceTypeBadge v-if="share.type" :type="share.type" />
      </p>
      <p class="text-title-sm font-bold wrap-anywhere whitespace-pre-wrap text-ink">
        {{ share.task }}
      </p>
      <CompetencyTagList :tags="share.competencies" />
    </div>

    <button
      type="button"
      class="flex min-h-8 cursor-pointer items-center gap-3 self-start text-label"
      :aria-expanded="open"
      :aria-controls="f.panelId"
      @click="f.toggle"
    >
      <span class="font-bold text-primary-600">{{ open ? '접기' : '펼치기' }}</span>
      <span class="text-ink-muted">피드백 {{ f.count.value }}</span>
    </button>

    <BaseCollapse :open="open" :id="f.panelId" class="-mt-3">
      <div class="mt-3 flex flex-col gap-3 rounded-lg bg-surface-soft p-4">
        <div v-if="f.loading.value && f.items.value === null" class="flex justify-center p-4">
          <BaseSpinner />
        </div>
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
          <FeedbackList v-else :items="f.items.value" @delete="f.askRemove" />

          <form
            v-if="f.writable.value"
            class="flex flex-col items-start gap-2 *:first:self-stretch"
            novalidate
            @submit.prevent="f.onSubmit"
          >
            <BaseTextarea
              v-model="draft"
              label="피드백 남기기"
              rows="3"
              :maxlength="f.FEEDBACK_MAX"
              :hint="`${draft.length} / ${f.FEEDBACK_MAX}`"
              :error="f.draftError.value"
            />
            <BaseButton type="submit" size="sm" :loading="f.saving.value" loading-text="등록 중…"
              >등록</BaseButton
            >
          </form>
          <p v-else class="text-sm text-ink-muted">
            내 작업이에요. 피드백은 팀원이 남기고, 채택은
            <RouterLink
              class="text-primary-600"
              :to="{ name: 'ExperienceDetail', params: { id: share.experienceId } }"
            >
              내 경험 기록
            </RouterLink>
            에서 해요.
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
