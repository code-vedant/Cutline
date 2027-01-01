import {
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Droplets,
  Footprints,
  Moon,
  RotateCcw,
  Scale,
} from 'lucide-react';
import {
  addDaysISO,
  getDisplayDate,
  getShortDayLabel,
  getTodayISO,
  parseDateISO,
} from '../data/defaults';
import { DailyLog, MealEntry, Profile } from '../types';
import { CalorieRing } from './CalorieRing';

interface DashboardViewProps {
  profile: Profile;
  selectedDate: string;
  onSelectDate: (date: string) => void;
  dailyLog: DailyLog;
  onUpdateDailyLog: (patch: Partial<DailyLog>) => void;
  meals: MealEntry[];
  onToggleMeal: (meal: MealEntry) => void;
  onCheckAllStaples: () => void;
  onUncheckAllMeals: () => void;
  onNavigateDiet: () => void;
}

interface MacroBarProps {
  label: string;
  consumed: number;
  target: number;
  color: string;
  unit?: string;
}

function MacroBar({ label, consumed, target, color, unit = 'g' }: MacroBarProps) {
  const pct = target > 0 ? Math.min(100, (consumed / target) * 100) : 0;
  const remaining = Math.round((target - consumed) * 10) / 10;
  const isOver = remaining < 0;

  return (
    <div className="space-y-1.5 sm:space-y-2">
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-xs sm:text-sm font-medium text-[#e5e5e5]">{label}</span>
        <div className="flex items-baseline gap-1.5 font-num text-[11px] sm:text-xs">
          <span className="text-[#f5f5f5] font-semibold">
            {Number.isInteger(consumed) ? consumed : consumed.toFixed(1)}
            {unit}
          </span>
          <span className="hidden sm:inline text-[#6b7280]">/ {target}{unit}</span>
          <span className={`hidden sm:inline ${isOver ? 'text-[#fb7185]' : 'text-[#9ca3af]'}`}>
            {isOver
              ? `+${Math.abs(remaining).toFixed(0)}${unit}`
              : `${remaining.toFixed(0)}${unit} left`}
          </span>
        </div>
      </div>
      <div className="h-2 sm:h-2.5 w-full rounded-full bg-[#222222] overflow-hidden">
        <div
          className="h-full rounded-full transition-all duration-300"
          style={{
            width: `${pct}%`,
            backgroundColor: isOver ? '#fb7185' : color,
          }}
        />
      </div>
      <p className="sm:hidden font-num text-[10px] text-[#6b7280] leading-none">
        {isOver
          ? `+${Math.abs(remaining).toFixed(0)}${unit} over`
          : `${remaining.toFixed(0)}${unit} left`}
      </p>
    </div>
  );
}

export function DashboardView({
  profile,
  selectedDate,
  onSelectDate,
  dailyLog,
  onUpdateDailyLog,
  meals,
  onToggleMeal,
  onCheckAllStaples,
  onUncheckAllMeals,
  onNavigateDiet,
}: DashboardViewProps) {
  const today = getTodayISO();
  const tickedMeals = meals.filter((m) => m.consumed);
  const allTicked = meals.length > 0 && tickedMeals.length === meals.length;

  const totals = tickedMeals.reduce(
    (acc, m) => ({
      calories: acc.calories + m.calories,
      protein: acc.protein + m.protein,
      carbs: acc.carbs + m.carbs,
      fat: acc.fat + m.fat,
    }),
    { calories: 0, protein: 0, carbs: 0, fat: 0 },
  );

  const dateStrip = Array.from({ length: 7 }, (_, i) => addDaysISO(today, i - 6));

  const stepsPct =
    profile.daily_steps_target > 0
      ? Math.min(100, Math.round((dailyLog.steps / profile.daily_steps_target) * 100))
      : 0;

  const weightLeft =
    dailyLog.weight_kg !== null
      ? Math.max(0, Number((dailyLog.weight_kg - profile.target_weight_kg).toFixed(1)))
      : null;

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Top Row: Compact date strip on mobile, title + strip on desktop */}
      <div className="flex flex-col gap-2.5 sm:gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="flex items-baseline justify-between lg:block">
          <p className="text-[11px] sm:text-xs font-medium text-[#9ca3af]">
            {profile.start_weight_kg.toFixed(1)} → {profile.target_weight_kg.toFixed(1)} kg cut
          </p>
          <p className="sm:hidden font-num text-[11px] font-medium text-[#a3e635]">
            {getDisplayDate(selectedDate)}
          </p>
          <h1 className="hidden sm:block text-2xl sm:text-3xl font-semibold tracking-tight text-[#f5f5f5] mt-1">
            {getDisplayDate(selectedDate)}
          </h1>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          <button
            type="button"
            onClick={() => onSelectDate(addDaysISO(selectedDate, -1))}
            className="hidden sm:flex h-10 w-9 shrink-0 items-center justify-center rounded-xl bg-[#141414] border border-[#262626] text-[#9ca3af] hover:text-[#f5f5f5] hover:border-[#404040] transition-colors cursor-pointer"
            aria-label="Previous day"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          <div className="grid grid-cols-7 gap-1.5 flex-1 sm:flex-none sm:flex">
            {dateStrip.map((d) => {
              const isSelected = d === selectedDate;
              const dayNum = parseDateISO(d).getDate();
              return (
                <button
                  key={d}
                  type="button"
                  onClick={() => onSelectDate(d)}
                  className={`flex flex-col items-center justify-center sm:min-w-[46px] h-12 rounded-2xl sm:rounded-xl border transition-all duration-150 active:scale-95 cursor-pointer ${
                    isSelected
                      ? 'bg-[#a3e635] border-[#a3e635] text-[#0a0a0a] shadow-sm shadow-[#a3e635]/20'
                      : 'bg-[#141414] border-[#222222] text-[#9ca3af] hover:text-[#f5f5f5] hover:border-[#383838]'
                  }`}
                >
                  <span className="text-[10px] sm:text-[11px] font-medium leading-none">
                    {getShortDayLabel(d)}
                  </span>
                  <span className="font-num text-sm font-semibold mt-1 leading-none">
                    {dayNum}
                  </span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => onSelectDate(addDaysISO(selectedDate, 1))}
            className="hidden sm:flex h-10 w-9 shrink-0 items-center justify-center rounded-xl bg-[#141414] border border-[#262626] text-[#9ca3af] hover:text-[#f5f5f5] hover:border-[#404040] transition-colors cursor-pointer"
            aria-label="Next day"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Hero Section: Calorie Ring + Macro Bars + Quick Action */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 items-stretch">
        <section className="lg:col-span-7 surface-card rounded-3xl sm:rounded-2xl p-4 sm:p-7 flex flex-col justify-between gap-4 sm:gap-6">
          <div className="flex flex-col sm:flex-row items-center gap-4 sm:gap-7">
            <div className="sm:hidden">
              <CalorieRing
                consumed={totals.calories}
                target={profile.daily_kcal_target}
                size={184}
              />
            </div>
            <div className="hidden sm:block">
              <CalorieRing
                consumed={totals.calories}
                target={profile.daily_kcal_target}
                size={212}
              />
            </div>

            {/* Mobile: compact 3-column macro row; Desktop: stacked bars */}
            <div className="w-full flex-1">
              <div className="hidden sm:flex items-baseline justify-between border-b border-[#262626] pb-3 mb-5">
                <h2 className="text-base font-semibold text-[#f5f5f5]">Daily macros</h2>
                <span className="font-num text-xs text-[#9ca3af]">
                  {tickedMeals.length} / {meals.length} ticked
                </span>
              </div>

              <div className="grid grid-cols-3 sm:grid-cols-1 gap-3 sm:gap-5">
                <MacroBar
                  label="Protein"
                  consumed={totals.protein}
                  target={profile.daily_protein_target}
                  color="#38bdf8"
                />
                <MacroBar
                  label="Carbs"
                  consumed={totals.carbs}
                  target={profile.daily_carbs_target}
                  color="#fbbf24"
                />
                <MacroBar
                  label="Fats"
                  consumed={totals.fat}
                  target={profile.daily_fat_target}
                  color="#fb7185"
                />
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5 sm:gap-3 pt-3 sm:pt-4 border-t border-[#222222]">
            <button
              type="button"
              onClick={allTicked ? onUncheckAllMeals : onCheckAllStaples}
              className={`flex-1 inline-flex items-center justify-center gap-2 min-h-[46px] sm:min-h-[48px] px-4 rounded-2xl sm:rounded-xl text-xs sm:text-sm font-semibold active:scale-[0.98] transition-all cursor-pointer whitespace-nowrap ${
                allTicked
                  ? 'bg-[#1a1a1a] border border-[#333333] text-[#e5e5e5]'
                  : 'bg-[#a3e635] text-[#0a0a0a] hover:bg-[#bef264]'
              }`}
            >
              {allTicked ? (
                <>
                  <RotateCcw className="w-4 h-4" />
                  <span>Uncheck All</span>
                </>
              ) : (
                <>
                  <Check className="w-4 h-4" strokeWidth={2.6} />
                  <span>
                    <span className="sm:hidden">Tick All ({tickedMeals.length}/{meals.length})</span>
                    <span className="hidden sm:inline">
                      Tick All Cut Staples ({profile.daily_kcal_target.toLocaleString()} kcal)
                    </span>
                  </span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={onNavigateDiet}
              className="inline-flex items-center justify-center gap-1.5 min-h-[46px] sm:min-h-[48px] px-4 sm:px-5 rounded-2xl sm:rounded-xl bg-[#1a1a1a] border border-[#2a2a2a] text-[#e5e5e5] text-xs sm:text-sm font-medium hover:bg-[#222222] active:scale-[0.98] transition-all cursor-pointer whitespace-nowrap shrink-0"
            >
              <span className="sm:hidden">Diet</span>
              <span className="hidden sm:inline">Open Diet Log</span>
              <ArrowRight className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            </button>
          </div>
        </section>

        {/* Right Column: Quick Daily Check-in */}
        <section className="lg:col-span-5 surface-card rounded-3xl sm:rounded-2xl p-4 sm:p-6 flex flex-col justify-between gap-4 sm:gap-5">
          <div className="flex items-baseline justify-between border-b border-[#222222] pb-2.5 sm:pb-3">
            <h2 className="text-sm sm:text-base font-semibold text-[#f5f5f5]">Daily check-in</h2>
            {weightLeft !== null && (
              <span className="font-num text-[11px] sm:text-xs text-[#a3e635]">
                {weightLeft.toFixed(1)} kg to goal
              </span>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3 sm:gap-4">
            {/* Morning Weight */}
            <label className="block space-y-1.5">
              <span className="flex items-center gap-1.5 text-[11px] sm:text-xs font-medium text-[#9ca3af]">
                <Scale className="w-3.5 h-3.5 text-[#a3e635]" />
                Weight (kg)
              </span>
              <input
                type="number"
                inputMode="decimal"
                step="0.1"
                min="30"
                max="200"
                value={dailyLog.weight_kg ?? ''}
                placeholder="64.2"
                onChange={(e) => {
                  const val = e.target.value;
                  onUpdateDailyLog({ weight_kg: val === '' ? null : parseFloat(val) });
                }}
                className="font-num w-full h-12 rounded-2xl sm:rounded-xl bg-[#0d0d0d] border border-[#262626] px-3.5 text-lg font-semibold text-[#f5f5f5] placeholder:text-[#525252] focus:border-[#a3e635] focus:outline-none transition-colors"
              />
            </label>

            {/* Sleep Hours */}
            <label className="block space-y-1.5">
              <span className="flex items-center gap-1.5 text-[11px] sm:text-xs font-medium text-[#9ca3af]">
                <Moon className="w-3.5 h-3.5 text-[#38bdf8]" />
                Sleep (hrs)
              </span>
              <input
                type="number"
                inputMode="decimal"
                step="0.1"
                min="0"
                max="24"
                value={dailyLog.sleep_hours ?? ''}
                placeholder="7.5"
                onChange={(e) => {
                  const val = e.target.value;
                  onUpdateDailyLog({ sleep_hours: val === '' ? null : parseFloat(val) });
                }}
                className="font-num w-full h-12 rounded-2xl sm:rounded-xl bg-[#0d0d0d] border border-[#262626] px-3.5 text-lg font-semibold text-[#f5f5f5] placeholder:text-[#525252] focus:border-[#a3e635] focus:outline-none transition-colors"
              />
            </label>
          </div>

          {/* Daily Steps */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-[11px] sm:text-xs font-medium text-[#9ca3af]">
                <Footprints className="w-3.5 h-3.5 text-[#fbbf24]" />
                Steps
              </span>
              <span className="font-num text-[11px] sm:text-xs text-[#9ca3af]">
                {stepsPct}% · {profile.daily_steps_target.toLocaleString()} goal
              </span>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="number"
                inputMode="numeric"
                step="100"
                min="0"
                value={dailyLog.steps}
                onChange={(e) =>
                  onUpdateDailyLog({
                    steps: Math.max(0, parseInt(e.target.value || '0', 10)),
                  })
                }
                className="font-num flex-1 h-12 rounded-2xl sm:rounded-xl bg-[#0d0d0d] border border-[#262626] px-3.5 text-lg font-semibold text-[#f5f5f5] focus:border-[#a3e635] focus:outline-none transition-colors"
              />
              <button
                type="button"
                onClick={() => onUpdateDailyLog({ steps: dailyLog.steps + 1000 })}
                className="h-12 px-3 rounded-2xl sm:rounded-xl bg-[#1a1a1a] border border-[#262626] font-num text-xs font-semibold text-[#e5e5e5] active:scale-95 transition-transform cursor-pointer shrink-0"
              >
                +1k
              </button>
              <button
                type="button"
                onClick={() => onUpdateDailyLog({ steps: dailyLog.steps + 2000 })}
                className="h-12 px-3 rounded-2xl sm:rounded-xl bg-[#1a1a1a] border border-[#262626] font-num text-xs font-semibold text-[#e5e5e5] active:scale-95 transition-transform cursor-pointer shrink-0"
              >
                +2k
              </button>
            </div>
            <div className="h-1.5 w-full rounded-full bg-[#222222] overflow-hidden">
              <div
                className="h-full rounded-full bg-[#a3e635] transition-all duration-300"
                style={{ width: `${stepsPct}%` }}
              />
            </div>
          </div>

          {/* Water Intake */}
          <div className="flex items-center justify-between gap-3 pt-1">
            <div>
              <span className="flex items-center gap-1.5 text-[11px] sm:text-xs font-medium text-[#9ca3af]">
                <Droplets className="w-3.5 h-3.5 text-[#38bdf8]" />
                Water
              </span>
              <p className="font-num text-lg font-semibold text-[#f5f5f5] mt-0.5">
                {dailyLog.water_liters.toFixed(1)} L
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  onUpdateDailyLog({
                    water_liters: Number(Math.max(0, dailyLog.water_liters - 0.25).toFixed(2)),
                  })
                }
                aria-label="Decrease water"
                className="h-11 w-11 flex items-center justify-center rounded-2xl sm:rounded-xl bg-[#1a1a1a] border border-[#262626] font-num text-base text-[#9ca3af] active:scale-95 transition-transform cursor-pointer"
              >
                −
              </button>
              <button
                type="button"
                onClick={() =>
                  onUpdateDailyLog({
                    water_liters: Number((dailyLog.water_liters + 0.5).toFixed(2)),
                  })
                }
                className="h-11 px-4 rounded-2xl sm:rounded-xl bg-[#1a1a1a] border border-[#262626] font-num text-xs font-semibold text-[#38bdf8] active:scale-95 transition-transform cursor-pointer"
              >
                +0.5 L
              </button>
            </div>
          </div>
        </section>
      </div>

      {/* Today's Food Checklist (Native grouped list on mobile) */}
      <section className="surface-card rounded-3xl sm:rounded-2xl overflow-hidden">
        <div className="flex items-center justify-between gap-3 px-4 sm:px-6 py-3.5 sm:py-4 border-b border-[#222222]">
          <div>
            <h2 className="text-sm sm:text-base font-semibold text-[#f5f5f5]">
              Food checklist
            </h2>
            <p className="text-[11px] sm:text-xs text-[#6b7280] mt-0.5">
              {tickedMeals.length} of {meals.length} ticked · tap to include in totals
            </p>
          </div>
          <button
            type="button"
            onClick={onNavigateDiet}
            className="text-xs font-semibold text-[#a3e635] hover:text-[#bef264] transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            Portions →
          </button>
        </div>

        <div className="divide-y divide-[#1f1f1f]">
          {meals.map((meal) => (
            <button
              key={meal.id}
              type="button"
              onClick={() => onToggleMeal(meal)}
              className={`w-full flex items-center justify-between gap-3 px-4 sm:px-6 min-h-[58px] py-3 text-left active:bg-white/[0.04] transition-colors cursor-pointer ${
                meal.consumed ? 'bg-[#a3e635]/[0.03]' : ''
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <span
                  className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full sm:rounded-lg border transition-all ${
                    meal.consumed
                      ? 'bg-[#a3e635] border-[#a3e635] text-[#0a0a0a]'
                      : 'border-[#3f3f46] bg-[#0d0d0d]'
                  }`}
                >
                  {meal.consumed && <Check className="w-3.5 h-3.5" strokeWidth={3} />}
                </span>
                <div className="min-w-0">
                  <p
                    className={`text-[13px] sm:text-sm font-medium truncate ${
                      meal.consumed ? 'text-[#f5f5f5]' : 'text-[#9ca3af]'
                    }`}
                  >
                    {meal.name}
                  </p>
                  <p className="text-[11px] text-[#6b7280] truncate">{meal.quantity_label}</p>
                </div>
              </div>

              <div className="font-num text-right shrink-0">
                <p
                  className={`text-[13px] sm:text-sm font-semibold ${
                    meal.consumed ? 'text-[#a3e635]' : 'text-[#6b7280]'
                  }`}
                >
                  {Math.round(meal.calories)}
                </p>
                <p className="text-[10px] text-[#6b7280]">
                  {meal.protein.toFixed(1).replace(/\.0$/, '')}P · {meal.carbs.toFixed(0)}C
                </p>
              </div>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
