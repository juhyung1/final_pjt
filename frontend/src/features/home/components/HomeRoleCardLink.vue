<script setup lang="ts">
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import HomeCardHeader from './HomeCardHeader.vue'

// 홈 "직무 희망 카드": PDF 는 홈에서 바로 받지 않고, 내용을 보고 고를 수 있는 직무 카드 화면으로 가서 받는다(12/22 사용자 결정).
</script>

<template>
  <BaseCard radius="lg" gap="md" class="min-w-0">
    <HomeCardHeader title="직무 희망 카드" />
    <p class="text-label text-ink-soft">
      분석 결과와 완료한 실험을 카드 한 장으로 보고 PDF로 받아요.
    </p>
    <div>
      <BaseButton variant="secondary" size="sm" :to="{ name: 'RoleCard' }"
        >PDF 받으러 가기</BaseButton
      >
    </div>
  </BaseCard>
</template>
