import { useEffect, useState } from 'react';
import { Booking, House } from '../types';
import { fetchHouseLocationDetails } from '../dbService';
import { Calendar, CheckCircle, Clock, AlertCircle, Star, Award } from 'lucide-react';
import { T } from '../strings';
import TourCostHelp from './TourCostHelp';
import TourArrival from './TourArrival';
import { REPORT_REASONS, canCompleteOrReport, type ReportReason } from '@/lib/tourFlow';

interface GuestDashboardProps {
  bookings: Booking[];
  houses: House[];
  currentUserId: string;
  onCancelBooking: (bookingId: string) => void;
  onArrive: (bookingId: string) => Promise<void>;
  onComplete: (bookingId: string) => Promise<void>;
  onReport: (bookingId: string, reason: ReportReason, description: string) => Promise<string | null>;
  onSubmitReview: (bookingId: string, rating: number) => void;
}

export default function GuestDashboard({ bookings, houses, currentUserId, onCancelBooking, onArrive, onComplete, onReport, onSubmitReview }: GuestDashboardProps) {
  // Filter bookings belonging to current user
  const guestBookings = bookings.filter(
    (b) => b.guestId === currentUserId && b.paymentStatus !== 'unpaid' && b.paymentStatus !== 'failed',
  );
  // 확정된 예약의 동·호수만 따로 읽는다. 확정/취소로 바뀌거나 계정이 바뀌면 지우고 다시 읽는다.
  const confirmedKey = guestBookings
    .filter((b) => b.status === 'confirmed')
    .map((b) => `${b.id}:${b.houseId}:${b.paymentStatus ?? ''}`)
    .sort()
    .join(',');
  const [visitDetails, setVisitDetails] = useState<Record<string, string>>({});
  useEffect(() => {
    let alive = true;
    setVisitDetails({});
    const ids = [...new Set(confirmedKey.split(',').filter(Boolean).map((k) => k.split(':')[1] ?? ''))].filter(Boolean);
    if (!currentUserId || ids.length === 0) return;
    fetchHouseLocationDetails(ids).then((m) => {
      if (alive) setVisitDetails(m);
    });
    return () => {
      alive = false;
    };
  }, [currentUserId, confirmedKey]);
  const [draftRatings, setDraftRatings] = useState<Record<string, number>>({});
  const [hoverRatings, setHoverRatings] = useState<Record<string, number>>({});
  const [reportingId, setReportingId] = useState<string | null>(null);
  const [reportReason, setReportReason] = useState<ReportReason>(REPORT_REASONS[0]);
  const [reportText, setReportText] = useState('');
  const [reportError, setReportError] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState('');

  const submitReport = async (bookingId: string) => {
    if (!reportText.trim()) return setReportError(T.tour.descriptionRequired);
    setBusyId(bookingId);
    const err = await onReport(bookingId, reportReason, reportText.trim());
    setBusyId(null);
    if (err) return setReportError(err);
    setReportingId(null);
    setReportText('');
    setReportError('');
    setNotice(T.tour.reportSubmitted);
  };

  return (
    <div className="space-y-6 animate-fadeIn pb-10">
      {notice && (
        <p role="status" className="rounded-[10px] border border-[#008000] bg-white p-3 text-sm font-bold text-[#008000]">{notice}</p>
      )}

      {guestBookings.length === 0 ? (
        <div className="text-center py-16 bg-white border border-neutral-200 rounded-3xl flex flex-col items-center justify-center p-6">
          <Calendar className="w-12 h-12 text-blue-500/40 mb-2" />
          <h3 className="font-bold text-neutral-800 text-base">{T.guest.noBookingsTitle}</h3>
          <p className="text-neutral-400 text-xs mt-1 max-w-xs leading-relaxed font-semibold">
            {T.guest.noBookingsDesc}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {guestBookings.map((booking) => {
            const isPending = booking.status === 'pending';
            const isConfirmed = booking.status === 'confirmed';
            const isCancelled = booking.status === 'cancelled';
            const isCompleted = booking.status === 'completed';

            const draft = draftRatings[booking.id] ?? 0;
            const hover = hoverRatings[booking.id] ?? 0;
            const display = hover || draft || booking.rating || 0;
            const alreadyReviewed = typeof booking.rating === 'number';
            const reportOpen = booking.reportStatus === 'open';
            const roadAddress = isConfirmed ? houses.find((h) => h.id === booking.houseId)?.location ?? '' : '';
            const detailAddress = isConfirmed ? visitDetails[booking.houseId] ?? '' : '';
            const canFinish = canCompleteOrReport(
              {
                status: booking.status,
                paymentStatus: booking.paymentStatus ?? '',
                visitDate: booking.visitDate,
                visitTimeSlot: booking.visitTimeSlot,
              },
              new Date(),
              reportOpen,
            );

            return (
              <div
                key={booking.id}
                className="bg-white rounded-2xl border border-neutral-200 p-5 shadow-xs flex flex-col justify-between"
              >
                <div className="space-y-4">
                  {/* Title and image block */}
                  <div className="flex gap-4">
                    <img
                      src={booking.houseImage}
                      alt={booking.houseTitle}
                      className="w-16 h-16 rounded-xl object-cover shrink-0 bg-neutral-100 border border-neutral-200"
                      referrerPolicy="no-referrer"
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 mb-1 flex-wrap">
                        {isConfirmed && (
                          <span className="bg-emerald-50 text-emerald-700 text-[10px] font-bold px-2 py-0.5 rounded-md flex items-center gap-0.5">
                            <CheckCircle className="w-3 h-3 text-emerald-600" />
                            <span>{T.guest.tourConfirmed}</span>
                          </span>
                        )}
                        {isPending && (
                          <span className="bg-blue-50 text-blue-700 text-[10px] font-bold px-2 py-0.5 rounded-md flex items-center gap-0.5">
                            <Clock className="w-3 h-3 animate-pulse text-blue-600" />
                            <span>{T.guest.pendingApproval}</span>
                          </span>
                        )}
                        {isCancelled && (
                          <span className="bg-red-50 text-red-700 text-[10px] font-bold px-2 py-0.5 rounded-md flex items-center gap-0.5">
                            <AlertCircle className="w-3 h-3 text-red-600" />
                            <span>{T.guest.cancelledRejected}</span>
                          </span>
                        )}
                        {isCompleted && (
                          <span className="bg-indigo-50 text-indigo-700 text-[10px] font-bold px-2 py-0.5 rounded-md flex items-center gap-0.5">
                            <Award className="w-3 h-3 text-indigo-600" />
                            <span>{T.guest.tourCompleted}</span>
                          </span>
                        )}
                      </div>
                      <h4 className="font-bold text-neutral-850 text-sm md:text-base leading-snug truncate mt-1.5" title={booking.houseTitle}>
                        {booking.houseTitle}
                      </h4>
                    </div>
                  </div>

                  {/* Date information and location */}
                  <div className="bg-blue-55/10 rounded-xl p-3 text-xs text-neutral-600 space-y-1.5 font-semibold border border-blue-100 bg-blue-50/20">
                    <div className="flex justify-between">
                      <span className="text-neutral-400">{T.guest.visitDateLabel}</span>
                      <span className="text-neutral-800 font-bold">{booking.visitDate}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-neutral-400">{T.guest.visitTimeLabel}</span>
                      <span className="text-neutral-800 font-bold">{booking.visitTimeSlot}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-neutral-400">{T.guest.accompanyingLabel}</span>
                      <span className="text-neutral-800 font-bold">{booking.totalVisitors}{T.guest.peopleIncludingApplicant}</span>
                    </div>
                    {isConfirmed && (roadAddress || detailAddress) && (
                      <div className="flex justify-between gap-3">
                        <span className="shrink-0 text-neutral-400">{T.guest.visitAddressLabel}</span>
                        <span className="min-w-0 text-right text-neutral-800 font-bold break-keep">
                          {roadAddress}
                          {detailAddress && <span className="block">{detailAddress}</span>}
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Payment total */}
                  <div className="border-t border-neutral-100 pt-3.5">
                    <div className="flex justify-between text-sm text-neutral-900 font-bold font-mono">
                      <div className="flex items-center gap-1"><span>{T.guest.tourCostLabel}</span><TourCostHelp align="start" side="bottom" /></div>
                      <span className="text-blue-600 font-black">₩{booking.totalPrice.toLocaleString()}</span>
                    </div>
                    {(booking.paymentStatus === 'paid' || booking.paymentStatus === 'refunded') && (
                      <div className="flex justify-end mt-1">
                        <span className="text-[11px] font-bold text-[#008000]">
                          {booking.paymentStatus === 'paid' ? T.guest.paymentPaid : T.guest.paymentRefunded}
                        </span>
                      </div>
                    )}
                  </div>

                  {/* 도착 확인 · 완료 · 신고 */}
                  {isConfirmed && booking.paymentStatus === 'paid' && (
                    <TourArrival booking={booking} role="guest" onArrive={onArrive} />
                  )}
                  {booking.reportStatus && (
                    <p className="rounded-[10px] border border-neutral-200 bg-neutral-50 p-3 text-xs font-bold text-neutral-700">
                      {booking.reportStatus === 'open'
                        ? T.tour.reportOpen
                        : booking.reportStatus === 'refunded'
                          ? T.tour.reportRefunded
                          : T.tour.reportSettled}
                    </p>
                  )}
                  {isCompleted && booking.autoCompleted && (
                    <p className="text-xs font-semibold text-neutral-500">{T.tour.autoCompleted}</p>
                  )}
                  {canFinish && reportingId !== booking.id && (
                    <div className="space-y-2">
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          disabled={busyId === booking.id}
                          onClick={() => { setReportingId(booking.id); setReportError(''); }}
                          className="min-h-11 cursor-pointer rounded-[10px] border border-neutral-300 bg-white px-3 text-sm font-bold text-neutral-700 transition-colors hover:border-neutral-500 disabled:opacity-50"
                        >
                          {T.tour.report}
                        </button>
                        <button
                          type="button"
                          disabled={busyId === booking.id}
                          onClick={async () => {
                            if (!confirm(T.tour.completeConfirm)) return;
                            setBusyId(booking.id);
                            await onComplete(booking.id);
                            setBusyId(null);
                          }}
                          className="min-h-11 cursor-pointer rounded-[10px] border border-[#008000] bg-[#008000] px-3 text-sm font-bold text-white transition-colors hover:bg-[#007000] disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          {T.tour.complete}
                        </button>
                      </div>
                      <p className="text-xs text-neutral-500">{T.tour.autoCompleteNote}</p>
                    </div>
                  )}
                  {canFinish && reportingId === booking.id && (
                    <form
                      className="space-y-2.5 rounded-[10px] border border-neutral-200 p-3"
                      onSubmit={(e) => { e.preventDefault(); submitReport(booking.id); }}
                    >
                      <h5 className="text-sm font-bold text-neutral-900">{T.tour.reportTitle}</h5>
                      <p className="text-xs text-neutral-500">{T.tour.reportGuide}</p>
                      <label className="block space-y-1 text-xs font-bold text-neutral-700">
                        <span>{T.tour.reasonLabel}</span>
                        <select
                          value={reportReason}
                          onChange={(e) => setReportReason(e.target.value as ReportReason)}
                          className="h-11 w-full rounded-[10px] border border-neutral-200 bg-white px-3 text-sm font-semibold focus:border-[#008000] focus:outline-hidden"
                        >
                          {REPORT_REASONS.map((r) => (
                            <option key={r} value={r}>{T.tour.reasons[r]}</option>
                          ))}
                        </select>
                      </label>
                      <label className="block space-y-1 text-xs font-bold text-neutral-700">
                        <span>{T.tour.descriptionLabel}</span>
                        <textarea
                          value={reportText}
                          onChange={(e) => setReportText(e.target.value)}
                          placeholder={T.tour.descriptionPlaceholder}
                          rows={3}
                          maxLength={1000}
                          className="w-full rounded-[10px] border border-neutral-200 bg-white p-3 text-sm font-semibold focus:border-[#008000] focus:outline-hidden"
                        />
                      </label>
                      {reportError && <p role="alert" className="text-xs font-bold text-red-600">{reportError}</p>}
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => setReportingId(null)}
                          className="min-h-11 cursor-pointer rounded-[10px] border border-neutral-300 bg-white px-3 text-sm font-bold text-neutral-700"
                        >
                          {T.tour.closeReport}
                        </button>
                        <button
                          type="submit"
                          disabled={busyId === booking.id}
                          className="min-h-11 cursor-pointer rounded-[10px] border border-[#008000] bg-white px-3 text-sm font-bold text-[#008000] transition-colors hover:bg-[#008000] hover:text-white disabled:opacity-50"
                        >
                          {T.tour.submitReport}
                        </button>
                      </div>
                    </form>
                  )}

                  {/* Star rating block for completed tours */}
                  {isCompleted && (
                    <div className="border-t border-neutral-100 pt-3.5">
                      <div className="flex items-center text-xs font-bold text-neutral-500 mb-2">
                        <Star className="w-3.5 h-3.5 mr-1 text-amber-500" />
                        <span>{alreadyReviewed ? T.guest.myRatingLabel : T.guest.rateGuideLabel}</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        {[1, 2, 3, 4, 5].map((star) => {
                          const filled = star <= display;
                          return (
                            <button
                              key={star}
                              type="button"
                              disabled={alreadyReviewed}
                              onClick={() => {
                                if (alreadyReviewed) return;
                                setDraftRatings((prev) => ({ ...prev, [booking.id]: star }));
                              }}
                              onMouseEnter={() => {
                                if (alreadyReviewed) return;
                                setHoverRatings((prev) => ({ ...prev, [booking.id]: star }));
                              }}
                              onMouseLeave={() => {
                                if (alreadyReviewed) return;
                                setHoverRatings((prev) => ({ ...prev, [booking.id]: 0 }));
                              }}
                              className={`p-0.5 transition-transform ${alreadyReviewed ? 'cursor-default' : 'cursor-pointer hover:scale-110'}`}
                              aria-label={`${star}${T.guest.starAriaSuffix}`}
                            >
                              <Star
                                className={`w-6 h-6 ${
                                  filled ? 'fill-amber-400 text-amber-400' : 'text-neutral-300'
                                }`}
                              />
                            </button>
                          );
                        })}
                        <span className="text-xs font-bold text-neutral-600 ml-2">
                          {display ? `${display}.0${T.guest.ratingOutOf5}` : T.guest.selectRatingPrompt}
                        </span>
                      </div>
                      {!alreadyReviewed && (
                        <div className="mt-3 flex justify-end">
                          <button
                            type="button"
                            disabled={!draft}
                            onClick={() => {
                              if (!draft) return;
                              onSubmitReview(booking.id, draft);
                            }}
                            className="text-xs font-bold px-3.5 py-1.5 rounded-lg transition-all cursor-pointer disabled:cursor-not-allowed disabled:border-neutral-200 disabled:text-neutral-400 disabled:hover:bg-white disabled:hover:text-neutral-400 bg-white border border-[#008000] text-[#008000] hover:bg-[#008000] hover:text-white"
                          >
                            {T.guest.registerRating}
                          </button>
                        </div>
                      )}
                      {alreadyReviewed && (
                        <p className="text-[11px] text-neutral-400 mt-2 font-semibold">
                          {T.guest.ratingRegisteredNote}
                        </p>
                      )}
                    </div>
                  )}
                </div>

                {/* Cancel button */}
                {!isCancelled && !isCompleted && !reportOpen && (
                  <div className="mt-4 pt-3.5 border-t border-neutral-100 flex justify-end">
                    <button
                      onClick={() => {
                        if (confirm(T.guest.cancelConfirm)) {
                          onCancelBooking(booking.id);
                        }
                      }}
                      className="text-xs font-bold text-red-500 hover:text-red-700 bg-red-50 hover:bg-red-100 px-3.5 py-1.5 rounded-lg transition-all cursor-pointer"
                    >
                      {T.guest.cancelRequest}
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
