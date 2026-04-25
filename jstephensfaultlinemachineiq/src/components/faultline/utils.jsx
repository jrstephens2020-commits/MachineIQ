export function formatNumber(value, digits = 1) {
  const num = Number(value);
  return Number.isFinite(num) ? num.toFixed(digits) : digits === 0 ? "0" : "0.0";
}

export function statusBadgeClass(status) {
  if (status === "ALARM") return "border-red-500/30 bg-red-500/15 text-red-300";
  if (status === "WARNING") return "border-amber-500/30 bg-amber-500/15 text-amber-300";
  if (status === "SENSOR") return "border-sky-500/30 bg-sky-500/15 text-sky-300";
  return "border-emerald-500/30 bg-emerald-500/15 text-emerald-300";
}

export function exportCsv(rows, fileName) {
  if (!rows.length) return;
  const headers = Object.keys(rows[0]);
  const csv = [headers.join(",")]
    .concat(rows.map((row) => headers.map((header) => JSON.stringify(row[header] ?? "")).join(",")))
    .join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function buildSpectrum(score, dominantFreq) {
  const focusIndex = Math.max(0, Math.min(23, Math.round((dominantFreq || 0) / 1000)));
  return Array.from({ length: 24 }, (_, i) => {
    const base = 8 + Math.sin(i / 3) * 3 + Math.random() * 3;
    const spike = i === focusIndex ? score * 0.3 + 18 : 0;
    const shoulder = Math.abs(i - focusIndex) <= 1 ? score * 0.08 : 0;
    return {
      band: i === 0 ? "0" : `${i}k`,
      value: Number((base + spike + shoulder).toFixed(1)),
    };
  });
}

export function deriveEvent(status, row, machineName) {
  const noteMap = {
    NORMAL: "Condition returned inside target range.",
    WARNING: "MachineIQ warning threshold exceeded.",
    ALARM: "MachineIQ alarm threshold exceeded.",
    SENSOR: "Telemetry unavailable from backend source.",
  };
  return {
    id: `${Date.now()}-${Math.random().toString(16).slice(2)}`,
    time: new Date().toLocaleTimeString(),
    machine: machineName,
    status,
    db: Number(row.db ?? 0),
    score: Number(row.score ?? 0),
    note: noteMap[status] || "Status changed.",
  };
}

export function getWsUrl() {
  const envUrl = (import.meta?.env?.VITE_WS_URL || "").trim();
  if (envUrl) return envUrl;
  if (typeof window !== "undefined") {
    const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
    return `${protocol}//localhost:8000/ws`;
  }
  return "ws://localhost:8000/ws";
}