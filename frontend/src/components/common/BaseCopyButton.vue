<script setup lang="ts">
import { onBeforeUnmount, ref } from 'vue'
import { useToast } from '@/features/notification/composables/useToast'
import { copyText } from '@/utils/copyText'
import BaseButton from './BaseButton.vue'

// AI 결과 글을 복사하는 작은 버튼. 복사에 성공하면 BaseButton 의 success 표시("✓ 복사됨")가 잠깐 뜨고, 실패하면 토스트로 알린다.
interface Props {
  text: string
  label?: string
  /** 스크린리더용 이름. 같은 화면에 복사 버튼이 여러 개일 때 무엇을 복사하는지 알려 준다 */
  ariaLabel?: string
}

const { text, label = '복사', ariaLabel = undefined } = defineProps<Props>()

const SUCCESS_RESET_MS = 1500
const isCopied = ref(false)
let timer: ReturnType<typeof setTimeout> | undefined
const { showToast } = useToast()

async function copy() {
  const ok = await copyText(text)
  if (!ok) {
    showToast({
      title: '복사하지 못했어요',
      description: '글을 직접 선택해 복사해 주세요.',
      icon: 'ai-fail',
    })
    return
  }
  isCopied.value = true
  clearTimeout(timer)
  timer = setTimeout(() => (isCopied.value = false), SUCCESS_RESET_MS)
}
onBeforeUnmount(() => clearTimeout(timer))
</script>

<template>
  <BaseButton
    variant="secondary"
    size="sm"
    :success="isCopied"
    success-text="복사됨"
    :aria-label="ariaLabel"
    @click="copy"
  >
    {{ label }}
  </BaseButton>
</template>
