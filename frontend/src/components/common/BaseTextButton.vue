<script setup lang="ts">
import { computed } from 'vue'
import { cn } from '@/utils/cn'

// 테두리 없는 글자 버튼(수정·삭제·"+ 추가" 같은 작은 동작). preflight 가 없어서 버튼의 기본 테두리·배경을 직접 지운다.
interface Props {
  tone?: 'primary' | 'danger'
  size?: 'sm' | 'md'
  type?: 'button' | 'submit'
}

const { tone = 'primary', size = 'md', type = 'button' } = defineProps<Props>()

const classes = computed(() =>
  cn(
    'cursor-pointer border-0 bg-transparent p-0 font-semibold',
    tone === 'danger' ? 'text-danger-ink' : 'text-primary',
    size === 'sm' ? 'text-caption' : 'text-label',
  ),
)
</script>

<template>
  <button :class="classes" :type="type"><slot /></button>
</template>
