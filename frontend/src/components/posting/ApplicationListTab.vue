<script setup>
import { onMounted, reactive, toRefs } from 'vue'
import { toApiError } from '@/api/http'
import {
  APPLICATION_NOTE,
  APPLICATION_PAGE_SIZE,
  APPLICATION_STATUS_FILTERS,
  applicationErrorMessage,
  applicationStatusLabel,
  emptyApplicationListState,
  goApplicationPage,
  listMyApplications,
  runLoadApplicationList,
  selectApplicationStatus,
  updatedAtText,
} from '@/api/applications'
import BaseButton from '@/components/base/BaseButton.vue'
import BaseCard from '@/components/base/BaseCard.vue'
import BaseEmpty from '@/components/base/BaseEmpty.vue'
import BaseSpinner from '@/components/base/BaseSpinner.vue'
import DeadlineBadge from '@/components/posting/DeadlineBadge.vue'

// S-21 "지원 현황" 탭 (JL19). 내가 공고마다 남긴 지원 상태를 상태별로 거르고(전체·지원 예정·지원 완료·면접·합격·불합격)
// 수정이 최근인 순서로 쪽을 넘기며 본다. 수정·삭제는 공고 상세(S-20)의 "내 공고 관리"에서 한다.
// 제목·회사·마감은 지금 공고 값이다(관심 공고처럼 저장 때의 복사본이 아니다). 점수·AI 에는 쓰지 않는다.
// 규칙은 applicationRules.js, 겹친 요청(탭을 빨리 바꿀 때)은 applicationFlows.js 에 있다.
const state = reactive(emptyApplicationListState())
const { loading, error, items, total, page, status } = toRefs(state)

function load() {
  return runLoadApplicationList(state, listMyApplications, toApiError)
}
onMounted(load)

function onSelect(value) {
  if (selectApplicationStatus(state, value)) load()
}

function onPage(next) {
  if (goApplicationPage(state, next)) load()
}

const lastPage = () => Math.max(0, Math.ceil(state.total / APPLICATION_PAGE_SIZE) - 1)
</script>

<template>
  <section class="apps" aria-label="지원 현황">
    <p class="apps__note">{{ APPLICATION_NOTE }}</p>

    <div class="apps__filters" role="group" aria-label="지원 상태로 거르기">
      <BaseButton
        v-for="f in APPLICATION_STATUS_FILTERS"
        :key="f.value"
        size="sm"
        :variant="status === f.value ? 'primary' : 'secondary'"
        :aria-pressed="status === f.value"
        @click="onSelect(f.value)"
      >
        {{ f.label }}
      </BaseButton>
    </div>

    <div v-if="loading && items.length === 0" class="apps__center"><BaseSpinner /></div>

    <p v-else-if="error" class="apps__error" role="alert">
      {{ applicationErrorMessage(error) }}
      <BaseButton variant="secondary" size="sm" @click="load">다시 시도</BaseButton>
    </p>

    <BaseEmpty
      v-else-if="items.length === 0"
      :message="
        status
          ? `'${applicationStatusLabel(status)}' 상태인 공고가 없어요.`
          : '아직 지원 상태를 남긴 공고가 없어요.'
      "
    >
      <RouterLink to="/postings">공고 검색하기</RouterLink>
    </BaseEmpty>

    <template v-else>
      <ul class="apps__list" :aria-busy="loading || undefined">
        <li v-for="item in items" :key="item.id">
          <BaseCard>
            <p class="apps__company">{{ item.company }}</p>
            <h2 class="apps__title">
              <RouterLink :to="`/postings/${item.postingId}`">{{ item.title }}</RouterLink>
            </h2>
            <p class="apps__meta">
              <span class="apps__status">{{ applicationStatusLabel(item.status) }}</span>
              <span v-if="item.appliedAt">지원일 {{ item.appliedAt }}</span>
              <DeadlineBadge :end-date="item.expiresAt" :expired="item.expired" />
              <span v-if="item.updatedAt">수정 {{ updatedAtText(item.updatedAt) }}</span>
            </p>
            <p v-if="item.memo" class="apps__memo">메모: {{ item.memo }}</p>
          </BaseCard>
        </li>
      </ul>

      <nav v-if="total > APPLICATION_PAGE_SIZE" class="apps__pager" aria-label="페이지 이동">
        <BaseButton variant="secondary" :disabled="loading || page === 0" @click="onPage(page - 1)">
          이전
        </BaseButton>
        <span>{{ page + 1 }} / {{ lastPage() + 1 }}</span>
        <BaseButton
          variant="secondary"
          :disabled="loading || page >= lastPage()"
          @click="onPage(page + 1)"
        >
          다음
        </BaseButton>
      </nav>
    </template>
  </section>
</template>

<style scoped>
.apps {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
}

.apps__note {
  margin: 0;
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
}

.apps__filters {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
}

.apps__center {
  display: flex;
  justify-content: center;
  padding: var(--space-6);
}

.apps__error {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-2) var(--space-3);
  margin: 0;
  padding: var(--space-3) var(--space-4);
  border-radius: var(--radius-md);
  background: var(--color-danger-50);
  color: var(--color-danger-700);
  font-size: var(--font-size-sm);
}

.apps__list {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  margin: 0;
  padding: 0;
  list-style: none;
}

.apps__company {
  margin: 0;
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
  overflow-wrap: anywhere;
}

.apps__title {
  margin: var(--space-1) 0 0;
  font-size: var(--font-size-lg);
  overflow-wrap: anywhere;
}

.apps__meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-1) var(--space-3);
  margin: var(--space-2) 0 0;
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
}

.apps__status {
  padding: 0 var(--space-2);
  border-radius: var(--radius-sm);
  background: var(--color-primary-50);
  color: var(--color-primary-700);
  font-weight: var(--font-weight-medium);
}

.apps__memo {
  margin: var(--space-2) 0 0;
  font-size: var(--font-size-sm);
  overflow-wrap: anywhere;
  white-space: pre-wrap;
}

.apps__pager {
  display: flex;
  align-items: center;
  gap: var(--space-2);
}
</style>
