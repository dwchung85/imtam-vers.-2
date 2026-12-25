import React, { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { geocodeAddress } from "@/lib/geocode.functions";
import { getHostSettlements } from "@/lib/payments.functions";
import LocationPickerMap from "./LocationPickerMap";
import TourArrival from "./TourArrival";
import { T } from "../strings";
import { registrationError } from "../uxRules";
import { House, Booking } from "../types";
import {
  PlusCircle,
  ListFilter,
  ClipboardCheck,
  Calendar,
  Clock,
  User,
  Eye,
  Sparkles,
  Building,
  Landmark,
  Upload,
  X,
  Camera,
  ShieldCheck,
} from "lucide-react";

interface HostDashboardProps {
  houses: House[];
  bookings: Booking[];
  currentUserId: string;
  onAddHouse: (newHouse: Omit<House, "id" | "hostId" | "hostName" | "hostAvatar" | "rating" | "reviewsCount">) => void;
  onUpdateBookingStatus: (bookingId: string, status: "confirmed" | "cancelled") => void;
  onArrive: (bookingId: string) => Promise<void>;
  onSelectHouse: (house: House) => void;
}

export default function HostDashboard({
  houses,
  bookings,
  currentUserId,
  onAddHouse,
  onUpdateBookingStatus,
  onArrive,
  onSelectHouse,
}: HostDashboardProps) {
  // 정산 대기·보류 금액 (서버에서 내 집 예약분만 받는다)
  const [settlements, setSettlements] = useState<Record<string, { payoutStatus: string; hostAmount: number }>>({});
  const settlementSig = bookings.map((b) => `${b.id}:${b.status}`).join("|");
  useEffect(() => {
    let active = true;
    getHostSettlements()
      .then((rows) => {
        if (active) setSettlements(Object.fromEntries(rows.map((r) => [r.bookingId, r])));
      })
      .catch(() => {});
    return () => { active = false; };
  }, [settlementSig]);

  // Filter objects owned by the current host
  const hostHouses = houses.filter((h) => h.hostId === currentUserId);
  const hostHouseIds = hostHouses.map((h) => h.id);
  const receivedBookings = bookings.filter(
    (b) => hostHouseIds.includes(b.houseId) && b.paymentStatus !== "unpaid" && b.paymentStatus !== "failed",
  );
  const pendingCount = receivedBookings.filter((b) => b.status === "pending").length;

  // Form states in host section
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [pricePerVisit, setPricePerVisit] = useState<number>(30000);
  const [location, setLocation] = useState("");
  const [locationDetail, setLocationDetail] = useState("");
  const [maxGuests, setMaxGuests] = useState<number>(2);
  const [rooms, setRooms] = useState<number>(3);
  const [bathrooms, setBathrooms] = useState<number>(2);
  const [area, setArea] = useState<number>(24);
  const [uploadedImages, setUploadedImages] = useState<string[]>([]);
  const [residencyRegistrationDoc, setResidencyRegistrationDoc] = useState("");
  const [residencyUtilityDoc, setResidencyUtilityDoc] = useState("");
  const [isDragging, setIsDragging] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const [registrationStep, setRegistrationStep] = useState(1);
  const [stepError, setStepError] = useState("");
  const formTopRef = useRef<HTMLDivElement>(null);
  const moveToStep = (step: number) => {
    setRegistrationStep(step);
    setStepError("");
    formTopRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  const validateStep = (step: number) => {
    const error = registrationError(step, { title, description, location, pricePerVisit, maxGuests, rooms, bathrooms, area, availableDates, availableTimeSlots, uploadedImages });
    if (error) setStepError(T.registration.errors[error]);
    return !error;
  };

  // 카카오(다음) 우편번호 서비스로 도로명 주소 검색
  // 팝업 차단을 피하기 위해 페이지 안 레이어(embed) 방식으로 표시한다.
  const [isAddressSearchOpen, setIsAddressSearchOpen] = useState(false);
  const addressSearchRef = useRef<HTMLDivElement | null>(null);

  // 검색한 주소의 좌표 (구글맵 표시 + DB 저장용)
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [isGeocoding, setIsGeocoding] = useState(false);
  const geocode = useServerFn(geocodeAddress);

  const resolveCoords = async (address: string) => {
    setCoords(null);
    setIsGeocoding(true);
    try {
      const res = await geocode({ data: { address } });
      if (res.lat != null && res.lng != null) setCoords({ lat: res.lat, lng: res.lng });
    } catch (error) {
      console.error("geocode error", error);
    } finally {
      setIsGeocoding(false);
    }
  };

  const loadPostcodeScript = () =>
    new Promise<void>((resolve, reject) => {
      const w = window as unknown as { daum?: unknown };
      if (w.daum) return resolve();
      const script = document.createElement("script");
      script.src = "https://t1.daumcdn.net/mapjsapi/bundle/postcode/prod/postcode.v2.js";
      script.onload = () => resolve();
      script.onerror = () => reject(new Error("postcode script load failed"));
      document.head.appendChild(script);
    });

  const openAddressSearch = async () => {
    try {
      await loadPostcodeScript();
    } catch {
      return;
    }
    setIsAddressSearchOpen(true);
    // 레이어가 렌더된 뒤 embed
    requestAnimationFrame(() => {
      const container = addressSearchRef.current;
      if (!container) return;
      const w = window as unknown as {
        daum: {
          Postcode: new (opts: {
            oncomplete: (data: { roadAddress: string; jibunAddress: string }) => void;
            width: string;
            height: string;
          }) => { embed: (el: HTMLElement) => void };
        };
      };
      container.innerHTML = "";
      new w.daum.Postcode({
        oncomplete: (data) => {
          const picked = data.roadAddress || data.jibunAddress;
          setLocation(picked);
          setIsAddressSearchOpen(false);
          void resolveCoords(picked);
        },
        width: "100%",
        height: "100%",
      }).embed(container);
    });
  };

  // Visit Dates & Slots configuration states
  const getNextDays = (count = 3) => {
    const dates = [];
    for (let i = 1; i <= count; i++) {
      const d = new Date();
      d.setDate(d.getDate() + i);
      dates.push(d.toISOString().split("T")[0]);
    }
    return dates;
  };

  const [availableDates, setAvailableDates] = useState<string[]>(getNextDays(3));
  const [dateInput, setDateInput] = useState<string>("");
  const [availableTimeSlots, setAvailableTimeSlots] = useState<string[]>([
    T.host.timeSlotMorning,
    T.host.timeSlotAfternoon1,
    T.host.timeSlotAfternoon2,
    T.host.timeSlotEvening,
  ]);
  const [customTimeInput, setCustomTimeInput] = useState<string>("");

  // --- Handlers for up to 8 uploaded compressed images ---
  const compressAndAndImage = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = (e) => {
        const img = new window.Image();
        img.onload = () => {
          const canvas = document.createElement("canvas");
          let width = img.width;
          let height = img.height;
          const MAX_DIM = 900; // Plenty for phone/desktop viewing, light file footprint

          if (width > MAX_DIM || height > MAX_DIM) {
            if (width > height) {
              height = Math.round((height * MAX_DIM) / width);
              width = MAX_DIM;
            } else {
              width = Math.round((width * MAX_DIM) / height);
              height = MAX_DIM;
            }
          }

          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext("2d");
          if (ctx) {
            ctx.drawImage(img, 0, 0, width, height);
            // Convert to web-optimized JPEG at 70% quality (around ~60KB-100KB)
            const compressed = canvas.toDataURL("image/jpeg", 0.7);
            resolve(compressed);
          } else {
            resolve(e.target?.result as string);
          }
        };
        img.onerror = () => reject(new Error(T.host.imageAnalysisFailed));
        img.src = e.target?.result as string;
      };
      reader.onerror = () => reject(new Error(T.host.fileReadFailed));
      reader.readAsDataURL(file);
    });
  };

  const handleFiles = async (files: FileList) => {
    const fileList = Array.from(files);
    const imageFiles = fileList.filter((file) => file.type.startsWith("image/"));

    if (imageFiles.length === 0) {
      alert(T.host.onlyImageFilesAlert);
      return;
    }

    if (uploadedImages.length + imageFiles.length > 8) {
      alert(T.host.maxPhotosAlert);
      return;
    }

    for (const file of imageFiles) {
      try {
        const compressedBase64 = await compressAndAndImage(file);
        setUploadedImages((prev) => {
          if (prev.length >= 8) return prev;
          return [...prev, compressedBase64];
        });
      } catch (err) {
        console.error("Image compression failed:", err);
      }
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = () => {
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      handleFiles(e.dataTransfer.files);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      handleFiles(e.target.files);
    }
  };

  const handleRemoveImage = (indexToRemove: number) => {
    setUploadedImages((prev) => prev.filter((_, idx) => idx !== indexToRemove));
  };

  // 거주 증빙 문서 이미지 업로드 (압축 후 base64 저장)
  const handleResidencyFileChange = async (
    e: React.ChangeEvent<HTMLInputElement>,
    setter: (value: string) => void,
  ) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      alert(T.host.onlyImageFilesAlert);
      return;
    }
    try {
      const compressed = await compressAndAndImage(file);
      setter(compressed);
    } catch (err) {
      console.error("Residency doc compression failed:", err);
    }
  };

  const handleAddDate = () => {
    if (!dateInput) {
      alert(T.host.selectDateAlert);
      return;
    }
    if (availableDates.includes(dateInput)) {
      alert(T.host.dateAlreadySetAlert);
      return;
    }
    setAvailableDates((prev) => [...prev, dateInput].sort());
    setDateInput("");
  };

  const handleRemoveDate = (dateToRemove: string) => {
    setAvailableDates((prev) => prev.filter((d) => d !== dateToRemove));
  };

  const handleToggleTimeSlot = (slot: string) => {
    if (availableTimeSlots.includes(slot)) {
      setAvailableTimeSlots((prev) => prev.filter((item) => item !== slot));
    } else {
      setAvailableTimeSlots((prev) => [...prev, slot]);
    }
  };

  const handleAddCustomTimeSlot = () => {
    const trimmed = customTimeInput.trim();
    if (!trimmed) {
      alert(T.host.enterTimeSlotAlert);
      return;
    }
    if (availableTimeSlots.includes(trimmed)) {
      alert(T.host.timeSlotAlreadyRegisteredAlert);
      return;
    }
    setAvailableTimeSlots((prev) => [...prev, trimmed]);
    setCustomTimeInput("");
  };

  const handleRemoveTimeSlot = (slotToRemove: string) => {
    setAvailableTimeSlots((prev) => prev.filter((slot) => slot !== slotToRemove));
  };

  const handleAddHouseSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !description.trim() || !location.trim()) {
      alert(T.host.requiredFieldsAlert);
      return;
    }

    if (uploadedImages.length === 0) {
      alert(T.host.minOnePhotoAlert);
      return;
    }


    if (availableDates.length === 0) {
      alert(T.host.minOneDateAlert);
      return;
    }

    if (availableTimeSlots.length === 0) {
      alert(T.host.minOneTimeSlotAlert);
      return;
    }

    onAddHouse({
      title,
      description,
      pricePerVisit,
      location,
      locationDetail: locationDetail.trim(),
      maxGuests,
      imageUrl: uploadedImages[0], // 첫 번째 이미지를 대표(썸네일) 컷으로 등록
      imageUrls: uploadedImages, // 전체 등록한 이미지 목록 (최대 8장) 보존
      amenities: [],
      availableDates,
      availableTimeSlots,
      rooms,
      bathrooms,
      area,
      residencyDocRegistration: residencyRegistrationDoc,
      residencyDocUtility: residencyUtilityDoc,
      lat: coords?.lat,
      lng: coords?.lng,
    });

    setIsSuccess(true);
    // Reset form
    setTitle("");
    setDescription("");
    setPricePerVisit(30000);
    setLocation("");
    setLocationDetail("");
    setCoords(null);
    setMaxGuests(2);
    setRooms(3);
    setBathrooms(2);
    setArea(24);
    setUploadedImages([]);
    setResidencyRegistrationDoc("");
    setResidencyUtilityDoc("");
    setAvailableDates(getNextDays(3));
    setAvailableTimeSlots([T.host.timeSlotMorning, T.host.timeSlotAfternoon1, T.host.timeSlotAfternoon2, T.host.timeSlotEvening]);
    setDateInput("");
    setCustomTimeInput("");

    setTimeout(() => {
      setIsSuccess(false);
    }, 3000);
  };

  return (
    <div className="space-y-8 animate-fadeIn">
      {/* Form to List new house */}
      <div className="max-w-3xl mx-auto w-full bg-white rounded-[10px] border border-neutral-200 p-6 md:p-8 space-y-6">
          <div className="flex items-center gap-2.5">
            <h3 className="font-bold text-neutral-900 text-sm md:text-base flex items-center gap-2">
              <PlusCircle className="w-4 h-4 text-[#008000]" />
              <span>{T.host.registerListingTitle}</span>
            </h3>
          </div>

          {isSuccess && (
            <div className="bg-[#008000]/10 text-[#008000] text-xs md:text-sm font-bold p-4 rounded-[10px] border border-[#008000] flex items-center gap-2 animate-bounce">
              <svg className="w-5 h-5 text-[#008000] shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M5 13l4 4L19 7" />
              </svg>
              <span>{T.registration.approvalNotice}</span>
            </div>
          )}

          {hostHouses.length === 0 && registrationStep === 1 && (
            <section className="space-y-3 rounded-[10px] border border-neutral-200 bg-white p-4">
              <h4 className="text-sm font-bold text-neutral-900">{T.registration.firstGuideTitle}</h4>
              <ol className="grid gap-3 sm:grid-cols-3">
                {T.registration.firstGuideSteps.map((step, index) => (
                  <li key={step.title} className="flex gap-2.5">
                    <span className="flex size-6 shrink-0 items-center justify-center rounded-full border border-[#008000] text-xs font-bold text-[#008000]">{index + 1}</span>
                    <div className="min-w-0 space-y-0.5">
                      <p className="text-xs font-bold text-neutral-800">{step.title}</p>
                      <p className="text-xs leading-5 text-neutral-500">{step.description}</p>
                    </div>
                  </li>
                ))}
              </ol>
              <p className="text-xs leading-5 text-neutral-500">{T.registration.firstGuidePrivacy}</p>
            </section>
          )}

          <div ref={formTopRef} className="scroll-mt-24 space-y-2" aria-live="polite">
            <p className="text-xs font-bold text-[#008000]">{T.registration.progress(registrationStep)} · {T.registration.steps[registrationStep - 1]}</p>
            <ol className="grid grid-cols-4 gap-2" aria-label={T.registration.summary}>{T.registration.steps.map((label, index) => <li key={label} aria-current={registrationStep === index + 1 ? "step" : undefined} className={`border-t-4 pt-2 text-xs ${registrationStep >= index + 1 ? "border-[#008000] text-[#008000]" : "border-neutral-200 text-neutral-500"}`}>{index + 1}. {label}</li>)}</ol>
          </div>
          <form noValidate onSubmit={(event) => {
            if (registrationStep !== 4) { event.preventDefault(); if (validateStep(registrationStep)) moveToStep(registrationStep + 1); return; }
            for (const step of [1, 2, 3]) {
              if (!validateStep(step)) { event.preventDefault(); setRegistrationStep(step); return; }
            }
            handleAddHouseSubmit(event);
            setRegistrationStep(1);
          }} className="space-y-5 [&_button]:min-h-11 [&_input:not([type=file])]:min-h-11">
            <fieldset hidden={registrationStep !== 1} disabled={registrationStep !== 1} className="space-y-5">
            {/* Title / Description */}
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-neutral-700 mb-1.5">{T.host.titleLabel}</label>
                <input
                  type="text"
                  placeholder={T.host.titlePlaceholder}
                  value={title}
                  maxLength={T.host.titleMaxLength}
                  onChange={(e) => setTitle(e.target.value.slice(0, T.host.titleMaxLength))}
                  className="w-full text-xs font-bold border border-neutral-200 focus:border-[#008000] focus:outline-hidden p-3 rounded-[10px] bg-neutral-50/50 focus:bg-white transition-all text-neutral-800"
                  required
                />
              </div>


            </div>

            {/* Pricing & Location & Guests count */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-bold text-neutral-700 mb-1.5">{T.host.priceLabel}</label>
                <input
                  type="number"
                  placeholder={T.host.pricePlaceholder}
                  value={pricePerVisit}
                  onChange={(e) => setPricePerVisit(Math.max(1000, Number(e.target.value)))}
                  className="w-full text-xs font-bold border border-neutral-200 focus:border-[#008000] focus:outline-hidden p-3 rounded-[10px] bg-neutral-50/50 focus:bg-white transition-all text-neutral-800"
                  min="1000"
                  step="1000"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-neutral-700 mb-1.5">
                  {T.host.maxGuestsLabel}
                </label>
                <div className="flex items-center border border-neutral-200 rounded-[10px] bg-neutral-50/50 p-2 text-xs justify-between">
                  <span className="text-neutral-500 pl-2 text-xs">{T.host.accompaniedTourLabel}</span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setMaxGuests(Math.max(1, maxGuests - 1))}
                      className="w-11 h-11 rounded-[10px] border border-neutral-200 bg-white hover:bg-neutral-100 flex items-center justify-center font-bold"
                    >
                      -
                    </button>
                    <span className="font-bold text-neutral-800 w-5 text-center">{maxGuests}</span>
                    <button
                      type="button"
                      onClick={() => setMaxGuests(maxGuests + 1)}
                      className="w-11 h-11 rounded-[10px] border border-neutral-200 bg-white hover:bg-neutral-100 flex items-center justify-center font-bold"
                    >
                      +
                    </button>
                  </div>
                </div>
              </div>


            </div>

            {/* 매물 내부 구조 상세 스펙 */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 border-t border-neutral-100 pt-4">
              <div>
                <label className="block text-xs font-bold text-neutral-700 mb-1.5">{T.host.roomsLabel}</label>
                <input
                  type="number"
                  placeholder={T.host.roomsPlaceholder}
                  value={rooms}
                  onChange={(e) => setRooms(Math.max(1, Number(e.target.value)))}
                  className="w-full text-xs font-bold border border-neutral-200 focus:border-[#008000] focus:outline-hidden p-3 rounded-[10px] bg-neutral-50/50 focus:bg-white transition-all text-neutral-800"
                  min="1"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-neutral-700 mb-1.5">{T.host.bathroomsLabel}</label>
                <input
                  type="number"
                  placeholder={T.host.bathroomsPlaceholder}
                  value={bathrooms}
                  onChange={(e) => setBathrooms(Math.max(1, Number(e.target.value)))}
                  className="w-full text-xs font-bold border border-neutral-200 focus:border-[#008000] focus:outline-hidden p-3 rounded-[10px] bg-neutral-50/50 focus:bg-white transition-all text-neutral-800"
                  min="1"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-neutral-700 mb-1.5">{T.host.areaLabel}</label>
                <input
                  type="number"
                  placeholder={T.host.areaPlaceholder}
                  value={area}
                  onChange={(e) => setArea(Math.max(1, Number(e.target.value)))}
                  className="w-full text-xs font-bold border border-neutral-200 focus:border-[#008000] focus:outline-hidden p-3 rounded-[10px] bg-neutral-50/50 focus:bg-white transition-all text-neutral-800"
                  min="1"
                  required
                />
              </div>
            </div>

            </fieldset>
            <fieldset hidden={registrationStep !== 2} disabled={registrationStep !== 2} className="space-y-5">
              <div className="relative z-20">
                <label className="block text-xs font-bold text-neutral-700 mb-1.5">
                  {T.host.locationLabel}
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    placeholder={T.host.locationPlaceholder}
                    value={location}
                    readOnly
                    className="min-w-0 flex-1 text-xs font-bold border border-neutral-200 focus:outline-hidden p-3 rounded-[10px] bg-neutral-100 text-neutral-800 cursor-default"
                    required
                  />
                  <button
                    type="button"
                    onClick={openAddressSearch}
                    className="shrink-0 px-3 text-xs font-bold rounded-[10px] border border-[#008000] text-[#008000] hover:bg-[#008000] hover:text-white transition-all"
                  >
                    {T.host.addressSearchButton}
                  </button>
                </div>

                <input
                  type="text"
                  placeholder={T.host.locationDetailPlaceholder}
                  value={locationDetail}
                  onChange={(e) => setLocationDetail(e.target.value)}
                  className="mt-2 w-full text-xs font-bold border border-neutral-200 focus:border-[#008000] focus:outline-hidden p-3 rounded-[10px] bg-neutral-50/50 focus:bg-white transition-all text-neutral-800"
                  aria-label={T.host.locationDetailLabel}
                />
                <p className="mt-1.5 text-xs font-medium text-neutral-500">{T.host.locationDetailNotice}</p>

                {(isGeocoding || coords) && (
                  <div className="mt-2 w-full rounded-[10px] overflow-hidden border border-neutral-200 bg-neutral-100">
                    {coords && registrationStep === 2 ? (
                      <>
                        <p className="px-3 pt-2 text-[11px] font-bold text-neutral-500">
                          {T.host.mapGuide}
                        </p>
                        <LocationPickerMap
                          lat={coords.lat}
                          lng={coords.lng}
                          onChange={(lat, lng) => setCoords({ lat, lng })}
                        />
                      </>
                    ) : (
                      <div className="w-full h-[220px] md:h-[260px] flex items-center justify-center text-xs font-bold text-neutral-500">
                        지도를 불러오는 중...
                      </div>
                    )}
                  </div>
                )}

                {isAddressSearchOpen && (
                  <div className="absolute top-full left-0 right-0 mt-2 z-50 rounded-[10px] bg-white shadow-2xl border border-neutral-200 overflow-hidden">
                    <button
                      type="button"
                      onClick={() => setIsAddressSearchOpen(false)}
                      className="absolute top-2 right-2 z-10 p-1.5 rounded-full bg-white/90 hover:bg-neutral-100 text-neutral-600 cursor-pointer"
                      aria-label="주소 검색 닫기"
                    >
                      <X size={18} />
                    </button>
                    <div ref={addressSearchRef} className="w-full h-[320px] md:h-[400px]" />
                  </div>
                )}
              </div>            {/* Appointment Scheduling Settings (Visit Dates & Timeslots) */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5 border-t border-neutral-150 pt-5 pr-1">
              {/* Left Side: Appointment Dates Selection */}
              <div className="space-y-3">
                <label className="block text-xs font-black text-neutral-800 flex items-center gap-1.5">
                  <Calendar className="w-4 h-4 text-[#008000]" />
                  <span>{T.host.visitDatesLabel}</span>
                </label>
                <p className="text-[11px] text-neutral-450 leading-normal">
                  {T.host.visitDatesHelp}
                </p>

                <div className="flex gap-2">
                  <input
                    type="date"
                    value={dateInput}
                    min={new Date().toISOString().split("T")[0]}
                    onChange={(e) => setDateInput(e.target.value)}
                    className="min-w-0 flex-1 text-xs font-bold border border-neutral-200 focus:border-[#008000] focus:outline-hidden p-2 rounded-[10px] bg-neutral-50/50 text-neutral-800"
                  />
                  <button
                    type="button"
                    onClick={handleAddDate}
                    className="bg-white border border-[#008000] text-[#008000] hover:bg-[#008000] hover:text-white text-xs font-black px-3 py-2 rounded-[10px] transition-all cursor-pointer whitespace-nowrap"
                  >
                    {T.host.addDateButton}
                  </button>
                </div>

                <div className="flex flex-wrap gap-1.5 overflow-y-auto max-h-[85px] p-2 bg-neutral-50 rounded-[10px] border border-neutral-150">
                  {availableDates.length === 0 ? (
                    <span className="text-[10px] text-neutral-400 font-semibold p-1">
                      {T.host.noDatesSet}
                    </span>
                  ) : (
                    availableDates.map((date) => (
                      <span
                        key={date}
                        className="inline-flex items-center gap-1 text-[11px] font-bold bg-[#008000]/10 text-[#008000] p-1 px-2.5 rounded-[10px] border border-[#008000]/10 animate-fadeIn"
                      >
                        {date}
                        <button
                          type="button"
                          onClick={() => handleRemoveDate(date)}
                          className="hover:bg-[#008000]/10 text-[#008000] rounded-full w-3.5 h-3.5 inline-flex items-center justify-center text-[9px] font-black cursor-pointer"
                        >
                          ×
                        </button>
                      </span>
                    ))
                  )}
                </div>
              </div>

              {/* Right Side: Appointment Hours / Time slots Selection */}
              <div className="space-y-3">
                <label className="block text-xs font-black text-neutral-800 flex items-center gap-1.5">
                  <Clock className="w-4 h-4 text-[#008000]" />
                  <span>{T.host.timeSlotsLabel}</span>
                </label>
                <p className="text-[11px] text-neutral-450 leading-normal">
                  {T.host.timeSlotsHelp}
                </p>

                {/* Preset Time Slots Toggler */}
                <div className="grid grid-cols-2 gap-1.5">
                  {[T.host.timeSlotMorning, T.host.timeSlotAfternoon1, T.host.timeSlotAfternoon2, T.host.timeSlotEvening].map(
                    (slot) => {
                      const isChecked = availableTimeSlots.includes(slot);
                      return (
                        <button
                          type="button"
                          key={slot}
                          onClick={() => handleToggleTimeSlot(slot)}
                          className={`text-[11px] font-bold py-1.5 rounded-[10px] border transition-all cursor-pointer ${
                            isChecked
                              ? "bg-white border-[#008000] text-[#008000] font-extrabold"
                              : "bg-white border-neutral-200 text-neutral-600 hover:border-neutral-300"
                          }`}
                        >
                          {slot}
                        </button>
                      );
                    },
                  )}
                </div>

                {/* Custom Time Slot Creator */}
                <div className="flex gap-2">
                  <input
                    type="text"
                    placeholder={T.host.customTimeSlotPlaceholder}
                    value={customTimeInput}
                    onChange={(e) => setCustomTimeInput(e.target.value)}
                    className="min-w-0 flex-1 text-xs font-bold border border-neutral-200 focus:border-[#008000] focus:outline-hidden p-2 rounded-[10px] bg-neutral-50/50 text-neutral-800"
                  />
                  <button
                    type="button"
                    onClick={handleAddCustomTimeSlot}
                    className="bg-white border border-[#008000] text-[#008000] hover:bg-[#008000] hover:text-white text-xs font-black px-3 py-2 rounded-[10px] transition-all cursor-pointer whitespace-nowrap"
                  >
                    {T.host.addTimeSlotButton}
                  </button>
                </div>

                <div className="flex flex-wrap gap-1.5 overflow-y-auto max-h-[85px] p-2 bg-neutral-50 rounded-[10px] border border-neutral-150">
                  {availableTimeSlots.length === 0 ? (
                    <span className="text-[10px] text-neutral-400 font-semibold p-1">
                      {T.host.noTimeSlotsActive}
                    </span>
                  ) : (
                    availableTimeSlots.map((slot) => (
                      <span
                        key={slot}
                        className="inline-flex items-center gap-1 text-[11px] font-bold bg-neutral-100 text-neutral-800 p-1 px-2.5 rounded-[10px] border border-neutral-200"
                      >
                        {slot}
                        <button
                          type="button"
                          onClick={() => handleRemoveTimeSlot(slot)}
                          className="hover:bg-neutral-200 text-neutral-900 rounded-full w-3.5 h-3.5 inline-flex items-center justify-center text-[9px] font-black cursor-pointer"
                        >
                          ×
                        </button>
                      </span>
                    ))
                  )}
                </div>
              </div>
            </div>

            </fieldset>
            <fieldset hidden={registrationStep !== 3} disabled={registrationStep !== 3} className="space-y-5">
              <div>
                <label className="block text-xs font-bold text-neutral-700 mb-1.5">
                  {T.host.descriptionLabel}
                </label>
                <textarea
                  placeholder={T.host.descriptionPlaceholder}
                  rows={4}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full text-xs font-bold border border-neutral-200 focus:border-[#008000] focus:outline-hidden p-3 rounded-[10px] bg-neutral-50/50 focus:bg-white transition-all text-neutral-800"
                  required
                />
              </div>            {/* Image Upload Dropzone (Max 8 photos, Supports Drag & Drop) */}
            <div className="space-y-3">
              <div className="flex justify-between items-center text-xs font-bold text-neutral-700">
                <span>{T.host.photosLabel}</span>
                <span className={`text-[11px] ${uploadedImages.length === 8 ? "text-amber-600" : "text-neutral-400"}`}>
                  {uploadedImages.length}{T.host.photosUploadedSuffix}
                </span>
              </div>

              {/* Dropzone container */}
              <label
                htmlFor="house-images-uploader"
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
                className={`flex flex-col items-center justify-center border-2 border-dashed rounded-[10px] p-6 text-center cursor-pointer transition-all gap-2 block ${
                  isDragging
                    ? "border-[#008000] bg-[#008000]/10/50 scale-[0.99] text-[#008000]"
                    : "border-neutral-250 bg-neutral-50/50 hover:bg-neutral-50 hover:border-[#008000] text-neutral-500"
                }`}
              >
                <input
                  type="file"
                  id="house-images-uploader"
                  multiple
                  accept="image/*"
                  onChange={handleFileChange}
                  className="hidden"
                  disabled={uploadedImages.length >= 8}
                />

                <Upload className={`w-8 h-8 ${isDragging ? "text-[#008000] animate-bounce" : "text-neutral-400"}`} />
                <div>
                  <p className="text-xs font-bold text-neutral-800">
                    {T.host.dropzoneTitle}
                  </p>
                  <p className="text-[10px] text-neutral-400 mt-1 leading-normal">
                    {T.host.dropzoneSubtitle}
                  </p>
                </div>
              </label>

              {/* Image Previews / Thumbnails Grid */}
              {uploadedImages.length > 0 && (
                <div className="grid grid-cols-4 sm:grid-cols-8 gap-3.5 pt-1.5">
                  {uploadedImages.map((imageUri, index) => (
                    <div
                      key={index}
                      className="relative rounded-[10px] overflow-hidden aspect-square border border-neutral-200 bg-neutral-100 animate-fadeIn group"
                    >
                      <img
                        src={imageUri}
                        alt={`${T.host.registeredPhotoAltPrefix}${index + 1}`}
                        className="w-full h-full object-cover"
                        referrerPolicy="no-referrer"
                      />

                      {/* Delete button badge */}
                      <button
                        type="button"
                        onClick={() => handleRemoveImage(index)}
                        className="absolute top-1 right-1 bg-black/75 hover:bg-red-600 text-white p-1 rounded-full transition-colors cursor-pointer"
                        title={T.host.deletePhotoTitle}
                      >
                        <X className="w-3 h-3" />
                      </button>

                      {/* Main representative image badge on first index */}
                      {index === 0 && (
                        <div className="absolute bottom-1 left-1 right-1 bg-[#008000] text-white py-0.5 text-[8px] font-black text-center rounded-[10px] pointer-events-none select-none tracking-tight">
                          {T.host.mainPhotoBadge}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* 거주 증빙 문서 추가 (주민등록등본/초본 + 요금 납부 영수증) */}
            <div className="space-y-3 border-t border-neutral-100 pt-5">
              <div className="flex items-center gap-1.5 text-xs font-black text-neutral-800">
                <ShieldCheck className="w-4 h-4 text-[#008000]" />
                <span>{T.host.residencyTitle}</span>
              </div>
              <p className="text-[11px] text-neutral-450 leading-normal">{T.host.residencyHelp}</p>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {([
                  { id: "residency-doc-1", label: T.host.residencyDoc1Label, value: residencyRegistrationDoc, set: setResidencyRegistrationDoc },
                  { id: "residency-doc-2", label: T.host.residencyDoc2Label, value: residencyUtilityDoc, set: setResidencyUtilityDoc },
                ] as const).map((doc) => (
                  <div key={doc.id} className="space-y-1.5">
                    <label className="block text-[11px] font-bold text-neutral-700">{doc.label}</label>
                    {doc.value ? (
                      <div className="relative rounded-[10px] overflow-hidden border border-[#008000] bg-neutral-100 aspect-4/3">
                        <img src={doc.value} alt={doc.label} className="w-full h-full object-cover" />
                        <button
                          type="button"
                          onClick={() => doc.set("")}
                          className="absolute top-1.5 right-1.5 bg-black/75 hover:bg-red-600 text-white p-1 rounded-full transition-colors cursor-pointer"
                          title={T.host.residencyDeleteTitle}
                        >
                          <X className="w-3 h-3" />
                        </button>
                        <div className="absolute bottom-1.5 left-1.5 right-1.5 bg-[#008000] text-white py-0.5 text-[9px] font-black text-center rounded-[10px]">
                          {T.host.residencyUploadedBadge}
                        </div>
                      </div>
                    ) : (
                      <label
                        htmlFor={doc.id}
                        className="flex flex-col items-center justify-center gap-1.5 border-2 border-dashed border-neutral-250 bg-neutral-50/50 hover:bg-neutral-50 hover:border-[#008000] rounded-[10px] p-5 text-center cursor-pointer transition-all aspect-4/3"
                      >
                        <input
                          type="file"
                          id={doc.id}
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => handleResidencyFileChange(e, doc.set)}
                        />
                        <Upload className="w-6 h-6 text-neutral-400" />
                        <span className="text-[10px] font-bold text-neutral-500">{T.host.residencyUploadHint}</span>
                      </label>
                    )}
                  </div>
                ))}
              </div>
            </div>

            </fieldset>
            {registrationStep === 4 && <section className="space-y-4 rounded-[10px] border border-neutral-200 p-4">
              <h4 className="text-sm font-bold text-neutral-900">{T.registration.summary}</h4>
              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs text-neutral-700">
                {[
                  [T.host.titleLabel, title], [T.host.priceLabel, `₩${pricePerVisit.toLocaleString("ko-KR")}`],
                  [T.host.maxGuestsLabel, maxGuests], [T.host.roomsLabel, rooms], [T.host.bathroomsLabel, bathrooms], [T.host.areaLabel, area],
                  [T.host.locationLabel, `${location} ${locationDetail}`], [T.host.visitDatesLabel, availableDates.join(", ")],
                  [T.host.timeSlotsLabel, availableTimeSlots.join(", ")], [T.host.descriptionLabel, description],
                ].map(([label, value]) => <div key={String(label)} className="min-w-0"><dt className="font-bold">{label}</dt><dd className="mt-1 break-words whitespace-pre-line">{value}</dd></div>)}
              </dl>
              <div className="grid grid-cols-3 gap-2">{uploadedImages.map((image, index) => <img key={index} src={image} alt={`${T.host.registeredPhotoAltPrefix}${index + 1}`} className="aspect-square w-full rounded-[10px] object-cover" />)}</div>
              <p className="text-xs text-[#008000]">{T.registration.approvalNotice}</p>
            </section>}
            {stepError && <p role="alert" className="text-sm text-neutral-700">{stepError}</p>}
            <div className="flex gap-3">
              {registrationStep > 1 && <button type="button" onClick={() => moveToStep(registrationStep - 1)} className="min-h-11 rounded-[10px] border border-[#008000] bg-white px-5 text-sm font-bold text-[#008000]">{T.registration.previous}</button>}
              {registrationStep < 4 ? <button key="next-step" type="button" onClick={() => { if (validateStep(registrationStep)) moveToStep(registrationStep + 1); }} className="min-h-11 flex-1 rounded-[10px] border border-[#008000] bg-white px-4 text-sm font-bold text-[#008000]">{T.registration.next}</button> :
                <button key="submit-listing" type="submit" className="min-h-11 flex-1 rounded-[10px] border border-[#008000] bg-white px-4 text-sm font-bold text-[#008000]">{T.host.submitListingButton}</button>}
            </div>
          </form>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        {/* List of current listings */}
        <div className="bg-white rounded-[10px] border border-neutral-200 p-5 space-y-4">
          <h4 className="font-bold text-neutral-900 text-sm md:text-base flex items-center gap-2">
            <ListFilter className="w-4 h-4 text-[#008000]" />
            <span>{T.host.myListingsPrefix}{hostHouses.length}{T.host.myListingsSuffix}</span>
          </h4>

          {hostHouses.length === 0 ? (
            <p className="text-neutral-400 text-xs text-center py-6 font-semibold">
              {T.host.noListingsYet}
            </p>
          ) : (
            <div className="divide-y divide-neutral-105 max-h-[190px] overflow-y-auto pr-1">
              {hostHouses.map((hCode) => (
                <div key={hCode.id} className="py-2.5 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <img
                      src={hCode.imageUrl}
                      alt=""
                      className="w-10 h-10 rounded-[10px] object-cover bg-neutral-100 shrink-0 border border-neutral-200"
                      referrerPolicy="no-referrer"
                    />
                    <div className="min-w-0">
                      <h5 className="text-xs font-bold text-neutral-800 truncate" title={hCode.title}>
                        {hCode.title}
                      </h5>
                      <p className="text-[10px] text-neutral-500 font-semibold">
                        {T.host.specRoomsPrefix}{hCode.rooms ?? 3}{T.host.specRoomsMid}{hCode.bathrooms ?? 2}{T.host.specBathroomsMid}{hCode.area ?? 24}{T.host.specAreaSuffix}
                      </p>
                      <p className="text-[10px] text-[#008000] font-bold">
                        ₩{hCode.pricePerVisit.toLocaleString()}{T.host.perGuideSuffix}
                      </p>
                      {(hCode.approvalStatus ?? 'pending') !== 'approved' && (
                        <p
                          className={`text-[10px] font-bold mt-0.5 ${
                            (hCode.approvalStatus ?? 'pending') === 'rejected'
                              ? 'text-rose-600'
                              : 'text-amber-600'
                          }`}
                        >
                          {(hCode.approvalStatus ?? 'pending') === 'rejected'
                            ? `${T.host.approvalRejected}${hCode.rejectReason ? ` · ${hCode.rejectReason}` : ''}`
                            : T.host.approvalPending}
                        </p>
                      )}
                    </div>
                  </div>
                  <button
                    onClick={() => onSelectHouse(hCode)}
                    className="shrink-0 text-[10px] font-bold px-2 py-1 border border-neutral-200 hover:border-[#008000] hover:text-[#008000] rounded-[10px] text-neutral-600 bg-white flex items-center gap-1 cursor-pointer"
                  >
                    <Eye className="w-3 h-3 text-[#008000]" />
                    {T.host.inspectButton}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Incoming Bookings panel */}
        <div className="bg-white rounded-[10px] border border-neutral-200 p-5 space-y-4 flex flex-col h-[400px]">
          <h4 className="font-bold text-neutral-900 text-sm md:text-base flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ClipboardCheck className="w-4 h-4 text-[#008000]" />
              <span>{T.host.applicantsListTitle}</span>
            </div>
            {pendingCount > 0 && (
              <span className="bg-[#008000]/10 text-[#008000] text-[10px] font-bold px-2 py-0.5 rounded-full">
                {T.host.negotiatingPrefix}{pendingCount}
              </span>
            )}
          </h4>

          {receivedBookings.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center p-6 bg-neutral-50 rounded-[10px] border border-dashed border-neutral-200">
              <Calendar className="w-10 h-10 text-neutral-300 mb-2" />
              <p className="text-neutral-500 text-xs font-bold">{T.host.noBookingsYet}</p>
            </div>
          ) : (
            <div className="flex-1 overflow-y-auto space-y-3 pr-1">
              {receivedBookings.map((bk) => (
                <div
                  key={bk.id}
                  className="p-3.5 bg-neutral-50 border border-neutral-200 rounded-[10px] flex flex-col gap-2.5 relative"
                >
                  <div className="flex justify-between items-start">
                    <div className="flex items-center gap-2">
                      <div className="w-7 h-7 rounded-full bg-[#008000]/10 text-[#008000] flex items-center justify-center font-bold text-xs shrink-0">
                        <User className="w-3.5 h-3.5 text-[#008000]" />
                      </div>
                      <div>
                        <span className="text-xs font-bold text-neutral-800">{bk.guestName}</span>
                        <span className="text-[10px] text-neutral-400 ml-1">{T.host.buyerAspirant}</span>
                      </div>
                    </div>

                    {/* Status pill */}
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                        bk.status === "confirmed"
                          ? "bg-[#008000]/10 text-[#008000]"
                          : bk.status === "cancelled"
                            ? "bg-neutral-200 text-neutral-600"
                            : bk.status === "completed"
                              ? "bg-[#008000]/10 text-[#008000]"
                              : "bg-[#008000]/10 text-[#008000]"
                      }`}
                    >
                      {bk.status === "confirmed"
                        ? T.host.statusConfirmed
                        : bk.status === "cancelled"
                          ? T.host.statusCancelled
                          : bk.status === "completed"
                            ? T.host.statusCompleted
                            : T.host.statusPending}
                    </span>
                  </div>

                  {/* Booking stays summary */}
                  <div className="text-xs text-neutral-600 border-t border-neutral-150 pt-2 space-y-1 font-semibold">
                    <p className="font-bold text-neutral-800 truncate mb-1">{T.host.tourHousePrefix}{bk.houseTitle}</p>
                    <p className="text-[11px]">
                      <span className="text-neutral-400 shrink-0">{T.host.matchScheduleLabel}</span> {bk.visitDate} ({bk.visitTimeSlot})
                    </p>
                    <p className="text-[11px]">
                      <span className="text-neutral-400 shrink-0">{T.host.accompanyCountLabel}</span> {bk.totalVisitors}{T.host.peopleSuffix}
                    </p>
                    <p className="text-[11px] font-bold text-[#008000]">
                      <span className="text-neutral-400 font-semibold text-neutral-600">{T.host.settlementAmountLabel}</span> ₩
                      {bk.totalPrice.toLocaleString()}
                    </p>
                  </div>

                  {/* Pending Action Buttons */}
                  {bk.status === "pending" && (
                    <div className="grid grid-cols-2 gap-2 border-t border-neutral-150 pt-2 text-xs font-sans">
                      <button
                        onClick={() => onUpdateBookingStatus(bk.id, "cancelled")}
                        className="py-1 px-2 border border-neutral-300 rounded-[10px] hover:border-neutral-400 font-bold text-neutral-500 hover:text-neutral-850 bg-white cursor-pointer transition-all"
                      >
                        {T.host.rejectButton}
                      </button>
                      <button
                        onClick={() => onUpdateBookingStatus(bk.id, "confirmed")}
                        className="py-1 px-2 bg-white border border-[#008000] text-[#008000] hover:bg-[#008000] hover:text-white font-bold rounded-[10px] cursor-pointer transition-all"
                      >
                        {T.host.acceptButton}
                      </button>
                    </div>
                  )}

                  {/* 수락된 예약: 방문일 도착 확인 (완료는 방문자가 누른다) */}
                  {bk.status === "confirmed" && bk.paymentStatus === "paid" && (
                    <TourArrival booking={bk} role="host" onArrive={onArrive} />
                  )}
                  {settlements[bk.id] && settlements[bk.id]?.payoutStatus !== "paid" && (
                    <p className="border-t border-neutral-150 pt-2 text-xs font-bold text-neutral-700">
                      {settlements[bk.id]?.payoutStatus === "on_hold"
                        ? T.tour.payoutOnHold
                        : `${T.tour.payoutPending} ₩${(settlements[bk.id]?.hostAmount ?? 0).toLocaleString()}`}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
