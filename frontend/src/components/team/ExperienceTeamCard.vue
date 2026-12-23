<script setup lang="ts">
import { nextTick, onMounted, watch } from 'vue'
import { useRoute } from 'vue-router'
import { LEFT_MEMBER_LABEL, teamErrorMessage, teamShareHint } from '@/api/teams'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import BaseSwitch from '@/components/common/BaseSwitch.vue'
import LoadError from '@/components/record/LoadError.vue'
import { FEEDBACK_HASH } from '@/features/notification/notificationView'
import { useExperienceTeam } from '@/features/team/composables/useExperienceTeam'
import PostAuthor from '@/components/community/PostAuthor.vue'
import FeedbackList from './FeedbackList.vue'

// S-08 경험 기록 상세의 "팀 공유·피드백" 카드 (JL11). 이 기록의 주인만 보는 화면이다.
// 피드백이 없으면 제목과 공유 스위치 한 줄만 보인다. 팀 공유 켜기·끄기, 받은 피드백(채택·채택 취소), "채택한 피드백"을 보인다. 상태와 요청은 useExperienceTeam 이 맡는다.
// 채택한 피드백은 이 화면에 표시만 된다. 분석 점수·근거·AI 브리핑에는 반영되지 않는다.
interface Props {
  experienceId: number | string
}

const props = defineProps<Props>()
const t = useExperienceTeam(() => props.experienceId)

// 알림에서 `/experiences/{id}#feedback` 로 오면 카드가 다 그려진 뒤(불러오기 끝) 이 카드를 화면에 맞춘다. 한 번만 한다.
const route = useRoute()
const ANCHOR_ID = FEEDBACK_HASH.slice(1)
let scrolled = false
function scrollToCard() {
  if (scrolled || route.hash !== FEEDBACK_HASH || t.loading.value) return
  scrolled = true
  nextTick(() => document.getElementById(ANCHOR_ID)?.scrollIntoView({ block: 'start' }))
}
watch(t.loading, scrollToCard)
onMounted(scrollToCard)
</script>

<template>
  <BaseCard :id="ANCHOR_ID" class="scroll-mt-24" padding="md">
    <template #header>
      <div class="flex min-h-8 items-center justify-between gap-3">
        <h2 id="team-share-title" class="font-heading text-title-sm text-ink">팀 공유</h2>
        <BaseSwitch
          v-if="t.team.value && !t.loadError.value"
          :checked="t.shared.value"
          :disabled="t.toggling.value"
          aria-labelledby="team-share-title"
          @toggle="t.onToggleShare"
        />
        <RouterLink
          v-else-if="!t.loading.value && !t.loadError.value"
          class="text-sm font-semibold text-primary-600"
          :to="{ name: 'Team' }"
          >팀에 합류하면 공유할 수 있어요 ›</RouterLink
        >
      </div>
    </template>

    <LoadError
      v-if="t.loadError.value"
      :message="teamErrorMessage(t.loadError.value)"
      :request-id="t.loadError.value.requestId"
    >
      <BaseButton variant="secondary" size="sm" @click="t.load">다시 시도</BaseButton>
    </LoadError>

    <template v-else>
      <!-- 팀원에게 무엇이 보이는지는 공유하는 동안 늘 알린다 -->
      <p v-if="t.team.value && t.shared.value" class="text-xs text-ink-muted">
        {{ teamShareHint(t.team.value.name, t.team.value.memberCount, true) }}
      </p>
      <p v-if="t.actionError.value" class="text-sm text-danger-ink" role="alert">
        {{ t.actionError.value }}
      </p>

      <section
        v-if="t.items.value.length"
        class="flex flex-col gap-2"
        aria-labelledby="received-title"
      >
        <h3 id="received-title" class="text-sm font-semibold text-ink">
          받은 피드백 {{ t.items.value.length }}건
        </h3>
        <FeedbackList
          :items="t.items.value"
          is-owner
          :busy-id="t.busyId.value"
          @adopt="t.onAdopt"
          @unadopt="t.onUnadopt"
          @delete="t.onDelete"
        />
      </section>

      <section
        v-if="t.adopted.value.length"
        class="flex flex-col gap-2"
        aria-labelledby="adopted-title"
      >
        <h3 id="adopted-title" class="text-sm font-semibold text-ink">
          채택한 피드백 {{ t.adopted.value.length }}건
        </h3>
        <ul class="flex flex-col gap-2">
          <li
            v-for="item in t.adopted.value"
            :key="item.id"
            class="rounded-row bg-primary-50 px-3 py-2 text-sm wrap-anywhere"
          >
            “{{ item.body }}”
            <span class="text-sm text-ink-muted">
              - <PostAuthor :author="item.author" />
              <template v-if="item.authorLeft">{{ LEFT_MEMBER_LABEL }}</template>
            </span>
          </li>
        </ul>
      </section>
    </template>
  </BaseCard>
</template>
