import { useMemo } from 'react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Check, Minus } from 'lucide-react';
import { addDaysISO, getTodayISO, parseDateISO } from '../data/defaults';
import { DailyLog, MealEntry, Profile } from '../types';

interface ProgressViewProps {
  profile: Profile;
  dailyLogs: DailyLog[];
  mealEntries: MealEntry[];
  onJumpToDate: (dateStr: string) => void;
}

interface WeightChartPoint {
  date: string;
  label: string;
  scaleWeight: number | null;
  rollingAvg: number | null;
}

interface TooltipPayloadEntry {
  dataKey?: string;
  value?: number;
  payload?: WeightChartPoint;
}

function WeightTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: TooltipPayloadEntry[];
}) {
  if (!active || !payload || payload.length === 0) return null;
  const pt = payload[0]?.payload;
  if (!pt) return null;

  return (
    <div className="rounded-xl bg-[#141414] border border-[#333333] px-3.5 py-2.5 shadow-xl">
      <p className="font-num text-xs font-medium text-[#9ca3af] mb-1.5">{pt.label}</p>
      {pt.scaleWeight !== null && (
        <div className="flex items-center justify-between gap-4 text-xs">
          <span className="text-[#9ca3af]">Scale weight</span>
          <span className="font-num font-semibold text-[#e5e5e5]">
            {pt.scaleWeight.toFixed(1)} kg
          </span>
        </div>
      )}
      {pt.rollingAvg !== null && (
        <div className="flex items-center justify-between gap-4 text-xs mt-1">
          <span className="text-[#a3e635]">7-day avg</span>
          <span className="font-num font-semibold text-[#a3e635]">
            {pt.rollingAvg.toFixed(2)} kg
          </span>
        </div>
      )}
    </div>
  );
}

export function ProgressView({
  profile,
  dailyLogs,
  mealEntries,
  onJumpToDate,
}: ProgressViewProps) {
  const analytics = useMemo(() => {
    const sortedLogs = [...dailyLogs].sort((a, b) => a.log_date.localeCompare(b.log_date));

    // Group consumed meal totals by date
    const mealTotalsByDate = new Map<string, { kcal: number; protein: number; count: number }>();
    for (const m of mealEntries) {
      if (!m.consumed) continue;
      const cur = mealTotalsByDate.get(m.log_date) ?? { kcal: 0, protein: 0, count: 0 };
      cur.kcal += m.calories;
      cur.protein += m.protein;
      cur.count += 1;
      mealTotalsByDate.set(m.log_date, cur);
    }

    // Weight series + 7-day rolling average
    const logsWithWeight = sortedLogs.filter((l) => l.weight_kg !== null);
    const chartData: WeightChartPoint[] = logsWithWeight.map((log, idx) => {
      const windowSlice = logsWithWeight.slice(Math.max(0, idx - 6), idx + 1);
      const avg =
        windowSlice.reduce((sum, item) => sum + (item.weight_kg ?? 0), 0) /
        windowSlice.length;

      const label = parseDateISO(log.log_date).toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
      });

      return {
        date: log.log_date,
        label,
        scaleWeight: log.weight_kg,
        rollingAvg: Number(avg.toFixed(2)),
      };
    });

    const latestPoint = chartData[chartData.length - 1] ?? null;
    const currentAvg = latestPoint?.rollingAvg ?? profile.start_weight_kg;

    // Weekly rate of loss from rolling avg over up to 7 days
    let weeklyRate = 0;
    if (chartData.length >= 2) {
      const compareIdx = Math.max(0, chartData.length - 8);
      const earlier = chartData[compareIdx];
      const daysDiff = Math.max(
        1,
        Math.round(
          (parseDateISO(latestPoint!.date).getTime() -
            parseDateISO(earlier.date).getTime()) /
            (1000 * 60 * 60 * 24),
        ),
      );
      weeklyRate = ((currentAvg - (earlier.rollingAvg ?? currentAvg)) / daysDiff) * 7;
    }

    // Projected days to target weight
    const remainingKg = Math.max(0, currentAvg - profile.target_weight_kg);
    let projectedDays: number | null = null;
    if (remainingKg === 0) {
      projectedDays = 0;
    } else if (weeklyRate < -0.05) {
      const dailyLoss = Math.abs(weeklyRate) / 7;
      projectedDays = Math.round(remainingKg / dailyLoss);
    }

    // Heatmap for last 14 days ending today
    const today = getTodayISO();
    const logByDate = new Map<string, DailyLog>();
    for (const l of sortedLogs) logByDate.set(l.log_date, l);

    const heatmapDays = Array.from({ length: 14 }, (_, i) => {
      const dateStr = addDaysISO(today, i - 13);
      const log = logByDate.get(dateStr);
      const mTotals = mealTotalsByDate.get(dateStr);
      const hasMeals = (mTotals?.count ?? 0) > 0;
      const kcalHit = hasMeals && (mTotals?.kcal ?? 0) <= profile.daily_kcal_target + 30;
      const proteinHit = hasMeals && (mTotals?.protein ?? 0) >= profile.daily_protein_target - 5;
      const stepsHit = (log?.steps ?? 0) >= profile.daily_steps_target;

      return {
        date: dateStr,
        shortDay: parseDateISO(dateStr).toLocaleDateString('en-US', { weekday: 'narrow' }),
        dayNum: parseDateISO(dateStr).getDate(),
        weightKg: log?.weight_kg ?? null,
        kcal: mTotals?.kcal ?? 0,
        protein: mTotals?.protein ?? 0,
        steps: log?.steps ?? 0,
        hasMeals,
        kcalHit,
        proteinHit,
        stepsHit,
      };
    });

    const minVal = Math.min(
      profile.target_weight_kg - 0.5,
      ...chartData.map((d) => d.scaleWeight ?? profile.target_weight_kg),
    );
    const maxVal = Math.max(
      profile.start_weight_kg + 0.3,
      ...chartData.map((d) => d.scaleWeight ?? profile.start_weight_kg),
    );

    const totalLost = Math.max(0, profile.start_weight_kg - currentAvg);
    const goalSpan = Math.max(0.1, profile.start_weight_kg - profile.target_weight_kg);
    const goalPct = Math.min(100, Math.round((totalLost / goalSpan) * 100));

    return {
      chartData,
      currentAvg,
      weeklyRate,
      projectedDays,
      remainingKg,
      totalLost,
      goalPct,
      heatmapDays,
      yDomain: [Math.floor(minVal * 2) / 2, Math.ceil(maxVal * 2) / 2] as [number, number],
    };
  }, [dailyLogs, mealEntries, profile]);

  const kcalHitCount = analytics.heatmapDays.filter((d) => d.kcalHit).length;
  const proteinHitCount = analytics.heatmapDays.filter((d) => d.proteinHit).length;
  const stepsHitCount = analytics.heatmapDays.filter((d) => d.stepsHit).length;

  return (
    <div className="space-y-6">
      {/* Page Header (hidden on mobile because top app bar shows title) */}
      <div className="hidden sm:block">
        <p className="text-xs font-medium text-[#9ca3af]">
          Target pace −0.75 kg/week · goal {profile.target_weight_kg.toFixed(1)} kg
        </p>
        <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-[#f5f5f5] mt-1">
          Progress Analytics
        </h1>
      </div>

      {/* 3 Summary KPI Cards (compact 3-col strip on mobile!) */}
      <section className="grid grid-cols-3 gap-2.5 sm:gap-4">
        <div className="surface-card rounded-2xl p-3.5 sm:p-5 flex flex-col justify-between gap-2 sm:gap-3">
          <p className="text-[10px] sm:text-xs font-medium text-[#9ca3af] truncate">7-day avg</p>
          <div>
            <p className="font-num text-lg sm:text-3xl font-bold text-[#f5f5f5] leading-tight">
              {analytics.currentAvg.toFixed(1)}
              <span className="text-[10px] sm:text-base font-medium text-[#9ca3af] ml-0.5 sm:ml-1">kg</span>
            </p>
            <p className="font-num text-[10px] sm:text-xs text-[#a3e635] mt-0.5 sm:mt-1 truncate">
              −{analytics.totalLost.toFixed(1)} kg ({analytics.goalPct}%)
            </p>
          </div>
          <div className="h-1 sm:h-1.5 w-full rounded-full bg-[#222222] overflow-hidden">
            <div
              className="h-full rounded-full bg-[#a3e635]"
              style={{ width: `${analytics.goalPct}%` }}
            />
          </div>
        </div>

        <div className="surface-card rounded-2xl p-3.5 sm:p-5 flex flex-col justify-between gap-2">
          <p className="text-[10px] sm:text-xs font-medium text-[#9ca3af] truncate">Pace / wk</p>
          <div>
            <p className="font-num text-lg sm:text-3xl font-bold text-[#f5f5f5] leading-tight">
              {analytics.weeklyRate > 0 ? '+' : ''}
              {analytics.weeklyRate.toFixed(2)}
              <span className="hidden sm:inline text-base font-medium text-[#9ca3af] ml-1">kg/wk</span>
            </p>
            <p className="text-[10px] sm:text-xs text-[#9ca3af] mt-0.5 sm:mt-1 truncate">
              Goal −0.75
            </p>
          </div>
        </div>

        <div className="surface-card rounded-2xl p-3.5 sm:p-5 flex flex-col justify-between gap-2">
          <p className="text-[10px] sm:text-xs font-medium text-[#9ca3af] truncate">To {profile.target_weight_kg.toFixed(0)} kg</p>
          <div>
            <p className="font-num text-lg sm:text-3xl font-bold text-[#a3e635] leading-tight">
              {analytics.projectedDays === null ? '—' : analytics.projectedDays}
              {analytics.projectedDays !== null && (
                <span className="text-[10px] sm:text-base font-medium text-[#9ca3af] ml-0.5 sm:ml-1.5">d</span>
              )}
            </p>
            <p className="font-num text-[10px] sm:text-xs text-[#9ca3af] mt-0.5 sm:mt-1 truncate">
              {analytics.remainingKg.toFixed(1)} kg left
            </p>
          </div>
        </div>
      </section>

      {/* Weight Chart */}
      <section className="surface-card rounded-3xl sm:rounded-2xl p-4 sm:p-6 space-y-4 sm:space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-[#f5f5f5]">
              Daily scale weight vs. 7-day rolling average
            </h2>
            <p className="text-xs text-[#9ca3af] mt-0.5">
              Rolling average filters out daily water and sodium noise
            </p>
          </div>
          <div className="flex items-center gap-4 text-xs text-[#9ca3af]">
            <span className="flex items-center gap-1.5">
              <span className="inline-block h-2 w-2 rounded-full bg-[#a3e635]" />
              7-day avg
            </span>
            <span className="flex items-center gap-1.5">
              <span className="inline-block h-2 w-2 rounded-full bg-[#737373]" />
              Scale weight
            </span>
            <span className="flex items-center gap-1.5">
              <span className="inline-block h-[2px] w-3 border-t border-dashed border-[#a3e635]" />
              Goal {profile.target_weight_kg.toFixed(1)} kg
            </span>
          </div>
        </div>

        <div className="h-[240px] sm:h-[340px] w-full">
          {analytics.chartData.length < 2 ? (
            <div className="h-full flex items-center justify-center text-sm text-[#9ca3af]">
              Log at least 2 morning weigh-ins to plot your trend line.
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <LineChart
                data={analytics.chartData}
                margin={{ top: 12, right: 16, left: -12, bottom: 4 }}
              >
                <CartesianGrid stroke="#222222" strokeDasharray="3 3" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fill: '#737373', fontSize: 11, fontFamily: 'JetBrains Mono' }}
                  axisLine={{ stroke: '#262626' }}
                  tickLine={false}
                />
                <YAxis
                  domain={analytics.yDomain}
                  tick={{ fill: '#737373', fontSize: 11, fontFamily: 'JetBrains Mono' }}
                  axisLine={false}
                  tickLine={false}
                  unit=" kg"
                />
                <Tooltip content={<WeightTooltip />} />
                <ReferenceLine
                  y={profile.target_weight_kg}
                  stroke="#a3e635"
                  strokeDasharray="6 6"
                  strokeOpacity={0.65}
                  label={{
                    value: `Goal ${profile.target_weight_kg.toFixed(1)} kg`,
                    position: 'insideTopRight',
                    fill: '#a3e635',
                    fontSize: 11,
                    fontFamily: 'JetBrains Mono',
                  }}
                />
                <Line
                  type="monotone"
                  dataKey="scaleWeight"
                  name="Scale weight"
                  stroke="#525252"
                  strokeWidth={1.5}
                  dot={{ r: 3.5, fill: '#737373', stroke: '#0a0a0a', strokeWidth: 1.5 }}
                  activeDot={{ r: 5, fill: '#f5f5f5' }}
                  connectNulls
                />
                <Line
                  type="monotone"
                  dataKey="rollingAvg"
                  name="7-day avg"
                  stroke="#a3e635"
                  strokeWidth={3}
                  dot={false}
                  activeDot={{ r: 5, fill: '#a3e635', stroke: '#0a0a0a', strokeWidth: 2 }}
                  connectNulls
                />
              </LineChart>
            </ResponsiveContainer>
          )}
        </div>
      </section>

      {/* Weekly Adherence Heatmap (Last 14 Days) */}
      <section className="surface-card rounded-2xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-[#f5f5f5]">
              14-day adherence heatmap
            </h2>
            <p className="text-xs text-[#9ca3af] mt-0.5">
              Tap any day to open its logs
            </p>
          </div>
          <div className="font-num text-xs text-[#9ca3af] flex flex-wrap gap-3">
            <span>Kcal {kcalHitCount}/14</span>
            <span>Protein {proteinHitCount}/14</span>
            <span>10k+ steps {stepsHitCount}/14</span>
          </div>
        </div>

        <div className="overflow-x-auto pb-1">
          <div className="min-w-[600px] space-y-2.5">
            {/* Day labels */}
            <div className="grid grid-cols-[120px_repeat(14,minmax(0,1fr))] gap-1.5 items-center">
              <span />
              {analytics.heatmapDays.map((d) => (
                <button
                  key={d.date}
                  type="button"
                  onClick={() => onJumpToDate(d.date)}
                  className="flex flex-col items-center text-[11px] text-[#737373] hover:text-[#f5f5f5] cursor-pointer"
                >
                  <span>{d.shortDay}</span>
                  <span className="font-num text-[10px]">{d.dayNum}</span>
                </button>
              ))}
            </div>

            {/* Row: Calories under target */}
            <div className="grid grid-cols-[120px_repeat(14,minmax(0,1fr))] gap-1.5 items-center">
              <span className="text-xs font-medium text-[#e5e5e5]">Under kcal</span>
              {analytics.heatmapDays.map((d) => (
                <button
                  key={`k-${d.date}`}
                  type="button"
                  title={`${d.date}: ${Math.round(d.kcal)} kcal`}
                  onClick={() => onJumpToDate(d.date)}
                  className={`h-8 rounded-lg flex items-center justify-center transition-opacity hover:opacity-85 cursor-pointer ${
                    d.kcalHit
                      ? 'bg-[#a3e635] text-[#0a0a0a]'
                      : d.hasMeals
                        ? 'bg-[#fb7185]/25 text-[#fb7185] border border-[#fb7185]/40'
                        : 'bg-[#1a1a1a] text-[#404040]'
                  }`}
                >
                  {d.kcalHit ? (
                    <Check className="w-3.5 h-3.5" strokeWidth={3} />
                  ) : (
                    <Minus className="w-3 h-3" />
                  )}
                </button>
              ))}
            </div>

            {/* Row: Protein target */}
            <div className="grid grid-cols-[120px_repeat(14,minmax(0,1fr))] gap-1.5 items-center">
              <span className="text-xs font-medium text-[#e5e5e5]">Protein hit</span>
              {analytics.heatmapDays.map((d) => (
                <button
                  key={`p-${d.date}`}
                  type="button"
                  title={`${d.date}: ${d.protein.toFixed(0)}g protein`}
                  onClick={() => onJumpToDate(d.date)}
                  className={`h-8 rounded-lg flex items-center justify-center transition-opacity hover:opacity-85 cursor-pointer ${
                    d.proteinHit
                      ? 'bg-[#38bdf8] text-[#0a0a0a]'
                      : d.hasMeals
                        ? 'bg-[#1f1f1f] text-[#737373] border border-[#333333]'
                        : 'bg-[#1a1a1a] text-[#404040]'
                  }`}
                >
                  {d.proteinHit ? (
                    <Check className="w-3.5 h-3.5" strokeWidth={3} />
                  ) : (
                    <Minus className="w-3 h-3" />
                  )}
                </button>
              ))}
            </div>

            {/* Row: 10k+ Steps */}
            <div className="grid grid-cols-[120px_repeat(14,minmax(0,1fr))] gap-1.5 items-center">
              <span className="text-xs font-medium text-[#e5e5e5]">10k+ steps</span>
              {analytics.heatmapDays.map((d) => (
                <button
                  key={`s-${d.date}`}
                  type="button"
                  title={`${d.date}: ${d.steps.toLocaleString()} steps`}
                  onClick={() => onJumpToDate(d.date)}
                  className={`h-8 rounded-lg flex items-center justify-center transition-opacity hover:opacity-85 cursor-pointer ${
                    d.stepsHit
                      ? 'bg-[#fbbf24] text-[#0a0a0a]'
                      : d.steps > 0
                        ? 'bg-[#1f1f1f] text-[#737373] border border-[#333333]'
                        : 'bg-[#1a1a1a] text-[#404040]'
                  }`}
                >
                  {d.stepsHit ? (
                    <Check className="w-3.5 h-3.5" strokeWidth={3} />
                  ) : (
                    <Minus className="w-3 h-3" />
                  )}
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Recent Check-In History (Native list on mobile, table on desktop) */}
      <section className="surface-card rounded-3xl sm:rounded-2xl overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 sm:py-4 border-b border-[#222222]">
          <h2 className="text-sm sm:text-base font-semibold text-[#f5f5f5]">Recent check-ins</h2>
        </div>

        {/* Mobile Native List Rows */}
        <div className="sm:hidden divide-y divide-[#1f1f1f]">
          {[...analytics.heatmapDays].reverse().map((d) => (
            <button
              key={`mob-${d.date}`}
              type="button"
              onClick={() => onJumpToDate(d.date)}
              className="w-full flex items-center justify-between gap-3 px-4 py-3.5 text-left active:bg-white/[0.04] transition-colors cursor-pointer"
            >
              <div>
                <p className="text-[13px] font-medium text-[#f5f5f5]">
                  {parseDateISO(d.date).toLocaleDateString('en-US', {
                    weekday: 'short',
                    month: 'short',
                    day: 'numeric',
                  })}
                </p>
                <p className="font-num text-[11px] text-[#6b7280] mt-0.5">
                  <span className={d.hasMeals ? (d.kcalHit ? 'text-[#a3e635]' : 'text-[#fb7185]') : ''}>
                    {d.hasMeals ? `${Math.round(d.kcal)} kcal` : 'No meals'}
                  </span>
                  {' · '}
                  <span className={d.stepsHit ? 'text-[#fbbf24]' : ''}>
                    {d.steps > 0 ? `${d.steps.toLocaleString()} steps` : '—'}
                  </span>
                </p>
              </div>
              <p className="font-num text-sm font-semibold text-[#f5f5f5] shrink-0">
                {d.weightKg !== null ? `${d.weightKg.toFixed(1)} kg` : '—'}
              </p>
            </button>
          ))}
        </div>

        {/* Desktop Data Table */}
        <div className="hidden sm:block overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-[#222222] text-left text-xs text-[#6b7280]">
                <th className="px-5 py-3 font-medium">Date</th>
                <th className="px-4 py-3 font-medium text-right">Weight</th>
                <th className="px-4 py-3 font-medium text-right">Calories</th>
                <th className="px-4 py-3 font-medium text-right">Protein</th>
                <th className="px-5 py-3 font-medium text-right">Steps</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1f1f1f] font-num">
              {[...analytics.heatmapDays].reverse().map((d) => (
                <tr
                  key={`row-${d.date}`}
                  onClick={() => onJumpToDate(d.date)}
                  className="hover:bg-white/[0.03] transition-colors cursor-pointer"
                >
                  <td className="px-5 py-3 text-xs text-[#e5e5e5] whitespace-nowrap font-sans font-medium">
                    {parseDateISO(d.date).toLocaleDateString('en-US', {
                      weekday: 'short',
                      month: 'short',
                      day: 'numeric',
                    })}
                  </td>
                  <td className="px-4 py-3 text-xs text-right text-[#f5f5f5]">
                    {d.weightKg !== null ? `${d.weightKg.toFixed(1)} kg` : '—'}
                  </td>
                  <td
                    className={`px-4 py-3 text-xs text-right ${
                      !d.hasMeals
                        ? 'text-[#525252]'
                        : d.kcalHit
                          ? 'text-[#a3e635]'
                          : 'text-[#fb7185]'
                    }`}
                  >
                    {d.hasMeals ? `${Math.round(d.kcal)} kcal` : '—'}
                  </td>
                  <td
                    className={`px-4 py-3 text-xs text-right ${
                      !d.hasMeals
                        ? 'text-[#525252]'
                        : d.proteinHit
                          ? 'text-[#38bdf8]'
                          : 'text-[#9ca3af]'
                    }`}
                  >
                    {d.hasMeals ? `${d.protein.toFixed(0)}g` : '—'}
                  </td>
                  <td
                    className={`px-5 py-3 text-xs text-right ${
                      d.stepsHit ? 'text-[#fbbf24]' : 'text-[#9ca3af]'
                    }`}
                  >
                    {d.steps > 0 ? d.steps.toLocaleString() : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
