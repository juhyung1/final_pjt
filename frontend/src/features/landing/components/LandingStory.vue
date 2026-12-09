<script setup lang="ts">
import { ref } from 'vue'
import { useRevealOnce } from '@/composables/useRevealOnce'
import { cn } from '@/utils/cn'
import BaseButton from '@/components/common/BaseButton.vue'
import { WIDE_MAP } from '../mapData'
import LandingMap from './LandingMap.vue'

// WF01 "기록에서 분석까지": 경험 기록 서식 예시와 직무 지도 설명 두 덩어리.

const root = ref<HTMLElement | null>(null)
const reveal = useRevealOnce(root)
</script>

<template>
  <section id="how" ref="root" :class="cn('mt-16 bg-surface-soft py-14', reveal)">
    <div class="container flex flex-col gap-14">
      <div class="grid items-start gap-12 lg:grid-cols-2">
        <div class="flex flex-col gap-8">
          <h2 class="font-heading text-landing-sm tracking-tighter text-ink">
            흩어진 경험에서<br />다음 단서를 찾으세요
          </h2>
          <p class="max-w-110 text-lg text-ink-soft">
            공고를 읽어도 실제로 맞는 일인지 알기 어렵습니다. 프로젝트에서 한 일을 하나씩 정리하면
            출발점이 생겨요.
          </p>
        </div>
        <article class="flex flex-col gap-5 rounded-lg border border-line-card bg-surface p-7">
          <p class="text-sm font-semibold text-primary-800">경험 제목</p>
          <h3 class="border-b border-line-soft pb-6 font-heading text-2xl text-ink">
            팀 프로젝트 로그인 API 구현
          </h3>
          <div class="flex flex-col gap-2 border-b border-line-soft pb-5">
            <h4 class="font-component text-md font-bold text-ink">내가 맡았던 일</h4>
            <p class="text-sm text-ink-soft">로그인 요청을 받고 성공과 실패의 응답을 나눴어요.</p>
          </div>
          <div class="flex flex-col gap-2">
            <h4 class="font-component text-md font-bold text-ink">다시 하고 싶은 작업</h4>
            <p class="text-sm text-ink-soft">오류의 원인을 좁혀가는 과정</p>
          </div>
        </article>
      </div>
      <div class="grid items-center gap-12 border-t border-primary-100 pt-14 lg:grid-cols-5">
        <div class="rounded-lg border border-line-card bg-surface p-1.5 lg:col-span-3">
          <LandingMap :layout="WIDE_MAP" />
        </div>
        <div class="flex flex-col items-start gap-5 lg:col-span-2">
          <p class="rounded-md bg-primary-50 px-2 py-1 text-xs font-semibold text-primary-800">
            경험으로 직무 좁히기
          </p>
          <h2 class="font-heading text-landing-sm tracking-tighter text-ink">
            어떤 일이 다시<br />해보고 싶은 일인가요?
          </h2>
          <p class="text-lg text-ink-soft">
            직무 지도에서 경험 근거와 해보고 싶은 일을 비교하세요. 가까운 후보를 고르면 연결된
            경험을 볼 수 있어요.
          </p>
          <BaseButton variant="secondary" :to="{ name: 'Signup' }">예시 지도로 이동</BaseButton>
        </div>
      </div>
    </div>
  </section>
</template>
