#!/usr/bin/env node
/**
 * 핵심 흐름 통합 점검 (배포 직후·DB를 새로 만든 뒤 몇 분 안에 확인용).
 *
 *   node scripts/smoke-test.mjs [서버주소] [--challenge]
 *   예) node scripts/smoke-test.mjs http://localhost:8080
 *       node scripts/smoke-test.mjs https://배포주소 --challenge
 *
 * - 서버주소는 /api 앞부분까지 (기본 http://localhost:8080). 프론트 dev 서버(5173)를 줘도 프록시로 동작한다.
 * - 임시 회원(smoke + 시각)을 가입시켜 흐름을 돌고, 만든 글·댓글·레시피북은 지운 뒤 회원 탈퇴로 끝낸다.
 * - --challenge: 진행 중 챌린지에 참여하고 인증 후기를 써서 달성도를 확인한다.
 *   탈퇴한 임시 회원의 참여 기록이 남으므로(참여자 수 +1) 운영 서버에서는 필요할 때만 쓴다.
 * - Node 18 이상 (내장 fetch). 외부 패키지 없음.
 */

const args = process.argv.slice(2)
const BASE = (args.find((a) => !a.startsWith('--')) ?? 'http://localhost:8080').replace(/\/$/, '') + '/api'
const WITH_CHALLENGE = args.includes('--challenge')

// ---- 아주 작은 쿠키 저장소 (access_token·refresh_token·XSRF-TOKEN) ----
const jar = new Map()
function storeCookies(res) {
  for (const line of res.headers.getSetCookie?.() ?? []) {
    const [pair, ...attrs] = line.split(';')
    const i = pair.indexOf('=')
    const name = pair.slice(0, i).trim()
    const value = pair.slice(i + 1).trim()
    const expired = attrs.some((a) => /max-age=0\b/i.test(a.trim())) || value === ''
    if (expired) jar.delete(name)
    else jar.set(name, value)
  }
}

async function call(method, path, body) {
  const headers = { Accept: 'application/json' }
  if (jar.size) headers.Cookie = [...jar].map(([k, v]) => `${k}=${v}`).join('; ')
  if (method !== 'GET' && jar.has('XSRF-TOKEN')) headers['X-XSRF-TOKEN'] = decodeURIComponent(jar.get('XSRF-TOKEN'))
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  const res = await fetch(BASE + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) })
  storeCookies(res)
  const text = await res.text()
  let data = null
  try {
    data = text ? JSON.parse(text) : null
  } catch {
    data = text
  }
  return { status: res.status, data }
}

// ---- 결과 출력 ----
let passed = 0
const failures = []
async function step(name, fn) {
  try {
    const note = await fn()
    passed++
    console.log(`  ✓ ${name}${note ? ` — ${note}` : ''}`)
  } catch (e) {
    failures.push(name)
    console.log(`  ✗ ${name}\n      ${e.message}`)
  }
}
function expect(res, status, what = '') {
  if (res.status !== status) {
    const msg = typeof res.data === 'object' && res.data ? `${res.data.code ?? ''} ${res.data.message ?? ''}` : String(res.data).slice(0, 120)
    throw new Error(`${what} 기대 ${status}, 실제 ${res.status} ${msg}`.trim())
  }
  return res.data
}
function check(cond, msg) {
  if (!cond) throw new Error(msg)
}

// ---- 흐름 ----
const ctx = {}
const stamp = Date.now().toString(36)
const user = { loginId: `smoke${stamp}`.slice(0, 20), password: `smoke-${stamp}-pw`, name: '점검용', nickname: `점검${stamp.slice(-6)}` }

console.log(`대상: ${BASE}${WITH_CHALLENGE ? '  (챌린지 포함)' : ''}\n`)

console.log('[비로그인 조회]')
await step('CSRF 쿠키 발급', async () => {
  expect(await call('GET', '/auth/csrf'), 204)
  check(jar.has('XSRF-TOKEN'), 'XSRF-TOKEN 쿠키가 없음')
})
await step('이달의 제철 재료', async () => {
  const month = Number(new Intl.DateTimeFormat('en', { timeZone: 'Asia/Seoul', month: 'numeric' }).format(new Date()))
  const d = expect(await call('GET', `/seasons?month=${month}`), 200)
  return `${month}월 응답`
})
await step('재료 자동완성·상세', async () => {
  const list = expect(await call('GET', `/ingredients?q=${encodeURIComponent('연')}`), 200)
  check(Array.isArray(list) && list.length > 0, '자동완성 결과 없음')
  ctx.ingredientId = list[0].ingredientId
  const d = expect(await call('GET', `/ingredients/${ctx.ingredientId}`), 200)
  return `${d.name}, 레시피 ${d.recipes?.length ?? 0}개`
})
await step('알레르기 항목 19개', async () => {
  const list = expect(await call('GET', '/allergens'), 200)
  check(list.length === 19, `항목 수 ${list.length}`)
  ctx.eggId = list.find((a) => a.code === 'EGG')?.allergenId
})
await step('레시피 목록(비로그인은 필터 없음)', async () => {
  const d = expect(await call('GET', '/recipes?page=1&size=5'), 200)
  check(d.allergyFilter === 'NOT_CONFIGURED', `allergyFilter ${d.allergyFilter}`)
  check(d.items.length > 0, '레시피 없음')
  ctx.recipeId = d.items[0].recipeId
  ctx.totalAnon = d.totalCount
  return `전체 ${d.totalCount}개`
})
await step('보유 재료 추천 정렬', async () => {
  const d = expect(await call('GET', `/recipes?ownedIds=${ctx.ingredientId}&page=1&size=5`), 200)
  const counts = d.items.filter((i) => i.mappingComplete).map((i) => i.missingCount)
  check(counts.every((c, i) => i === 0 || counts[i - 1] <= c), `부족 수 정렬이 아님: ${counts}`)
  return `상위 부족 수 ${counts.join(',')}`
})
await step('레시피 상세', async () => {
  const d = expect(await call('GET', `/recipes/${ctx.recipeId}`), 200)
  check(d.steps?.length > 0, '조리 단계 없음')
})
await step('챌린지·게시판 목록', async () => {
  const ch = expect(await call('GET', '/challenges?status=ONGOING'), 200)
  ctx.challengeId = ch.items[0]?.challengeId
  const posts = expect(await call('GET', '/posts?page=1&size=5'), 200)
  ctx.otherUserId = posts.items.find((p) => !p.author.withdrawn)?.author.userId
  return `진행 중 챌린지 ${ch.totalCount}개, 글 ${posts.totalCount}개`
})
await step('로그인 필요 API는 401', async () => {
  expect(await call('GET', '/users/me'), 401)
})

console.log('\n[회원]')
await step('회원가입(달걀 알레르기) = 바로 로그인', async () => {
  const me = expect(await call('POST', '/users', { ...user, allergenIds: ctx.eggId ? [ctx.eggId] : [] }), 201)
  ctx.userId = me.userId
  return user.loginId
})
await step('내 정보·알레르기 설정', async () => {
  const me = expect(await call('GET', '/users/me'), 200)
  check(me.loginId === user.loginId, '다른 회원으로 조회됨')
  const al = expect(await call('GET', '/users/me/allergens'), 200)
  check(al.configured && al.allergenIds.includes(ctx.eggId), '알레르기 설정이 저장되지 않음')
})
await step('알레르기 필터 적용', async () => {
  const d = expect(await call('GET', '/recipes?page=1&size=5'), 200)
  check(d.allergyFilter === 'APPLIED', `allergyFilter ${d.allergyFilter}`)
  check(d.totalCount + d.excludedCount === ctx.totalAnon, `남은 ${d.totalCount} + 제외 ${d.excludedCount} ≠ 전체 ${ctx.totalAnon}`)
  const detail = expect(await call('GET', `/recipes/${d.items[0].recipeId}`), 200)
  check(detail.allergy?.filter === 'APPLIED', '상세에 알레르기 판정 없음')
  return `${d.excludedCount}개 제외`
})
await step('로그아웃 → 401 → 다시 로그인', async () => {
  expect(await call('POST', '/auth/logout'), 204)
  expect(await call('GET', '/users/me'), 401)
  expect(await call('POST', '/auth/login', { loginId: user.loginId, password: 'wrong-password' }), 401, '틀린 비밀번호')
  expect(await call('POST', '/auth/login', { loginId: user.loginId, password: user.password }), 200)
  expect(await call('GET', '/users/me'), 200)
})
await step('토큰 재발급(refresh)', async () => {
  expect(await call('POST', '/auth/refresh'), 204)
  expect(await call('GET', '/users/me'), 200)
})

console.log('\n[내 레시피북]')
await step('공개 레시피 담기 → 조회 → 삭제', async () => {
  const copy = expect(await call('POST', '/me/recipes', { sourceRecipeId: ctx.recipeId }), 201)
  const list = expect(await call('GET', '/me/recipes'), 200)
  check(list.items.some((r) => r.recipeId === copy.recipeId), '목록에 없음')
  expect(await call('DELETE', `/me/recipes/${copy.recipeId}`), 204)
  expect(await call('GET', `/me/recipes/${copy.recipeId}`), 404, '삭제 후')
})
await step('직접 작성(이름만 쓴 재료는 표준명으로 연결)', async () => {
  const r = expect(await call('POST', '/me/recipes', {
    title: '점검용 레시피', servingsText: '1인분', imageUrl: null, tip: null,
    ingredients: [{ name: '달걀', amount: '1개', required: true }],
    steps: [{ description: '달걀을 삶는다.' }],
  }), 201)
  check(r.ingredients?.[0]?.ingredientId, '달걀이 재료로 연결되지 않음')
  expect(await call('DELETE', `/me/recipes/${r.recipeId}`), 204)
})

console.log('\n[커뮤니티·팔로우]')
await step('글 → 댓글 → 수정 → 삭제', async () => {
  const p = expect(await call('POST', '/posts', { category: 'FREE', title: '점검용 글', content: '자동 점검 중입니다.' }), 201)
  const c = expect(await call('POST', `/posts/${p.postId}/comments`, { content: '점검 댓글' }), 201)
  expect(await call('PATCH', `/posts/${p.postId}`, { title: '점검용 글(수정)' }), 200)
  expect(await call('DELETE', `/comments/${c.commentId}`), 204)
  expect(await call('DELETE', `/posts/${p.postId}`), 204)
  expect(await call('GET', `/posts/${p.postId}`), 404, '삭제 후')
})
await step('팔로우·언팔로우', async () => {
  if (!ctx.otherUserId) {
    // 글이 하나도 없으면 앞 번호 회원 중 탈퇴하지 않은 사람을 찾는다
    for (let id = 1; id <= 5 && !ctx.otherUserId; id++) {
      const r = await call('GET', `/members/${id}`)
      if (r.status === 200 && !r.data.withdrawn && id !== ctx.userId) ctx.otherUserId = id
    }
  }
  if (!ctx.otherUserId) return '팔로우할 다른 회원이 없어 건너뜀'
  expect(await call('PUT', `/members/${ctx.otherUserId}/follow`), 204)
  const m = expect(await call('GET', `/members/${ctx.otherUserId}`), 200)
  check(m.followedByMe, 'followedByMe가 false')
  expect(await call('DELETE', `/members/${ctx.otherUserId}/follow`), 204)
  expect(await call('PUT', `/members/${ctx.userId}/follow`), 400, '자기 자신')
})

if (WITH_CHALLENGE) {
  console.log('\n[챌린지]')
  await step('참여 → 인증 후기 → 달성도 1', async () => {
    if (!ctx.challengeId) return '진행 중 챌린지가 없어 건너뜀'
    expect(await call('PUT', `/challenges/${ctx.challengeId}/participants/me`), 200)
    const p = expect(await call('POST', '/posts', { category: 'FREE', title: '점검용 후기', content: '자동 점검', challengeId: ctx.challengeId }), 201)
    check(p.category === 'REVIEW', '챌린지 후기가 REVIEW가 아님')
    const prog = expect(await call('GET', `/challenges/${ctx.challengeId}/progress/me`), 200)
    check(prog.currentCount === 1, `currentCount ${prog.currentCount}`)
    expect(await call('DELETE', `/posts/${p.postId}`), 204)
  })
}

console.log('\n[정리]')
await step('임시 회원 탈퇴', async () => {
  expect(await call('DELETE', '/users/me', { password: user.password }), 204)
  expect(await call('POST', '/auth/login', { loginId: user.loginId, password: user.password }), 401, '탈퇴 후 로그인')
})

console.log(`\n${failures.length ? '실패' : '모두 통과'}: ${passed}개 통과, ${failures.length}개 실패`)
if (failures.length) {
  console.log(failures.map((f) => `  - ${f}`).join('\n'))
  process.exit(1)
}
