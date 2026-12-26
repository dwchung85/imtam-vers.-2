<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

Keep browse filter controls in BrowseFilters with parent-owned values so the search bar and centered popup dialog share the same live filtering state.

Use ChatDashboard to list the signed-in user's existing house conversations and reuse HouseChatModal with an initial conversation ID so hosts open the selected guest thread directly.

Profile photos are resized and square-cropped in the browser before updating `profiles.avatar`; this follows the existing database-backed image pattern and keeps uploads small without adding file storage infrastructure.

Toss Payments money flows (checkout confirm at booking, refund on cancel/reject/report, completion settlement) run only in server functions in `src/lib/payments.functions.ts` with the write helpers in `src/lib/tourSettlement.server.ts`; a database trigger blocks browser code from changing booking payment, arrival and completion state, so amounts, refunds and evidence can't be tampered with client-side.

Tour progress rules (arrival day, complete/report eligibility, auto-complete deadline, refund route, report outcome) are pure functions in `src/lib/tourFlow.ts` and the fee split in `src/lib/settlement.ts`, shared by server code, screens and the workflow so one tested rule decides each case.

Auto-completion of confirmed tours runs as the App Workflow in `src/lib/workflows/auto-complete-tours` on an hourly schedule, not as a database cron job, because Lovable runs and secures workflows without a public endpoint.

Completion records the host share as `payments.payout_status = 'pending'` only and never credits a wallet or sends money; real payouts wait for a payout provider contract.

Dismiss Toss checkout through the SDK payment.destroy() API and server-side unpaid-order cleanup; render the app close control in a manual top-layer popover so it remains accessible above provider frames without editing their DOM.
- The prepaid wallet is being phased out: no top-ups or wallet payments; existing balances still change only through the service-role `wallet_apply` SQL function (refund of legacy wallet-paid tours, refund-on-request), and browsers can only read their own wallet.

- Maps rendering obtains the owner-confirmed public, HTTP-referrer-restricted browser key from GOOGLE_API_KEY through getMapsBrowserConfig at runtime, avoiding stale embedded/connector-synced keys; authenticated geocoding keeps the managed server connection because browser keys cannot authorize server requests. Never expose gateway or server credentials through this public configuration function.

- Unit/floor addresses live in `house_private_details` (read-only RLS: host, admin, confirmed non-refunded guest); a trigger moves any value written to `houses.location_detail` there and blanks the column, which stays in place because the published older frontend still selects and inserts it by name. Public house queries never select it.
- Residency documents live in `house_residency_docs` (read-only RLS: host and admin only, never guests); triggers move values written to the `houses` document columns there, blank them, and derive `houses.residency_verified` from that table on every write, so clients cannot set it. Admin screens merge both private tables through `withPrivateFields` in `dbService.ts`.
- House approval fields and `host_id` are guarded by the `protect_house_approval` trigger (inserts forced to pending, changes admin-only) and booking schedule/headcount/price snapshots by `protect_booking_payment`; browser code must never update those columns, and server code changes them only with the service-role client, because RLS alone lets owners edit their own rows.
