// JL16a GitHub 근거 링크의 mock 서버 규칙 (백엔드 GithubLinkService 를 그대로 따른다).
// 화면·http 코드를 불러오지 않는 순수 모듈이라 node 테스트(tests/github-link-mock.test.mjs)가 직접 규칙을 확인한다.
// 데이터는 메모리에만 있고(새로고침하면 사라진다) 모두 가짜 값이다. 서버는 주소를 열지 않으므로 여기서도 문자열만 본다.
//
// 서버와 같은 규칙: 주소 규칙(githubLinkRules.js 의 parseGithubUrl, 백엔드와 같은 예시표) · 비었으면 400 VALIDATION_FAILED ·
// 규칙 밖은 400 INVALID_GITHUB_URL · 남의 경험·없는 경험은 404 EXPERIENCE_NOT_FOUND · 같은 주소(대소문자 무시)는 409 ALREADY_LINKED ·
// 경험당 10개 409 LINK_LIMIT(중복이 먼저) · 떼기는 남의 것·없는 것 404 GITHUB_LINK_NOT_FOUND · 목록은 붙인 순서.
import { MAX_GITHUB_LINKS, hasGithubLink, parseGithubUrl } from '../githubLinkRules.ts'

const reply = (status, data = null) => ({ status, data })
const error = (status, code, message, fieldErrors = []) =>
  reply(status, { code, message, fieldErrors, requestId: 'mock' })
const experienceNotFound = () => error(404, 'EXPERIENCE_NOT_FOUND', '경험 기록을 찾을 수 없어요.')

const item = (link) => ({
  id: link.id,
  kind: link.kind,
  owner: link.owner,
  repo: link.repo,
  number: link.number,
  url: link.url,
})

/**
 * @param {object} options
 * @param {(experienceId: number, userId: number) => boolean} options.ownsExperience 내 경험이면 true (남의 것·없는 것은 false)
 * @param {(experienceId: number) => string} [options.titleOf] 링크 모음(GET /github-links)에 보일 경험 제목
 */
export function createGithubLinkStore({ ownsExperience, titleOf = () => '' }) {
  const links = [] // { id, experienceId, userId, kind, owner, repo, number, url }
  let nextId = 1

  function list(userId, experienceId) {
    if (!ownsExperience(experienceId, userId)) return experienceNotFound()
    return reply(200, {
      items: links.filter((l) => l.experienceId === experienceId).map(item),
    })
  }

  /** GET /github-links: 내 모든 경험의 링크를 최근 순으로. 지운 경험의 것은 빠진다. */
  function listMine(userId) {
    const items = links
      .filter((l) => l.userId === userId && ownsExperience(l.experienceId, userId))
      .reverse()
      .map((l) => ({
        ...item(l),
        experienceId: l.experienceId,
        experienceTitle: titleOf(l.experienceId),
      }))
    return reply(200, { items })
  }

  function add(userId, experienceId, body) {
    const text = body?.url
    if (typeof text !== 'string' || text.trim() === '') {
      return error(400, 'VALIDATION_FAILED', '입력한 내용을 확인해 주세요.', [
        { field: 'url', reason: 'GitHub 주소를 입력해 주세요.' },
      ])
    }
    const parsed = parseGithubUrl(text)
    if (!parsed) {
      return error(400, 'INVALID_GITHUB_URL', 'GitHub 저장소 또는 PR 주소만 붙일 수 있어요.')
    }
    if (!ownsExperience(experienceId, userId)) return experienceNotFound()
    const mine = links.filter((l) => l.experienceId === experienceId)
    if (hasGithubLink(mine, parsed.url)) {
      return error(409, 'ALREADY_LINKED', '이미 붙인 링크예요.')
    }
    if (mine.length >= MAX_GITHUB_LINKS) {
      return error(
        409,
        'LINK_LIMIT',
        `링크는 ${MAX_GITHUB_LINKS}개까지 붙일 수 있어요. 쓰지 않는 링크를 뗀 뒤 다시 붙여 주세요.`,
      )
    }
    const link = { id: nextId++, experienceId, userId, ...parsed }
    links.push(link)
    return reply(201, item(link))
  }

  function remove(userId, id) {
    const index = links.findIndex((l) => l.id === id && l.userId === userId)
    if (index < 0) return error(404, 'GITHUB_LINK_NOT_FOUND', '링크를 찾을 수 없어요.')
    links.splice(index, 1)
    return reply(204)
  }

  /** 맞는 요청이 없으면 null. 맞으면 { status, data }. */
  function handle({ method, url, body = {}, userId }) {
    const onExperience = url.match(/^\/experiences\/(\d+)\/github-links$/)
    const onLink = url.match(/^\/github-links\/(\d+)$/)
    const onMine = method === 'get' && url === '/github-links'
    if (!onExperience && !onLink && !onMine) return null
    if (userId === null || userId === undefined) {
      return error(401, 'UNAUTHORIZED', '로그인이 필요해요.')
    }
    if (onMine) return listMine(userId)
    if (onExperience) {
      const experienceId = Number(onExperience[1])
      if (method === 'get') return list(userId, experienceId)
      if (method === 'post') return add(userId, experienceId, body)
      return null
    }
    return method === 'delete' ? remove(userId, Number(onLink[1])) : null
  }

  return { handle }
}
