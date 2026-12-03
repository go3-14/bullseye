/**
 * Where each total sits on a line with the target in the middle. Markers too close to share
 * a height are stacked in lanes, lane 0 being nearest the line.
 */
export function targetLine<T extends { diff: number }>(rows: T[], minGap = 10) {
  const span = Math.max(1, ...rows.map((r) => Math.abs(r.diff))) * 1.12;
  const lanes: number[] = [];
  return [...rows]
    .map((row) => ({ row, at: 50 + (row.diff / span) * 50 }))
    .sort((a, b) => a.at - b.at)
    .map((m) => {
      let lane = lanes.findIndex((last) => m.at - last >= minGap);
      if (lane < 0) lane = lanes.length;
      lanes[lane] = m.at;
      return { ...m, lane };
    });
}
