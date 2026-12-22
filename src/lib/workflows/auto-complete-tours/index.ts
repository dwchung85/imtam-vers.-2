import { createWorkflow } from "@lovable.dev/workflows-sdk";

// 방문자가 "완료"를 누르지 않은 투어를 방문 종료 48시간 뒤에 자동 완료한다.
export const autoCompleteTours = createWorkflow({
  id: "auto-complete-tours",
  version: "v1",
  description: "Completes paid tours automatically 48 hours after the visit when the visitor pressed neither Complete nor Report.",
}).handler(async (ctx) => {
  const due = await ctx.step(
    "find-due-tours",
    async () => {
      const { findDueBookingIds } = await import("../../tourSettlement.server");
      return findDueBookingIds();
    },
    {
      meta: {
        title: "Find tours past the deadline",
        description: `Reads the tours whose visit ended more than 48 hours ago.
- Takes only tours the host accepted and the visitor paid for.
- Skips tours with an open report, which wait for an admin decision.
- When the visit time cannot be read, counts 48 hours from midnight after the visit date.
- Takes at most 25 tours per run, oldest visit first.`,
      },
    },
  );
  for (const id of due) {
    await ctx.step(
      `complete-${id}`,
      async () => {
        const { settleBooking } = await import("../../tourSettlement.server");
        try {
          const r = await settleBooking(id, { auto: true });
          return { completed: r.completed };
        } catch (error) {
          console.error("auto-complete failed", id, error);
          return { completed: false };
        }
      },
      {
        meta: {
          title: "Complete one tour",
          description: "Marks the tour as completed automatically and records the host's 70% share as pending payout. Sends no money: the payout stays a record until the payout contract is in place.",
          group: { id: "due-tours", label: "Tours past the deadline" },
        },
      },
    );
  }
  return { checked: due.length };
});
