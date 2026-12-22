import React, { useEffect, useRef, useState } from "react";
import { UserCircle2, Heart, Camera } from "lucide-react";
import { Button } from "@/components/ui/button";
import { fetchFavoriteIds, setFavorite } from "../favorites";
import { supabase } from "@/integrations/supabase/client";
import { T } from "../strings";
import WalletCard from "./WalletCard";
import { getHostSettlements } from "@/lib/payments.functions";
import { House, Booking, UserProfile } from "../types";

// 한국 주요 은행 목록 (은행명 드롭다운용)
const KOREAN_BANKS = [
  "국민은행",
  "신한은행",
  "우리은행",
  "하나은행",
  "농협은행",
  "카카오뱅크",
  "토스뱅크",
  "케이뱅크",
  "기업은행",
  "산업은행",
  "SC제일은행",
  "한국씨티은행",
  "수협은행",
  "우체국예금",
  "대구은행",
  "부산은행",
  "경남은행",
  "광주은행",
  "전북은행",
  "제주은행",
  "저축은행",
];

interface MyInfoDashboardProps {
  houses: House[];
  bookings: Booking[];
  currentUser: UserProfile;
  onSelectHouse?: (h: House) => void;
  onProfileUpdated?: (profile: UserProfile) => void;
}

export default function MyInfoDashboard({
  houses,
  bookings,
  currentUser,
  onSelectHouse,
  onProfileUpdated,
}: MyInfoDashboardProps) {
  const [accountEmail, setAccountEmail] = useState<string>("");
  const [joinedAt, setJoinedAt] = useState<string>("");
  const [favoriteIds, setFavoriteIds] = useState<string[]>([]);
  useEffect(() => {
    fetchFavoriteIds(currentUser.id).then(setFavoriteIds);
  }, [currentUser.id]);
  const favoriteHouses = houses.filter((h) => favoriteIds.includes(h.id));

  const [phone, setPhone] = useState<string>(currentUser.phone ?? "");
  const [bankName, setBankName] = useState<string>(currentUser.bankName ?? "");
  const [bankAccount, setBankAccount] = useState<string>(currentUser.bankAccount ?? "");
  const [avatar, setAvatar] = useState(currentUser.avatar);
  const avatarInputRef = useRef<HTMLInputElement>(null);

  const [isEditing, setIsEditing] = useState<boolean>(false);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [pendingConfirm, setPendingConfirm] = useState<null | "save" | "cancel">(null);
  const [isProcessingAvatar, setIsProcessingAvatar] = useState(false);
  const [newPassword, setNewPassword] = useState<string>("");
  const [newPasswordConfirm, setNewPasswordConfirm] = useState<string>("");

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { data } = await supabase.auth.getUser();
      if (cancelled || !data.user) return;
      setAccountEmail(data.user.email ?? "");
      setJoinedAt(data.user.created_at ? data.user.created_at.split("T")[0] : "");
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Keep local fields in sync when the profile loads/changes externally
  useEffect(() => {
    setPhone(currentUser.phone ?? "");
    setBankName(currentUser.bankName ?? "");
    setBankAccount(currentUser.bankAccount ?? "");
    setAvatar(currentUser.avatar);
  }, [currentUser.id, currentUser.phone, currentUser.bankName, currentUser.bankAccount, currentUser.avatar]);

  // Filter objects owned by the current host
  const hostHouses = houses.filter((h) => h.hostId === currentUser.id);
  const hostHouseIds = hostHouses.map((h) => h.id);
  const receivedBookings = bookings.filter((b) => hostHouseIds.includes(b.houseId));

  // Stats calculation
  const totalHostEarnings = receivedBookings
    .filter((b) => b.status === "confirmed" || b.status === "completed")
    .reduce((sum, b) => sum + b.totalPrice, 0);

  // 집주인 정산 대기·보류 금액 (실제 송금 전 기록)
  const [payouts, setPayouts] = useState({ pending: 0, onHold: 0 });
  useEffect(() => {
    let active = true;
    getHostSettlements()
      .then((rows) => {
        if (!active) return;
        const sum = (status: string) =>
          rows.filter((r) => r.payoutStatus === status).reduce((total, r) => total + r.hostAmount, 0);
        setPayouts({ pending: sum("pending"), onHold: rows.filter((r) => r.payoutStatus === "on_hold").length });
      })
      .catch(() => {});
    return () => { active = false; };
  }, [currentUser.id, bookings.length]);
  const confirmedCount = receivedBookings.filter((b) => b.status === "confirmed").length;
  const completedCount = receivedBookings.filter((b) => b.status === "completed").length;

  const handleAvatarChange = async (file?: File) => {
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 5 * 1024 * 1024) {
      alert(T.host.accountAvatarInvalidAlert);
      return;
    }
    setIsProcessingAvatar(true);
    try {
      const image = await createImageBitmap(file);
      const size = 320;
      const canvas = document.createElement("canvas");
      canvas.width = size;
      canvas.height = size;
      const context = canvas.getContext("2d");
      if (!context) throw new Error("Image canvas unavailable");
      const square = Math.min(image.width, image.height);
      context.drawImage(image, (image.width - square) / 2, (image.height - square) / 2, square, square, 0, 0, size, size);
      image.close();
      setAvatar(canvas.toDataURL("image/jpeg", 0.8));
    } catch (error) {
      console.error("avatar preparation error", error);
      alert(T.host.accountAvatarInvalidAlert);
    } finally {
      setIsProcessingAvatar(false);
    }
  };

  const passwordChangeRequested = newPassword.length > 0 || newPasswordConfirm.length > 0;

  const handleSave = async () => {
    if (passwordChangeRequested) {
      if (newPassword.length < 6) {
        alert(T.host.accountPasswordTooShortAlert);
        return;
      }
      if (newPassword !== newPasswordConfirm) {
        alert(T.host.accountPasswordMismatchAlert);
        return;
      }
    }
    setIsSaving(true);
    const { error } = await supabase
      .from("profiles")
      .update({
        phone: phone.trim(),
        bank_name: bankName.trim(),
        bank_account: bankAccount.trim(),
        avatar,
      })
      .eq("id", currentUser.id);
    if (error) {
      setIsSaving(false);
      console.error("profile update error", error);
      alert(T.host.accountSaveFailedAlert);
      return;
    }
    if (passwordChangeRequested) {
      const { error: passwordError } = await supabase.auth.updateUser({ password: newPassword });
      if (passwordError) {
        setIsSaving(false);
        console.error("password change error", passwordError);
        alert(T.host.accountPasswordChangeFailedAlert);
        return;
      }
    }
    setIsSaving(false);
    onProfileUpdated?.({
      ...currentUser,
      phone: phone.trim(),
      bankName: bankName.trim(),
      bankAccount: bankAccount.trim(),
      avatar,
    });
    setNewPassword("");
    setNewPasswordConfirm("");
    setIsEditing(false);
  };

  const resetPasswordFields = () => {
    setNewPassword("");
    setNewPasswordConfirm("");
  };

  const bankDisplay =
    [bankName, bankAccount].filter(Boolean).join(" ") || "-";

  return (
    <div className="space-y-8 animate-fadeIn">
      <WalletCard />
      {/* Host Earnings & Wallet Stats */}
      <div className="bg-white rounded-[10px] border border-neutral-200 p-5 md:p-6">
        <div className="mb-4">
          <span className="text-[11px] font-semibold text-neutral-500 block">
            {T.host.totalEarningsLabel}
          </span>
          <div className="mt-1 text-2xl md:text-3xl font-black text-neutral-900">
            ₩{totalHostEarnings.toLocaleString()}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <span className="text-[11px] font-semibold text-neutral-500 block">{T.host.confirmedCountPrefix}</span>
            <span className="text-lg font-bold text-neutral-900">{confirmedCount}{T.host.confirmedCountSuffix}</span>
          </div>
          <div>
            <span className="text-[11px] font-semibold text-neutral-500 block">{T.host.completedCountPrefix}</span>
            <span className="text-lg font-bold text-neutral-900">{completedCount}{T.host.completedCountSuffix}</span>
          </div>
          {(payouts.pending > 0 || payouts.onHold > 0) && (
            <>
              <div>
                <span className="text-[11px] font-semibold text-neutral-500 block">{T.wallet.pendingPayoutLabel}</span>
                <span className="text-lg font-bold text-[#008000]">₩{payouts.pending.toLocaleString()}</span>
              </div>
              <div>
                <span className="text-[11px] font-semibold text-neutral-500 block">{T.wallet.onHoldPayoutLabel}</span>
                <span className="text-lg font-bold text-neutral-900">{payouts.onHold}{T.host.completedCountSuffix}</span>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Account Info */}
      <div className="bg-white rounded-[10px] border border-neutral-200 p-5 md:p-6">
        <div className="flex items-center justify-between gap-2 mb-4">
          <h4 className="font-bold text-neutral-900 text-sm md:text-base flex items-center gap-2">
            <UserCircle2 className="w-4 h-4 text-[#008000]" />
            <span>{T.host.accountInfoTitle}</span>
          </h4>
          {!isEditing && (
            <Button
              type="button"
              onClick={() => setIsEditing(true)}
              variant="outline"
              size="sm"
              className="text-xs font-semibold rounded-full"
            >
              {T.host.accountEditButton}
            </Button>
          )}
        </div>

        <div className="flex flex-col items-center gap-2 mb-4">
          <img
            src={avatar}
            alt={T.host.accountAvatarAlt}
            className="w-20 h-20 rounded-full object-cover bg-muted"
            referrerPolicy="no-referrer"
          />
          {isEditing && (
            <>
              <input
                ref={avatarInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="sr-only"
                aria-label={T.host.accountAvatarUpdateButton}
                onChange={(e) => {
                  void handleAvatarChange(e.target.files?.[0]);
                  e.target.value = "";
                }}
              />
              <Button type="button" variant="ghost" size="sm" className="text-xs" disabled={isProcessingAvatar || isSaving} onClick={() => avatarInputRef.current?.click()}>
                <Camera aria-hidden="true" /> {T.host.accountAvatarUpdateButton}
              </Button>
            </>
          )}
        </div>

        <div className="divide-y divide-neutral-150">
          <div className="py-2.5 flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-neutral-500">{T.host.accountNameLabel}</span>
            <span className="text-sm font-bold text-neutral-900">{currentUser.name}</span>
          </div>
          <div className="py-2.5 flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-neutral-500">{T.host.accountEmailLabel}</span>
            <span className="text-sm font-bold text-neutral-900 break-all text-right">{accountEmail || "-"}</span>
          </div>
          <div className="py-2.5 flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-neutral-500">{T.host.accountJoinedLabel}</span>
            <span className="text-sm font-bold text-neutral-900">{joinedAt || "-"}</span>
          </div>
          <div className="py-2.5 flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-neutral-500">{T.host.accountPhoneLabel}</span>
            {isEditing ? (
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="010-1234-5678"
                className="w-60 md:w-[336px] h-9 text-sm font-bold text-neutral-900 text-right border border-neutral-200 rounded-[10px] px-2.5 focus:outline-none focus:border-neutral-400"
              />
            ) : (
              <span className="text-sm font-bold text-neutral-900 break-all text-right">{phone || "-"}</span>
            )}
          </div>
          <div className="py-2.5 flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-neutral-500 shrink-0">{T.host.accountBankLabel}</span>
            {isEditing ? (
              <div className="flex flex-col items-end gap-1.5">
                <select
                  dir="rtl"
                  value={bankName}
                  onChange={(e) => setBankName(e.target.value)}
                  className="w-60 md:w-[336px] h-9 text-sm font-bold text-neutral-900 text-right border border-neutral-200 rounded-[10px] px-2.5 bg-white appearance-none focus:outline-none focus:border-neutral-400"
                >
                  <option value="">{T.host.accountBankSelectPlaceholder}</option>
                  {KOREAN_BANKS.map((bank) => (
                    <option key={bank} value={bank}>{bank}</option>
                  ))}
                </select>
                <input
                  type="text"
                  value={bankAccount}
                  onChange={(e) => setBankAccount(e.target.value)}
                  placeholder={T.host.accountBankAccountPlaceholder}
                  className="w-60 md:w-[336px] h-9 text-sm font-bold text-neutral-900 text-right border border-neutral-200 rounded-[10px] px-2.5 focus:outline-none focus:border-neutral-400"
                />
              </div>
            ) : (
              <span className="text-sm font-bold text-neutral-900 break-all text-right">{bankDisplay}</span>
            )}
          </div>
          {isEditing && (
            <div className="py-2.5 flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-neutral-500 shrink-0">{T.host.accountPasswordLabel}</span>
              <div className="flex flex-col items-end gap-1.5">
                <input
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder={T.host.accountNewPasswordPlaceholder}
                  autoComplete="new-password"
                  className="w-60 md:w-[336px] h-9 text-sm font-bold text-neutral-900 text-right border border-neutral-200 rounded-[10px] px-2.5 focus:outline-none focus:border-neutral-400"
                />
                <input
                  type="password"
                  value={newPasswordConfirm}
                  onChange={(e) => setNewPasswordConfirm(e.target.value)}
                  placeholder={T.host.accountNewPasswordConfirmPlaceholder}
                  autoComplete="new-password"
                  className="w-60 md:w-[336px] h-9 text-sm font-bold text-neutral-900 text-right border border-neutral-200 rounded-[10px] px-2.5 focus:outline-none focus:border-neutral-400"
                />
              </div>
            </div>
          )}
        </div>

        {isEditing && (
          <div className="mt-4 flex items-center justify-end gap-2">
            <Button
              type="button"
              onClick={() => setPendingConfirm("cancel")}
              variant="outline"
              size="sm"
              className="text-xs font-semibold rounded-full"
            >
              {T.host.accountCancelButton}
            </Button>
            <Button
              type="button"
              onClick={() => setPendingConfirm("save")}
              disabled={isSaving || isProcessingAvatar}
              size="sm"
              className="text-xs font-semibold rounded-full"
            >
              {T.host.accountSaveButton}
            </Button>
          </div>
        )}
      </div>

      {/* 찜한 매물 */}
      <div className="bg-white rounded-[10px] border border-neutral-200 p-6 space-y-4">
        <h4 className="font-bold text-neutral-900 text-sm md:text-base flex items-center gap-2">
          <Heart className="w-4 h-4 text-[#008000]" />
          찜한 매물 ({favoriteHouses.length})
        </h4>
        {favoriteHouses.length === 0 ? (
          <p className="text-xs text-neutral-500">아직 찜한 매물이 없습니다. 상세보기에서 하트를 눌러 찜해보세요.</p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {favoriteHouses.map((h) => (
              <div key={h.id} className="flex items-center gap-3 border border-neutral-200 rounded-[10px] p-2">
                <button type="button" onClick={() => onSelectHouse?.(h)} className="flex items-center gap-3 flex-1 min-w-0 text-left">
                  <img src={h.imageUrl} alt={h.title} className="w-14 h-14 rounded-[10px] object-cover bg-neutral-100" />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-neutral-900 truncate">{h.title}</p>
                    <p className="text-[11px] text-neutral-500 truncate">{h.location}</p>
                  </div>
                </button>
                <button
                  type="button"
                  aria-label="찜 해제"
                  onClick={async () => {
                    setFavoriteIds((ids) => ids.filter((x) => x !== h.id));
                    await setFavorite(currentUser.id, h.id, false).catch(() => {});
                  }}
                  className="p-2"
                >
                  <Heart className="w-4 h-4 fill-rose-500 text-rose-500" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 확인 대화상자 */}
      {pendingConfirm && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-6"
          onClick={() => setPendingConfirm(null)}
        >
          <div
            className="w-full max-w-xs bg-white rounded-[10px] border border-neutral-200 shadow-xl p-5 space-y-4 animate-fadeIn"
            onClick={(e) => e.stopPropagation()}
          >
            <p className="text-sm font-semibold text-neutral-900 text-center whitespace-pre-line leading-relaxed">
              {pendingConfirm === "save" ? T.host.accountSaveConfirm : T.host.accountCancelConfirm}
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setPendingConfirm(null)}
                className="flex-1 h-9 text-xs font-semibold text-neutral-700 border border-neutral-200 rounded-full hover:bg-neutral-50 focus:outline-none focus:border-neutral-400"
              >
                {T.host.confirmDialogCancel}
              </button>
              <button
                type="button"
                onClick={() => {
                  const action = pendingConfirm;
                  setPendingConfirm(null);
                  if (action === "save") {
                    handleSave();
                  } else {
                    setPhone(currentUser.phone ?? "");
                    setBankName(currentUser.bankName ?? "");
                    setBankAccount(currentUser.bankAccount ?? "");
                    setAvatar(currentUser.avatar);
                    resetPasswordFields();
                    setIsEditing(false);
                  }
                }}
                disabled={pendingConfirm === "save" && (isSaving || isProcessingAvatar)}
                className="flex-1 h-9 text-xs font-semibold bg-white border border-[#008000] text-[#008000] rounded-full hover:bg-[#008000] hover:text-white disabled:opacity-50 focus:outline-none"
              >
                {T.host.confirmDialogConfirm}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
