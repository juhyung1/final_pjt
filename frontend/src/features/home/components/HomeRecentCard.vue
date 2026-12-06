<script setup lang="ts">
import { useRouter } from 'vue-router'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import BaseEmpty from '@/components/common/BaseEmpty.vue'
import ExperienceTypeBadge from '@/components/record/ExperienceTypeBadge.vue'
import type { HomeExperience } from '@/types/home'
import HomeRow from './HomeRow.vue'

// 홈 "최근 기록": 최근 경험 기록 3건과 "더 보기"(내 기록 목록).
interface Props {
  items: HomeExperience[]
}

defineProps<Props>()
const router = useRouter()
</script>

<template>
  <BaseCard radius="lg" title="최근 기록">
    <ul v-if="items.length" class="flex flex-col gap-3">
      <HomeRow
        v-for="item in items"
        :key="item.id"
        :to="{ name: 'ExperienceDetail', params: { id: String(item.id) } }"
      >
        <template #meta>
          <time :datetime="item.doneDate">{{ item.doneDate }}</time>
          <ExperienceTypeBadge v-if="item.type" :type="item.type" />
        </template>
        {{ item.task }}
      </HomeRow>
    </ul>
    <BaseEmpty v-else message="아직 기록이 없어요.">
      <BaseButton @click="router.push({ name: 'ExperienceNew' })">첫 경험 기록하기</BaseButton>
    </BaseEmpty>
    <RouterLink
      v-if="items.length"
      class="text-sm font-semibold text-primary-600"
      :to="{ name: 'ExperienceList' }"
    >
      더 보기
    </RouterLink>
  </BaseCard>
</template>
