import React from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";
import { formatNumber, statusBadgeClass } from "./utils";

export default function SpectrumTab({ spectrumData, current, liveStatus }) {
  return (
    <div className="grid grid-cols-[1fr_320px] gap-4">
      <Card className="border-white/10 bg-[#08111d] shadow-none">
        <CardHeader>
          <CardTitle className="text-[34px] font-semibold text-white">Frequency Spectrum Analysis</CardTitle>
          <div className="mt-2 text-base text-white/55">Live vibration frequency bands — dominant peak highlights fault zone</div>
        </CardHeader>
        <CardContent className="h-[520px] pb-6">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={spectrumData} margin={{ top: 10, right: 20, left: 0, bottom: 0 }}>
              <CartesianGrid stroke="#1c2a3a" />
              <XAxis dataKey="band" stroke="#8ca0bd" tick={{ fontSize: 13 }} />
              <YAxis stroke="#8ca0bd" tick={{ fontSize: 13 }} />
              <Tooltip contentStyle={{ backgroundColor: "#07101d", border: "1px solid #233044", borderRadius: 16 }} />
              <Bar dataKey="value" fill="#ff7a1a" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      <div className="space-y-4">
        <Card className="border-white/10 bg-[#08111d] shadow-none">
          <CardHeader>
            <CardTitle className="text-[22px] font-semibold text-white">Spectrum Metrics</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {[
              ["Dominant Frequency", `${formatNumber(current.dominantFreq / 1000, 1)} kHz`],
              ["Peak Band", `${Math.max(0, Math.min(23, Math.round((current.dominantFreq || 0) / 1000)))}k Hz`],
              ["MachineIQ Score", `${formatNumber(current.score, 0)} / 100`],
              ["RMS (g)", formatNumber(current.db, 2)],
            ].map(([label, value]) => (
              <div key={label} className="rounded-2xl border border-white/10 bg-white/5 p-4">
                <div className="text-xs uppercase tracking-[0.18em] text-white/55">{label}</div>
                <div className="mt-1 text-2xl font-semibold text-white">{value}</div>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card className="border-white/10 bg-[#08111d] shadow-none">
          <CardHeader>
            <CardTitle className="text-[22px] font-semibold text-white">Status</CardTitle>
          </CardHeader>
          <CardContent>
            <Badge className={`border text-base px-4 py-2 ${statusBadgeClass(liveStatus)}`}>{liveStatus}</Badge>
            <div className="mt-4 text-sm text-white/55">
              {liveStatus === "ALARM" ? "Alarm threshold exceeded. Immediate inspection recommended." :
               liveStatus === "WARNING" ? "Warning threshold exceeded. Monitor closely." :
               liveStatus === "NORMAL" ? "All parameters within normal operating range." :
               "Awaiting telemetry data from backend."}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}