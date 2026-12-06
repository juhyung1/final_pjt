<script setup lang="ts">
import { REQUIREMENT_TYPES } from '@/api/postings'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseSelect from '@/components/common/BaseSelect.vue'
import SkillPicker from '@/components/posting/SkillPicker.vue'
import type { CompetencyOption } from '@/types/experience'
import type { ReviewEditForm } from '@/types/requirement'

// A-02 "수정해서 승인" 입력칸: 기술·역량·필수/우대. 기술을 고르면 역량은 그 기술의 역량을 따른다.
interface Props {
  competencies: CompetencyOption[]
  competencyError: string
  isBusy: boolean
  /** 다른 카드를 처리하는 중이면 승인 버튼을 잠근다. */
  isOtherBusy: boolean
}

defineProps<Props>()
const form = defineModel<ReviewEditForm>('form', { required: true })
defineEmits<{ (e: 'save'): void; (e: 'cancel'): void }>()
</script>

<template>
  <form class="grid gap-3 border-t border-line pt-3" @submit.prevent="$emit('save')">
    <SkillPicker
      :skill-name="form.skill?.name ?? ''"
      @select="(skill) => (form.skill = skill)"
      @clear="form.skill = null"
    />
    <BaseSelect
      v-model="form.competencyId"
      label="역량"
      :disabled="Boolean(form.skill)"
      :hint="form.skill ? '기술을 고르면 역량은 그 기술의 역량을 따라요.' : ''"
      :error="form.skill ? '' : competencyError"
    >
      <option value="">역량 고르기</option>
      <option v-for="c in competencies" :key="c.id" :value="c.id">{{ c.name }}</option>
    </BaseSelect>
    <BaseSelect v-model="form.requirementType" label="필수/우대">
      <option v-for="t in REQUIREMENT_TYPES" :key="t.value" :value="t.value">{{ t.label }}</option>
    </BaseSelect>
    <div class="flex flex-wrap gap-2">
      <BaseButton type="submit" size="sm" :loading="isBusy" :disabled="isOtherBusy">
        수정해서 승인
      </BaseButton>
      <BaseButton variant="ghost" size="sm" :disabled="isBusy" @click="$emit('cancel')"
        >취소</BaseButton
      >
    </div>
  </form>
</template>
