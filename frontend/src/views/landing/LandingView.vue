<script setup lang="ts">
import LandingCta from '@/features/landing/components/LandingCta.vue'
import LandingExample from '@/features/landing/components/LandingExample.vue'
import LandingExperiment from '@/features/landing/components/LandingExperiment.vue'
import LandingHeader from '@/features/landing/components/LandingHeader.vue'
import LandingHero from '@/features/landing/components/LandingHero.vue'
import LandingStory from '@/features/landing/components/LandingStory.vue'

// WF01 랜딩(비회원 첫 화면). 정적 소개 페이지다. 공통 상단바·하단 대신 자기 헤더와 푸터를 쓴다(meta.layout = 'landing').
</script>

<template>
  <div class="bg-surface">
    <LandingHeader />
    <main id="main">
      <LandingHero />
      <LandingStory />
      <LandingExperiment />
      <LandingExample />
      <LandingCta />
    </main>
  </div>
</template>
