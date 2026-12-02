// 각 요청의 성공을 독립적으로 반영해 다른 영역의 실패가 저장 가능 여부를 바꾸지 않는다.
export function loadMyPage({ loadAccount, loadProfile, loadRoles, onAccount, onProfile, onRoles, onError }) {
  const start = (load, apply) => Promise.resolve().then(load).then(apply).catch(onError)
  return Promise.all([start(loadAccount, onAccount), start(loadProfile, onProfile), start(loadRoles, onRoles)])
}
