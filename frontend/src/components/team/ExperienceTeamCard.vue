<script setup lang="ts">
import { nextTick, onMounted, watch } from 'vue'
import { useRoute } from 'vue-router'
import { LEFT_MEMBER_LABEL, teamErrorMessage, teamShareHint } from '@/api/teams'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import BaseSkeletonList from '@/components/common/BaseSkeletonList.vue'
import LoadError from '@/components/record/LoadError.vue'
import { FEEDBACK_HASH } from '@/features/notification/notificationView'
import { useExperienceTeam } from '@/features/team/composables/useExperienceTeam'
import PostAuthor from '@/components/community/PostAuthor.vue'
import FeedbackList from './FeedbackList.vue'

// S-08 경험 기록 상세의 "팀 공유·피드백" 카드 (JL11). 이 기록의 주인만 보는 화면이다.
// 팀 공유 켜기·끄기, 받은 피드백(채택·채택 취소), "채택한 피드백"을 보인다. 상태와 요청은 useExperienceTeam 이 맡는다.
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
const HINT = 'basis-full text-sm text-ink-muted'
</script>

<template>
  <BaseCard :id="ANCHOR_ID" class="scroll-mt-24" title="팀 공유·피드백">
    <BaseSkeletonList
      v-if="
        t.loading.value && !t.loadError.value && t.items.value.length === 0 && t.team.value === null
      "
      :count="1"
      item-class="h-53 md:h-48"
    />

    <LoadError
      v-else-if="t.loadError.value"
      :message="teamErrorMessage(t.loadError.value)"
      :request-id="t.loadError.value.requestId"
    >
      <BaseButton variant="secondary" size="sm" @click="t.load">다시 시도</BaseButton>
    </LoadError>

    <div v-else class="flex flex-col gap-4">
      <!-- 1. 팀 공유 켜기·끄기 -->
      <div class="flex flex-wrap items-center gap-3">
        <template v-if="t.team.value">
          <p>
            팀 공유
            <strong>{{ t.shared.value ? '공유 중' : '공유 안 함' }}</strong>
          </p>
          <BaseButton
            :variant="t.shared.value ? 'secondary' : 'primary'"
            size="sm"
            :loading="t.toggling.value"
            loading-text="처리 중…"
            @click="t.onToggleShare"
          >
            {{ t.shared.value ? '공유 끄기' : '공유 켜기' }}
          </BaseButton>
          <p :class="HINT">
            {{ teamShareHint(t.team.value.name, t.team.value.memberCount, t.shared.value) }}
          </p>
        </template>
        <p v-else :class="HINT">
          팀에 합류하면 공유할 수 있어요.
          <RouterLink class="text-primary-600" :to="{ name: 'Team' }">내 팀으로 가기</RouterLink>
        </p>
      </div>

      <p
        v-if="t.actionError.value"
        class="rounded-row border border-danger-line bg-white px-4 py-3 text-sm text-danger-ink"
        role="alert"
      >
        {{ t.actionError.value }}
      </p>

      <!-- 2. 받은 피드백 -->
      <section class="flex flex-col gap-2" aria-labelledby="received-title">
        <h3 id="received-title" class="font-heading text-md font-bold">
          받은 피드백 {{ t.items.value.length }}건
        </h3>
        <p v-if="t.items.value.length === 0" class="text-sm text-ink-muted">
          {{
            t.shared.value
              ? '아직 받은 피드백이 없어요.'
              : '공유하면 팀원의 피드백이 여기에 보여요.'
          }}
        </p>
        <FeedbackList
          v-else
          :items="t.items.value"
          is-owner
          :busy-id="t.busyId.value"
          @adopt="t.onAdopt"
          @unadopt="t.onUnadopt"
          @delete="t.onDelete"
        />
      </section>

      <!-- 3. 채택한 피드백 (표시만. 점수에는 반영되지 않는다) -->
      <section class="flex flex-col gap-2" aria-labelledby="adopted-title">
        <h3 id="adopted-title" class="font-heading text-md font-bold">
          채택한 피드백 {{ t.adopted.value.length }}건
        </h3>
        <ul v-if="t.adopted.value.length" class="flex flex-col gap-2">
          <li
            v-for="item in t.adopted.value"
            :key="item.id"
            class="rounded-row bg-primary-50 px-3 py-2 wrap-anywhere"
          >
            “{{ item.body }}”
            <span class="text-sm text-ink-muted">
              - <PostAuthor :author="item.author" />
              <template v-if="item.authorLeft">{{ LEFT_MEMBER_LABEL }}</template>
            </span>
          </li>
        </ul>
        <p v-else class="text-sm text-ink-muted">
          받은 피드백 중 내 기록의 근거로 남기고 싶은 것을 채택해 보세요.
        </p>
        <p class="text-sm font-medium text-ink-muted">점수에는 반영되지 않아요.</p>
      </section>
    </div>
  </BaseCard>
</template>
