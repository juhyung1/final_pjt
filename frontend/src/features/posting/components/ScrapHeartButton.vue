<script setup lang="ts">
import { ref } from 'vue'
import BaseConfirm from '@/components/common/BaseConfirm.vue'
import BaseIcon from '@/components/common/BaseIcon.vue'
import { cn } from '@/utils/cn'
import { useScrapToggle } from '../composables/useScrapToggle'
import type { ScrapTarget } from '../types/view'

// 관심 공고 하트(12/22 QA): 빈 하트를 누르면 저장되고 빨간 하트가 된다. 다시 누르면 바로 취소된다.
// 카드 전체를 덮는 링크(after 가상 요소)보다 위에 있어, 하트를 누르면 상세로 가지 않는다.
interface Props {
  posting: ScrapTarget
  /**
   * 채용 목록에서 내려가 취소하면 다시 저장할 수 없는 공고(실시간 공고의 저장본). 하트를 다시 눌러 되돌릴 수 없으므로
   * 이때만 취소 전에 묻고, 취소한 뒤에는 하트를 감춘다.
   */
  lastCopy?: boolean
}

// 확인 창까지 뿌리가 둘이라, 부모가 준 class 는 버튼에 직접 붙인다.
defineOptions({ inheritAttrs: false })
const props = withDefaults(defineProps<Props>(), { lastCopy: false })
const { isSaved, toggle } = useScrapToggle(() => props.posting, {
  canUndo: () => !props.lastCopy,
})
const isAsking = ref(false)

function onClick() {
  if (props.lastCopy && isSaved.value) isAsking.value = true
  else void toggle()
}
function onConfirm() {
  isAsking.value = false
  void toggle()
}
</script>

<template>
  <button
    v-if="isSaved || !lastCopy"
    type="button"
    v-bind="$attrs"
    aria-label="관심 공고 저장"
    :aria-pressed="isSaved"
    :title="isSaved ? '관심 공고 취소' : '관심 공고 저장'"
    :class="
      cn(
        'relative z-1 inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full transition duration-fast ease-out-soft hover:bg-neutral-100 active:scale-90 focus-visible:outline-2 focus-visible:outline-primary-600',
        isSaved ? 'text-heart' : 'text-text-muted',
      )
    "
    @click="onClick"
  >
    <BaseIcon :name="isSaved ? 'heart-fill' : 'heart'" class="size-6" />
  </button>
  <BaseConfirm
    v-if="lastCopy"
    v-model="isAsking"
    title="관심 공고 취소"
    message="지금 채용 목록에 없는 공고라 취소하면 다시 볼 수 없어요."
    confirm-label="관심 공고 취소"
    cancel-label="닫기"
    danger
    @confirm="onConfirm"
  />
</template>
