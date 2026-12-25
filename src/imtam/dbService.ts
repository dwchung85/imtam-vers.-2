import { supabase } from '@/integrations/supabase/client';
import { Booking, House, SlotLoad, UserProfile } from './types';
import { T } from './strings';

// ============================
// Row <-> Domain mappers
// ============================
type HouseRow = {
  id: string;
  title: string;
  description: string;
  price_per_visit: number;
  image_url: string;
  image_urls: string[] | null;
  location: string;
  location_detail?: string | null;
  host_id: string;
  host_name: string;
  host_avatar: string;
  amenities: string[] | null;
  max_guests: number;
  rating: number | null;
  reviews_count: number;
  available_dates: string[] | null;
  available_time_slots: string[] | null;
  rooms: number | null;
  bathrooms: number | null;
  area: number | null;
  residency_doc_registration?: string | null;
  residency_doc_utility?: string | null;
  lat?: number | null;
  lng?: number | null;
  approval_status?: string | null;
  reject_reason?: string | null;
  residency_verified?: boolean | null;
};

type BookingRow = {
  id: string;
  house_id: string;
  house_title: string;
  house_image: string;
  house_price_per_visit: number;
  guest_id: string;
  guest_name: string;
  visit_date: string;
  visit_time_slot: string;
  total_visitors: number;
  total_price: number;
  status: 'pending' | 'confirmed' | 'cancelled' | 'completed';
  rating: number | null;
  created_at: string;
  payment_status?: string | null;
  guest_arrived_at?: string | null;
  host_arrived_at?: string | null;
  completed_at?: string | null;
  auto_completed?: boolean | null;
};

function houseFromRow(r: HouseRow): House {
  return {
    id: r.id,
    title: r.title,
    description: r.description,
    pricePerVisit: r.price_per_visit,
    imageUrl: r.image_url,
    imageUrls: r.image_urls ?? [],
    location: r.location,
    locationDetail: r.location_detail ?? '',
    hostId: r.host_id,
    hostName: r.host_name,
    hostAvatar: r.host_avatar,
    amenities: r.amenities ?? [],
    maxGuests: r.max_guests,
    rating: r.rating ?? undefined,
    reviewsCount: r.reviews_count ?? 0,
    availableDates: r.available_dates ?? [],
    availableTimeSlots: r.available_time_slots ?? [],
    rooms: r.rooms ?? undefined,
    bathrooms: r.bathrooms ?? undefined,
    area: r.area ?? undefined,
    residencyDocRegistration: r.residency_doc_registration ?? '',
    residencyDocUtility: r.residency_doc_utility ?? '',
    residencyVerified: r.residency_verified ?? Boolean(r.residency_doc_registration && r.residency_doc_utility),
    lat: r.lat ?? undefined,
    lng: r.lng ?? undefined,
    approvalStatus: (r.approval_status ?? 'pending') as 'pending' | 'approved' | 'rejected',
    rejectReason: r.reject_reason ?? '',
  };
}

function bookingFromRow(r: BookingRow): Booking {
  return {
    id: r.id,
    houseId: r.house_id,
    houseTitle: r.house_title,
    houseImage: r.house_image ?? '',
    housePricePerVisit: r.house_price_per_visit,
    guestId: r.guest_id,
    guestName: r.guest_name,
    visitDate: r.visit_date,
    visitTimeSlot: r.visit_time_slot,
    totalVisitors: r.total_visitors,
    totalPrice: r.total_price,
    status: r.status,
    paymentStatus: (r.payment_status ?? 'not_required') as Booking['paymentStatus'],
    rating: r.rating ?? undefined,
    createdAt: (r.created_at ?? '').split('T')[0],
    guestArrivedAt: r.guest_arrived_at ?? undefined,
    hostArrivedAt: r.host_arrived_at ?? undefined,
    completedAt: r.completed_at ?? undefined,
    autoCompleted: r.auto_completed ?? false,
  };
}

// ============================
// Profile
// ============================
export async function fetchProfile(userId: string): Promise<UserProfile | null> {
  const { data, error } = await supabase
    .from('profiles')
    .select('id, name, avatar, balance, phone, bank_name, bank_account')
    .eq('id', userId)
    .maybeSingle();
  if (error) {
    console.error('fetchProfile error', error);
    return null;
  }
  if (!data) return null;
  return {
    id: data.id,
    name: data.name,
    avatar: data.avatar,
    balance: Number(data.balance ?? 0),
    phone: data.phone ?? '',
    bankName: data.bank_name ?? '',
    bankAccount: data.bank_account ?? '',
  };
}

// ============================
// Houses
// ============================
// 목록에는 대표 사진 1장만 받고, 전체 사진·증빙 문서는 상세/관리자 화면에서만 받는다.
const HOUSE_LIST_COLS =
  'id, title, description, price_per_visit, image_url, location, host_id, host_name, host_avatar, amenities, max_guests, rating, reviews_count, available_dates, available_time_slots, rooms, bathrooms, area, lat, lng, approval_status, reject_reason, residency_verified';
// 상세 화면은 목록 칸에 전체 사진만 더해서 받는다. 동·호수는 공개 조회에 넣지 않는다.
const HOUSE_DETAIL_COLS = `${HOUSE_LIST_COLS}, image_urls`;

// 동·호수는 호스트, 관리자, 예약이 확정된 방문자에게만 행이 돌아온다.
export async function fetchHouseLocationDetails(houseIds?: string[]): Promise<Record<string, string>> {
  if (houseIds && houseIds.length === 0) return {};
  const query = supabase.from('house_private_details').select('house_id, location_detail');
  const { data, error } = await (houseIds ? query.in('house_id', houseIds) : query);
  if (error) {
    console.error('fetchHouseLocationDetails error', error);
    return {};
  }
  return Object.fromEntries((data ?? []).map((r) => [r.house_id, r.location_detail]));
}

export async function fetchHouseFull(houseId: string): Promise<House | null> {
  const { data, error } = await supabase
    .from('houses')
    .select(HOUSE_DETAIL_COLS)
    .eq('id', houseId)
    .maybeSingle();
  if (error || !data) return null;
  return houseFromRow(data as unknown as HouseRow);
}

// 거주 증빙 문서는 그 집의 호스트와 관리자에게만 행이 돌아온다. 공개 조회에는 넣지 않는다.
async function fetchResidencyDocs(houseIds?: string[]): Promise<Record<string, { registration: string; utility: string }>> {
  if (houseIds && houseIds.length === 0) return {};
  const query = supabase.from('house_residency_docs').select('house_id, doc_registration, doc_utility');
  const { data, error } = await (houseIds ? query.in('house_id', houseIds) : query);
  if (error) {
    console.error('fetchResidencyDocs error', error);
    return {};
  }
  return Object.fromEntries(
    (data ?? []).map((r) => [r.house_id, { registration: r.doc_registration, utility: r.doc_utility }]),
  );
}

// 관리자 화면용: 비공개로 보관하는 동·호수와 증빙 문서를 집 정보에 합친다.
async function withPrivateFields(list: House[], houseIds?: string[]): Promise<House[]> {
  const [details, docs] = await Promise.all([fetchHouseLocationDetails(houseIds), fetchResidencyDocs(houseIds)]);
  return list.map((h) => ({
    ...h,
    locationDetail: details[h.id] ?? h.locationDetail,
    residencyDocRegistration: docs[h.id]?.registration ?? h.residencyDocRegistration,
    residencyDocUtility: docs[h.id]?.utility ?? h.residencyDocUtility,
  }));
}

// 관리자 심사용: 사진·증빙 문서 포함 전체
export async function fetchHousesFull(): Promise<House[]> {
  const { data, error } = await supabase.from('houses').select('*').order('created_at', { ascending: false });
  if (error) {
    console.error('fetchHousesFull error', error);
    return [];
  }
  return withPrivateFields((data as HouseRow[]).map(houseFromRow));
}

export async function fetchHouses(): Promise<House[]> {
  const { data, error } = await supabase
    .from('houses')
    .select(HOUSE_LIST_COLS)
    .order('created_at', { ascending: false });
  if (error) {
    console.error('fetchHouses error', error);
    return [];
  }
  return (data as unknown as HouseRow[]).map(houseFromRow);
}

export async function addHouseListingDb(
  input: Omit<House, 'id' | 'rating' | 'reviewsCount'>,
): Promise<House | null> {
  const { data, error } = await supabase
    .from('houses')
    .insert({
      title: input.title,
      description: input.description,
      price_per_visit: input.pricePerVisit,
      image_url: input.imageUrl,
      image_urls: input.imageUrls ?? [],
      location: input.location,
      location_detail: input.locationDetail ?? '',
      host_id: input.hostId,
      host_name: input.hostName,
      host_avatar: input.hostAvatar,
      amenities: input.amenities ?? [],
      max_guests: input.maxGuests,
      available_dates: input.availableDates ?? [],
      available_time_slots: input.availableTimeSlots ?? [],
      rooms: input.rooms ?? null,
      bathrooms: input.bathrooms ?? null,
      area: input.area ?? null,
      residency_doc_registration: input.residencyDocRegistration ?? '',
      residency_doc_utility: input.residencyDocUtility ?? '',
      lat: input.lat ?? null,
      lng: input.lng ?? null,
    })
    .select('*')
    .single();
  if (error) {
    console.error('addHouseListingDb error', error);
    return null;
  }
  return houseFromRow(data as HouseRow);
}

// ============================
// Bookings
// ============================
export async function fetchBookings(): Promise<Booking[]> {
  const { data, error } = await supabase
    .from('bookings')
    // 사진 사본(house_image)은 받지 않고 화면에서 집 목록의 대표 사진을 쓴다.
    .select('id, house_id, house_title, house_price_per_visit, guest_id, guest_name, visit_date, visit_time_slot, total_visitors, total_price, status, rating, created_at, payment_status, guest_arrived_at, host_arrived_at, completed_at, auto_completed')
    .order('created_at', { ascending: false });
  if (error) {
    console.error('fetchBookings error', error);
    return [];
  }
  // 신고 상태는 신고한 본인(과 관리자)에게만 보인다.
  const { data: reports } = await supabase.from('booking_reports').select('booking_id, status');
  const reportByBooking = new Map((reports ?? []).map((r) => [r.booking_id, r.status as Booking['reportStatus']]));
  return (data as unknown as BookingRow[]).map((r) => ({ ...bookingFromRow(r), reportStatus: reportByBooking.get(r.id) }));
}

// 특정 매물의 날짜·시간대별 예약 인원 집계 (남은 자리 계산용)
export async function fetchHouseSlotLoad(houseId: string): Promise<SlotLoad[]> {
  const { data, error } = await supabase.rpc('house_slot_load', { _house_id: houseId });
  if (error) {
    console.error('fetchHouseSlotLoad error', error);
    return [];
  }
  return ((data ?? []) as { visit_date: string; visit_time_slot: string; booked_visitors: number }[]).map(
    (r) => ({
      visitDate: r.visit_date,
      visitTimeSlot: r.visit_time_slot,
      bookedVisitors: Number(r.booked_visitors ?? 0),
    }),
  );
}

export async function addBookingDb(
  input: Omit<Booking, 'id' | 'status' | 'createdAt' | 'rating'>,
): Promise<{ booking: Booking | null; error: string | null }> {
  const { data, error } = await supabase
    .from('bookings')
    .insert({
      house_id: input.houseId,
      house_title: input.houseTitle,
      house_image: input.houseImage,
      house_price_per_visit: input.housePricePerVisit,
      guest_id: input.guestId,
      guest_name: input.guestName,
      visit_date: input.visitDate,
      visit_time_slot: input.visitTimeSlot,
      total_visitors: input.totalVisitors,
      total_price: input.totalPrice,
      status: 'pending',
    })
    .select('*')
    .single();
  if (error) {
    console.error('addBookingDb error', error);
    return { booking: null, error: error.message || T.app.bookingRequestFailed };
  }
  return { booking: bookingFromRow(data as BookingRow), error: null };
}


export async function updateBookingStatusDb(
  bookingId: string,
  status: 'confirmed' | 'cancelled' | 'completed',
): Promise<void> {
  const { error } = await supabase
    .from('bookings')
    .update({ status })
    .eq('id', bookingId);
  if (error) console.error('updateBookingStatusDb error', error);
}

// 게스트가 임장 완료 후 별점을 등록하면 booking에 저장.
// 매물 평점/리뷰 수는 DB 트리거가 자동 재계산함.
export async function submitBookingReviewDb(
  bookingId: string,
  rating: number,
): Promise<House | null> {
  const { data: bookingRow, error: bErr } = await supabase
    .from('bookings')
    .update({ rating })
    .eq('id', bookingId)
    .select('house_id')
    .single();
  if (bErr || !bookingRow) {
    console.error('submitBookingReviewDb error', bErr);
    return null;
  }
  const { data: houseRow, error: hErr } = await supabase
    .from('houses')
    .select(HOUSE_LIST_COLS)
    .eq('id', bookingRow.house_id)
    .single();
  if (hErr || !houseRow) return null;
  return houseFromRow(houseRow as unknown as HouseRow);
}

// ============================
// 관리자 (승인 심사)
// ============================
export async function checkIsAdmin(userId: string): Promise<boolean> {
  const { data, error } = await supabase
    .from('user_roles')
    .select('role')
    .eq('user_id', userId)
    .eq('role', 'admin')
    .maybeSingle();
  if (error) {
    console.error('checkIsAdmin error', error);
    return false;
  }
  return Boolean(data);
}

export async function updateHouseApprovalDb(
  houseId: string,
  status: 'approved' | 'rejected' | 'pending',
  reviewerId: string,
  rejectReason = '',
): Promise<House | null> {
  const { data, error } = await supabase
    .from('houses')
    .update({
      approval_status: status,
      reject_reason: status === 'rejected' ? rejectReason : '',
      reviewed_at: new Date().toISOString(),
      reviewed_by: reviewerId,
    })
    .eq('id', houseId)
    .select('*')
    .single();
  if (error) {
    console.error('updateHouseApprovalDb error', error);
    return null;
  }
  // 응답의 빈 칸이 관리자 화면의 동·호수와 증빙 문서를 덮어쓰지 않게 다시 합친다.
  const [house] = await withPrivateFields([houseFromRow(data as HouseRow)], [houseId]);
  return house ?? null;
}
