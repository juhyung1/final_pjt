<script setup lang="ts">
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import HomeCardHeader from './HomeCardHeader.vue'

// 홈 "직무 희망 카드": 관심 직무의 최근 점수를 미리 보여 준다(없으면 설명 한 줄).
// PDF 는 홈에서 바로 받지 않고, 내용을 보고 고를 수 있는 직무 카드 화면으로 가서 받는다(12/22 사용자 결정).
interface Props {
  roles: { id: number; name: string; score: number }[]
}

defineProps<Props>()
</script>

<template>
  <BaseCard radius="lg" gap="md" class="min-w-0">
    <HomeCardHeader title="직무 희망 카드" />
    <ul v-if="roles.length" class="flex flex-col gap-3" aria-label="내 관심 직무 점수">
      <li v-for="role in roles" :key="role.id" class="flex flex-col gap-1.5">
        <span class="flex items-baseline justify-between gap-3">
          <span class="min-w-0 truncate text-label text-ink">{{ role.name }}</span>
          <b class="shrink-0 font-component text-lg leading-tight text-ink tabular-nums">{{
            role.score
          }}</b>
        </span>
        <span class="h-1 w-full overflow-hidden bg-line-soft" aria-hidden="true">
          <span
            class="block h-full w-full origin-left bg-primary-600"
            :style="{ transform: `scaleX(${role.score / 100})` }"
          />
        </span>
      </li>
    </ul>
    <p v-else class="text-label text-ink-soft">
      분석 결과와 완료한 실험을 카드 한 장으로 보고 PDF로 받아요.
    </p>
    <div class="mt-auto">
      <BaseButton variant="secondary" size="sm" :to="{ name: 'RoleCard' }"
        >PDF 받으러 가기</BaseButton
      >
    </div>
  </BaseCard>
</template>
