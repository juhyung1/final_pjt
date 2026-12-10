// 회고 결과물 링크(outputLinks) 규칙. 서버 ExperimentDtos.RetrospectiveRequest 와 같은 규칙을 한곳에 둔다.
// 화면(api/experiments.ts)은 보낼 링크를 모으고 서버 오류를 칸에 이어 주는 데, mock(api/mock/experiments.js)은 서버처럼 검사하는 데 쓴다.
// node 테스트가 읽을 수 있게 값 import 가 없고 타입만 '@/' 로 가져온다.
import type { FieldError } from '@/types/api'

export const RETRO_LINKS_MAX = 5
export const RETRO_LINK_LENGTH_MAX = 500
/** 서버 HTTP_URL: 비어 있거나 http(s):// 다음에 주소가 있어야 한다(대소문자 무시). 비어 있는 항목은 검사 전에 버린다. */
const RETRO_HTTP_URL = /^https?:\/\/[^\s/?#]+\S*$/i
export const RETRO_LINK_FORMAT_MESSAGE = 'http:// 또는 https:// 로 시작하는 주소를 적어 주세요.'
export const RETRO_LINKS_COUNT_MESSAGE = `결과물 링크는 최대 ${RETRO_LINKS_MAX}개까지 적을 수 있어요.`

interface LinkFields {
  outputLink?: string | null
  extraLinks?: string[]
}

/** 회고 입력에서 적은 링크 전체를 순서대로(앞뒤 공백 제거, 빈 칸 버림) 모은다. 서버가 outputLinks 를 만드는 방식과 같다. */
export function collectRetroLinks(payload: LinkFields): string[] {
  return [payload.outputLink ?? '', ...(payload.extraLinks ?? [])]
    .map((link) => link.trim())
    .filter(Boolean)
}

/**
 * 서버의 링크 오류 이름을 화면 칸 이름으로 바꾼다. 서버는 빈 칸을 버린 목록의 순서(`outputLinks[i]`, 0부터)로 알려 주므로
 * i 번째로 적힌 링크가 있는 칸(첫 칸은 outputLink, 그 뒤는 extraLinks.n)을 찾아 준다. 그 밖의 오류는 그대로 둔다.
 */
export function mapRetroLinkErrors(errors: FieldError[], payload: LinkFields): FieldError[] {
  const fields: string[] = []
  ;[payload.outputLink ?? '', ...(payload.extraLinks ?? [])].forEach((link, slot) => {
    if (link.trim()) fields.push(slot === 0 ? 'outputLink' : `extraLinks.${slot - 1}`)
  })
  return errors.map((error) => {
    const match = /^outputLinks\[(\d+)\]$/.exec(error.field)
    const field = match ? fields[Number(match[1])] : undefined
    return field ? { ...error, field } : error
  })
}

function linkError(field: string, value: string): FieldError | null {
  if (!RETRO_HTTP_URL.test(value)) return { field, reason: RETRO_LINK_FORMAT_MESSAGE }
  if (value.length > RETRO_LINK_LENGTH_MAX) {
    return { field, reason: `링크는 ${RETRO_LINK_LENGTH_MAX}자까지 적을 수 있어요.` }
  }
  return null
}

/**
 * 서버처럼 요청 본문의 링크를 읽고 검사한다(mock 용). outputLinks 가 있으면(null 이 아니면, 빈 배열도) 그것이 이기고 outputLink 는 보지 않는다.
 * 없으면 예전 outputLink 가 비어 있지 않을 때 한 개짜리 목록이다. 항목은 앞뒤 공백을 지우고 빈 항목을 버린 뒤(순서 유지) 검사한다.
 * 오류 이름: 6개 이상은 outputLinks, 항목은 outputLinks[i](버린 뒤의 순서, 0부터), outputLinks 없이 예전 칸만 틀리면 outputLink.
 */
export function parseRetroLinks(body: { outputLink?: unknown; outputLinks?: unknown }): {
  links: string[]
  errors: FieldError[]
} {
  if (Array.isArray(body.outputLinks)) {
    const links = body.outputLinks
      .filter((link): link is string => typeof link === 'string')
      .map((link) => link.trim())
      .filter(Boolean)
    const errors: FieldError[] = []
    if (links.length > RETRO_LINKS_MAX) {
      errors.push({ field: 'outputLinks', reason: RETRO_LINKS_COUNT_MESSAGE })
    }
    links.forEach((link, index) => {
      const error = linkError(`outputLinks[${index}]`, link)
      if (error) errors.push(error)
    })
    return { links, errors }
  }
  const legacy = typeof body.outputLink === 'string' ? body.outputLink.trim() : ''
  if (!legacy) return { links: [], errors: [] }
  const error = linkError('outputLink', legacy)
  return { links: [legacy], errors: error ? [error] : [] }
}

/** 저장된 회고의 링크 목록. 예전 행처럼 outputLink 만 있으면 한 개짜리 목록으로 읽는다(서버 RetroLinks.read). */
export function savedRetroLinks(retro: {
  outputLink?: string | null
  outputLinks?: string[] | null
}): string[] {
  if (Array.isArray(retro.outputLinks) && retro.outputLinks.length) return retro.outputLinks
  return retro.outputLink ? [retro.outputLink] : []
}
