<script setup lang="ts">
import { REQUIREMENT_TYPES } from '@/api/postings'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseSelect from '@/components/common/BaseSelect.vue'
import SkillPicker from '@/components/posting/SkillPicker.vue'
import { pickSkill, removeSkill, skillChips } from '@/features/admin/requirementEditSkill'
import type { CompetencyOption } from '@/types/experience'
import type { ReviewEditForm } from '@/types/requirement'

// A-02 "수정해서 승인" 입력칸: 역량·기술·필수/우대 세 칸과 오른쪽 취소·수정해서 승인.
// 기술을 고르면 역량은 그 기술의 역량을 따른다.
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
  <form class="flex flex-col gap-3" @submit.prevent="$emit('save')">
    <!-- 기술 칩을 지워 칸이 줄어도 아래 "수정해서 승인" 버튼이 위로 올라오지 않도록 높이를 칩 한 줄이 있을 때로 고정한다 -->
    <div class="grid grid-cols-1 gap-3 md:min-h-28 md:grid-cols-3">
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
      <SkillPicker
        :skills="skillChips(form.skill)"
        @select="(skill) => (form.skill = pickSkill(skill))"
        @remove="(id) => (form.skill = removeSkill(form.skill, id))"
      />
      <BaseSelect v-model="form.requirementType" label="필수/우대">
        <option v-for="t in REQUIREMENT_TYPES" :key="t.value" :value="t.value">
          {{ t.label }}
        </option>
      </BaseSelect>
    </div>
    <div class="flex justify-end gap-2">
      <BaseButton variant="secondary" size="sm" :disabled="isBusy" @click="$emit('cancel')">
        취소
      </BaseButton>
      <BaseButton
        type="submit"
        size="sm"
        :loading="isBusy"
        loading-text="승인 중…"
        :disabled="isOtherBusy"
      >
        수정해서 승인
      </BaseButton>
    </div>
  </form>
</template>
