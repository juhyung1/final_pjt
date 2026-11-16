import http from './http'

// 백엔드 구현(팀원2) 전까지 호출하면 404/401이 정상이다.
export const login = (loginId, password) => http.post('/auth/login', { loginId, password }).then((r) => r.data)
export const logout = () => http.post('/auth/logout')
export const getMe = () => http.get('/users/me').then((r) => r.data)
export const signup = (form) => http.post('/users', form).then((r) => r.data)
