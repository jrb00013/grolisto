/**
 * Reciprocal Rank Fusion. Each ranking is an array of ids, best-first.
 * score(id) = Σ 1 / (k + rank)
 */
export function reciprocalRankFusion(rankings, { k = 60 } = {}) {
  const scores = new Map();
  for (const ranking of rankings || []) {
    ranking.forEach((id, index) => {
      const key = String(id);
      const prev = scores.get(key) || 0;
      scores.set(key, prev + 1 / (k + index + 1));
    });
  }
  return [...scores.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([id, score]) => ({ id, score }));
}
