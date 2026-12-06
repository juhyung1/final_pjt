import type { ParamsSerializerOptions } from 'axios'

/** 쿼리에서 빈 문자열·null·undefined 값은 뺀다(서버에 보내지 않는다). */
export function cleanParams(params: object = {}): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(params).filter(([, v]) => v !== '' && v !== null && v !== undefined),
  )
}

/** 배열 쿼리를 skillId=1&skillId=2 로 반복해 쓴다(axios 기본은 skillId[]=1 이라 Spring 이 못 읽는다). */
export const REPEAT_ARRAY_PARAMS: ParamsSerializerOptions = { indexes: null }
