<script setup>
/**
 * 공개 프로필 (/members/:id)
 * - 닉네임·팔로워/팔로잉 수·최근 글 5개 (알레르기·아이디·이름은 보이지 않음)
 * - 다른 회원이면 팔로우/언팔로우(비로그인은 로그인으로), 내 프로필이면 '내 정보' 링크
 * - 팔로워·팔로잉 목록은 ?list=followers|following 으로 펼침(더 보기)
 */
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { follow, getFollowList, getMemberProfile, unfollow } from '@/api/memberApi'
import { useAuthStore } from '@/stores/auth'
import { CATEGORY_LABEL, postTime } from '@/utils/community'
import LoadError from '@/components/common/LoadError.vue'

const LIST_SIZE = 20
const LIST_LABEL = { followers: '팔로워', following: '팔로잉' }

const route = useRoute()
const router = useRouter()
const auth = useAuthStore()

const profile = ref(null)
const loading = ref(false)
const errorMessage = ref('')
const notFound = ref(false)

const toggling = ref(false)
const actionError = ref('')

const listKind = computed(() => (route.query.list in LIST_LABEL ? route.query.list : null))
const people = ref([])
const peopleTotal = ref(0)
const peoplePage = ref(1)
const peopleLoading = ref(false)

const isMe = computed(() => profile.value && auth.user?.userId === profile.value.userId)

async function load(id) {
  loading.value = true
  errorMessage.value = ''
  notFound.value = false
  actionError.value = ''
  try {
    profile.value = await getMemberProfile(id)
  } catch (e) {
    profile.value = null
    notFound.value = e.apiError?.status === 404
    errorMessage.value = e.apiError?.message ?? '불러오지 못했습니다.'
  } finally {
    loading.value = false
  }
}

async function loadPeople(p) {
  if (!listKind.value || !profile.value) return
  peopleLoading.value = true
  try {
    const data = await getFollowList(profile.value.userId, listKind.value, { page: p, size: LIST_SIZE })
    people.value = p === 1 ? data.items : [...people.value, ...data.items]
    peopleTotal.value = data.totalCount
    peoplePage.value = p
  } catch (e) {
    actionError.value = e.apiError?.message ?? '목록을 불러오지 못했습니다.'
  } finally {
    peopleLoading.value = false
  }
}

function toggleList(kind) {
  router.replace({ query: { ...route.query, list: listKind.value === kind ? undefined : kind } })
}

async function toggleFollow() {
  if (!auth.isLoggedIn) {
    router.push({ name: 'login', query: { redirect: route.fullPath } })
    return
  }
  const p = profile.value
  toggling.value = true
  actionError.value = ''
  try {
    if (p.followedByMe) await unfollow(p.userId)
    else await follow(p.userId)
    const delta = p.followedByMe ? -1 : 1
    profile.value = { ...p, followedByMe: !p.followedByMe, followerCount: p.followerCount + delta }
    if (listKind.value === 'followers') loadPeople(1)
  } catch (e) {
    actionError.value = e.apiError?.message ?? '처리하지 못했습니다.'
  } finally {
    toggling.value = false
  }
}

watch(
  [() => route.params.id, () => auth.user?.userId],
  async ([id]) => {
    if (!id) return
    await load(id)
    people.value = []
    loadPeople(1)
  },
  { immediate: true },
)
watch(listKind, () => {
  people.value = []
  loadPeople(1)
})
</script>

<template>
  <section class="wrap">
    <p v-if="loading && !profile" class="muted">불러오는 중…</p>
    <LoadError
      v-else-if="errorMessage"
      :message="notFound ? '없는 회원입니다.' : errorMessage"
      :retry="!notFound"
      @retry="load(route.params.id)"
    >
      <RouterLink :to="{ name: 'board' }">커뮤니티로</RouterLink>
    </LoadError>

    <template v-else-if="profile">
      <header class="head">
        <div class="avatar" aria-hidden="true">{{ profile.withdrawn ? '?' : profile.nickname.slice(0, 1) }}</div>
        <div class="who">
          <h1 :class="{ gone: profile.withdrawn }">{{ profile.nickname }}</h1>
          <div v-if="!profile.withdrawn" class="counts">
            <button type="button" class="link-button" :aria-pressed="listKind === 'followers'" @click="toggleList('followers')">
              팔로워 <strong>{{ profile.followerCount }}</strong>
            </button>
            <button type="button" class="link-button" :aria-pressed="listKind === 'following'" @click="toggleList('following')">
              팔로잉 <strong>{{ profile.followingCount }}</strong>
            </button>
          </div>
          <p v-else class="muted small">탈퇴한 회원입니다. 남긴 글은 그대로 볼 수 있어요.</p>
        </div>
        <div class="act">
          <RouterLink v-if="isMe" :to="{ name: 'me' }" class="button">내 정보 관리</RouterLink>
          <button
            v-else-if="!profile.withdrawn"
            type="button"
            :class="profile.followedByMe ? 'following' : 'primary'"
            :disabled="toggling"
            @click="toggleFollow"
          >
            {{ profile.followedByMe ? '팔로잉' : '팔로우' }}
          </button>
        </div>
      </header>
      <p v-if="actionError" class="error small">{{ actionError }}</p>

      <div v-if="listKind" class="people">
        <h2>{{ LIST_LABEL[listKind] }} <span class="muted">{{ peopleTotal }}</span></h2>
        <p v-if="!peopleLoading && people.length === 0" class="muted">
          {{ listKind === 'followers' ? '아직 팔로워가 없어요.' : '아직 팔로우한 회원이 없어요.' }}
        </p>
        <ul v-else class="people-list">
          <li v-for="m in people" :key="m.userId">
            <RouterLink :to="{ name: 'member', params: { id: m.userId }, query: {} }">{{ m.nickname }}</RouterLink>
          </li>
        </ul>
        <button v-if="people.length < peopleTotal" type="button" :disabled="peopleLoading" @click="loadPeople(peoplePage + 1)">
          {{ peopleLoading ? '불러오는 중…' : '더 보기' }}
        </button>
      </div>

      <div class="block">
        <div class="block-head">
          <h2>최근 글</h2>
          <RouterLink
            v-if="profile.recentPosts.length"
            :to="{ name: 'board', query: { authorId: profile.userId } }"
            class="small"
          >
            글 모두 보기 →
          </RouterLink>
        </div>
        <p v-if="profile.recentPosts.length === 0" class="muted">아직 쓴 글이 없어요.</p>
        <ul v-else class="posts">
          <li v-for="p in profile.recentPosts" :key="p.postId">
            <span class="cat">{{ CATEGORY_LABEL[p.category] }}</span>
            <RouterLink :to="{ name: 'post', params: { id: p.postId } }" class="title">
              {{ p.title }}<span v-if="p.commentCount" class="count"> [{{ p.commentCount }}]</span>
            </RouterLink>
            <span class="muted small">{{ postTime(p.createdAt) }}</span>
          </li>
        </ul>
      </div>
    </template>
  </section>
</template>

<style scoped>
.wrap {
  max-width: 720px;
  margin-inline: auto; /* 넓은 화면에서 왼쪽에 붙지 않게 가운데로 */
}
.head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 1rem;
  padding-bottom: 1rem;
  border-bottom: 1px solid var(--line);
}
.avatar {
  display: grid;
  place-items: center;
  width: 64px;
  height: 64px;
  border-radius: 50%;
  background: var(--accent);
  color: #fff;
  font-size: 1.6rem;
  font-weight: 700;
}
.who {
  flex: 1;
  min-width: 160px;
}
.who h1 {
  margin: 0 0 0.25rem;
}
.gone {
  color: var(--muted);
  font-style: italic;
}
.counts {
  display: flex;
  gap: 1rem;
}
.counts button[aria-pressed='true'] {
  text-decoration: underline;
}
.button {
  display: inline-block;
  padding: 0.45rem 0.9rem;
  border: 1px solid var(--line);
  border-radius: 8px;
  text-decoration: none;
}
.primary {
  min-width: 96px;
  border-color: var(--accent);
  background: var(--accent);
  color: #fff;
}
.following {
  min-width: 96px;
  border-color: var(--accent);
  color: var(--accent);
}
.people {
  margin-top: 1rem;
  padding: 0.75rem 1rem;
  border: 1px solid var(--line);
  border-radius: 12px;
  background: var(--surface);
}
.people h2,
.block h2 {
  margin: 0 0 0.5rem;
  font-size: 1.05rem;
}
.people-list {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
  margin: 0 0 0.5rem;
  padding: 0;
  list-style: none;
}
.people-list a {
  display: inline-block;
  padding: 0.2rem 0.7rem;
  border: 1px solid var(--line);
  border-radius: 999px;
  text-decoration: none;
}
.block {
  margin-top: 1.5rem;
}
.block-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
}
.posts {
  margin: 0;
  padding: 0;
  list-style: none;
}
.posts li {
  display: flex;
  align-items: baseline;
  gap: 0.5rem;
  padding: 0.55rem 0;
  border-bottom: 1px dashed var(--line);
}
.cat {
  flex: none;
  font-size: 0.75rem;
  color: var(--muted);
}
.title {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.count {
  color: var(--accent);
  font-size: 0.85rem;
}
.small {
  font-size: 0.82rem;
}
</style>
