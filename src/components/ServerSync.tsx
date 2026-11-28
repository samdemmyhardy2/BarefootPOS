import { useCallback, useEffect, useState } from "react";
import { RefreshCw, Server } from "lucide-react";
import { api, errorMessage } from "../lib/api";
import { useUiStore } from "../stores/uiStore";

type ClientStatus = { role: "client"; server: string; online: boolean | null; syncing: boolean; pending: number; fullSyncedAt: string | null; lastPingAt: string | null; lastPushAt: string | null; lastError: string | null };
type SyncStatus = { role: "off" } | { role: "server" } | ClientStatus;

const ago = (value: string | null) => {
  if (!value) return "";
  const minutes = Math.round((Date.now() - new Date(value).getTime()) / 60_000);
  return minutes < 1 ? "just now" : minutes < 60 ? `${minutes} min ago` : new Intl.DateTimeFormat(undefined, { dateStyle: "short", timeStyle: "short" }).format(new Date(value));
};

/** Sidebar card for administrators: whether the hosted server has this laptop's latest data, and a button to sync now. */
export function ServerSync() {
  const [status, setStatus] = useState<SyncStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const notify = useUiStore((state) => state.notify);
  const load = useCallback(() => api.get<SyncStatus>("/sync/status").then(({ data }) => setStatus(data)).catch(() => undefined), []);
  useEffect(() => {
    void load();
    const timer = window.setInterval(() => void load(), 15_000);
    return () => window.clearInterval(timer);
  }, [load]);
  if (!status || status.role === "off") return null;
  if (status.role === "server") return <div className="flex items-center gap-2 rounded-2xl bg-[#eef1fb] px-3 py-2.5 text-[12px] text-ink"><Server size={14} className="text-[#6774a1]" /><span><span className="block font-bold text-[#6774a1]">View-only copy</span>Changes are made on the restaurant laptop</span></div>;

  const state: ClientStatus = status;
  const sync = async () => {
    setBusy(true);
    try {
      const { data } = await api.post<SyncStatus>("/sync/run", {}, { timeout: 330_000 });
      setStatus(data);
      notify("The server has the latest data.");
    } catch (error) {
      notify(errorMessage(error, "Could not sync with the server."), "error");
      void load();
    } finally {
      setBusy(false);
    }
  };
  const waiting = state.pending > 0 || !state.fullSyncedAt;
  const line = state.syncing || busy ? "Syncing…"
    : state.online === false ? `Offline · ${state.pending} change${state.pending === 1 ? "" : "s"} waiting`
    : state.lastError ? "Sync problem"
    : !state.fullSyncedAt ? "First sync not done"
    : waiting ? `${state.pending} change${state.pending === 1 ? "" : "s"} waiting`
    : `Synced ${ago(state.lastPushAt ?? state.fullSyncedAt)}`;
  const dot = state.online === false || state.lastError ? "bg-rose-500" : waiting ? "bg-amber-400" : "bg-emerald-500";
  return <div className="flex items-center gap-2 rounded-2xl bg-[#fff1f6] px-3 py-2.5" title={state.lastError ?? `Server: ${state.server}`}>
    <span className="min-w-0 flex-1">
      <span className="flex items-center gap-1.5 text-[13px] font-bold leading-tight text-[#f71591]"><Server size={14} strokeWidth={2.4} />Server sync</span>
      <span className="mt-0.5 block truncate pl-5 text-[12px] leading-tight text-ink">{line}</span>
    </span>
    <button type="button" onClick={() => void sync()} disabled={busy || state.syncing} aria-label="Sync with server now" className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-[#f7c6dc] bg-white text-[#f71591] disabled:opacity-50"><RefreshCw size={14} className={busy || state.syncing ? "animate-spin" : ""} /></button>
    <span className={`h-2 w-2 shrink-0 rounded-full ${dot}`} />
  </div>;
}
