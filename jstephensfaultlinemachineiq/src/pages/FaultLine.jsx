import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Slider } from "@/components/ui/slider";
import { Download, Activity, Radio, RefreshCw, Zap, Gauge, AlertTriangle, ClipboardList, Wifi, Waves, ChevronLeft } from "lucide-react";
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, ReferenceLine, BarChart, Bar } from "recharts";

const MAX_POINTS = 300;
const MAX_EVENTS = 50;
const RECONNECT_MAX_MS = 10000;

function getWsUrl() {
  const envUrl = (import.meta?.env?.VITE_WS_URL || "").trim();
  if (envUrl) return envUrl;
  if (typeof window !== "undefined") {
    const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
    return `${protocol}//localhost:8000/ws`;
  }
  return "ws://localhost:8000/ws";
}

function formatNumber(value, digits = 1) {
  const num = Number(value);
  return Number.isFinite(num) ? num.toFixed(digits) : digits === 0 ? "0" : "0.0";
}

function exportCsv(rows, fileName) {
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

function buildSpectrum(score, dominantFreq) {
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

function deriveEvent(status, row, machineName) {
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

function HeaderLogo() {
  return (
    <div className="flex flex-col items-center gap-3">
      <img
        src="https://media.base44.com/images/public/69e542c07fb41a19cf8b702b/8bb54374d_DEFE62EA-EB80-4572-BCB9-D41147350D82.png"
        alt="Faultline Systems"
        className="h-[64px] w-auto object-contain"
        crossOrigin="anonymous"
      />
      <h1 className="text-[46px] font-semibold leading-none tracking-[-0.03em] text-white">
        MachineIQ <span className="text-orange-500">Live Diagnostics</span>
      </h1>
    </div>
  );
}

function statusBadgeClass(status) {
  if (status === "ALARM") return "border-red-500/30 bg-red-500/15 text-red-300";
  if (status === "WARNING") return "border-amber-500/30 bg-amber-500/15 text-amber-300";
  if (status === "SENSOR") return "border-sky-500/30 bg-sky-500/15 text-sky-300";
  return "border-emerald-500/30 bg-emerald-500/15 text-emerald-300";
}

function TopMetricCard({ icon: Icon, label, value, subvalue, badge }) {
  return (
    <Card className="border-white/10 bg-[#0b1220] shadow-none">
      <CardContent className="flex items-center gap-3 p-4">
        <div className="rounded-xl bg-blue-500/10 p-3 shrink-0">
          <Icon className="h-5 w-5 text-blue-400" />
        </div>
        <div className="min-w-0">
          <div className="text-xs uppercase tracking-[0.15em] text-white/55">{label}</div>
          <div className="mt-1 text-[15px] font-semibold leading-tight text-white truncate">{value}</div>
          {subvalue ? <div className="mt-1 text-xs text-white/65">{subvalue}</div> : null}
          {badge ? <Badge className={`mt-1 border text-xs ${statusBadgeClass(badge)}`}>{badge}</Badge> : null}
        </div>
      </CardContent>
    </Card>
  );
}

export default function FaultLineApp() {
  const navigate = useNavigate();
  const params = new URLSearchParams(window.location.search);
  const [machineName, setMachineName] = useState(params.get("name") || "Frac Pump #1");
  const [assetId, setAssetId] = useState(params.get("assetId") || "FP-001");
  const [warningThreshold, setWarningThreshold] = useState(Number(params.get("warning")) || 50);
  const [alarmThreshold, setAlarmThreshold] = useState(Number(params.get("alarm")) || 80);
  // Separate per-signal thresholds
  const [soundWarning, setSoundWarning] = useState(3.5);
  const [soundAlarm, setSoundAlarm] = useState(5.0);
  const [vibWarning, setVibWarning] = useState(1.5);
  const [vibAlarm, setVibAlarm] = useState(2.5);
  const [history, setHistory] = useState([]);
  const [events, setEvents] = useState([]);
  const [status, setStatus] = useState("SENSOR");
  const [connectionState, setConnectionState] = useState("CONNECTING");
  const [lastMessageAt, setLastMessageAt] = useState(null);
  const [errorMessage, setErrorMessage] = useState("");
  const [useDemoData, setUseDemoData] = useState(false);
  const [activeTab, setActiveTab] = useState("trends");
  const [eventsCleared, setEventsCleared] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const isPausedRef = useRef(false);
  const [hiddenLines, setHiddenLines] = useState({});

  const toggleLine = (key) => setHiddenLines((prev) => ({ ...prev, [key]: !prev[key] }));

  const wsRef = useRef(null);
  const reconnectTimerRef = useRef(null);
  const reconnectDelayRef = useRef(1000);
  const manualCloseRef = useRef(false);
  const demoTimerRef = useRef(null);
  const lastStatusRef = useRef("SENSOR");
  const useDemoDataRef = useRef(false);

  const wsUrl = getWsUrl();

  const deriveStatus = useCallback(
    (score, db, vibAccel) => {
      if (!Number.isFinite(score)) return "SENSOR";
      // Check per-signal thresholds — highest severity wins
      const soundStatus = db >= soundAlarm ? "ALARM" : db >= soundWarning ? "WARNING" : "NORMAL";
      const vibStatus = vibAccel >= vibAlarm ? "ALARM" : vibAccel >= vibWarning ? "WARNING" : "NORMAL";
      const scoreStatus = score >= alarmThreshold ? "ALARM" : score >= warningThreshold ? "WARNING" : "NORMAL";
      const rank = { NORMAL: 0, WARNING: 1, ALARM: 2 };
      const worst = [soundStatus, vibStatus, scoreStatus].reduce((a, b) => rank[a] >= rank[b] ? a : b);
      return worst;
    },
    [alarmThreshold, warningThreshold, soundWarning, soundAlarm, vibWarning, vibAlarm]
  );

  const appendRow = useCallback(
    (row) => {
      if (isPausedRef.current) return;
      const nextStatus = deriveStatus(row.score, row.db, row.vibAccel);
      setLastMessageAt(row.timestamp);
      setStatus(nextStatus);
      setHistory((prev) => [...prev, row].slice(-MAX_POINTS));

      if (lastStatusRef.current !== nextStatus) {
        setEvents((prev) => [deriveEvent(nextStatus, row, machineName), ...prev].slice(0, MAX_EVENTS));
        lastStatusRef.current = nextStatus;
      }
    },
    [deriveStatus, machineName]
  );

  const stopDemoMode = useCallback(() => {
    if (demoTimerRef.current) {
      window.clearInterval(demoTimerRef.current);
      demoTimerRef.current = null;
    }
    useDemoDataRef.current = false;
    setUseDemoData(false);
  }, []);

  const startDemoMode = useCallback(() => {
    stopDemoMode();
    useDemoDataRef.current = true;
    setUseDemoData(true);
    setConnectionState("DEMO");
    setErrorMessage("");

    demoTimerRef.current = window.setInterval(() => {
      const now = new Date();
      const score = 34 + Math.random() * 22 + (Math.random() > 0.88 ? 35 : 0);
      const db = 2.6 + score * 0.035 + Math.random() * 0.5;
      const dominantFreq = 8000 + score * 85 + Math.random() * 500;
      const vibAccel = 0.8 + score * 0.018 + Math.random() * 0.3;
      const vibVelocity = 1.2 + score * 0.04 + Math.random() * 0.5;
      const vibDisplacement = 10 + score * 0.25 + Math.random() * 5;
      appendRow({
        timestamp: now.toISOString(),
        time: now.toLocaleTimeString(),
        db: Number(db.toFixed(2)),
        score: Number(score.toFixed(0)),
        dominantFreq: Number(dominantFreq.toFixed(0)),
        vibAccel: Number(vibAccel.toFixed(3)),
        vibVelocity: Number(vibVelocity.toFixed(2)),
        vibDisplacement: Number(vibDisplacement.toFixed(1)),
      });
    }, 1000);
  }, [appendRow, stopDemoMode]);

  const connect = useCallback(() => {
    if (typeof window === "undefined" || useDemoDataRef.current) return;

    try {
      setConnectionState("CONNECTING");
      setErrorMessage("");
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        reconnectDelayRef.current = 1000;
        setConnectionState("CONNECTED");
      };

      ws.onmessage = (event) => {
        const data = JSON.parse(event.data);
        const now = new Date();
        appendRow({
          timestamp: now.toISOString(),
          time: now.toLocaleTimeString(),
          db: Number(data.db ?? 0),
          score: Number(data.score ?? 0),
          dominantFreq: Number(data.dominantFreq ?? 0),
          vibAccel: Number(data.vibAccel ?? 0),
          vibVelocity: Number(data.vibVelocity ?? 0),
          vibDisplacement: Number(data.vibDisplacement ?? 0),
        });
      };

      ws.onerror = () => {
        setErrorMessage("WebSocket error. Check backend availability and origin settings.");
      };

      ws.onclose = () => {
        wsRef.current = null;
        if (manualCloseRef.current || useDemoDataRef.current) {
          setConnectionState("DISCONNECTED");
          return;
        }
        setConnectionState("RECONNECTING");
        setStatus("SENSOR");
        reconnectTimerRef.current = window.setTimeout(() => {
          reconnectDelayRef.current = Math.min(reconnectDelayRef.current * 2, RECONNECT_MAX_MS);
          connect();
        }, reconnectDelayRef.current);
      };
    } catch (error) {
      setConnectionState("DISCONNECTED");
      setErrorMessage(error instanceof Error ? error.message : "Unable to initialize WebSocket connection.");
    }
  }, [appendRow, wsUrl]);

  useEffect(() => {
    manualCloseRef.current = false;
    connect();

    return () => {
      manualCloseRef.current = true;
      if (reconnectTimerRef.current) window.clearTimeout(reconnectTimerRef.current);
      if (wsRef.current) wsRef.current.close();
      stopDemoMode();
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const chartData = useMemo(() => {
    if (history.length) return history;
    return Array.from({ length: 24 }, (_, i) => {
      const score = 30 + Math.random() * 40 + (i > 15 ? 10 : 0);
      return {
        time: `12:${String(44 + Math.floor(i / 4)).padStart(2, "0")}:${String((i % 4) * 15).padStart(2, "0")}`,
        db: Number((2.7 + Math.random() * 1.6 + (i > 16 ? 0.4 : 0)).toFixed(2)),
        score: Number(score.toFixed(0)),
        dominantFreq: 12400,
        vibAccel: Number((0.8 + score * 0.018 + Math.random() * 0.3).toFixed(3)),
        vibVelocity: Number((1.2 + score * 0.04 + Math.random() * 0.5).toFixed(2)),
        vibDisplacement: Number((10 + score * 0.25 + Math.random() * 5).toFixed(1)),
      };
    });
  }, [history]);

  const current = chartData[chartData.length - 1] || { db: 3.24, score: 42, dominantFreq: 12400 };
  const spectrumData = useMemo(() => buildSpectrum(current.score, current.dominantFreq), [current.score, current.dominantFreq]);

  const liveStatus = connectionState === "CONNECTED" || connectionState === "DEMO" ? status : "SENSOR";
  const connectionLabel = connectionState === "CONNECTED" || connectionState === "DEMO"
    ? "Connected"
    : connectionState === "RECONNECTING"
    ? "Reconnecting"
    : connectionState === "CONNECTING"
    ? "Connecting"
    : "Offline";

  const eventRows = useMemo(() => {
    if (events.length) return events;
    if (eventsCleared) return [];
    return [
      { id: "1", time: "12:48:10 PM", machine: machineName, status: "NORMAL", score: 42, note: "Condition returned inside target range" },
      { id: "2", time: "12:46:52 PM", machine: machineName, status: "WARNING", score: 52.3, note: "MachineIQ warning threshold exceeded" },
      { id: "3", time: "12:45:18 PM", machine: machineName, status: "NORMAL", score: 39.1, note: "Condition returned inside target range" },
      { id: "4", time: "12:44:03 PM", machine: machineName, status: "SENSOR", score: 0, note: "Telemetry connection established" },
    ];
  }, [events, eventsCleared, machineName]);

  return (
    <div className="min-h-screen bg-[#030814] text-white">
      <div className="min-h-screen bg-[radial-gradient(circle_at_top,rgba(19,37,68,0.55),transparent_28%),linear-gradient(180deg,#02050b_0%,#06101d_35%,#040913_100%)] px-6 py-5">
        <div className="mx-auto max-w-[1680px] rounded-[28px] border border-cyan-400/10 bg-[#050b16] shadow-[0_0_60px_rgba(0,80,180,0.12)]">
          <header className="border-b border-white/10 px-8 pb-5 pt-4">
            <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-6">
              <div className="flex items-center gap-4">
                <button
                  onClick={() => navigate("/")}
                  className="flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm text-white/70 hover:bg-white/10 hover:text-white transition-all"
                >
                  <ChevronLeft className="h-4 w-4" /> Fleet
                </button>
                <div className="text-[18px] font-semibold text-white/90 inline-flex items-center gap-2">
                  <Activity className="h-5 w-5 text-white/85" />
                  {lastMessageAt ? new Date(lastMessageAt).toLocaleTimeString() : new Date().toLocaleTimeString()}
                </div>
              </div>

              <HeaderLogo />

              <div className="flex items-center justify-end gap-4">
                <div className="text-right">
                  <div className="inline-flex items-center gap-2 text-[20px] font-medium text-emerald-400">
                    <span className="h-3 w-3 rounded-full bg-emerald-400" />
                    {connectionLabel}
                  </div>
                  <div className="mt-1 text-[14px] tracking-[0.18em] text-white/70">PREDICT • PREVENT • PERFORM</div>
                </div>
              </div>
            </div>
          </header>

          <section className="border-b border-white/10 px-8 py-4">
            <div className="grid grid-cols-7 gap-3">
              <TopMetricCard icon={Radio} label="Machine" value={machineName} subvalue={`Asset: ${assetId}`} />
              <TopMetricCard icon={Activity} label="Sound RMS (g)" value={formatNumber(current.db, 2)} subvalue="Acoustic" />
              <TopMetricCard icon={Waves} label="Vib Accel (g)" value={formatNumber(current.vibAccel, 3)} subvalue="Acceleration" />
              <TopMetricCard icon={Waves} label="Vib Velocity" value={`${formatNumber(current.vibVelocity, 2)} mm/s`} subvalue="ISO 10816" />
              <TopMetricCard icon={Gauge} label="Score" value={`${formatNumber(current.score, 0)} / 100`} badge={liveStatus === "SENSOR" ? "SENSOR" : liveStatus} />
              <TopMetricCard icon={Zap} label="Status" value={<span className="truncate block max-w-[120px]">{liveStatus}</span>} />
              <Card className="border-white/10 bg-[#0b1220] shadow-none">
                <CardContent className="p-5">
                  <div className="text-sm uppercase tracking-[0.18em] text-white/55">Status Indicators</div>
                  <div className="mt-3 flex flex-col gap-2">
                    {[
                      ["NORMAL", "bg-emerald-400"],
                      ["WARNING", "bg-amber-400"],
                      ["ALARM", "bg-red-500"],
                      ["SENSOR", "bg-blue-500"],
                    ].map(([label, color]) => (
                      <div key={label} className="flex items-center gap-3">
                        <div className={`h-4 w-4 rounded-full shrink-0 ${color}`} />
                        <div className="text-xs font-medium tracking-[0.12em] text-white/80">{label}</div>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            </div>
          </section>

          <section className="border-b border-white/10 px-8 py-3">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-6 text-lg font-medium">
                {[["trends", "Live Trends"], ["vibration", "Vibration"], ["spectrum", "Spectrum"], ["events", "Events"]].map(([key, label]) => (
                  <button
                    key={key}
                    onClick={() => setActiveTab(key)}
                    className={activeTab === key ? "border-b-2 border-orange-500 px-1 py-2 text-white" : "px-1 py-2 text-white/65 hover:text-white/90"}
                  >{label}</button>
                ))}
              </div>
              <div className="flex items-center gap-3">
                <Button
                  className="rounded-2xl border border-white/10 bg-white/5 text-white hover:bg-white/10"
                  onClick={() => exportCsv(chartData, `machineiq-${machineName}-${Date.now()}.csv`)}
                >
                  <Download className="mr-2 h-4 w-4" /> Export CSV
                </Button>
                <Button
                  className={`rounded-2xl text-white ${isPaused ? "bg-emerald-600 hover:bg-emerald-500" : "bg-orange-500 hover:bg-orange-400"}`}
                  onClick={() => {
                    const next = !isPausedRef.current;
                    isPausedRef.current = next;
                    setIsPaused(next);
                  }}
                >
                  {isPaused ? "Resume" : "Pause"}
                </Button>
                <Button
                  variant="outline"
                  className="rounded-2xl border-white/10 bg-white/5 text-white hover:bg-white/10"
                  onClick={() => {
                    stopDemoMode();
                    manualCloseRef.current = true;
                    if (reconnectTimerRef.current) window.clearTimeout(reconnectTimerRef.current);
                    if (wsRef.current) wsRef.current.close();
                    manualCloseRef.current = false;
                    connect();
                  }}
                >
                  <RefreshCw className="mr-2 h-4 w-4" /> Refresh
                </Button>
                <button
                  onClick={() => {
                    if (useDemoDataRef.current) {
                      stopDemoMode();
                      setTimeout(() => connect(), 0);
                    } else {
                      if (wsRef.current) {
                        manualCloseRef.current = true;
                        wsRef.current.close();
                        wsRef.current = null;
                        manualCloseRef.current = false;
                      }
                      if (reconnectTimerRef.current) {
                        window.clearTimeout(reconnectTimerRef.current);
                        reconnectTimerRef.current = null;
                      }
                      startDemoMode();
                    }
                  }}
                  className="rounded-2xl border border-white/10 bg-white/5 px-4 py-2 text-sm font-medium text-white"
                >
                  Demo Data: <span className="ml-1 text-orange-400">{useDemoData ? "On" : "Off"}</span>
                </button>
              </div>
            </div>
          </section>

          <main className="p-8">

            {/* ── LIVE TRENDS TAB ── */}
            {activeTab === "trends" && (
              <div className="grid grid-cols-[1.2fr_0.9fr_0.42fr] gap-4">
                <div className="space-y-4">
                  <Card className="border-white/10 bg-[#08111d] shadow-none">
                    <CardHeader>
                      <CardTitle className="text-[34px] font-semibold text-white">Sound & Vibration Trends</CardTitle>
                      <div className="mt-2 flex flex-wrap gap-4 text-sm">
                        {[
                          { key: "db", label: "Sound RMS (g)", dot: true, color: "bg-orange-500" },
                          { key: "vibAccel", label: "Vib Accel (g)", dot: true, color: "bg-purple-400" },
                          { key: "score", label: "Score (0-100)", dot: true, color: "bg-blue-500" },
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
                        <span className="flex items-center gap-2 text-white/70"><span className="h-[2px] w-8 bg-orange-300 inline-block" style={{borderTop: "2px dotted"}} /> Sound Alarm ({soundAlarm.toFixed(1)}g)</span>
                        <span className="flex items-center gap-2 text-white/70"><span className="h-[2px] w-8 bg-purple-300 inline-block" style={{borderTop: "2px dotted"}} /> Vib Alarm ({vibAlarm.toFixed(2)}g)</span>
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
                      {/* MachineIQ Score */}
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

                      {/* Sound */}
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

                      {/* Vibration */}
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
                      <Button variant="outline" className="h-24 flex-col gap-2 rounded-2xl border-white/10 bg-white/5 text-white hover:bg-white/10"
                        onClick={() => {
                          stopDemoMode();
                          manualCloseRef.current = true;
                          if (reconnectTimerRef.current) window.clearTimeout(reconnectTimerRef.current);
                          if (wsRef.current) wsRef.current.close();
                          manualCloseRef.current = false;
                          connect();
                        }}>
                        <RefreshCw className="h-6 w-6" /> Refresh
                      </Button>
                      <Button variant="outline" className="h-24 flex-col gap-2 rounded-2xl border-white/10 bg-white/5 text-white hover:bg-white/10"
                        onClick={() => setHistory([])}>
                        <Gauge className="h-6 w-6" /> Calibrate
                      </Button>
                      <Button variant="outline" className="h-24 flex-col gap-2 rounded-2xl border-white/10 bg-white/5 text-white hover:bg-white/10"
                        onClick={() => exportCsv(chartData, `machineiq-${machineName}-${Date.now()}.csv`)}>
                        <ClipboardList className="h-6 w-6" /> Report
                      </Button>
                      <Button className="h-24 flex-col gap-2 rounded-2xl bg-orange-500 text-white hover:bg-orange-400"
                        onClick={() => { setEvents([]); setEventsCleared(true); lastStatusRef.current = "SENSOR"; }}>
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
                      <div className="flex items-center justify-between"><span>Demo Mode</span><span>{useDemoData ? "On" : "Off"}</span></div>
                      <div className="flex items-center justify-between"><span>Endpoint</span><span className="truncate pl-4 text-white/65">{useDemoData ? "Internal demo stream" : wsUrl}</span></div>
                      {errorMessage ? <div className="rounded-2xl border border-red-500/20 bg-red-500/10 p-4 text-sm text-red-300">{errorMessage}</div> : null}
                    </CardContent>
                  </Card>
                </div>

                <div className="space-y-4">
                  <Card className="border-white/10 bg-[#08111d] shadow-none">
                    <CardHeader className="flex-row items-center justify-between">
                      <CardTitle className="text-[28px] font-semibold text-white">Recent Events</CardTitle>
                      <Button variant="outline" className="border-white/10 bg-white/5 text-white hover:bg-white/10" onClick={() => { setEvents([]); setEventsCleared(true); }}>Clear</Button>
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
            )}

            {/* ── VIBRATION TAB ── */}
            {activeTab === "vibration" && (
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
            )}

            {/* ── SPECTRUM TAB ── */}
            {activeTab === "spectrum" && (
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
            )}

            {/* ── EVENTS TAB ── */}
            {activeTab === "events" && (
              <div className="grid grid-cols-[1fr_320px] gap-4">
                <Card className="border-white/10 bg-[#08111d] shadow-none">
                  <CardHeader className="flex-row items-center justify-between">
                    <div>
                      <CardTitle className="text-[34px] font-semibold text-white">Event Log</CardTitle>
                      <div className="mt-2 text-base text-white/55">{eventRows.length} events recorded</div>
                    </div>
                    <div className="flex gap-3">
                      <Button variant="outline" className="border-white/10 bg-white/5 text-white hover:bg-white/10"
                        onClick={() => exportCsv(eventRows, `machineiq-events-${Date.now()}.csv`)}>
                        <Download className="mr-2 h-4 w-4" /> Export
                      </Button>
                      <Button variant="outline" className="border-white/10 bg-white/5 text-white hover:bg-white/10"
                        onClick={() => { setEvents([]); setEventsCleared(true); lastStatusRef.current = "SENSOR"; }}>
                        Clear All
                      </Button>
                    </div>
                  </CardHeader>
                  <CardContent className="max-h-[620px] overflow-y-auto space-y-3 pr-2">
                    {eventRows.map((event) => (
                      <div key={event.id} className="rounded-2xl border border-white/10 bg-white/5 p-5">
                        <div className="flex items-start justify-between gap-4">
                          <div className="flex-1">
                            <div className="flex items-center gap-3 text-sm text-white/55">
                              <span>{event.time}</span>
                              <span>•</span>
                              <span>{event.machine}</span>
                            </div>
                            <div className="mt-2 text-lg font-medium text-white">{event.note}</div>
                            {event.score > 0 ? (
                              <div className="mt-2 flex gap-4 text-sm text-white/55">
                                <span>Score: <span className="text-white/80">{formatNumber(event.score, 1)}</span></span>
                                <span>RMS: <span className="text-white/80">{formatNumber(event.db, 2)} g</span></span>
                              </div>
                            ) : null}
                          </div>
                          <Badge className={`border shrink-0 ${statusBadgeClass(event.status)}`}>{event.status}</Badge>
                        </div>
                      </div>
                    ))}
                    {eventRows.length === 0 && (
                      <div className="py-16 text-center text-white/40">No events recorded yet.</div>
                    )}
                  </CardContent>
                </Card>

                <div className="space-y-4">
                  <Card className="border-white/10 bg-[#08111d] shadow-none">
                    <CardHeader>
                      <CardTitle className="text-[22px] font-semibold text-white">Event Summary</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-3">
                      {[["NORMAL", "emerald"], ["WARNING", "amber"], ["ALARM", "red"], ["SENSOR", "sky"]].map(([s, color]) => {
                        const count = eventRows.filter((e) => e.status === s).length;
                        return (
                          <div key={s} className="flex items-center justify-between rounded-xl border border-white/10 bg-white/5 px-4 py-3">
                            <Badge className={`border ${statusBadgeClass(s)}`}>{s}</Badge>
                            <span className="text-lg font-semibold text-white">{count}</span>
                          </div>
                        );
                      })}
                    </CardContent>
                  </Card>
                  <Card className="border-white/10 bg-[#08111d] shadow-none">
                    <CardHeader>
                      <CardTitle className="text-[22px] font-semibold text-white">Quick Actions</CardTitle>
                    </CardHeader>
                    <CardContent className="grid grid-cols-2 gap-3">
                      <Button variant="outline" className="h-20 flex-col gap-2 rounded-2xl border-white/10 bg-white/5 text-white hover:bg-white/10"
                        onClick={() => exportCsv(eventRows, `machineiq-events-${Date.now()}.csv`)}>
                        <Download className="h-5 w-5" /> Export
                      </Button>
                      <Button className="h-20 flex-col gap-2 rounded-2xl bg-orange-500 text-white hover:bg-orange-400"
                        onClick={() => { setEvents([]); setEventsCleared(true); lastStatusRef.current = "SENSOR"; }}>
                        <AlertTriangle className="h-5 w-5" /> Acknowledge
                      </Button>
                    </CardContent>
                  </Card>
                </div>
              </div>
            )}

          </main>
        </div>
      </div>
    </div>
  );
}