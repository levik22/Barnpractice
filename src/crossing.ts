export const bridgeAngle = Math.atan2(462, 825)
export const bridgeLength = Math.hypot(462, 825)
export const deck = (u: number) =>
  0.22 + Math.min(1, Math.max(0, Math.min(u, bridgeLength - u) / 110)) * 16
export function vehicleLift(x: number, z: number) {
  if (x < 2600 || x > 3440 || z < 3570 || z > 4060) return 0
  const dx = x - 2608,
    dz = z - 3581
  const a = Math.cos(bridgeAngle),
    b = Math.sin(bridgeAngle)
  if (Math.abs(dx * b - dz * a) > 15.8) return 0
  return deck(dx * a + dz * b)
}
