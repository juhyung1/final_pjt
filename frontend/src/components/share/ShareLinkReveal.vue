<script setup>
import { computed, onBeforeUnmount, ref } from 'vue'
import { dateTimeText } from '@/api/shareRules'
import BaseButton from '@/components/base/BaseButton.vue'

// 방금 만든 링크를 한 번 보여 주고 복사하게 한다(S-10 공유 모달, S-31 다시 만들기 뒤).
// 서버에는 토큰의 해시만 남아서 이 화면을 닫으면 같은 링크를 다시 볼 수 없다. 주소·저장소에는 넣지 않고 부모의 화면 상태에서만 들고 있는다.
const props = defineProps({
  url: { type: String, required: true },
  expiresAt: { type: String, default: null },
  title: { type: String, default: '링크를 만들었어요' },
})

const copyState = ref('') // '' | 'done' | 'failed'
let copyTimer = null
const inputRef = ref(null)

async function onCopy() {
  clearTimeout(copyTimer)
  try {
    await navigator.clipboard.writeText(props.url)
    copyState.value = 'done'
  } catch {
    // 클립보드를 못 쓰는 환경: 주소를 골라 두고 직접 복사하게 한다
    inputRef.value?.select()
    copyState.value = 'failed'
  }
  copyTimer = setTimeout(() => (copyState.value = ''), 4000)
}
onBeforeUnmount(() => clearTimeout(copyTimer))

const expiryText = computed(() => dateTimeText(props.expiresAt))
</script>

<template>
  <section class="reveal" aria-labelledby="reveal-title">
    <h3 id="reveal-title" class="reveal__title">{{ title }}</h3>
    <p class="reveal__warn">
      이 링크는 지금 한 번만 보여요. 복사해서 멘토에게 보내 주세요. 닫으면 다시 볼 수 없어요.
    </p>
    <div class="reveal__line">
      <input
        ref="inputRef"
        class="reveal__input"
        type="text"
        readonly
        :value="url"
        aria-label="공유 링크"
        @focus="$event.target.select()"
      />
      <BaseButton size="sm" @click="onCopy">복사</BaseButton>
    </div>
    <p class="reveal__status" role="status">
      <template v-if="copyState === 'done'">복사했어요</template>
      <template v-else-if="copyState === 'failed'"
        >복사하지 못했어요. 주소를 직접 선택해 복사해 주세요.</template
      >
    </p>
    <p v-if="expiryText" class="reveal__meta">
      {{ expiryText }}까지 볼 수 있어요. 언제든 회수할 수 있어요.
    </p>
  </section>
</template>

<style scoped>
.reveal {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  padding: var(--space-4);
  border: 1px solid var(--color-primary-100);
  border-radius: var(--radius-md);
  background: var(--color-primary-50);
}

.reveal__title {
  margin: 0;
  font-size: var(--font-size-md);
  color: var(--color-primary-700);
}

.reveal__warn,
.reveal__meta {
  margin: 0;
  font-size: var(--font-size-sm);
  color: var(--color-text);
}

.reveal__meta {
  color: var(--color-text-muted);
}

.reveal__line {
  display: flex;
  align-items: center;
  gap: var(--space-2);
}

.reveal__input {
  flex: 1;
  min-width: 0;
  min-height: var(--control-height);
  padding: 0 var(--space-3);
  border: 1px solid var(--color-border-strong);
  border-radius: var(--radius-md);
  background: var(--color-surface);
  font-size: var(--font-size-sm);
  color: var(--color-text);
}

.reveal__status {
  min-height: 1.4em;
  margin: 0;
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
}

/* 360px: 주소와 복사 버튼이 한 줄에 못 들어가면 버튼이 아래로 내려간다 */
@media (max-width: 480px) {
  .reveal__line {
    flex-wrap: wrap;
  }

  .reveal__input {
    flex-basis: 100%;
  }
}
</style>
