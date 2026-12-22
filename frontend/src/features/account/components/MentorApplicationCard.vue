<script setup lang="ts">
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import BaseChip from '@/components/common/BaseChip.vue'
import BaseInput from '@/components/common/BaseInput.vue'
import BaseTextarea from '@/components/common/BaseTextarea.vue'
import { useMentorApplication } from '../composables/useMentorApplication'
import { CAREER_MAX, FIELD_MAX, INTRO_MAX } from '../mentorApplicationForm'

// 마이페이지 "멘토 신청"(WT-07). 일반 회원은 분야·경력 한 줄·소개를 적어 신청하고, 검토 중이면 낸 내용과 상태를 보며,
// 반려되면 사유를 보고 다시 신청할 수 있다. 멘토는 활동 중이라는 안내만, 운영자에게는 보이지 않는다.
const m = useMentorApplication()
const { form, errors, latest } = m
</script>

<template>
  <BaseCard
    v-if="m.mode.value !== 'hidden'"
    id="mentor-apply"
    radius="lg"
    gap="md"
    title="멘토 신청"
  >
    <p v-if="m.mode.value === 'mentor'" class="text-label text-ink-soft">
      멘토로 활동하고 있어요. 멘토 Q&A에 답하고 공유 링크로 기록을 볼 수 있어요.
    </p>

    <template v-else>
      <div v-if="m.mode.value === 'pending' && latest" class="flex flex-col gap-2" role="status">
        <div class="flex items-center gap-2">
          <BaseChip tone="notice" shape="pill">검토 중</BaseChip>
          <p class="text-label text-ink-soft">결과가 나오면 알림으로 알려 드려요.</p>
        </div>
        <dl class="flex flex-col gap-1 text-label text-ink">
          <div>
            <dt class="inline font-semibold">분야</dt>
            <dd class="inline">{{ latest.field }}</dd>
          </div>
          <div>
            <dt class="inline font-semibold">경력</dt>
            <dd class="inline">{{ latest.career }}</dd>
          </div>
          <div>
            <dt class="font-semibold">소개</dt>
            <dd class="whitespace-pre-line">{{ latest.intro }}</dd>
          </div>
        </dl>
      </div>

      <form v-else class="flex flex-col gap-3" novalidate @submit.prevent="m.submit">
        <div
          v-if="latest?.status === 'REJECTED'"
          class="rounded-lg bg-danger-50 px-3.5 py-3 text-label text-danger-ink"
          role="status"
        >
          지난 신청이 반려되었어요<template v-if="latest.rejectReason">
            · 사유: {{ latest.rejectReason }}</template
          >. 내용을 보완해 다시 신청할 수 있어요.
        </div>
        <p v-else class="text-label text-ink-soft">
          멘토가 되면 멘토 Q&A에 답하고 공유 링크로 회원의 기록을 볼 수 있어요. 운영자가 검토한 뒤
          알림으로 알려 드려요.
        </p>
        <BaseInput
          v-model="form.field"
          label="분야"
          required
          :maxlength="FIELD_MAX"
          placeholder="예: 백엔드"
          :error="errors.field"
        />
        <BaseInput
          v-model="form.career"
          label="경력 한 줄"
          required
          :maxlength="CAREER_MAX"
          placeholder="예: 스타트업 백엔드 3년"
          :error="errors.career"
        />
        <BaseTextarea
          v-model="form.intro"
          label="소개"
          required
          rows="4"
          :counter="INTRO_MAX"
          :maxlength="INTRO_MAX"
          :error="errors.intro"
        />
        <p v-if="m.message.value" class="text-label text-danger-ink" role="alert">
          {{ m.message.value }}
        </p>
        <div class="flex justify-end">
          <BaseButton type="submit" :loading="m.submitting.value" loading-text="신청 중…"
            >신청하기</BaseButton
          >
        </div>
      </form>
    </template>
    <p v-if="m.loadFailed.value" class="text-label text-danger-ink" role="alert">
      신청 내역을 불러오지 못했어요.
      <button type="button" class="font-bold underline" @click="m.load">다시 시도</button>
    </p>
  </BaseCard>
</template>
