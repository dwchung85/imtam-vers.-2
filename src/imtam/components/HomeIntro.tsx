import { ArrowRight, CalendarCheck, Footprints, Home, Search } from "lucide-react";
import { T } from "../strings";

type HomeIntroProps = {
  isLoggedIn: boolean;
  onHostAction: () => void;
};

const steps = [
  { label: T.homeIntro.stepChoose, Icon: Search },
  { label: T.homeIntro.stepBook, Icon: CalendarCheck },
  { label: T.homeIntro.stepVisitReview, Icon: Footprints },
] as const;

export default function HomeIntro({ isLoggedIn, onHostAction }: HomeIntroProps) {
  if (isLoggedIn) {
    return (
      <div className="flex min-h-11 items-center gap-2 rounded-[10px] border border-neutral-200 bg-white px-3 py-2.5">
        <Search className="size-4 shrink-0 text-[#008000]" aria-hidden="true" />
        <p className="min-w-0 text-xs font-semibold leading-5 text-neutral-600">
          {T.homeIntro.loggedInGuide}
        </p>
      </div>
    );
  }

  return (
    <section
      aria-labelledby="home-intro-title"
      className="rounded-[10px] border border-neutral-200 bg-white p-3 sm:p-4"
    >
      <h2 id="home-intro-title" className="text-sm font-bold leading-5 text-neutral-900 sm:text-base">
        {T.homeIntro.title}
      </h2>

      <ol className="mt-1.5 grid grid-cols-3 gap-1" aria-label={T.homeIntro.stepsLabel}>
        {steps.map(({ label, Icon }, index) => (
          <li key={label} className="relative flex min-w-0 flex-col items-center justify-center gap-0.5 text-center">
            <Icon className="size-[18px] text-[#008000]" aria-hidden="true" />
            <span className="text-xs font-semibold leading-4 text-neutral-700">{label}</span>
            {index < steps.length - 1 && (
              <ArrowRight
                className="absolute -right-2 top-0.5 size-3.5 text-neutral-300"
                aria-hidden="true"
              />
            )}
          </li>
        ))}
      </ol>

      <p className="mt-1.5 text-xs leading-[18px] text-neutral-500">{T.homeIntro.costGuide}</p>

      <button
        type="button"
        onClick={onHostAction}
        className="mt-1 flex min-h-11 w-full cursor-pointer items-center justify-center gap-1.5 rounded-[10px] px-2 text-xs font-bold text-[#008000] transition-colors hover:bg-neutral-50"
      >
        <Home className="size-4 shrink-0" aria-hidden="true" />
        <span>{T.homeIntro.hostAction}</span>
        <ArrowRight className="size-4 shrink-0" aria-hidden="true" />
      </button>
    </section>
  );
}
