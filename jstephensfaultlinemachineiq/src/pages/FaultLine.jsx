import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Download, Activity, Radio, RefreshCw, Zap, Gauge, Waves, ChevronLeft } from "lucide-react";

import TrendsTab from "@/components/faultline/TrendsTab";
import VibrationTab from "@/components/faultline/VibrationTab";
import SpectrumTab from "@/components/faultline/SpectrumTab";
import EventsTab from "@/components/faultline/EventsTab";
import { formatNumber, statusBadgeClass, exportCsv, buildSpectrum, deriveEvent, getWsUrl } from "@/components/faultline/utils";

const MAX_POINTS = 300;
const MAX_EVENTS = 50;
const RECONNECT_MAX_MS = 10000;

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
  const [machineName] = useState(params.get("name") || "Frac Pump #1");
  const [assetId] = useState(params.get("assetId") || "FP-001");
  const [warningThreshold, setWarningThreshold] = useState(Number(params.get("warning")) || 50);
  const [alarmThreshold, setAlarmThreshold] = useState(Number(params.get("alarm")) || 80);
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
  const [activeTab, setActiveTab] = useState("trends");
  const [isPaused, setIsPaused] = useState(false);
  const [hiddenLines, setHiddenLines] = useState({});
  const isPausedRef = useRef(false);
  const wsRef = useRef(null);
  const reconnectTimerRef = useRef(null);
  const reconnectDelayRef = useRef(1000);
  const manualCloseRef = useRef(false);
  const lastStatusRef = useRef("SENSOR");

  const wsUrl = getWsUrl();
  const toggleLine = (key) => setHiddenLines((prev) => ({ ...prev, [key]: !prev[key] }));

  const deriveStatus = useCallback(
    (score, db, vibAccel) => {
      if (!Number.isFinite(score)) return "SENSOR";
      const soundStatus = db >= soundAlarm ? "ALARM" : db >= soundWarning ? "WARNING" : "NORMAL";
      const vibStatus = vibAccel >= vibAlarm ? "ALARM" : vibAccel >= vibWarning ? "WARNING" : "NORMAL";
      const scoreStatus = score >= alarmThreshold ? "ALARM" : score >= warningThreshold ? "WARNING" : "NORMAL";
      const rank = { NORMAL: 0, WARNING: 1, ALARM: 2 };
      return [soundStatus, vibStatus, scoreStatus].reduce((a, b) => rank[a] >= rank[b] ? a : b);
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

  const connect = useCallback(() => {
    if (typeof window === "undefined") return;
    try {
      setConnectionState("CONNECTING");
      setErrorMessage("");
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;
      ws.onopen = () => { reconnectDelayRef.current = 1000; setConnectionState("CONNECTED"); };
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
      ws.onerror = () => setErrorMessage("WebSocket error. Check backend availability and origin settings.");
      ws.onclose = () => {
        wsRef.current = null;
        if (manualCloseRef.current) { setConnectionState("DISCONNECTED"); return; }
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
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const chartData = history;
  const current = chartData[chartData.length - 1] || { db: 0, score: 0, dominantFreq: 0, vibAccel: 0, vibVelocity: 0, vibDisplacement: 0 };
  const spectrumData = useMemo(() => buildSpectrum(current.score, current.dominantFreq), [current.score, current.dominantFreq]);
  const liveStatus = connectionState === "CONNECTED" ? status : "SENSOR";
  const connectionLabel = { CONNECTED: "Connected", RECONNECTING: "Reconnecting", CONNECTING: "Connecting", DISCONNECTED: "Offline" }[connectionState] || "Offline";

  const handleRefresh = () => {
    manualCloseRef.current = true;
    if (reconnectTimerRef.current) window.clearTimeout(reconnectTimerRef.current);
    if (wsRef.current) wsRef.current.close();
    manualCloseRef.current = false;
    connect();
  };
  const handleAcknowledge = () => { setEvents([]); lastStatusRef.current = "SENSOR"; };
  const handleCalibrateHistory = () => setHistory([]);

  const tabProps = {
    chartData, spectrumData, current, liveStatus,
    warningThreshold, alarmThreshold, setWarningThreshold, setAlarmThreshold,
    soundWarning, soundAlarm, setSoundWarning, setSoundAlarm,
    vibWarning, vibAlarm, setVibWarning, setVibAlarm,
    hiddenLines, toggleLine,
    machineName, wsUrl, connectionLabel, errorMessage,
    eventRows: events,
    onRefresh: handleRefresh,
    onClear: handleCalibrateHistory,
    onAcknowledge: handleAcknowledge,
  };

  return (
    <div className="min-h-screen bg-[#030814] text-white">
      <div className="min-h-screen bg-[radial-gradient(circle_at_top,rgba(19,37,68,0.55),transparent_28%),linear-gradient(180deg,#02050b_0%,#06101d_35%,#040913_100%)] px-6 py-5">
        <div className="mx-auto max-w-[1680px] rounded-[28px] border border-cyan-400/10 bg-[#050b16] shadow-[0_0_60px_rgba(0,80,180,0.12)]">

          {/* ── Header ── */}
          <header className="border-b border-white/10 px-8 py-4">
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
              <div className="flex flex-col items-center gap-1.5">
                <img
                  src="https://media.base44.com/images/public/69e542c07fb41a19cf8b702b/4cc6d6b78_image.png"
                  alt="Faultline Systems"
                  className="h-18 w-auto object-contain"
                  crossOrigin="anonymous"
                />
                <h1 className="text-[28px] font-bold leading-tight tracking-[-0.02em] text-white whitespace-nowrap">
                  MachineIQ <span className="text-orange-500">Live Diagnostics</span>
                </h1>
              </div>
              <div className="flex justify-end">
                <div className="text-right">
                  <div className="flex items-center justify-end gap-2 text-[15px] font-medium text-emerald-400">
                    <span className="h-2.5 w-2.5 rounded-full bg-emerald-400 shrink-0" />
                    {connectionLabel}
                  </div>
                  <div className="mt-1 text-[11px] tracking-[0.22em] text-white/50 uppercase">Find The Fault · Fix The Flow · Own The Solution</div>
                </div>
              </div>
            </div>
          </header>

          {/* ── Top Metric Cards ── */}
          <section className="border-b border-white/10 px-8 py-4">
            <div className="grid grid-cols-7 gap-3">
              <TopMetricCard icon={Radio} label="Machine" value={machineName} subvalue={`Asset: ${assetId}`} />
              <TopMetricCard icon={Activity} label="Sound RMS (g)" value={formatNumber(current.db, 2)} subvalue="Acoustic" />
              <TopMetricCard icon={Waves} label="Vib Accel (g)" value={formatNumber(current.vibAccel, 3)} subvalue="Acceleration" />
              <TopMetricCard icon={Waves} label="Vib Velocity" value={`${formatNumber(current.vibVelocity, 2)} mm/s`} subvalue="ISO 10816" />
              <TopMetricCard icon={Gauge} label="Score" value={`${formatNumber(current.score, 0)} / 100`} badge={liveStatus} />
              <TopMetricCard icon={Zap} label="Status" value={<span className="truncate block max-w-[120px]">{liveStatus}</span>} />
              <Card className="border-white/10 bg-[#0b1220] shadow-none">
                <CardContent className="p-5">
                  <div className="text-sm uppercase tracking-[0.18em] text-white/55">Status Indicators</div>
                  <div className="mt-3 flex flex-col gap-2">
                    {[["NORMAL", "bg-emerald-400"], ["WARNING", "bg-amber-400"], ["ALARM", "bg-red-500"], ["SENSOR", "bg-blue-500"]].map(([label, color]) => (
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

          {/* ── Tab Bar ── */}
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
                <Button className="rounded-2xl border border-white/10 bg-white/5 text-white hover:bg-white/10"
                  onClick={() => exportCsv(chartData, `machineiq-${machineName}-${Date.now()}.csv`)}>
                  <Download className="mr-2 h-4 w-4" /> Export CSV
                </Button>
                <Button
                  className={`rounded-2xl text-white ${isPaused ? "bg-emerald-600 hover:bg-emerald-500" : "bg-orange-500 hover:bg-orange-400"}`}
                  onClick={() => { const next = !isPausedRef.current; isPausedRef.current = next; setIsPaused(next); }}
                >
                  {isPaused ? "Resume" : "Pause"}
                </Button>
                <Button variant="outline" className="rounded-2xl border-white/10 bg-white/5 text-white hover:bg-white/10" onClick={handleRefresh}>
                  <RefreshCw className="mr-2 h-4 w-4" /> Refresh
                </Button>
              </div>
            </div>
          </section>

          {/* ── Tab Content ── */}
          <main className="p-8">
            {activeTab === "trends"    && <TrendsTab    {...tabProps} />}
            {activeTab === "vibration" && <VibrationTab chartData={chartData} current={current} />}
            {activeTab === "spectrum"  && <SpectrumTab  spectrumData={spectrumData} current={current} liveStatus={liveStatus} />}
            {activeTab === "events"    && <EventsTab    eventRows={events} machineName={machineName} onAcknowledge={handleAcknowledge} />}
          </main>

        </div>
      </div>
    </div>
  );
}