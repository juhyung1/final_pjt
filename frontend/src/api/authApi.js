import http from './http'

/** docs/api-contract.md 1장 — 인증·회원 */
export const login = (loginId, password) => http.post('/auth/login', { loginId, password }).then((r) => r.data)
export const logout = () => http.post('/auth/logout')
export const getMe = () => http.get('/users/me').then((r) => r.data)
/** form: { loginId, password, name, nickname, allergenIds? } — 성공하면 바로 로그인 상태 */
export const signup = (form) => http.post('/users', form).then((r) => r.data)
/** body: { nickname? } 또는 { currentPassword, newPassword } — 비밀번호를 바꾸면 다시 로그인해야 한다 */
export const updateMe = (body) => http.patch('/users/me', body).then((r) => r.data)
export const withdraw = (password) => http.delete('/users/me', { data: { password } })

/** 지원 알레르기 목록 (공개) */
export const getAllergens = () => http.get('/allergens').then((r) => r.data)
export const getMyAllergens = () => http.get('/users/me/allergens').then((r) => r.data)
export const putMyAllergens = (allergenIds) => http.put('/users/me/allergens', { allergenIds }).then((r) => r.data)
