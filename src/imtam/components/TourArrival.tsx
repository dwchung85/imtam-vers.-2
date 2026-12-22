import { useState } from "react";
import { MapPinCheck } from "lucide-react";
import { canMarkArrival } from "@/lib/tourFlow";
import { Booking } from "../types";
import { T } from "../strings";

const timeOf = (iso?: string) =>
  iso ? new Date(iso).toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit" }) : "";

// 방문일 당일 방문자·집주인이 각각 누르는 "도착했어요"와 두 사람의 도착 기록
export default function TourArrival({
  booking,
  role,
  onArrive,
}: {
  booking: Booking;
  role: "guest" | "host";
  onArrive: (bookingId: string) => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const mine = role === "guest" ? booking.guestArrivedAt : booking.hostArrivedAt;
  const canArrive =
    !mine &&
    canMarkArrival(
      {
        status: booking.status,
        paymentStatus: booking.paymentStatus ?? "",
        visitDate: booking.visitDate,
        visitTimeSlot: booking.visitTimeSlot,
      },
      new Date(),
    );
  const rows = [
    { label: T.tour.guestArrival, at: booking.guestArrivedAt },
    { label: T.tour.hostArrival, at: booking.hostArrivedAt },
  ];
  return (
    <div className="rounded-[10px] border border-neutral-200 bg-white p-3 space-y-2" data-testid={`arrival-${booking.id}`}>
      <div className="flex items-center gap-1.5 text-xs font-bold text-neutral-800">
        <MapPinCheck className="size-3.5 text-[#008000]" aria-hidden="true" />
        <span>{T.tour.arrivalTitle}</span>
      </div>
      <dl className="grid grid-cols-2 gap-2 text-xs">
        {rows.map((r) => (
          <div key={r.label}>
            <dt className="text-neutral-500">{r.label}</dt>
            <dd className={`font-bold ${r.at ? "text-[#008000]" : "text-neutral-400"}`}>
              {r.at ? `${T.tour.arrived} ${timeOf(r.at)}` : T.tour.notArrived}
            </dd>
          </div>
        ))}
      </dl>
      {canArrive ? (
        <button
          type="button"
          disabled={busy}
          onClick={async () => {
            if (!confirm(T.tour.arriveConfirm)) return;
            setBusy(true);
            await onArrive(booking.id);
            setBusy(false);
          }}
          className="min-h-11 w-full cursor-pointer rounded-[10px] border border-[#008000] bg-[#008000] px-3 text-sm font-bold text-white transition-colors hover:bg-[#007000] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#008000] disabled:cursor-not-allowed disabled:opacity-50"
        >
          {T.tour.arrive}
        </button>
      ) : (
        !mine && booking.status === "confirmed" && <p className="text-xs text-neutral-500">{T.tour.arrivalDayOnly}</p>
      )}
    </div>
  );
}
