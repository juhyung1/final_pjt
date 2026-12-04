<script setup>
import { computed, onMounted, ref } from 'vue'
import { toApiError } from '@/api/http'
import {
  adoptFeedback,
  adoptedFeedbacks,
  deleteFeedback,
  getMyTeam,
  listFeedbacks,
  shareExperience,
  teamErrorMessage,
  unadoptFeedback,
  unshareExperience,
} from '@/api/teams'
import BaseButton from '@/components/base/BaseButton.vue'
import BaseCard from '@/components/base/BaseCard.vue'
import BaseSpinner from '@/components/base/BaseSpinner.vue'
import LoadError from '@/components/record/LoadError.vue'
import FeedbackList from './FeedbackList.vue'

// S-08 경험 기록 상세의 "팀 공유·피드백" 카드 (JL11). 이 기록의 주인만 보는 화면이다.
// 팀 공유 켜기·끄기, 받은 피드백(채택·채택 취소), "채택한 피드백"을 보인다.
// 채택한 피드백은 이 화면에 표시만 된다. 분석 점수·근거·AI 브리핑에는 반영되지 않는다.
const props = defineProps({
  experienceId: { type: [Number, String], required: true },
})

const loading = ref(true)
const loadError = ref(null)
const team = ref(null) // null = 팀 없음
const shared = ref(false)
const items = ref([])

const adopted = computed(() => adoptedFeedbacks(items.value))

let seq = 0
async function load() {
  const mySeq = ++seq
  loading.value = true
  loadError.value = null
  try {
    const [mine, feedback] = await Promise.all([getMyTeam(), listFeedbacks(props.experienceId)])
    if (mySeq !== seq) return
    team.value = mine
    shared.value = feedback.shared
    items.value = feedback.items
  } catch (e) {
    if (mySeq !== seq) return
    loadError.value = toApiError(e)
  } finally {
    if (mySeq === seq) loading.value = false
  }
}
onMounted(load)

// --- 공유 켜기·끄기 ---
const toggling = ref(false)
const actionError = ref('')

async function onToggleShare() {
  if (toggling.value) return
  toggling.value = true
  actionError.value = ''
  try {
    if (shared.value) await unshareExperience(props.experienceId)
    else await shareExperience(props.experienceId)
    await load()
  } catch (e) {
    const err = toApiError(e)
    actionError.value = teamErrorMessage(err)
    // 이미 공유 중이거나 팀 상태가 바뀐 경우: 서버 기준으로 다시 보인다
    if (['ALREADY_SHARED', 'NOT_IN_TEAM'].includes(err.code)) await load()
  } finally {
    toggling.value = false
  }
}

// --- 채택·채택 취소 (기록 주인만) ---
const busyId = ref(null)

function replaceItem(updated) {
  items.value = items.value.map((item) => (item.id === updated.id ? updated : item))
}

async function onAdopt(item) {
  if (busyId.value != null) return
  busyId.value = item.id
  actionError.value = ''
  try {
    replaceItem(await adoptFeedback(item.id))
  } catch (e) {
    const err = toApiError(e)
    actionError.value = teamErrorMessage(err)
    if (err.status === 404) await load() // 작성자가 그 사이 지웠다
  } finally {
    busyId.value = null
  }
}

async function onUnadopt(item) {
  if (busyId.value != null) return
  busyId.value = item.id
  actionError.value = ''
  try {
    await unadoptFeedback(item.id)
    replaceItem({ ...item, adopted: false })
  } catch (e) {
    const err = toApiError(e)
    actionError.value = teamErrorMessage(err)
    if (err.status === 404) await load()
  } finally {
    busyId.value = null
  }
}

// 주인은 남의 피드백을 지울 수 없으므로 FeedbackList 의 삭제 버튼은 보이지 않는다(mine 일 때만). 아래는 만약을 위한 처리다.
async function onDelete(item) {
  busyId.value = item.id
  try {
    await deleteFeedback(item.id)
    items.value = items.value.filter((x) => x.id !== item.id)
  } catch (e) {
    actionError.value = teamErrorMessage(toApiError(e))
  } finally {
    busyId.value = null
  }
}
</script>

<template>
  <BaseCard title="팀 공유·피드백">
    <div v-if="loading && !loadError && items.length === 0 && team === null" class="team__center">
      <BaseSpinner />
    </div>

    <LoadError v-else-if="loadError" :message="teamErrorMessage(loadError)" :request-id="loadError.requestId">
      <BaseButton variant="secondary" size="sm" @click="load">다시 시도</BaseButton>
    </LoadError>

    <div v-else class="team">
      <!-- 1. 팀 공유 켜기·끄기 -->
      <div class="team__share">
        <template v-if="team">
          <p class="team__state">
            팀 공유
            <strong>{{ shared ? '공유 중' : '공유 안 함' }}</strong>
          </p>
          <BaseButton
            :variant="shared ? 'secondary' : 'primary'"
            size="sm"
            :loading="toggling"
            @click="onToggleShare"
          >
            {{ shared ? '공유 끄기' : '공유 켜기' }}
          </BaseButton>
          <p class="team__hint">
            {{
              shared
                ? `${team.name} 팀원이 이 기록의 한 일·날짜·종류·역량 태그를 보고 피드백을 남길 수 있어요. 체크인과 결과물 링크는 보이지 않아요.`
                : '공유를 켜면 팀원이 피드백을 남길 수 있어요.'
            }}
          </p>
        </template>
        <p v-else class="team__hint">
          팀에 합류하면 공유할 수 있어요.
          <RouterLink :to="{ name: 'Team' }">내 팀으로 가기</RouterLink>
        </p>
      </div>

      <p v-if="actionError" class="team__error" role="alert">{{ actionError }}</p>

      <!-- 2. 받은 피드백 -->
      <section class="team__section" aria-labelledby="received-title">
        <h3 id="received-title" class="team__title">받은 피드백 {{ items.length }}건</h3>
        <p v-if="items.length === 0" class="team__hint">
          {{ shared ? '아직 받은 피드백이 없어요.' : '공유하면 팀원의 피드백이 여기에 보여요.' }}
        </p>
        <FeedbackList
          v-else
          :items="items"
          is-owner
          :busy-id="busyId"
          @adopt="onAdopt"
          @unadopt="onUnadopt"
          @delete="onDelete"
        />
      </section>

      <!-- 3. 채택한 피드백 (표시만. 점수에는 반영되지 않는다) -->
      <section class="team__section" aria-labelledby="adopted-title">
        <h3 id="adopted-title" class="team__title">채택한 피드백 {{ adopted.length }}건</h3>
        <ul v-if="adopted.length" class="team__adopted">
          <li v-for="item in adopted" :key="item.id" class="team__adopted-item">
            “{{ item.body }}” <span class="team__adopted-by">- {{ item.author.nickname }}</span>
          </li>
        </ul>
        <p v-else class="team__hint">받은 피드백 중 내 기록의 근거로 남기고 싶은 것을 채택해 보세요.</p>
        <p class="team__note">점수에는 반영되지 않아요.</p>
      </section>
    </div>
  </BaseCard>
</template>

<style scoped>
.team {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
}

.team__center {
  display: flex;
  justify-content: center;
  padding: var(--space-4);
}

.team__share {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-3);
}

.team__state {
  margin: 0;
}

.team__hint {
  flex-basis: 100%;
  margin: 0;
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
}

.team__error {
  margin: 0;
  padding: var(--space-3) var(--space-4);
  border-radius: var(--radius-md);
  background: var(--color-danger-50);
  color: var(--color-danger-700);
  font-size: var(--font-size-sm);
}

.team__section {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
}

.team__title {
  margin: 0;
  font-size: var(--font-size-md);
}

.team__adopted {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  margin: 0;
  padding: 0;
  list-style: none;
}

.team__adopted-item {
  padding: var(--space-2) var(--space-3);
  border-radius: var(--radius-md);
  background: var(--color-primary-50);
  overflow-wrap: anywhere;
}

.team__adopted-by {
  color: var(--color-text-muted);
  font-size: var(--font-size-sm);
}

.team__note {
  margin: 0;
  font-size: var(--font-size-sm);
  font-weight: var(--font-weight-medium);
  color: var(--color-text-muted);
}
</style>
