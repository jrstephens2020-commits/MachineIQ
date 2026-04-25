import React from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Slider } from "@/components/ui/slider";
import { RefreshCw, Gauge, ClipboardList, AlertTriangle, Activity, Waves, Radio, Zap } from "lucide-react";
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, ReferenceLine, BarChart, Bar } from "recharts";
import { formatNumber, statusBadgeClass, exportCsv } from "./utils";

export default function TrendsTab({
  chartData, spectrumData, current, liveStatus,
  warningThreshold, alarmThreshold, setWarningThreshold, setAlarmThreshold,
  soundWarning, soundAlarm, setSoundWarning, setSoundAlarm,
  vibWarning, vibAlarm, setVibWarning, setVibAlarm,
  hiddenLines, toggleLine,
  machineName, wsUrl, connectionLabel, errorMessage,
  eventRows,
  onRefresh, onClear, onAcknowledge,
}) {
  return (
    <div className="grid grid-cols-[1.2fr_0.9fr_0.42fr] gap-4">
      {/* ── Left: Main chart + Thresholds ── */}
      <div className="space-y-4">
        <Card className="border-white/10 bg-[#08111d] shadow-none">
          <CardHeader>
            <CardTitle className="text-[34px] font-semibold text-white">Sound & Vibration Trends</CardTitle>
            <div className="mt-2 flex flex-wrap gap-4 text-sm">
              {[
                { key: "db", label: "Sound RMS (g)", color: "bg-orange-500" },
                { key: "vibAccel", label: "Vib Accel (g)", color: "bg-purple-400" },
                { key: "score", label: "Score (0-100)", color: "bg-blue-500" },
              ].map(({ key, label, color }) => (
                <button
                  key={key}
                  onClick={() => toggleLine(key)}
                  className={`flex items-center gap-2 rounded-full px-3 py-1 border transition-all ${hiddenLines[key] ? "border-white/10 bg-white/5 opacity-40" : "border-white/20 bg-white/10"}`}
                >
                  <span className={`h-3 w-3 rounded-full ${color}`} />
                  <span className={hiddenLines[key] ? "line-through text-white/50" : "text-white/90"}>{label}</span>
                </button>
              ))}
              <span className="flex items-center gap-2 text-white/70"><span className="h-[2px] w-8 bg-red-500 inline-block" /> Score Alarm ({alarmThreshold})</span>
              <span className="flex items-center gap-2 text-white/70"><span className="h-[2px] w-8 bg-yellow-400 inline-block" /> Score Warn ({warningThreshold})</span>
              <span className="flex items-center gap-2 text-white/70"><span className="h-[2px] w-8 bg-orange-300 inline-block" style={{ borderTop: "2px dotted" }} /> Sound Alarm ({soundAlarm.toFixed(1)}g)</span>
              <span className="flex items-center gap-2 text-white/70"><span className="h-[2px] w-8 bg-purple-300 inline-block" style={{ borderTop: "2px dotted" }} /> Vib Alarm ({vibAlarm.toFixed(2)}g)</span>
            </div>
          </CardHeader>
          <CardContent className="h-[460px] pb-6">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartData}>
                <CartesianGrid stroke="#1c2a3a" />
                <XAxis dataKey="time" stroke="#8ca0bd" minTickGap={24} />
                <YAxis yAxisId="left" stroke="#8ca0bd" />
                <YAxis yAxisId="right" orientation="right" domain={[0, 100]} stroke="#8ca0bd" />
                <Tooltip contentStyle={{ backgroundColor: "#07101d", border: "1px solid #233044", borderRadius: 16 }} />
                <ReferenceLine yAxisId="right" y={alarmThreshold} stroke="#ff3b30" strokeDasharray="8 6" />
                <ReferenceLine yAxisId="right" y={warningThreshold} stroke="#ffd400" strokeDasharray="8 6" />
                <ReferenceLine yAxisId="left" y={soundAlarm} stroke="#fb923c" strokeDasharray="4 4" />
                <ReferenceLine yAxisId="left" y={soundWarning} stroke="#fdba74" strokeDasharray="4 4" />
                <ReferenceLine yAxisId="left" y={vibAlarm} stroke="#c084fc" strokeDasharray="4 4" />
                <ReferenceLine yAxisId="left" y={vibWarning} stroke="#d8b4fe" strokeDasharray="4 4" />
                {!hiddenLines["db"] && <Line yAxisId="left" type="monotone" dataKey="db" stroke="#ff7a1a" strokeWidth={3} dot={false} name="Sound RMS (g)" />}
                {!hiddenLines["vibAccel"] && <Line yAxisId="left" type="monotone" dataKey="vibAccel" stroke="#a78bfa" strokeWidth={2} dot={false} name="Vib Accel (g)" strokeDasharray="6 3" />}
                {!hiddenLines["score"] && <Line yAxisId="right" type="monotone" dataKey="score" stroke="#3083ff" strokeWidth={3} dot={false} name="Score" />}
              </LineChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card className="border-white/10 bg-[#08111d] shadow-none">
          <CardHeader>
            <CardTitle className="text-[28px] font-semibold text-white">Threshold Configuration</CardTitle>
          </CardHeader>
          <CardContent className="space-y-6">
            <div>
              <div className="mb-3 flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-blue-400">
                <span className="h-2 w-2 rounded-full bg-blue-400" /> MachineIQ Score (0–100)
              </div>
              <div className="grid grid-cols-2 gap-6">
                <div>
                  <div className="mb-2 text-sm text-white/70">Warning: <span className="text-amber-300 font-semibold">{warningThreshold}</span></div>
                  <Slider value={[warningThreshold]} min={0} max={100} step={1} onValueChange={(v) => setWarningThreshold(Math.min(v[0], alarmThreshold - 1))} />
                </div>
                <div>
                  <div className="mb-2 text-sm text-white/70">Alarm: <span className="text-red-400 font-semibold">{alarmThreshold}</span></div>
                  <Slider value={[alarmThreshold]} min={1} max={100} step={1} onValueChange={(v) => setAlarmThreshold(Math.max(v[0], warningThreshold + 1))} />
                </div>
              </div>
            </div>
            <div className="border-t border-white/10" />
            <div>
              <div className="mb-3 flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-orange-400">
                <span className="h-2 w-2 rounded-full bg-orange-400" /> Sound RMS (g)
              </div>
              <div className="grid grid-cols-2 gap-6">
                <div>
                  <div className="mb-2 text-sm text-white/70">Warning: <span className="text-amber-300 font-semibold">{soundWarning.toFixed(1)} g</span></div>
                  <Slider value={[soundWarning * 10]} min={0} max={100} step={1} onValueChange={(v) => setSoundWarning(Math.min(v[0] / 10, soundAlarm - 0.1))} />
                  <div className="mt-1 flex justify-between text-xs text-white/40"><span>0</span><span>10 g</span></div>
                </div>
                <div>
                  <div className="mb-2 text-sm text-white/70">Alarm: <span className="text-red-400 font-semibold">{soundAlarm.toFixed(1)} g</span></div>
                  <Slider value={[soundAlarm * 10]} min={1} max={100} step={1} onValueChange={(v) => setSoundAlarm(Math.max(v[0] / 10, soundWarning + 0.1))} />
                  <div className="mt-1 flex justify-between text-xs text-white/40"><span>0</span><span>10 g</span></div>
                </div>
              </div>
            </div>
            <div className="border-t border-white/10" />
            <div>
              <div className="mb-3 flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-purple-400">
                <span className="h-2 w-2 rounded-full bg-purple-400" /> Vibration Accel (g)
              </div>
              <div className="grid grid-cols-2 gap-6">
                <div>
                  <div className="mb-2 text-sm text-white/70">Warning: <span className="text-amber-300 font-semibold">{vibWarning.toFixed(2)} g</span></div>
                  <Slider value={[vibWarning * 20]} min={0} max={100} step={1} onValueChange={(v) => setVibWarning(Math.min(v[0] / 20, vibAlarm - 0.05))} />
                  <div className="mt-1 flex justify-between text-xs text-white/40"><span>0</span><span>5 g</span></div>
                </div>
                <div>
                  <div className="mb-2 text-sm text-white/70">Alarm: <span className="text-red-400 font-semibold">{vibAlarm.toFixed(2)} g</span></div>
                  <Slider value={[vibAlarm * 20]} min={1} max={100} step={1} onValueChange={(v) => setVibAlarm(Math.max(v[0] / 20, vibWarning + 0.05))} />
                  <div className="mt-1 flex justify-between text-xs text-white/40"><span>0</span><span>5 g</span></div>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* ── Middle: Current Metrics + Quick Actions + Connection ── */}
      <div className="space-y-4">
        <Card className="border-white/10 bg-[#08111d] shadow-none">
          <CardHeader>
            <CardTitle className="text-[28px] font-semibold text-white">Current Metrics</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {[
              ["Sound RMS (g)", formatNumber(current.db, 2), Activity, null],
              ["Vib Accel (g)", formatNumber(current.vibAccel, 3), Waves, null],
              ["Vib Velocity", `${formatNumber(current.vibVelocity, 2)} mm/s`, Waves, null],
              ["Displacement", `${formatNumber(current.vibDisplacement, 1)} µm`, Waves, null],
              ["Dominant Freq", `${formatNumber(current.dominantFreq / 1000, 1)} kHz`, Radio, null],
              ["MachineIQ Score", `${formatNumber(current.score, 0)} / 100`, Zap, liveStatus],
              ["Data Points", `${chartData.length} / 300`, Gauge, null],
            ].map(([label, value, Icon, tag]) => (
              <div key={label} className="rounded-2xl border border-white/10 bg-white/5 p-5">
                <div className="flex items-center gap-4">
                  <div className="rounded-2xl bg-blue-500/10 p-4">
                    <Icon className="h-6 w-6 text-blue-400" />
                  </div>
                  <div className="flex-1">
                    <div className="text-sm uppercase tracking-[0.18em] text-white/55">{label}</div>
                    <div className="mt-2 text-[32px] font-semibold leading-none text-white">{value}</div>
                  </div>
                  {tag ? <Badge className={`border ${statusBadgeClass(tag)}`}>{tag}</Badge> : null}
                </div>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card className="border-white/10 bg-[#08111d] shadow-none">
          <CardHeader>
            <CardTitle className="text-[28px] font-semibold text-white">Quick Actions</CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-4 gap-4">
            <Button variant="outline" className="h-24 flex-col gap-2 rounded-2xl border-white/10 bg-white/5 text-white hover:bg-white/10" onClick={onRefresh}>
              <RefreshCw className="h-6 w-6" /> Refresh
            </Button>
            <Button variant="outline" className="h-24 flex-col gap-2 rounded-2xl border-white/10 bg-white/5 text-white hover:bg-white/10" onClick={onClear}>
              <Gauge className="h-6 w-6" /> Calibrate
            </Button>
            <Button variant="outline" className="h-24 flex-col gap-2 rounded-2xl border-white/10 bg-white/5 text-white hover:bg-white/10"
              onClick={() => exportCsv(chartData, `machineiq-${machineName}-${Date.now()}.csv`)}>
              <ClipboardList className="h-6 w-6" /> Report
            </Button>
            <Button className="h-24 flex-col gap-2 rounded-2xl bg-orange-500 text-white hover:bg-orange-400" onClick={onAcknowledge}>
              <AlertTriangle className="h-6 w-6" /> Acknowledge
            </Button>
          </CardContent>
        </Card>

        <Card className="border-white/10 bg-[#08111d] shadow-none">
          <CardHeader>
            <CardTitle className="text-[28px] font-semibold text-white">Connection Status</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 text-base text-white/85">
            <div className="flex items-center justify-between"><span>WebSocket</span><span>{connectionLabel}</span></div>
            <div className="flex items-center justify-between"><span>Backend</span><span>Responding</span></div>
            <div className="flex items-center justify-between"><span>Endpoint</span><span className="truncate pl-4 text-white/65">{wsUrl}</span></div>
            {errorMessage ? <div className="rounded-2xl border border-red-500/20 bg-red-500/10 p-4 text-sm text-red-300">{errorMessage}</div> : null}
          </CardContent>
        </Card>
      </div>

      {/* ── Right: Recent Events + Mini Spectrum ── */}
      <div className="space-y-4">
        <Card className="border-white/10 bg-[#08111d] shadow-none">
          <CardHeader className="flex-row items-center justify-between">
            <CardTitle className="text-[28px] font-semibold text-white">Recent Events</CardTitle>
            <Button variant="outline" className="border-white/10 bg-white/5 text-white hover:bg-white/10" onClick={onAcknowledge}>Clear</Button>
          </CardHeader>
          <CardContent className="space-y-6">
            {eventRows.slice(0, 4).map((event) => (
              <div key={event.id} className="border-l border-white/10 pl-4">
                <div className="flex items-center justify-between gap-3 text-sm text-white/65">
                  <span>{event.time}</span>
                  <Badge className={`border ${statusBadgeClass(event.status)}`}>{event.status}</Badge>
                </div>
                <div className="mt-3 text-xl font-medium text-white">{event.note}</div>
                {event.score ? <div className="mt-2 text-sm text-white/55">Score: {formatNumber(event.score, 1)}</div> : null}
              </div>
            ))}
            {eventRows.length === 0 && <div className="py-8 text-center text-white/40 text-sm">No events yet.</div>}
          </CardContent>
        </Card>

        <Card className="border-white/10 bg-[#08111d] shadow-none">
          <CardHeader>
            <CardTitle className="text-[28px] font-semibold text-white">Frequency Spectrum</CardTitle>
          </CardHeader>
          <CardContent className="h-[340px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={spectrumData}>
                <CartesianGrid stroke="#1c2a3a" />
                <XAxis dataKey="band" stroke="#8ca0bd" />
                <YAxis stroke="#8ca0bd" />
                <Tooltip contentStyle={{ backgroundColor: "#07101d", border: "1px solid #233044", borderRadius: 16 }} />
                <Bar dataKey="value" fill="#ff7a1a" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}