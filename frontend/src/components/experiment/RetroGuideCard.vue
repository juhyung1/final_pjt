<script setup lang="ts">
import BaseCard from '@/components/common/BaseCard.vue'

// S-15 회고를 쓰는 동안 오른쪽에 두는 코칭 질문. 고정 문구이고 AI 를 쓰지 않는다. 저장하면 이 자리가 AI 회고 코칭으로 바뀐다.
const QUESTIONS = ['가장 막힌 순간은 언제였나요?', '다시 한다면 무엇을 바꾸겠어요?']
</script>

<template>
  <BaseCard title="코칭 질문" padding="md">
    <ul class="flex flex-col gap-3">
      <li
        v-for="question in QUESTIONS"
        :key="question"
        class="border-l-2 border-primary-600 pl-3 text-sm text-ink"
      >
        {{ question }}
      </li>
    </ul>
    <p class="text-xs text-ink-muted">저장하면 이 자리에서 AI 회고 코칭을 볼 수 있어요.</p>
  </BaseCard>
</template>
