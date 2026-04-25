import React from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";
import { formatNumber } from "./utils";

export default function VibrationTab({ chartData, current }) {
  return (
    <div className="grid grid-cols-[1fr_320px] gap-4">
      <div className="space-y-4">
        <Card className="border-white/10 bg-[#08111d] shadow-none">
          <CardHeader>
            <CardTitle className="text-[34px] font-semibold text-white">Vibration Trends</CardTitle>
            <div className="mt-2 flex flex-wrap gap-6 text-sm text-white/90">
              <span className="flex items-center gap-2"><span className="h-3 w-3 rounded-full bg-purple-400" /> Acceleration (g)</span>
              <span className="flex items-center gap-2"><span className="h-3 w-3 rounded-full bg-cyan-400" /> Velocity (mm/s)</span>
            </div>
          </CardHeader>
          <CardContent className="h-[320px] pb-6">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartData}>
                <CartesianGrid stroke="#1c2a3a" />
                <XAxis dataKey="time" stroke="#8ca0bd" minTickGap={24} />
                <YAxis yAxisId="accel" stroke="#a78bfa" />
                <YAxis yAxisId="vel" orientation="right" stroke="#22d3ee" />
                <Tooltip contentStyle={{ backgroundColor: "#07101d", border: "1px solid #233044", borderRadius: 16 }} />
                <Line yAxisId="accel" type="monotone" dataKey="vibAccel" stroke="#a78bfa" strokeWidth={3} dot={false} name="Accel (g)" />
                <Line yAxisId="vel" type="monotone" dataKey="vibVelocity" stroke="#22d3ee" strokeWidth={3} dot={false} name="Velocity (mm/s)" />
              </LineChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card className="border-white/10 bg-[#08111d] shadow-none">
          <CardHeader>
            <CardTitle className="text-[28px] font-semibold text-white">Displacement (µm)</CardTitle>
            <div className="mt-1 text-sm text-white/55">Peak-to-peak displacement — indicative of mechanical looseness or imbalance</div>
          </CardHeader>
          <CardContent className="h-[240px] pb-6">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartData}>
                <CartesianGrid stroke="#1c2a3a" />
                <XAxis dataKey="time" stroke="#8ca0bd" minTickGap={24} />
                <YAxis stroke="#f97316" />
                <Tooltip contentStyle={{ backgroundColor: "#07101d", border: "1px solid #233044", borderRadius: 16 }} />
                <Line type="monotone" dataKey="vibDisplacement" stroke="#f97316" strokeWidth={3} dot={false} name="Displacement (µm)" />
              </LineChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      <div className="space-y-4">
        <Card className="border-white/10 bg-[#08111d] shadow-none">
          <CardHeader>
            <CardTitle className="text-[22px] font-semibold text-white">Vibration Metrics</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {[
              ["Acceleration", `${formatNumber(current.vibAccel, 3)} g`, "text-purple-400"],
              ["Velocity (RMS)", `${formatNumber(current.vibVelocity, 2)} mm/s`, "text-cyan-400"],
              ["Displacement", `${formatNumber(current.vibDisplacement, 1)} µm`, "text-orange-400"],
              ["Sound RMS", `${formatNumber(current.db, 2)} g`, "text-white"],
              ["Dominant Freq", `${formatNumber(current.dominantFreq / 1000, 1)} kHz`, "text-white"],
            ].map(([label, value, cls]) => (
              <div key={label} className="rounded-2xl border border-white/10 bg-white/5 p-4">
                <div className="text-xs uppercase tracking-[0.15em] text-white/55">{label}</div>
                <div className={`mt-1 text-2xl font-semibold ${cls}`}>{value}</div>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card className="border-white/10 bg-[#08111d] shadow-none">
          <CardHeader>
            <CardTitle className="text-[22px] font-semibold text-white">ISO 10816 Guide</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            {[
              ["< 2.3 mm/s", "Good", "text-emerald-400"],
              ["2.3 – 4.5 mm/s", "Satisfactory", "text-yellow-300"],
              ["4.5 – 11.2 mm/s", "Unsatisfactory", "text-amber-400"],
              ["> 11.2 mm/s", "Unacceptable", "text-red-400"],
            ].map(([range, label, cls]) => (
              <div key={range} className="flex items-center justify-between rounded-xl border border-white/10 bg-white/5 px-3 py-2">
                <span className="text-white/65">{range}</span>
                <span className={`font-medium ${cls}`}>{label}</span>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}