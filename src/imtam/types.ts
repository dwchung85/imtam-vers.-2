export interface House {
  id: string;
  title: string;
  description: string;
  pricePerVisit: number; // 1인 기준 집 구경 입장료 (관람비)
  imageUrl: string;
  imageUrls?: string[]; // 최대 8장 업로드 가능한 실제 임장 사진 목록
  location: string;
  locationDetail?: string; // 상세 주소 (동/호수 등)
  hostId: string;
  hostName: string;
  hostAvatar: string;
  amenities: string[]; // 제공 혜택 (예: 웰컴 미니 드링크, 인테리어 가구 구매 정보, 호스트 가이드 투어 등)
  maxGuests: number; // 타임 슬롯당 동시 관람 최대 인원
  rating?: number; // 실제 받은 평균 평점 (리뷰가 1개 이상일 때만 존재)
  reviewsCount?: number; // 실제 작성된 리뷰 수 (없으면 undefined)
  availableDates?: string[]; // 방문 가능 지정 날짜 목록 (예: ["2026-06-25", "2026-06-26"])
  availableTimeSlots?: string[]; // 방문 가능 지정 시간 목록 (예: ["오전 10:00 ~ 12:00", ...])
  rooms?: number; // 방 갯수
  bathrooms?: number; // 화장실 갯수
  area?: number; // 넓이 (평)
  residencyDocRegistration?: string; // 주민등록등본/초본 이미지
  residencyDocUtility?: string; // 최근 3개월 이내 요금 납부 영수증 이미지
  residencyVerified?: boolean; // 두 문서 모두 등록 시 true
  lat?: number; // 주소 검색으로 확인된 위도
  lng?: number; // 주소 검색으로 확인된 경도
  approvalStatus?: 'pending' | 'approved' | 'rejected'; // 관리자 승인 상태
  rejectReason?: string; // 관리자 반려 사유
}

export interface Booking {
  id: string;
  houseId: string;
  houseTitle: string;
  houseImage: string;
  housePricePerVisit: number;
  guestId: string;
  guestName: string;
  visitDate: string; // 탐방 날짜
  visitTimeSlot: string; // 탐방 시간대 (예: 오전 10시, 오후 2시, 저녁 7시 등)
  totalVisitors: number; // 관람 탐방객 인원수
  totalPrice: number; // 최종 결제 집 구경 요금
  status: 'pending' | 'confirmed' | 'cancelled' | 'completed';
  createdAt: string;
  paymentStatus?: 'unpaid' | 'paid' | 'failed' | 'refunded' | 'not_required';
  rating?: number; // 1-5 별점 (게스트가 임장 완료 후 작성한 평점)
  guestArrivedAt?: string; // 방문자가 "도착했어요"를 누른 시각
  hostArrivedAt?: string; // 집주인이 "도착했어요"를 누른 시각
  completedAt?: string;
  autoCompleted?: boolean; // 48시간 뒤 자동 완료된 경우 true
  reportStatus?: 'open' | 'refunded' | 'settled'; // 방문자 본인에게만 채워지는 신고 상태
}

export interface UserProfile {
  id: string;
  name: string;
  avatar: string;
  balance: number;
  phone: string;
  bankName: string;
  bankAccount: string;
}

// 특정 매물의 날짜·시간대별 이미 예약된 인원 수 (정원 마감 판단용)
export interface SlotLoad {
  visitDate: string;
  visitTimeSlot: string;
  bookedVisitors: number;
}

