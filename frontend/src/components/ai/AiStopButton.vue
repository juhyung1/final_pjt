<script setup lang="ts">
import BaseIcon from '@/components/common/BaseIcon.vue'

// AI 요청을 멈추는 네모(■) 버튼. 모든 AI 화면과 AI 도우미 입력줄이 같이 쓴다. 이름은 화면 글 대신 aria-label 로 읽는다.
</script>

<template>
  <button
    type="button"
    aria-label="중단"
    title="중단"
    class="grid size-10 shrink-0 cursor-pointer place-items-center rounded-full bg-primary-600 text-text-inverse transition duration-fast ease-out-soft hover:bg-primary-700 active:scale-98"
  >
    <BaseIcon name="stop" class="size-5" />
  </button>
</template>
