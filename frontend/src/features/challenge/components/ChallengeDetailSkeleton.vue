<script setup lang="ts">
import BaseCard from '@/components/common/BaseCard.vue'
import BaseSkeleton from '@/components/common/BaseSkeleton.vue'
import BaseSkeletonArea from '@/components/common/BaseSkeletonArea.vue'
import { useAuthStore } from '@/stores/auth'

// S-27 챌린지 상세를 불러오는 동안의 자리 표시: 이미지와 소개 · 인증하기/인증 내역 · 기록 현황.
// 카드 이름과 상자 틀은 그대로 보이고 챌린지 내용 자리에만 점 무늬를 둔다. 비회원은 참여할 수 없어 인증하기 안내만 있다.
const auth = useAuthStore()
</script>

<template>
  <BaseSkeletonArea>
    <div class="flex flex-col gap-6" inert>
      <div class="flex flex-col gap-6 md:flex-row">
        <BaseSkeleton size-class="h-50 rounded-lg md:w-90 md:flex-none" />
        <div class="flex min-w-0 flex-1 flex-col gap-2">
          <BaseSkeleton size-class="h-7 w-4/5" />
          <BaseSkeleton size-class="h-12 w-full" />
          <BaseSkeleton size-class="h-5 w-2/3" />
          <BaseSkeleton size-class="h-9 w-full" />
          <BaseSkeleton size-class="h-28.5 w-2/5 md:h-20 lg:h-12" />
        </div>
      </div>
      <div
        class="grid gap-5 lg:grid-cols-[minmax(0,1fr)_22.5rem] lg:grid-rows-[auto_1fr] lg:items-start"
      >
        <BaseCard title="인증하기" gap="md" :class="auth.isLoggedIn && 'h-85 min-[375px]:h-79.5'">
          <BaseSkeleton size-class="h-10 w-39" />
          <template v-if="auth.isLoggedIn">
            <BaseSkeleton v-for="n in 2" :key="n" size-class="h-11.5" />
          </template>
        </BaseCard>
        <template v-if="auth.isLoggedIn">
          <BaseCard title="기록 현황" class="h-139 md:h-124 lg:row-span-2 lg:h-139">
            <BaseSkeleton size-class="h-11 w-48" />
            <BaseSkeleton size-class="flex-1" />
          </BaseCard>
          <BaseCard title="인증 내역" gap="md" class="h-76.5">
            <BaseSkeleton v-for="n in 5" :key="n" size-class="h-5" />
          </BaseCard>
        </template>
      </div>
    </div>
  </BaseSkeletonArea>
</template>
