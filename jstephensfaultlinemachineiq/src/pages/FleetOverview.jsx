import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Plus, Activity, ChevronLeft } from "lucide-react";
import FleetMachineCard from "@/components/FleetMachineCard";
import { base44 } from "@/api/base44Client";



// Edit machine modal
function EditMachineModal({ machine, onSave, onClose }) {
  const [form, setForm] = useState({ ...machine });
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-2xl border border-white/10 bg-[#08111d] p-6 shadow-2xl">
        <h2 className="mb-5 text-xl font-semibold text-white">Edit Machine</h2>
        <div className="space-y-3">
          {[["name", "Machine Name"], ["assetId", "Asset ID"], ["location", "Location / Pad"]].map(([key, label]) =>
          <div key={key}>
              <div className="mb-1 text-xs uppercase tracking-wider text-white/50">{label}</div>
              <input
              value={form[key]}
              onChange={(e) => set(key, e.target.value)}
              className="w-full rounded-xl border border-white/10 bg-white/5 px-4 py-2 text-white placeholder-white/30 focus:border-orange-500/50 focus:outline-none" />
            
            </div>
          )}
          <div className="grid grid-cols-2 gap-3">
            {[["warningThreshold", "Warning Threshold"], ["alarmThreshold", "Alarm Threshold"]].map(([key, label]) =>
            <div key={key}>
                <div className="mb-1 text-xs uppercase tracking-wider text-white/50">{label}</div>
                <input
                type="number"
                min={0} max={100}
                value={form[key]}
                onChange={(e) => set(key, Number(e.target.value))}
                className="w-full rounded-xl border border-white/10 bg-white/5 px-4 py-2 text-white focus:border-orange-500/50 focus:outline-none" />
              
              </div>
            )}
          </div>
        </div>
        <div className="mt-5 flex gap-3 justify-end">
          <Button variant="outline" className="border-white/10 bg-white/5 text-white hover:bg-white/10" onClick={onClose}>Cancel</Button>
          <Button
            className="bg-orange-500 text-white hover:bg-orange-400"
            onClick={() => {onSave(form);onClose();}}>
            Save Changes</Button>
        </div>
      </div>
    </div>);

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
          {[["name", "Machine Name", "text"], ["assetId", "Asset ID", "text"], ["location", "Location / Pad", "text"]].map(([key, label]) =>
          <div key={key}>
              <div className="mb-1 text-xs uppercase tracking-wider text-white/50">{label}</div>
              <input
              value={form[key]}
              onChange={(e) => set(key, e.target.value)}
              className="w-full rounded-xl border border-white/10 bg-white/5 px-4 py-2 text-white placeholder-white/30 focus:border-orange-500/50 focus:outline-none"
              placeholder={label} />
            
            </div>
          )}
          <div className="grid grid-cols-2 gap-3">
            {[["warningThreshold", "Warning Threshold"], ["alarmThreshold", "Alarm Threshold"]].map(([key, label]) =>
            <div key={key}>
                <div className="mb-1 text-xs uppercase tracking-wider text-white/50">{label}</div>
                <input
                type="number"
                min={0} max={100}
                value={form[key]}
                onChange={(e) => set(key, Number(e.target.value))}
                className="w-full rounded-xl border border-white/10 bg-white/5 px-4 py-2 text-white focus:border-orange-500/50 focus:outline-none" />
              
              </div>
            )}
          </div>
        </div>
        <div className="mt-5 flex gap-3 justify-end">
          <Button variant="outline" className="border-white/10 bg-white/5 text-white hover:bg-white/10" onClick={onClose}>Cancel</Button>
          <Button
            className="bg-orange-500 text-white hover:bg-orange-400"
            onClick={() => {
              if (!form.name.trim()) return;
              onAdd({ ...form, scoreOffset: 0 });
              onClose();
            }}>
            Add Machine</Button>
        </div>
      </div>
    </div>);

}

export default function FleetOverview() {
  const navigate = useNavigate();
  const [machines, setMachines] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showAdd, setShowAdd] = useState(false);
  const [editingMachine, setEditingMachine] = useState(null);
  const [lastDiagnosticsUrl, setLastDiagnosticsUrl] = useState(null);

  useEffect(() => {
    const saved = sessionStorage.getItem("lastDiagnosticsUrl");
    if (saved) setLastDiagnosticsUrl(saved);
    loadMachines();
    logSession("app_access");
  }, []);

  const loadMachines = async () => {
    setLoading(true);
    const data = await base44.entities.Machine.list();
    setMachines(data);
    setLoading(false);
  };



  const logSession = async (action, machine = null) => {
    await base44.entities.Session.create({
      action,
      machine_id: machine?.id || null,
      machine_name: machine?.name || null,
      timestamp: new Date().toISOString(),
    });
  };

  const handleEdit = (machine) => setEditingMachine(machine);

  const handleSaveEdit = async (updated) => {
    await base44.entities.Machine.update(updated.id, updated);
    await logSession("machine_updated", updated);
    await loadMachines();
  };

  const handleDelete = async (id) => {
    const machine = machines.find((m) => m.id === id);
    await base44.entities.Machine.delete(id);
    await logSession("machine_deleted", machine);
    setMachines((prev) => prev.filter((m) => m.id !== id));
  };

  const handleSelect = (machine) => {
    const url = `/diagnostics?id=${machine.id}&name=${encodeURIComponent(machine.name)}&assetId=${encodeURIComponent(machine.assetId)}&warning=${machine.warningThreshold}&alarm=${machine.alarmThreshold}`;
    sessionStorage.setItem("lastDiagnosticsUrl", url);
    logSession("machine_viewed", machine);
    navigate(url);
  };

  return (
    <div className="min-h-screen bg-[#030814] text-white">
      <div className="min-h-screen bg-[radial-gradient(circle_at_top,rgba(19,37,68,0.55),transparent_28%),linear-gradient(180deg,#02050b_0%,#06101d_35%,#040913_100%)] px-6 py-5">
        <div className="mx-auto max-w-[1680px] rounded-[28px] border border-cyan-400/10 bg-[#050b16] shadow-[0_0_60px_rgba(0,80,180,0.12)]">

          {/* Header */}
          <header className="border-b border-white/10 px-8 pt-5 pb-4">
            {/* Top row: left time | center logo | right tagline */}
            <div className="grid grid-cols-[1fr_auto_1fr] items-center mb-2">
              <div className="flex items-center gap-2 text-[18px] font-semibold text-white/90">
                <Activity className="h-5 w-5 text-white/85" />
                {new Date().toLocaleTimeString()}
              </div>
              <img src="https://media.base44.com/images/public/69e542c07fb41a19cf8b702b/73f5e697b_A89C03D4-C3A1-4E39-9174-8C3CA8BBA616.png"

              alt="Faultline Systems" className="mx-3 my-1 h-18 w-auto object-contain"

              crossOrigin="anonymous" />
              
              <div className="flex justify-end text-right">
                <div>
                  <div className="text-[11px] tracking-[0.22em] text-white/60 uppercase">Find The Fault · Fix The Flow · Own The Solution</div>
                  <div className="mt-0.5 text-sm text-white/40">{machines.length} machines monitored</div>
                </div>
              </div>
            </div>
            {/* Title row: full-width centered */}
            <div className="text-center">
              <h1 className="text-[36px] font-bold leading-tight tracking-[-0.02em] text-white">
                MachineIQ <span className="text-orange-500">Fleet Overview</span>
              </h1>
            </div>
          </header>

          {/* Toolbar */}
          <div className="flex items-center justify-between border-b border-white/10 px-8 py-3">
            <div className="flex items-center gap-3">
              <div className="text-base font-medium text-white/70">
                Select a machine to view full diagnostics
              </div>
              {lastDiagnosticsUrl &&
              <button
                onClick={() => navigate(lastDiagnosticsUrl)}
                className="flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3 py-1.5 text-sm text-white/70 hover:bg-white/10 hover:text-white transition-all">
                
                  <ChevronLeft className="h-3.5 w-3.5" /> Back to Last Diagnostics
                </button>
              }
            </div>
            <div className="flex items-center gap-3">
              <Button
                className="rounded-2xl bg-orange-500 text-white hover:bg-orange-400 gap-2"
                onClick={() => setShowAdd(true)}>
                <Plus className="h-4 w-4" /> Add Machine
              </Button>
            </div>
          </div>

          {/* Fleet Grid */}
          <main className="p-8">
            {loading ? (
              <div className="flex items-center justify-center py-24">
                <div className="w-8 h-8 border-4 border-white/20 border-t-orange-500 rounded-full animate-spin" />
              </div>
            ) : machines.length === 0 ? (
              <div className="py-24 text-center text-white/40 text-lg">No machines found. Add one to get started.</div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {machines.map((machine) =>
                  <FleetMachineCard
                    key={machine.id}
                    machine={machine}
                    onSelect={handleSelect}
                    onEdit={handleEdit}
                    onDelete={handleDelete}
                    liveData={null} />
                )}
              </div>
            )}
          </main>
        </div>
      </div>

      {showAdd &&
      <AddMachineModal
        onAdd={async (m) => {
          const created = await base44.entities.Machine.create(m);
          await logSession("machine_created", created);
          await loadMachines();
        }}
        onClose={() => setShowAdd(false)} />

      }
      {editingMachine &&
      <EditMachineModal
        machine={editingMachine}
        onSave={handleSaveEdit}
        onClose={() => setEditingMachine(null)} />

      }
    </div>);

}