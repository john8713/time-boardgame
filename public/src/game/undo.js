// 카드를 뽑거나 상대가 반응하는 행동은 정보가 드러나므로 되돌리지 않는다
export function canUndo(a, old, next) {
  if (next.serial !== old.serial || next.queue.length || next.changes.length !== old.changes.length) return false
  if (['move', 'money', 'clean'].includes(a.type)) return true
  if (a.type !== 'bid' || a.card != null) return false
  const p = old.ps[old.turn],
    t = old.es[p.e].tiles[a.x]
  return t.owner < 0 || t.owner === p.id
}
