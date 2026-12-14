<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { authLocation, lockedPageInfo } from '@/utils/lockedPage'
import BaseButton from './BaseButton.vue'
import BaseIcon from './BaseIcon.vue'
import BaseSkeleton from './BaseSkeleton.vue'

// 비회원이 회원 전용 화면에 왔을 때 실제 화면 대신 보이는 잠금 화면(AppLayout 이 meta.auth + 비로그인일 때 끼운다).
// 실제 화면을 만들지 않으므로 보호된 API 가 호출되지 않는다(401 없음). 제목·안내는 utils/lockedPage.ts 의 표를 따른다.
// 뒤의 회색 덩어리는 장식이라 낭독기에서 숨기고(aria-hidden·inert), 카드가 화면 제목(h1, 새 화면 초점이 여기로 온다)과 로그인 버튼을 준다.
const route = useRoute()
const info = computed(() => lockedPageInfo(route.name))
const loginTo = computed(() => authLocation('login', route.fullPath))
const signupTo = computed(() => authLocation('signup', route.fullPath))
</script>

<template>
  <div class="relative min-h-[30rem]">
    <div class="flex flex-col gap-8" aria-hidden="true" inert>
      <p class="font-heading text-display text-ink">{{ info.title }}</p>
      <div v-if="info.placeholder === 'list'" class="flex flex-col gap-3.5 blur-[2px]">
        <BaseSkeleton v-for="n in 4" :key="n" shape="block" size-class="h-24" />
      </div>
      <div v-else-if="info.placeholder === 'detail'" class="flex flex-col gap-4 blur-[2px]">
        <BaseSkeleton shape="block" size-class="h-40" />
        <BaseSkeleton size-class="h-4 w-2/3" />
        <BaseSkeleton size-class="h-4 w-1/2" />
        <BaseSkeleton shape="block" size-class="h-32" />
      </div>
      <div v-else class="flex flex-col gap-4 blur-[2px]">
        <BaseSkeleton v-for="n in 3" :key="n" shape="block" size-class="h-14" />
        <BaseSkeleton shape="block" size-class="h-32" />
      </div>
    </div>
    <div class="absolute inset-0 flex items-start justify-center pt-16 max-md:pt-8">
      <section
        aria-labelledby="locked-title"
        class="flex w-full max-w-md flex-col items-center gap-4 rounded-modal border border-line bg-surface p-8 text-center shadow-md max-md:p-6"
      >
        <span
          class="flex size-14 items-center justify-center rounded-full bg-primary-50 text-primary-600"
        >
          <BaseIcon name="lock" />
        </span>
        <h1 id="locked-title" tabindex="-1" class="font-heading text-title-sm text-ink">
          <span class="sr-only">{{ info.title }}: </span>로그인하면 이용할 수 있어요
        </h1>
        <p class="text-label text-ink-soft">{{ info.description }}</p>
        <div class="flex w-full flex-col gap-2">
          <BaseButton :to="loginTo" size="lg" class="w-full">로그인하기</BaseButton>
          <BaseButton :to="signupTo" variant="secondary" size="lg" class="w-full">
            회원가입
          </BaseButton>
        </div>
      </section>
    </div>
  </div>
</template>
