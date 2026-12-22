<script setup lang="ts">
import { nextTick, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { assistantJobId, withoutAssistantJobId } from '../assistantResponse'
import BaseIcon from '@/components/common/BaseIcon.vue'
import BaseTooltip from '@/components/common/BaseTooltip.vue'
import { useScrollHide } from '@/composables/useScrollHide'
import { cn } from '@/utils/cn'
import { useAssistant } from '../composables/useAssistant'
import AssistantPanel from './AssistantPanel.vue'

// 화면 오른쪽 아래의 "AI 도우미 / 열기 버튼"(Figma 24×56 파랑 알약, 모서리 28, shadow-fab)과 챗봇 패널(처음 크기 380×560, 끌어서 조절).
// 패널이 열리면 열기 버튼은 숨고, 닫히면 포커스가 열기 버튼으로 돌아온다. 모바일은 하단 탭바(64) 위에 뜬다.
const { isOpen, open, openJob } = useAssistant()
// 모바일에서는 내려 읽는 동안 버튼을 숨긴다(카드의 버튼·글을 가리지 않게).
const isScrollHidden = useScrollHide()
const route = useRoute()
const router = useRouter()
const auth = useAuthStore()
watch(
  [() => route.query.assistantJobId, () => auth.user?.id],
  ([value]) => {
    const id = assistantJobId(value)
    if (id === null || !auth.isLoggedIn) return
    void openJob(id)
    // 처리한 알림 쿼리는 지운다. 남겨 두면 패널을 닫은 뒤 같은 알림을 다시 눌러도 주소가 같아 열리지 않는다.
    void router.replace({ query: withoutAssistantJobId(route.query), hash: route.hash })
  },
  { immediate: true },
)
const launcher = ref<HTMLButtonElement | null>(null)

watch(isOpen, async (value, previous) => {
  if (value || !previous) return
  isScrollHidden.value = false
  await nextTick()
  launcher.value?.focus()
})
</script>

<template>
  <div
    class="pointer-events-none fixed right-4 bottom-20 left-4 z-header flex justify-end md:right-8 md:bottom-8 md:left-auto print:hidden"
  >
    <!-- 열릴 때만 아래 8px 에서 올라온다(닫을 때는 바로 사라지고 포커스가 열기 버튼으로 돌아간다) -->
    <Transition enter-active-class="animate-sheet-up">
      <AssistantPanel v-if="isOpen" class="pointer-events-auto w-full" />
    </Transition>
    <BaseTooltip v-if="!isOpen" v-slot="{ describedby }" text="AI 도우미 열기">
      <button
        ref="launcher"
        type="button"
        :class="
          cn(
            'pointer-events-auto flex h-14 w-6 items-center justify-center rounded-fab bg-primary-600 text-white shadow-fab transition duration-fast ease-out-soft hover:bg-primary-700',
            isScrollHidden && 'max-md:invisible max-md:opacity-0',
          )
        "
        aria-label="AI 도우미 열기"
        :aria-describedby="describedby"
        @click="open"
      >
        <BaseIcon name="sparkle" />
      </button>
    </BaseTooltip>
  </div>
</template>
