<script setup lang="ts">
import { computed } from 'vue'
import { cn } from '@/utils/cn'

// 테두리 없는 글자 버튼(수정·삭제·"+ 추가" 같은 작은 동작). 삭제(tone="danger")는 화면 값 danger-ink 를 쓴다.
interface Props {
  tone?: 'primary' | 'danger'
  size?: 'sm' | 'md'
  type?: 'button' | 'submit'
}

const { tone = 'primary', size = 'md', type = 'button' } = defineProps<Props>()

const classes = computed(() =>
  cn(
    // 모바일에서는 글자 둘레 ::before 로 누르는 영역만 넓힌다(세로 44 이상). 줄 간격·화면 모양은 그대로다.
    'relative font-semibold max-md:before:absolute max-md:before:-inset-x-2 max-md:before:-inset-y-3.5',
    tone === 'danger' ? 'text-danger-ink' : 'text-primary-600',
    size === 'sm' ? 'text-xs' : 'text-label',
  ),
)
</script>

<template>
  <button :class="classes" :type="type"><slot /></button>
</template>
