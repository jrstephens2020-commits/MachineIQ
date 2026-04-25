import React, { useEffect, useRef, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Activity, Waves, AlertTriangle, Pencil, Trash2 } from "lucide-react";

function statusBadgeClass(status) {
  if (status === "ALARM") return "border-red-500/30 bg-red-500/15 text-red-300";
  if (status === "WARNING") return "border-amber-500/30 bg-amber-500/15 text-amber-300";
  if (status === "SENSOR") return "border-sky-500/30 bg-sky-500/15 text-sky-300";
  return "border-emerald-500/30 bg-emerald-500/15 text-emerald-300";
}

function statusGlowClass(status) {
  if (status === "ALARM") return "shadow-[0_0_24px_rgba(239,68,68,0.25)] border-red-500/30";
  if (status === "WARNING") return "shadow-[0_0_24px_rgba(245,158,11,0.2)] border-amber-500/30";
  if (status === "SENSOR") return "shadow-none border-white/10";
  return "shadow-none border-white/10";
}

function formatNumber(value, digits = 1) {
  const num = Number(value);
  return Number.isFinite(num) ? num.toFixed(digits) : digits === 0 ? "0" : "0.0";
}

export default function FleetMachineCard({ machine, onSelect, onEdit, onDelete }) {
  const [current, setCurrent] = useState({ score: 0, db: 0, vibAccel: 0, vibVelocity: 0 });
  const [status, setStatus] = useState("SENSOR");
  const demoRef = useRef(null);

  useEffect(() => {
    // Each card runs its own demo stream offset by machine index for variety
    const offset = machine.scoreOffset || 0;
    demoRef.current = setInterval(() => {
      const score = Math.max(0, Math.min(100, offset + 20 + Math.random() * 25 + (Math.random() > 0.9 ? 30 : 0)));
      const db = 2.5 + score * 0.03 + Math.random() * 0.4;
      const vibAccel = 0.7 + score * 0.015 + Math.random() * 0.2;
      const vibVelocity = 1.0 + score * 0.035 + Math.random() * 0.4;
      setCurrent({ score, db, vibAccel, vibVelocity });
      if (score >= machine.alarmThreshold) setStatus("ALARM");
      else if (score >= machine.warningThreshold) setStatus("WARNING");
      else setStatus("NORMAL");
    }, 1200);
    return () => clearInterval(demoRef.current);
  }, [machine]);

  return (
    <button
      onClick={() => onSelect(machine)}
      className={`w-full text-left rounded-2xl border bg-[#08111d] p-5 transition-all hover:scale-[1.02] hover:bg-[#0c1826] ${statusGlowClass(status)}`}
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-3 mb-4">
        <div className="flex-1 min-w-0">
          <div className="text-lg font-semibold text-white truncate">{machine.name}</div>
          <div className="text-xs text-white/50 mt-0.5">Asset: {machine.assetId} · {machine.location}</div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <Badge className={`border ${statusBadgeClass(status)}`}>{status}</Badge>
          <button
            onClick={(e) => { e.stopPropagation(); onEdit(machine); }}
            className="rounded-lg p-1.5 text-white/40 hover:bg-white/10 hover:text-white transition-all"
          >
            <Pencil className="h-3.5 w-3.5" />
          </button>
          <button
            onClick={(e) => { e.stopPropagation(); onDelete(machine.id); }}
            className="rounded-lg p-1.5 text-white/40 hover:bg-red-500/20 hover:text-red-400 transition-all"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Score bar */}
      <div className="mb-4">
        <div className="flex justify-between text-xs text-white/50 mb-1">
          <span>MachineIQ Score</span>
          <span className="text-white font-medium">{formatNumber(current.score, 0)} / 100</span>
        </div>
        <div className="h-2 w-full rounded-full bg-white/10 overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-700 ${
              status === "ALARM" ? "bg-red-500" : status === "WARNING" ? "bg-amber-400" : "bg-emerald-400"
            }`}
            style={{ width: `${current.score}%` }}
          />
        </div>
      </div>

      {/* Metrics row */}
      <div className="grid grid-cols-3 gap-2">
        {[
          { icon: Activity, label: "Sound RMS", value: `${formatNumber(current.db, 2)} g` },
          { icon: Waves, label: "Vib Accel", value: `${formatNumber(current.vibAccel, 3)} g` },
          { icon: Waves, label: "Velocity", value: `${formatNumber(current.vibVelocity, 2)} mm/s` },
        ].map(({ icon: Icon, label, value }) => (
          <div key={label} className="rounded-xl bg-white/5 px-3 py-2">
            <div className="text-[10px] uppercase tracking-wider text-white/40">{label}</div>
            <div className="mt-1 text-sm font-semibold text-white">{value}</div>
          </div>
        ))}
      </div>

      {status === "ALARM" && (
        <div className="mt-3 flex items-center gap-2 rounded-xl bg-red-500/10 border border-red-500/20 px-3 py-2 text-xs text-red-300">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0" /> Alarm threshold exceeded — inspection required
        </div>
      )}
      {status === "WARNING" && (
        <div className="mt-3 flex items-center gap-2 rounded-xl bg-amber-500/10 border border-amber-500/20 px-3 py-2 text-xs text-amber-300">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0" /> Warning — monitor closely
        </div>
      )}
    </button>
  );
}