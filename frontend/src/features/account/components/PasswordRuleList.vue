<script setup lang="ts">
import { computed } from 'vue'
import BaseIcon from '@/components/common/BaseIcon.vue'
import { cn } from '@/utils/cn'
import { passwordChecks } from '../accountRules'

// 가입 비밀번호 규칙 체크리스트(4줄, 항목마다 한 줄). 칸을 채울 때마다 항목이 ○ 에서 ✓ 로 바뀐다. 낭독기는 항목마다 읽지 않고
// 충족한 수가 바뀔 때만 한 줄 요약("비밀번호 규칙 4개 중 1개 충족")을 정중하게(polite) 읽는다.
interface Props {
  password: string
}

const { password } = defineProps<Props>()
const checks = computed(() => passwordChecks(password))
const summary = computed(
  () =>
    `비밀번호 규칙 ${checks.value.length}개 중 ${checks.value.filter((c) => c.ok).length}개 충족`,
)
</script>

<template>
  <div>
    <ul class="flex flex-col gap-0.5" aria-label="비밀번호 규칙">
      <li
        v-for="check in checks"
        :key="check.key"
        :class="
          cn(
            'flex items-center gap-1.5 text-xs transition-colors duration-fast ease-out-soft',
            check.ok ? 'text-success-600' : 'text-text-muted',
          )
        "
      >
        <BaseIcon v-if="check.ok" name="check" class="size-3.5" />
        <span v-else class="inline-block size-3.5 text-center" aria-hidden="true">○</span>
        {{ check.label }}
        <span class="sr-only">{{ check.ok ? '충족' : '미충족' }}</span>
      </li>
    </ul>
    <p class="sr-only" aria-live="polite">{{ summary }}</p>
  </div>
</template>
