<script setup lang="ts">
import { computed } from 'vue'

// 내 계정 표시: 검정 원 안에 닉네임 첫 글자(목업 v2 .av, 12/23 사용자 결정). 전체 이름은 옆이나 메뉴 머리말에 글자로 둔다.
interface Props {
  name?: string
}

const { name = '' } = defineProps<Props>()

// 펼침(...)은 이모지처럼 두 칸을 쓰는 글자도 반으로 자르지 않는다.
const initial = computed(() => [...name.trim()][0]?.toUpperCase() ?? '')
</script>

<template>
  <span
    class="flex size-9 shrink-0 items-center justify-center rounded-full bg-ink font-component text-label font-bold text-white"
    aria-hidden="true"
    >{{ initial }}</span
  >
</template>
