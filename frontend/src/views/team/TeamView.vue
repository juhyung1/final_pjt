<script setup>
import { computed, onMounted, ref } from 'vue'
import { toApiError } from '@/api/http'
import { getMyTeam, listShares, teamErrorMessage } from '@/api/teams'
import { SHARE_PAGE_SIZE, appendSharePage, emptySharePaging, hasMoreShares } from '@/api/teamRules'
import BaseButton from '@/components/base/BaseButton.vue'
import BaseEmpty from '@/components/base/BaseEmpty.vue'
import BaseSpinner from '@/components/base/BaseSpinner.vue'
import LoadError from '@/components/record/LoadError.vue'
import TeamInfoCard from '@/components/team/TeamInfoCard.vue'
import TeamSetup from '@/components/team/TeamSetup.vue'
import TeamSharedItem from '@/components/team/TeamSharedItem.vue'

// S-30 팀 (JL11, 회원). 팀이 없으면(GET /teams/me 404 NOT_IN_TEAM) 팀 만들기·합류를 보이고,
// 있으면 팀 정보와 팀에 공유된 작업(내 것 포함)·피드백을 보인다.

const loading = ref(true)
const loadError = ref(null)
const team = ref(null)

// 공유 목록: 받은 항목과 "다음에 요청할 쪽 번호"를 함께 들고 있다(teamRules.appendSharePage).
const paging = ref(emptySharePaging())
const shares = computed(() => paging.value.items)
const shareTotal = computed(() => paging.value.total)
const hasMore = computed(() => hasMoreShares(paging.value, SHARE_PAGE_SIZE))
const sharesLoading = ref(false)
const sharesError = ref(null)

let seq = 0
async function load() {
  const mySeq = ++seq
  loading.value = true
  loadError.value = null
  try {
    const mine = await getMyTeam()
    if (mySeq !== seq) return
    team.value = mine
    paging.value = emptySharePaging()
    if (mine) loadShares()
  } catch (e) {
    if (mySeq !== seq) return
    loadError.value = toApiError(e)
  } finally {
    if (mySeq === seq) loading.value = false
  }
}

// 다음 쪽 번호는 중복을 뺀 항목 수로 계산하지 않고 따로 들고 있다. 목록이 중간에 바뀌어 쪽이 겹쳐도
// (겹친 항목은 한 번만 남는다) 다음 "더 보기"는 항상 다음 쪽을 부른다. 실패하면 번호가 그대로라 같은 쪽을 다시 부른다.
async function loadShares() {
  const mySeq = seq
  sharesLoading.value = true
  sharesError.value = null
  try {
    const data = await listShares({ page: paging.value.nextPage, size: SHARE_PAGE_SIZE })
    if (mySeq !== seq) return
    paging.value = appendSharePage(paging.value, data, SHARE_PAGE_SIZE)
  } catch (e) {
    if (mySeq !== seq) return
    const err = toApiError(e)
    // 그 사이 팀을 나갔거나 팀이 없어졌다: 처음부터 다시 본다
    if (err.status === 404 && err.code === 'NOT_IN_TEAM') load()
    else sharesError.value = err
  } finally {
    if (mySeq === seq) sharesLoading.value = false
  }
}

// 만들기·합류 성공: 팀을 바로 보이고 공유 목록을 받는다. null 이면 팀 상태가 바뀌었으니 다시 불러온다.
function onJoined(joined) {
  if (!joined) {
    load()
    return
  }
  seq++
  team.value = joined
  paging.value = emptySharePaging()
  loadShares()
}

function onLeft() {
  seq++
  team.value = null
  paging.value = emptySharePaging()
}

function onCountChanged(experienceId, count) {
  const share = shares.value.find((s) => s.experienceId === experienceId)
  if (share) share.feedbackCount = count
}

onMounted(load)
</script>

<template>
  <div class="page">
    <header class="page__head">
      <h1>내 팀</h1>
      <p class="page__lead">초대 코드로 모인 팀원과 경험 기록을 나누고 피드백을 주고받아요.</p>
    </header>

    <div v-if="loading" class="page__center"><BaseSpinner size="lg" /></div>

    <LoadError v-else-if="loadError" :message="teamErrorMessage(loadError)" :request-id="loadError.requestId">
      <BaseButton variant="secondary" @click="load">다시 시도</BaseButton>
    </LoadError>

    <TeamSetup v-else-if="!team" @joined="onJoined" />

    <template v-else>
      <TeamInfoCard :team="team" @left="onLeft" />

      <section class="shared" aria-labelledby="shared-title">
        <h2 id="shared-title" class="shared__title">공유된 작업 {{ shareTotal }}</h2>
        <p class="shared__lead">팀원에게는 한 일·날짜·종류·역량 태그만 보여요. 체크인과 결과물 링크는 보이지 않아요.</p>

        <LoadError v-if="sharesError" :message="sharesError.message" :request-id="sharesError.requestId">
          <BaseButton variant="secondary" size="sm" @click="loadShares">다시 시도</BaseButton>
        </LoadError>

        <BaseEmpty
          v-else-if="!sharesLoading && shares.length === 0"
          message="아직 공유된 작업이 없어요. 내 경험 기록에서 팀에 공유해 보세요."
        >
          <RouterLink :to="{ name: 'ExperienceList' }">경험 기록으로 가기</RouterLink>
        </BaseEmpty>

        <ul v-if="shares.length" class="shared__list">
          <TeamSharedItem
            v-for="share in shares"
            :key="share.experienceId"
            :share="share"
            @count-changed="onCountChanged"
          />
        </ul>

        <div v-if="sharesLoading" class="page__center"><BaseSpinner /></div>
        <BaseButton v-else-if="hasMore && !sharesError" variant="secondary" size="sm" @click="loadShares">
          더 보기
        </BaseButton>
      </section>
    </template>
  </div>
</template>

<style scoped>
.page {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
  max-width: 720px;
  width: 100%;
  margin-inline: auto;
}

.page__lead,
.shared__lead {
  margin: var(--space-1) 0 0;
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
}

.page__center {
  display: flex;
  justify-content: center;
  padding: var(--space-10);
}

.shared {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
}

.shared__title {
  margin: 0;
  font-size: var(--font-size-lg);
}

.shared__list {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  margin: 0;
  padding: 0;
  list-style: none;
}
</style>
