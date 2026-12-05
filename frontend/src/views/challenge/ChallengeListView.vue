<script setup lang="ts">
import BaseButton from '@/components/common/BaseButton.vue'
import BaseEmpty from '@/components/common/BaseEmpty.vue'
import BasePageHeader from '@/components/common/BasePageHeader.vue'
import BaseSpinner from '@/components/common/BaseSpinner.vue'
import LoadError from '@/components/record/LoadError.vue'
import ChallengeCard from '@/features/challenge/components/ChallengeCard.vue'
import { useChallengeList } from '@/features/challenge/composables/useChallengeList'
import { cn } from '@/utils/cn'

// S-26 챌린지 목록. 불러오기는 useChallengeList 가 맡고 이 파일은 화면을 조립한다.
const { items, loading, loaded, error, load } = useChallengeList()
</script>

<template>
  <div class="flex flex-col gap-4">
    <BasePageHeader
      title="챌린지"
      description="참여하고, 체크인과 실험으로 인증해서 목표 횟수를 채워 보세요."
    />

    <div v-if="loading && !loaded" class="flex justify-center p-6"><BaseSpinner size="lg" /></div>

    <LoadError v-else-if="error && !loaded" :message="error.message" :request-id="error.requestId">
      <BaseButton variant="secondary" @click="load">다시 시도</BaseButton>
    </LoadError>

    <template v-else>
      <LoadError v-if="error" :message="error.message" :request-id="error.requestId">
        <BaseButton variant="secondary" @click="load">다시 시도</BaseButton>
      </LoadError>

      <BaseEmpty v-else-if="items.length === 0" message="진행 중인 챌린지가 없어요" />

      <ul
        v-if="items.length"
        :class="
          cn(
            'grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4',
            loading && 'opacity-60',
          )
        "
        :aria-busy="loading"
      >
        <li v-for="item in items" :key="item.id" class="min-w-0">
          <ChallengeCard :item="item" />
        </li>
      </ul>
    </template>
  </div>
</template>
