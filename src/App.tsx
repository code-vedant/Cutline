/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { AuthGate } from './components/AuthGate';
import { DashboardView } from './components/DashboardView';
import { DietLogView } from './components/DietLogView';
import { Navbar } from './components/Navbar';
import { ProgressView } from './components/ProgressView';
import { SettingsModal } from './components/SettingsModal';
import {
  buildTodoMealsForDate,
  createId,
  getTodayISO,
  LOCAL_USER_ID,
  scaleQuantityLabel,
} from './data/defaults';
import {
  loadSupabaseSnapshot,
  resetLocalSnapshot,
  saveLocalSnapshot,
  syncDailyLogToSupabase,
  syncMealDeleteToSupabase,
  syncMealInsertToSupabase,
  syncMealUpdateToSupabase,
  syncProfileToSupabase,
} from './lib/storage';
import { supabase } from './lib/supabase';
import {
  ActiveTab,
  AppDataSnapshot,
  DailyLog,
  MealEntry,
  Profile,
  SyncMode,
} from './types';

function isVirtualTodoId(id: string): boolean {
  return id.startsWith('todo-');
}

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('dashboard');
  const [selectedDate, setSelectedDate] = useState<string>(() => getTodayISO());
  const [snapshot, setSnapshot] = useState<AppDataSnapshot | null>(null);
  const [authChecking, setAuthChecking] = useState<boolean>(true);
  const [syncMode, setSyncMode] = useState<SyncMode>('local');
  const [syncMessage, setSyncMessage] = useState<string | null>(null);
  const [userId, setUserId] = useState<string | null>(null);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2400);
  }, []);

  useEffect(() => {
    if (!userId || !snapshot) return;
    saveLocalSnapshot(snapshot, userId);
  }, [snapshot, userId]);

  const refreshSession = useCallback(async () => {
    if (!supabase) {
      setUserEmail(null);
      setUserId(null);
      setSnapshot(null);
      setSyncMode('local');
      setAuthChecking(false);
      return;
    }

    try {
      const { data } = await supabase.auth.getSession();
      const sessionUser = data.session?.user ?? null;
      if (!sessionUser) {
        setSyncMode('local');
        setSyncMessage(null);
        setUserEmail(null);
        setUserId(null);
        setSnapshot(null);
        return;
      }

      setUserEmail(sessionUser.email ?? null);
      setUserId(sessionUser.id);

      const result = await loadSupabaseSnapshot(sessionUser.id);
      setSyncMode(result.mode);
      setSyncMessage(result.message ?? null);
      setSnapshot(result.snapshot);
    } finally {
      setAuthChecking(false);
    }
  }, []);

  useEffect(() => {
    void refreshSession();
    if (!supabase) return;
    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session?.user) {
        setUserEmail(session.user.email ?? null);
        setUserId(session.user.id);
        setAuthChecking(false);
        void loadSupabaseSnapshot(session.user.id).then((res) => {
          setSyncMode(res.mode);
          setSyncMessage(res.message ?? null);
          setSnapshot(res.snapshot);
        });
      } else {
        setUserEmail(null);
        setUserId(null);
        setSnapshot(null);
        setSyncMode('local');
        setSyncMessage(null);
        setSettingsOpen(false);
        setActiveTab('dashboard');
        setAuthChecking(false);
      }
    });
    return () => sub.subscription.unsubscribe();
  }, [refreshSession]);

  const effectiveUserId = userId ?? LOCAL_USER_ID;

  const currentDailyLog: DailyLog = useMemo(() => {
    const existing = snapshot?.dailyLogs.find((l) => l.log_date === selectedDate);
    if (existing) return existing;
    return {
      id: `log-${selectedDate}`,
      user_id: effectiveUserId,
      log_date: selectedDate,
      weight_kg: null,
      steps: 0,
      sleep_hours: null,
      water_liters: 0,
      notes: '',
    };
  }, [snapshot?.dailyLogs, selectedDate, effectiveUserId]);

  const savedMealsForDate = useMemo(
    () => (snapshot?.mealEntries ?? []).filter((m) => m.log_date === selectedDate),
    [snapshot?.mealEntries, selectedDate],
  );

  // Always list every active staple food as a todo item for the selected day
  const todoMealsForDate = useMemo(
    () =>
      buildTodoMealsForDate(
        selectedDate,
        snapshot?.foodTemplates ?? [],
        savedMealsForDate,
        effectiveUserId,
      ),
    [selectedDate, snapshot?.foodTemplates, savedMealsForDate, effectiveUserId],
  );

  const handleUpdateDailyLog = useCallback(
    (patch: Partial<DailyLog>) => {
      const updated: DailyLog = {
        ...currentDailyLog,
        ...patch,
        user_id: effectiveUserId,
        log_date: selectedDate,
      };
      setSnapshot((prev) => {
        if (!prev) return prev;
        const exists = prev.dailyLogs.some((l) => l.log_date === selectedDate);
        const dailyLogs = exists
          ? prev.dailyLogs.map((l) => (l.log_date === selectedDate ? updated : l))
          : [...prev.dailyLogs, updated];
        return { ...prev, dailyLogs };
      });
      void syncDailyLogToSupabase(updated, syncMode);
    },
    [currentDailyLog, effectiveUserId, selectedDate, syncMode],
  );

  const handleSaveProfile = useCallback(
    (nextProfile: Profile) => {
      const updated = { ...nextProfile, id: effectiveUserId };
      setSnapshot((prev) => (prev ? { ...prev, profile: updated } : prev));
      void syncProfileToSupabase(updated, syncMode);
      showToast('Daily targets saved');
    },
    [effectiveUserId, showToast, syncMode],
  );

  // Toggle any todo food item (materializes a virtual staple row on first tick)
  const handleToggleMeal = useCallback(
    (meal: MealEntry) => {
      if (isVirtualTodoId(meal.id)) {
        const persisted: MealEntry = {
          ...meal,
          id: createId(),
          user_id: effectiveUserId,
          consumed: true,
        };
        setSnapshot((prev) =>
          prev ? { ...prev, mealEntries: [...prev.mealEntries, persisted] } : prev,
        );
        void syncMealInsertToSupabase([persisted], syncMode);
        return;
      }

      let updatedRow: MealEntry | null = null;
      setSnapshot((prev) =>
        prev
          ? {
              ...prev,
              mealEntries: prev.mealEntries.map((m) => {
                if (m.id !== meal.id) return m;
                updatedRow = { ...m, consumed: !m.consumed };
                return updatedRow;
              }),
            }
          : prev,
      );
      if (updatedRow) void syncMealUpdateToSupabase(updatedRow, syncMode);
    },
    [effectiveUserId, syncMode],
  );

  // Update portion multiplier on any todo food item (persists and ticks automatically if virtual)
  const handleUpdateMultiplier = useCallback(
    (meal: MealEntry, multiplier: number) => {
      const baseMult = meal.multiplier > 0 ? meal.multiplier : 1;
      const baseKcal = meal.base_calories ?? meal.calories / baseMult;
      const baseP = meal.base_protein ?? meal.protein / baseMult;
      const baseC = meal.base_carbs ?? meal.carbs / baseMult;
      const baseF = meal.base_fat ?? meal.fat / baseMult;
      const baseQty = meal.base_quantity ?? meal.quantity_label;

      const scaledFields = {
        multiplier,
        base_quantity: baseQty,
        base_calories: baseKcal,
        base_protein: baseP,
        base_carbs: baseC,
        base_fat: baseF,
        quantity_label: scaleQuantityLabel(baseQty, multiplier),
        calories: Math.round(baseKcal * multiplier),
        protein: Number((baseP * multiplier).toFixed(1)),
        carbs: Number((baseC * multiplier).toFixed(1)),
        fat: Number((baseF * multiplier).toFixed(1)),
      };

      if (isVirtualTodoId(meal.id)) {
        const persisted: MealEntry = {
          ...meal,
          ...scaledFields,
          id: createId(),
          user_id: effectiveUserId,
          consumed: true,
        };
        setSnapshot((prev) =>
          prev ? { ...prev, mealEntries: [...prev.mealEntries, persisted] } : prev,
        );
        void syncMealInsertToSupabase([persisted], syncMode);
        return;
      }

      let updatedRow: MealEntry | null = null;
      setSnapshot((prev) =>
        prev
          ? {
              ...prev,
              mealEntries: prev.mealEntries.map((m) => {
                if (m.id !== meal.id) return m;
                updatedRow = { ...m, ...scaledFields };
                return updatedRow;
              }),
            }
          : prev,
      );
      if (updatedRow) void syncMealUpdateToSupabase(updatedRow, syncMode);
    },
    [effectiveUserId, syncMode],
  );

  // Tick every unchecked staple/custom food for the current day
  const handleCheckAllStaples = useCallback(() => {
    const toInsert: MealEntry[] = [];
    const toUpdate: MealEntry[] = [];

    for (const m of todoMealsForDate) {
      if (m.consumed) continue;
      if (isVirtualTodoId(m.id)) {
        toInsert.push({ ...m, id: createId(), user_id: effectiveUserId, consumed: true });
      } else {
        toUpdate.push({ ...m, consumed: true });
      }
    }

    if (toInsert.length === 0 && toUpdate.length === 0) return;

    const updateMap = new Map(toUpdate.map((u) => [u.id, u]));
    setSnapshot((prev) =>
      prev
        ? {
            ...prev,
            mealEntries: [
              ...prev.mealEntries.map((m) => updateMap.get(m.id) ?? m),
              ...toInsert,
            ],
          }
        : prev,
    );

    if (toInsert.length > 0) void syncMealInsertToSupabase(toInsert, syncMode);
    for (const u of toUpdate) void syncMealUpdateToSupabase(u, syncMode);
    showToast('All items ticked and added to totals');
  }, [effectiveUserId, showToast, syncMode, todoMealsForDate]);

  // Uncheck all items for the current day (keeps staples visible in todo list)
  const handleUncheckAllMeals = useCallback(() => {
    const toUpdate = savedMealsForDate
      .filter((m) => m.consumed)
      .map((m) => ({ ...m, consumed: false }));

    if (toUpdate.length === 0) return;

    const updateMap = new Map(toUpdate.map((u) => [u.id, u]));
    setSnapshot((prev) =>
      prev
        ? {
            ...prev,
            mealEntries: prev.mealEntries.map((m) => updateMap.get(m.id) ?? m),
          }
        : prev,
    );

    for (const u of toUpdate) void syncMealUpdateToSupabase(u, syncMode);
    showToast('All ticks cleared for this day');
  }, [savedMealsForDate, showToast, syncMode]);

  const handleDeleteCustomMeal = useCallback(
    (mealId: string) => {
      setSnapshot((prev) =>
        prev
          ? {
              ...prev,
              mealEntries: prev.mealEntries.filter((m) => m.id !== mealId),
            }
          : prev,
      );
      void syncMealDeleteToSupabase([mealId], effectiveUserId, syncMode);
    },
    [effectiveUserId, syncMode],
  );

  const handleAddCustomMeal = useCallback(
    (input: {
      name: string;
      quantity_label: string;
      calories: number;
      protein: number;
      carbs: number;
      fat: number;
    }) => {
      const entry: MealEntry = {
        id: createId(),
        user_id: effectiveUserId,
        log_date: selectedDate,
        food_template_id: null,
        ...input,
        consumed: true,
        multiplier: 1,
        base_quantity: input.quantity_label,
        base_calories: input.calories,
        base_protein: input.protein,
        base_carbs: input.carbs,
        base_fat: input.fat,
      };
      setSnapshot((prev) =>
        prev
          ? {
              ...prev,
              mealEntries: [...prev.mealEntries, entry],
            }
          : prev,
      );
      void syncMealInsertToSupabase([entry], syncMode);
      showToast(`Added ${input.name}`);
    },
    [effectiveUserId, selectedDate, showToast, syncMode],
  );

  const handleResetDemoData = useCallback(() => {
    const fresh = resetLocalSnapshot(effectiveUserId);
    setSnapshot(fresh);
    setSelectedDate(getTodayISO());
    showToast('Reset to 14-day starter cut data');
  }, [effectiveUserId, showToast]);

  const handleJumpToDate = useCallback((dateStr: string) => {
    setSelectedDate(dateStr);
    setActiveTab('dashboard');
  }, []);

  if (authChecking) {
    return (
      <div className="min-h-dvh bg-[#0a0a0a] text-[#f5f5f5] flex flex-col items-center justify-center gap-3">
        <Loader2 className="w-6 h-6 animate-spin text-[#a3e635]" />
        <p className="text-xs text-[#9ca3af]">Checking session…</p>
      </div>
    );
  }

  if (!userId || !userEmail) {
    return (
      <AuthGate
        onSignedIn={() => {
          void refreshSession();
        }}
      />
    );
  }

  if (!snapshot) {
    return (
      <div className="min-h-dvh bg-[#0a0a0a] text-[#f5f5f5] flex flex-col items-center justify-center gap-3">
        <Loader2 className="w-6 h-6 animate-spin text-[#a3e635]" />
        <p className="text-xs text-[#9ca3af]">Loading your tracker…</p>
      </div>
    );
  }

  return (
    <div className="min-h-dvh bg-[#0a0a0a] text-[#f5f5f5] flex flex-col">
      <Navbar
        activeTab={activeTab}
        onTabChange={setActiveTab}
        onOpenSettings={() => setSettingsOpen(true)}
        userEmail={userEmail}
      />

      {syncMode === 'needs_migration' && (
        <div className="mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-8 pt-4">
          <div className="rounded-xl bg-[#fbbf24]/10 border border-[#fbbf24]/30 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
            <span className="text-[#fde68a]">
              Signed in, but your Supabase tables aren&apos;t set up yet. Run the SQL migration to sync across devices.
            </span>
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="text-[#a3e635] font-semibold hover:text-[#bef264] whitespace-nowrap cursor-pointer text-left sm:text-right"
            >
              Open SQL Setup →
            </button>
          </div>
        </div>
      )}

      <main className="flex-1 mx-auto w-full max-w-6xl px-3.5 sm:px-6 lg:px-8 pt-3.5 sm:pt-5 pb-24 md:pb-12">
        {activeTab === 'dashboard' && (
          <DashboardView
            profile={snapshot.profile}
            selectedDate={selectedDate}
            onSelectDate={setSelectedDate}
            dailyLog={currentDailyLog}
            onUpdateDailyLog={handleUpdateDailyLog}
            meals={todoMealsForDate}
            onToggleMeal={handleToggleMeal}
            onCheckAllStaples={handleCheckAllStaples}
            onUncheckAllMeals={handleUncheckAllMeals}
            onNavigateDiet={() => setActiveTab('diet')}
          />
        )}

        {activeTab === 'diet' && (
          <DietLogView
            profile={snapshot.profile}
            selectedDate={selectedDate}
            onSelectDate={setSelectedDate}
            meals={todoMealsForDate}
            onToggleMeal={handleToggleMeal}
            onUpdateMultiplier={handleUpdateMultiplier}
            onDeleteCustomMeal={handleDeleteCustomMeal}
            onAddCustomMeal={handleAddCustomMeal}
            onCheckAllStaples={handleCheckAllStaples}
            onUncheckAllMeals={handleUncheckAllMeals}
          />
        )}

        {activeTab === 'progress' && (
          <ProgressView
            profile={snapshot.profile}
            dailyLogs={snapshot.dailyLogs}
            mealEntries={snapshot.mealEntries}
            onJumpToDate={handleJumpToDate}
          />
        )}
      </main>

      <SettingsModal
        key={settingsOpen ? 'open' : 'closed'}
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        profile={snapshot.profile}
        onSaveProfile={handleSaveProfile}
        syncMode={syncMode}
        syncMessage={syncMessage}
        userEmail={userEmail}
        onAuthChanged={() => {
          void refreshSession();
        }}
        snapshot={snapshot}
        onResetDemoData={handleResetDemoData}
      />

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 md:bottom-auto md:top-20 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-full bg-[#1a1a1a]/95 backdrop-blur-md border border-[#a3e635]/40 text-xs font-medium text-[#f5f5f5] shadow-xl pointer-events-none whitespace-nowrap"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
