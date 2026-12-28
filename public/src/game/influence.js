// Physical denominations only. The game state stores the exact total.
export function influenceTokens(total) {
  const tokens = []
  for (const face of [10, 5, 2, 1]) {
    while (total >= face) {
      tokens.push(face)
      total -= face
    }
  }
  return tokens
}
