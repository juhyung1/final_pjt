<script setup lang="ts">
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import BaseSkeleton from '@/components/common/BaseSkeleton.vue'
import BaseSkeletonArea from '@/components/common/BaseSkeletonArea.vue'

// S-35 자소서를 불러오는 동안의 자리 표시. 상자 틀·이름·버튼(잠김)은 그대로 보이고, 공고 이름·문항·글·경험 자리에만 점 무늬를 둔다.
// 배치는 CoverLetterView 의 쓰기 화면과 같다. 안쪽은 inert 라 눌리지 않고 낭독기에도 읽히지 않는다.
const TEXT_LINES = ['w-full', 'w-11/12', 'w-full', 'w-4/5', 'w-3/5']
const CHIP_WIDTHS = ['w-51', 'w-43', 'w-47', 'w-40', 'w-54']
</script>

<template>
  <BaseSkeletonArea>
    <div class="flex flex-col gap-6" inert>
      <div
        class="flex flex-wrap items-end justify-between gap-x-6 gap-y-3 border-b border-ink pb-3 max-md:flex-col max-md:items-start"
      >
        <BaseSkeleton size-class="h-11 w-72 max-w-full md:h-5" />
        <BaseSkeleton size-class="h-11 w-24 md:h-8" />
      </div>
      <!-- 저장 상태 줄 자리 -->
      <div class="-my-3 h-5"></div>
      <div
        class="grid gap-6 lg:grid-cols-[minmax(0,1fr)_21.25rem] lg:grid-rows-[auto_1fr] lg:items-start lg:gap-y-4"
      >
        <BaseCard gap="md" class="h-151 md:h-132">
          <div class="flex flex-col gap-2">
            <p class="text-sm font-semibold text-text">문항</p>
            <BaseSkeleton size-class="h-5 w-4/5" />
          </div>
          <div class="mt-9 flex flex-1 flex-col gap-4 border-t border-line-soft pt-4">
            <BaseSkeleton v-for="(line, i) in TEXT_LINES" :key="i" :size-class="`h-4 ${line}`" />
          </div>
          <div class="flex justify-end gap-2 border-t border-line-soft pt-4 pb-7">
            <BaseButton variant="ghost" size="sm" disabled>복사</BaseButton>
            <BaseButton size="sm" disabled>첨삭 받기</BaseButton>
          </div>
        </BaseCard>
        <BaseCard padding="md" class="h-37 lg:row-span-2">
          <BaseButton variant="secondary" block disabled>AI로 초안 만들기</BaseButton>
          <BaseSkeleton size-class="h-4 w-40" />
          <p class="text-xs text-ink-muted">직접 쓴 글도 첨삭받을 수 있어요.</p>
        </BaseCard>
        <BaseCard padding="md">
          <h2 class="text-title-sm font-semibold text-ink">사용할 경험</h2>
          <div class="flex flex-wrap gap-2">
            <BaseSkeleton
              v-for="width in CHIP_WIDTHS"
              :key="width"
              :size-class="`h-11 md:h-9.75 rounded-md ${width}`"
            />
          </div>
        </BaseCard>
      </div>
    </div>
  </BaseSkeletonArea>
</template>
