// Optional starting estimate for organizers with aggregate group results.
// Each result is [place, wins, losses, netPoints, group?]. Place and group
// are descriptive. Only wins, losses and net points affect the estimate.
export function seedRating(results = [], bonus = 0) {
  const records = results.filter(Boolean)
  const sum = index => records.reduce((total, row) => total + row[index], 0)
  const wins = sum(1), losses = sum(2), diff = sum(3)
  const raw = 8 * (wins - losses) + 0.4 * diff
  const history = Math.sign(raw) * Math.min(80, 5 * Math.round(Math.abs(raw) / 5))
  return { wins, losses, diff, history, rating: 1500 + bonus + history }
}
