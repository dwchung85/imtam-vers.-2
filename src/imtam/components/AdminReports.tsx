import { useEffect, useState } from "react";
import { Flag } from "lucide-react";
import { listTourReports, resolveTourReport } from "@/lib/payments.functions";
import { T } from "../strings";

type Report = Awaited<ReturnType<typeof listTourReports>>[number];

const timeOf = (iso: string | null) =>
  iso ? new Date(iso).toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit" }) : T.tour.notArrived;

const STATUS_LABEL: Record<string, string> = {
  open: T.adminReports.statusOpen,
  refunded: T.adminReports.statusRefunded,
  settled: T.adminReports.statusSettled,
};

// 관리자: 신고된 투어를 확인하고 전액 환불 또는 정산 진행으로 처리
export default function AdminReports() {
  const [reports, setReports] = useState<Report[] | null>(null);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState("");

  const load = () =>
    listTourReports()
      .then((r) => { setReports(r); setError(""); })
      .catch(() => { setReports([]); setError(T.adminReports.loadError); });
  useEffect(() => { load(); }, []);

  const resolve = async (report: Report, decision: "refund" | "settle") => {
    if (!confirm(decision === "refund" ? T.adminReports.refundConfirm : T.adminReports.settleConfirm)) return;
    setBusyId(report.id);
    setError("");
    try {
      await resolveTourReport({ data: { reportId: report.id, decision, note: notes[report.id] ?? "" } });
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : T.adminReports.loadError);
    }
    setBusyId(null);
  };

  return (
    <section className="bg-white rounded-[10px] border border-neutral-200 p-5 md:p-6 space-y-4" aria-labelledby="admin-reports-title">
      <div className="flex items-start gap-2.5">
        <Flag className="w-5 h-5 text-[#008000] mt-0.5" aria-hidden="true" />
        <div>
          <h3 id="admin-reports-title" className="font-black text-neutral-900 text-base md:text-lg">{T.adminReports.title}</h3>
          <p className="text-xs text-neutral-500 font-semibold mt-0.5">{T.adminReports.subtitle}</p>
        </div>
      </div>
      {error && <p role="alert" className="text-xs font-bold text-red-600">{error}</p>}
      {reports && reports.length === 0 && !error && (
        <p className="text-xs font-bold text-neutral-400">{T.adminReports.empty}</p>
      )}
      <ul className="space-y-3">
        {(reports ?? []).map((r) => (
          <li key={r.id} className="rounded-[10px] border border-neutral-200 p-4 space-y-2.5" data-testid={`report-${r.id}`}>
            <div className="flex items-start justify-between gap-3">
              <h4 className="min-w-0 truncate text-sm font-bold text-neutral-900">{r.houseTitle}</h4>
              <span className={`shrink-0 rounded-[10px] border px-2 py-0.5 text-xs font-bold ${r.status === "open" ? "border-[#008000] text-[#008000]" : "border-neutral-200 text-neutral-500"}`}>
                {STATUS_LABEL[r.status] ?? r.status}
              </span>
            </div>
            <p className="text-xs text-neutral-600">
              {T.adminReports.guestLabel}: {r.guestName} · {T.adminReports.visitLabel}: {r.visitDate} ({r.visitTimeSlot}) · {T.adminReports.amountLabel}: ₩{r.totalPrice.toLocaleString()}
            </p>
            <p className="text-xs text-neutral-600">
              {T.tour.arrivalTitle} — {T.tour.guestArrival}: {timeOf(r.guestArrivedAt)} · {T.tour.hostArrival}: {timeOf(r.hostArrivedAt)}
            </p>
            <p className="text-xs font-bold text-neutral-800">{T.tour.reasons[r.reason] ?? r.reason}</p>
            <p className="whitespace-pre-line rounded-[10px] bg-neutral-50 p-3 text-xs leading-relaxed text-neutral-700">{r.description}</p>
            {r.status === "open" ? (
              <div className="space-y-2 border-t border-neutral-100 pt-3">
                <textarea
                  value={notes[r.id] ?? ""}
                  onChange={(e) => setNotes((p) => ({ ...p, [r.id]: e.target.value }))}
                  aria-label={T.adminReports.notePlaceholder}
                  placeholder={T.adminReports.notePlaceholder}
                  rows={2}
                  maxLength={500}
                  className="w-full rounded-[10px] border border-neutral-200 bg-neutral-50 p-3 text-xs font-semibold focus:border-[#008000] focus:bg-white focus:outline-hidden"
                />
                <div className="grid grid-cols-2 gap-2">
                  <button type="button" disabled={busyId === r.id} onClick={() => resolve(r, "refund")}
                    className="min-h-11 cursor-pointer rounded-[10px] border border-neutral-300 bg-white px-3 text-sm font-bold text-neutral-700 transition-colors hover:border-neutral-500 disabled:opacity-50">
                    {T.adminReports.refund}
                  </button>
                  <button type="button" disabled={busyId === r.id} onClick={() => resolve(r, "settle")}
                    className="min-h-11 cursor-pointer rounded-[10px] border border-[#008000] bg-white px-3 text-sm font-bold text-[#008000] transition-colors hover:bg-[#008000] hover:text-white disabled:opacity-50">
                    {T.adminReports.settle}
                  </button>
                </div>
              </div>
            ) : (
              r.adminNote && <p className="text-xs text-neutral-500">{r.adminNote}</p>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
