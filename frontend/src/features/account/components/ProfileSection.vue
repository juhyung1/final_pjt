<script setup lang="ts">
import BaseButton from '@/components/common/BaseButton.vue'
import type { ProfileForm } from '@/types/user'
import ProfileFields from './ProfileFields.vue'

// 마이페이지 "실험 제약"(Figma S-03): 2열 입력칸, 오른쪽 아래 저장. 불러오기 전이나 바뀐 것이 없으면 저장할 수 없다.
interface Props {
  loaded: boolean
  legacyGoal: string
  /** 마지막으로 불러오거나 저장한 값과 다른가. 다를 때만 저장할 수 있다 */
  dirty: boolean
  saving: boolean
}

defineProps<Props>()
const profile = defineModel<ProfileForm>({ required: true })
defineEmits<{ (e: 'save'): void }>()
</script>

<template>
  <form class="flex flex-col gap-4" aria-label="실험 제약" @submit.prevent="$emit('save')">
    <p class="text-label text-ink-soft">AI 실험 제안에 쓰여요.</p>
    <!-- 불러오기 전에 쓴 값은 늦게 온 응답이 덮어쓴다. 다 불러올 때까지 막는다. -->
    <fieldset :disabled="!loaded" class="m-0 grid min-w-0 gap-4 border-0 p-0 sm:grid-cols-2">
      <ProfileFields v-model="profile" :legacy-goal="legacyGoal" />
    </fieldset>
    <div class="flex justify-end">
      <BaseButton
        class="*:self-end"
        type="submit"
        :disabled="!loaded || !dirty"
        :disabled-reason="loaded && !dirty ? '바뀐 내용이 없어요' : ''"
        :loading="saving"
        loading-text="저장 중…"
      >
        저장
      </BaseButton>
    </div>
  </form>
</template>
