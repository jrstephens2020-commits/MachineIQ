import React from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Download, AlertTriangle } from "lucide-react";
import { formatNumber, statusBadgeClass, exportCsv } from "./utils";

export default function EventsTab({ eventRows, machineName, onAcknowledge }) {
  return (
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
            <Button variant="outline" className="border-white/10 bg-white/5 text-white hover:bg-white/10" onClick={onAcknowledge}>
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
            {[["NORMAL", "emerald"], ["WARNING", "amber"], ["ALARM", "red"], ["SENSOR", "sky"]].map(([s]) => {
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
            <Button className="h-20 flex-col gap-2 rounded-2xl bg-orange-500 text-white hover:bg-orange-400" onClick={onAcknowledge}>
              <AlertTriangle className="h-5 w-5" /> Acknowledge
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}