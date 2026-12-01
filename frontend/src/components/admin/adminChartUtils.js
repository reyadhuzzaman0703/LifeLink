export function formatNumber(value) {
  return Number(value || 0).toLocaleString();
}

export function getPercentage(value, total) {
  if (!total) return 0;
  return Math.min(100, Math.round((value / total) * 100));
}

export function buildConicGradient(items, total) {
  if (!total) return "#303030";
  let cumulative = 0;
  const stops = [];

  for (const item of items) {
    const pct = (Number(item.value || 0) / total) * 100;
    if (pct <= 0) continue;
    const start = cumulative;
    const end = cumulative + pct;
    stops.push(`${item.color} ${start.toFixed(2)}% ${end.toFixed(2)}%`);
    cumulative = end;
  }

  return stops.length > 0 ? `conic-gradient(${stops.join(", ")})` : "#303030";
}
