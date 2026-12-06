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
    'font-semibold',
    tone === 'danger' ? 'text-danger-ink' : 'text-primary-600',
    size === 'sm' ? 'text-xs' : 'text-label',
  ),
)
</script>

<template>
  <button :class="classes" :type="type"><slot /></button>
</template>
