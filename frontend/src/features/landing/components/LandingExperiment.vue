<script setup lang="ts">
import BaseButton from '@/components/common/BaseButton.vue'

// WF01 "실험 과정 예시": 어두운 면 위에 실험 3단계.
const STEPS = [
  { no: '01', title: '실패 조건 정하기', text: '어떤 입력을 실패로 볼지 정해요.' },
  { no: '02', title: '응답 실행하기', text: '정상·실패·경계 입력을 넣고 결과를 확인해요.' },
  { no: '03', title: '회고 남기기', text: '흥미로웠던 작업과 다시 해보고 싶은 정도를 기록해요.' },
]
</script>

<template>
  <section id="experiment" class="bg-ink py-18 text-white">
    <div class="mx-auto grid w-full max-w-308 gap-12 px-4 lg:grid-cols-2">
      <div class="flex flex-col items-start gap-6">
        <p class="text-sm text-primary-100">실험 예시 · 백엔드</p>
        <h2 class="font-heading text-landing-sm tracking-tighter">
          작게 해보면,<br />왜 맞는지 알 수 있어요.
        </h2>
        <p class="max-w-125 text-lg text-neutral-200">
          API 계약 구현 미션에서 실제 작업을 체험해 보세요. 실험에서 확인한 작업과 회고가 직무
          지도의 새 근거가 됩니다.
        </p>
        <BaseButton
          variant="secondary"
          size="frame"
          class="mt-6 text-blue-800"
          :to="{ name: 'Signup' }"
        >
          실험 리스트 보기
        </BaseButton>
      </div>
      <ol class="flex flex-col">
        <li
          v-for="step in STEPS"
          :key="step.no"
          class="flex gap-8 border-t border-white/20 py-4.5 first:mt-6"
        >
          <span class="w-10 shrink-0 font-heading text-xl text-primary-100">{{ step.no }}</span>
          <div class="flex flex-col gap-1.5">
            <h3 class="font-component text-lg font-bold">{{ step.title }}</h3>
            <p class="text-sm text-neutral-200">{{ step.text }}</p>
          </div>
        </li>
      </ol>
    </div>
  </section>
</template>
