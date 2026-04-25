import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Plus, Activity, ChevronLeft, Pencil, Trash2 } from "lucide-react";
import FleetMachineCard from "@/components/FleetMachineCard";

const DEFAULT_MACHINES = [
  { id: "1", name: "Frac Pump #1", assetId: "FP-001", location: "Pad A", warningThreshold: 50, alarmThreshold: 80, scoreOffset: 10 },
  { id: "2", name: "Frac Pump #2", assetId: "FP-002", location: "Pad A", warningThreshold: 50, alarmThreshold: 80, scoreOffset: 30 },
  { id: "3", name: "Blender Unit #1", assetId: "BU-001", location: "Pad B", warningThreshold: 45, alarmThreshold: 75, scoreOffset: 0 },
  { id: "4", name: "Sand Conveyor", assetId: "SC-001", location: "Pad B", warningThreshold: 50, alarmThreshold: 80, scoreOffset: 55 },
  { id: "5", name: "Hydration Unit", assetId: "HU-001", location: "Pad C", warningThreshold: 40, alarmThreshold: 70, scoreOffset: 15 },
  { id: "6", name: "Missile Manifold", assetId: "MM-001", location: "Pad C", warningThreshold: 50, alarmThreshold: 80, scoreOffset: 5 },
];

function HeaderLogo() {
  return (
    <div className="flex flex-col items-center gap-3">
      <img
        src="https://media.base44.com/images/public/69e542c07fb41a19cf8b702b/8bb54374d_DEFE62EA-EB80-4572-BCB9-D41147350D82.png"
        alt="Faultline Systems"
        className="h-[56px] w-auto object-contain"
        crossOrigin="anonymous"
      />
      <h1 className="text-[40px] font-semibold leading-none tracking-[-0.03em] text-white">
        MachineIQ <span className="text-orange-500">Fleet Overview</span>
      </h1>
    </div>
  );
}

// Edit machine modal
function EditMachineModal({ machine, onSave, onClose }) {
  const [form, setForm] = useState({ ...machine });
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-2xl border border-white/10 bg-[#08111d] p-6 shadow-2xl">
        <h2 className="mb-5 text-xl font-semibold text-white">Edit Machine</h2>
        <div className="space-y-3">
          {[["name", "Machine Name"], ["assetId", "Asset ID"], ["location", "Location / Pad"]].map(([key, label]) => (
            <div key={key}>
              <div className="mb-1 text-xs uppercase tracking-wider text-white/50">{label}</div>
              <input
                value={form[key]}
                onChange={(e) => set(key, e.target.value)}
                className="w-full rounded-xl border border-white/10 bg-white/5 px-4 py-2 text-white placeholder-white/30 focus:border-orange-500/50 focus:outline-none"
              />
            </div>
          ))}
          <div className="grid grid-cols-2 gap-3">
            {[["warningThreshold", "Warning Threshold"], ["alarmThreshold", "Alarm Threshold"]].map(([key, label]) => (
              <div key={key}>
                <div className="mb-1 text-xs uppercase tracking-wider text-white/50">{label}</div>
                <input
                  type="number"
                  min={0} max={100}
                  value={form[key]}
                  onChange={(e) => set(key, Number(e.target.value))}
                  className="w-full rounded-xl border border-white/10 bg-white/5 px-4 py-2 text-white focus:border-orange-500/50 focus:outline-none"
                />
              </div>
            ))}
          </div>
        </div>
        <div className="mt-5 flex gap-3 justify-end">
          <Button variant="outline" className="border-white/10 bg-white/5 text-white hover:bg-white/10" onClick={onClose}>Cancel</Button>
          <Button
            className="bg-orange-500 text-white hover:bg-orange-400"
            onClick={() => { onSave(form); onClose(); }}
          >Save Changes</Button>
        </div>
      </div>
    </div>
  );
}

// Simple add machine modal
function AddMachineModal({ onAdd, onClose }) {
  const [form, setForm] = useState({ name: "", assetId: "", location: "", warningThreshold: 50, alarmThreshold: 80 });
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-2xl border border-white/10 bg-[#08111d] p-6 shadow-2xl">
        <h2 className="mb-5 text-xl font-semibold text-white">Add New Machine</h2>
        <div className="space-y-3">
          {[["name", "Machine Name", "text"], ["assetId", "Asset ID", "text"], ["location", "Location / Pad", "text"]].map(([key, label]) => (
            <div key={key}>
              <div className="mb-1 text-xs uppercase tracking-wider text-white/50">{label}</div>
              <input
                value={form[key]}
                onChange={(e) => set(key, e.target.value)}
                className="w-full rounded-xl border border-white/10 bg-white/5 px-4 py-2 text-white placeholder-white/30 focus:border-orange-500/50 focus:outline-none"
                placeholder={label}
              />
            </div>
          ))}
          <div className="grid grid-cols-2 gap-3">
            {[["warningThreshold", "Warning Threshold"], ["alarmThreshold", "Alarm Threshold"]].map(([key, label]) => (
              <div key={key}>
                <div className="mb-1 text-xs uppercase tracking-wider text-white/50">{label}</div>
                <input
                  type="number"
                  min={0} max={100}
                  value={form[key]}
                  onChange={(e) => set(key, Number(e.target.value))}
                  className="w-full rounded-xl border border-white/10 bg-white/5 px-4 py-2 text-white focus:border-orange-500/50 focus:outline-none"
                />
              </div>
            ))}
          </div>
        </div>
        <div className="mt-5 flex gap-3 justify-end">
          <Button variant="outline" className="border-white/10 bg-white/5 text-white hover:bg-white/10" onClick={onClose}>Cancel</Button>
          <Button
            className="bg-orange-500 text-white hover:bg-orange-400"
            onClick={() => {
              if (!form.name.trim()) return;
              onAdd({ ...form, id: `${Date.now()}`, scoreOffset: Math.random() * 40 });
              onClose();
            }}
          >Add Machine</Button>
        </div>
      </div>
    </div>
  );
}

export default function FleetOverview() {
  const navigate = useNavigate();
  const [machines, setMachines] = useState(DEFAULT_MACHINES);
  const [showAdd, setShowAdd] = useState(false);
  const [editingMachine, setEditingMachine] = useState(null);
  const [lastDiagnosticsUrl, setLastDiagnosticsUrl] = useState(null);

  useEffect(() => {
    const saved = sessionStorage.getItem("lastDiagnosticsUrl");
    if (saved) setLastDiagnosticsUrl(saved);
  }, []);

  const handleEdit = (machine) => setEditingMachine(machine);

  const handleSaveEdit = (updated) => {
    setMachines((prev) => prev.map((m) => m.id === updated.id ? updated : m));
  };

  const handleDelete = (id) => {
    setMachines((prev) => prev.filter((m) => m.id !== id));
  };

  const handleSelect = (machine) => {
    const url = `/diagnostics?id=${machine.id}&name=${encodeURIComponent(machine.name)}&assetId=${encodeURIComponent(machine.assetId)}&warning=${machine.warningThreshold}&alarm=${machine.alarmThreshold}`;
    sessionStorage.setItem("lastDiagnosticsUrl", url);
    navigate(url);
  };

  return (
    <div className="min-h-screen bg-[#030814] text-white">
      <div className="min-h-screen bg-[radial-gradient(circle_at_top,rgba(19,37,68,0.55),transparent_28%),linear-gradient(180deg,#02050b_0%,#06101d_35%,#040913_100%)] px-6 py-5">
        <div className="mx-auto max-w-[1680px] rounded-[28px] border border-cyan-400/10 bg-[#050b16] shadow-[0_0_60px_rgba(0,80,180,0.12)]">

          {/* Header */}
          <header className="border-b border-white/10 px-8 pb-5 pt-4">
            <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-6">
              <div className="flex items-center gap-2 text-[18px] font-semibold text-white/90">
                <Activity className="h-5 w-5 text-white/85" />
                {new Date().toLocaleTimeString()}
              </div>
              <HeaderLogo />
              <div className="flex justify-end">
                <div className="text-right">
                  <div className="text-[14px] tracking-[0.18em] text-white/70">PREDICT • PREVENT • PERFORM</div>
                  <div className="mt-1 text-sm text-white/50">{machines.length} machines monitored</div>
                </div>
              </div>
            </div>
          </header>

          {/* Toolbar */}
          <div className="flex items-center justify-between border-b border-white/10 px-8 py-3">
            <div className="flex items-center gap-3">
              <div className="text-base font-medium text-white/70">
                Select a machine to view full diagnostics
              </div>
              {lastDiagnosticsUrl && (
                <button
                  onClick={() => navigate(lastDiagnosticsUrl)}
                  className="flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3 py-1.5 text-sm text-white/70 hover:bg-white/10 hover:text-white transition-all"
                >
                  <ChevronLeft className="h-3.5 w-3.5" /> Back to Last Diagnostics
                </button>
              )}
            </div>
            <Button
              className="rounded-2xl bg-orange-500 text-white hover:bg-orange-400 gap-2"
              onClick={() => setShowAdd(true)}
            >
              <Plus className="h-4 w-4" /> Add Machine
            </Button>
          </div>

          {/* Fleet Grid */}
          <main className="p-8">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {machines.map((machine) => (
                <FleetMachineCard
                  key={machine.id}
                  machine={machine}
                  onSelect={handleSelect}
                  onEdit={handleEdit}
                  onDelete={handleDelete}
                />
              ))}
            </div>
          </main>
        </div>
      </div>

      {showAdd && (
        <AddMachineModal
          onAdd={(m) => setMachines((prev) => [...prev, m])}
          onClose={() => setShowAdd(false)}
        />
      )}
      {editingMachine && (
        <EditMachineModal
          machine={editingMachine}
          onSave={handleSaveEdit}
          onClose={() => setEditingMachine(null)}
        />
      )}
    </div>
  );
}