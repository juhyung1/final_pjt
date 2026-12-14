<script setup lang="ts">
import BasePageHeader from '@/components/common/BasePageHeader.vue'
import AdminTabs from '@/features/admin/components/AdminTabs.vue'
import AssistantSwitchCard from '@/features/admin/components/AssistantSwitchCard.vue'

// A-05 운영 설정. 지금은 AI 챗봇 스위치 카드 하나다. 조회·저장은 카드 안의 useAssistantSwitch 가 맡는다.
</script>

<template>
  <section class="flex flex-col gap-6">
    <BasePageHeader
      eyebrow="운영자"
      title="운영 설정"
      description="AI 챗봇을 회원에게 열거나 닫아요. 바꾸면 서버를 다시 켜지 않아도 바로 적용돼요."
    />

    <AdminTabs />

    <AssistantSwitchCard />
  </section>
</template>
