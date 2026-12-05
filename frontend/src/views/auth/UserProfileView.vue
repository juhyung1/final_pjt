<script setup lang="ts">
import BaseCard from '@/components/common/BaseCard.vue'
import { usePublicProfile } from '@/features/account/composables/usePublicProfile'

// S-04 공개 프로필: 닉네임과 공개 활동(글) 목록. 불러오기는 usePublicProfile 이 맡는다.
const { profile, error } = usePublicProfile()
</script>

<template>
  <section class="flex max-w-180 flex-col gap-4">
    <p v-if="error" class="text-body-sm text-danger-ink" role="alert">{{ error }}</p>
    <template v-else-if="profile">
      <h1 class="font-heading text-display font-bold text-ink">
        {{ profile.nickname }}님의 프로필
      </h1>
      <BaseCard title="공개 활동">
        <p v-if="!profile.activities?.length" class="text-body-sm text-ink-muted">
          공개 활동이 없어요.
        </p>
        <ul v-else class="flex flex-col gap-2">
          <li v-for="post in profile.activities" :key="post.id">
            <RouterLink
              class="text-body-sm font-semibold text-primary"
              :to="`/community/${post.id}`"
            >
              {{ post.title }}
            </RouterLink>
          </li>
        </ul>
      </BaseCard>
    </template>
    <p v-else class="text-body-sm text-ink-muted">불러오는 중이에요.</p>
  </section>
</template>
