<script setup lang="ts">
// 로그인·가입 상자 맨 위: 작은 영어 글자와 제목(12/23). 상자 밖에 큰 제목을 두지 않는다.
interface Props {
  eyebrow: string
  title: string
  description?: string
}

const { description = '' } = defineProps<Props>()
</script>

<template>
  <div class="flex flex-col gap-3">
    <p class="text-xs font-bold tracking-widest text-ink-soft uppercase" lang="en">{{ eyebrow }}</p>
    <h1 class="font-heading text-title-lg text-ink">{{ title }}</h1>
    <p v-if="description" class="text-sm text-ink-soft">{{ description }}</p>
  </div>
</template>
