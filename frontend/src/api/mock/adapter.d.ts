import type { AxiosResponse, InternalAxiosRequestConfig } from 'axios'

// adapter.js 의 타입 선언. api/http.ts 가 이 모듈을 동적 import 하는 곳이 앱 TS 가 mock JS 를 쓰는 유일한 자리라서,
// allowJs 대신 이 선언만 둔다. mock 을 TS 로 옮기면 이 파일을 지운다.
export function mockAdapter(config: InternalAxiosRequestConfig): Promise<AxiosResponse>
