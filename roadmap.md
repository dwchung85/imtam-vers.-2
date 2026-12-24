# Tasks

- [x] 내집관리와 내정보 사이에 대화하기 탭을 추가하고 집별 대화 목록 연결; 모바일·PC에서 기존 대화와 메시지 입력칸 확인

- [x] Link the user-owned Google Maps connection for custom-domain rendering and verify its browser key is synced; live Maps checks require the user to republish and validate on imtam.com.

- [x] Add a top-right X that closes Toss checkout and cancels the unpaid order; verified actual Toss frame dismissal, saved cancellation, and mobile retry.

- [x] Connect Toss Payments account-transfer checkout after booking confirmation, collecting 100% of the tour cost for IMTAM (test keys saved).
- [x] Record host share and IMTAM fee settlement as "pending payout" when a paid tour is completed.
- [x] Automatically refund 100% when a paid tour is cancelled or rejected; refunded or settled funds cannot be processed again.
- [ ] Complete a full test bank-transfer payment in the Toss sandbox window and confirm it shows as paid in 예약 내역. Needs the user to click through the Toss test window.
- [ ] Actually send the host share to hosts automatically. Blocked until IMTAM signs Toss 지급대행 (payout) contract and hosts are verified as sellers.
- [ ] Switch to live Toss keys before real payments.

- [x] 내집관리·내정보·관리자 탭에 둘러보기 디자인 표준(10px 라운드, #008000, flat) 적용
- [ ] 모바일 토스 결제창 최적화 확인
- [x] 둘러보기 목록/지도 전환 버튼을 아이콘만 남긴 구분형으로 단순화
- [x] 집 상세의 호스트 옆 말풍선으로 게스트·호스트 간 집별 1:1 대화 추가

- [x] A: 지도 내 위치·영역 검색·지역 개수 UI 및 모바일/PC 검증
- [x] B: 집 등록 4단계·입력 유지·필수 검사·요약 및 모바일/PC 검증
- [x] C: 승인 배지·안전 안내 UI 및 빌드 검증

- [x] 결제 구조 변경: 예약 시 바로 결제, 집주인/임탐 정산 비율 변경(정산 대기 기록만), 임탐머니 충전·결제 중단
- [x] 방문일 "도착했어요", 방문자 "완료", 48시간 자동 완료, "신고"와 관리자 환불/정산 처리 (모바일 393px·PC 1280px 모의 화면 검증, 결제 관련 단위 테스트 35개 통과)
- [ ] 자동 완료는 게시된 앱에서만 정기 실행됨. 게시는 사용자가 결정.
- [ ] 임탐머니 2단계 정리(잔액이 모두 0이 된 뒤 화면·표 제거). 사용자 별도 승인 필요.
- [ ] 방문 임박 취소 규정. 사용자가 규칙을 정해야 함.

- [ ] 자동 완료 워크플로의 미리보기 1회 실행. 이번 저장을 등록한 뒤 다음 대화에서 실행 가능(같은 턴의 실행은 이전 저장을 사용). 구성 검증 및 자동 완료·신고 제외 규칙 테스트 통과.

- [x] 대화 상대 사진 목록·말풍선 사진·읽음 상태 추가; 393px·1280px 모의 실시간 갱신, 대화 전환 및 전송 중 전환 확인
