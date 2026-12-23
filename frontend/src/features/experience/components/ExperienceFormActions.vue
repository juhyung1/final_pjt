<script setup lang="ts">
import BaseButton from '@/components/common/BaseButton.vue'
import BaseStickyActions from '@/components/common/BaseStickyActions.vue'

// 작성 단계의 버튼 줄: 취소 · 이전 · 다음(마지막 단계는 저장하기). 다음과 저장은 모두 폼 제출이라 Enter 로도 된다.
interface Props {
  isFirst: boolean
  isLast: boolean
  submitting: boolean
  saved?: boolean // 저장이 끝나 팝업이 떠 있다. 버튼을 잠그되 "저장 중…"은 보이지 않는다
}

defineProps<Props>()
defineEmits<{ (e: 'cancel'): void; (e: 'prev'): void }>()

// "다음"과 "저장하기"가 같은 자리라, 두 번 빠르게 눌러 다음 단계까지 제출하지 않게 한다
function ignoreDoubleClick(event: MouseEvent) {
  if (event.detail > 1) event.preventDefault()
}
</script>

<template>
  <!-- mousedown.prevent: 누르는 순간 입력칸을 벗어나면 오류 글이 끼어들어 버튼이 밀리고 클릭이 사라진다 -->
  <BaseStickyActions @mousedown.prevent>
    <BaseButton
      class="mr-auto"
      variant="plain"
      :disabled="submitting || saved"
      @click="$emit('cancel')"
    >
      취소
    </BaseButton>
    <BaseButton
      v-if="!isFirst"
      variant="secondary"
      :disabled="submitting || saved"
      @click="$emit('prev')"
    >
      이전
    </BaseButton>
    <BaseButton
      type="submit"
      :disabled="saved"
      :loading="submitting"
      loading-text="저장 중…"
      @click="ignoreDoubleClick"
    >
      {{ isLast ? '저장하기' : '다음' }}
    </BaseButton>
  </BaseStickyActions>
</template>
