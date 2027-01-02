/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { AuthGate } from './components/AuthGate';
import { DashboardView } from './components/DashboardView';
import { DietLogView } from './components/DietLogView';
import { FoodEditorValues } from './components/FoodEditorSheet';
import { Navbar } from './components/Navbar';
import { ProgressView } from './components/ProgressView';
import { SettingsModal } from './components/SettingsModal';
import {
  buildTodoMealsForDate,
  createId,
  deterministicMealId,
  getTodayISO,
  LOCAL_USER_ID,
  scaleQuantityLabel,
} from './data/defaults';
import {
  loadSupabaseSnapshot,
  resetLocalSnapshot,
  saveLocalSnapshot,
  subscribeToAccountChanges,
  syncDailyLogPatchToSupabase,
  syncFoodTemplateInsertToSupabase,
  syncFoodTemplateUpdateToSupabase,
  syncMealDeleteToSupabase,
  syncMealInsertToSupabase,
  syncMealUpdateToSupabase,
  SyncResult,
  syncProfileToSupabase,
  uploadSnapshotToSupabase,
} from './lib/storage';
import { supabase } from './lib/supabase';
import {
  ActiveTab,
  AppDataSnapshot,
  DailyLog,
  FoodTemplate,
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
  const [syncing, setSyncing] = useState<boolean>(false);
  const [userId, setUserId] = useState<string | null>(null);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  // Sync coordination guards to prevent stale fetches or duplicate auth events
  // from overwriting newer optimistic edits across devices
  const loadedUserIdRef = useRef<string | null>(null);
  const fetchSeqRef = useRef<number>(0);
  const mutationSeqRef = useRef<number>(0);
  const inFlightWritesRef = useRef<number>(0);
  const lastBgSyncAtRef = useRef<number>(0);
  const pendingBgSyncTimerRef = useRef<number | null>(null);

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2600);
  }, []);

  const trackWrite = useCallback(
    (promise: Promise<SyncResult>) => {
      inFlightWritesRef.current += 1;
      void promise
        .then((res) => {
          if (!res.ok) {
            showToast(res.error ? `Sync failed: ${res.error}` : 'Could not sync change to cloud');
          }
        })
        .finally(() => {
          inFlightWritesRef.current = Math.max(0, inFlightWritesRef.current - 1);
        });
    },
    [showToast],
  );

  useEffect(() => {
    if (!userId || !snapshot) return;
    saveLocalSnapshot(snapshot, userId);
  }, [snapshot, userId]);

  const loadAccountData = useCallback(
    async (
      targetUserId: string,
      options?: { background?: boolean; notifyOnSuccess?: boolean },
    ) => {
      const background = options?.background ?? false;
      const myFetchSeq = ++fetchSeqRef.current;
      const mutationSnapshot = mutationSeqRef.current;

      if (background) {
        if (inFlightWritesRef.current > 0) return;
      } else {
        setSyncing(true);
      }

      try {
        const result = await loadSupabaseSnapshot(targetUserId);
        // Drop stale response if a newer fetch started or the signed-in user changed
        if (myFetchSeq !== fetchSeqRef.current || loadedUserIdRef.current !== targetUserId) {
          return;
        }
        // Drop background response if the user mutated state while it was in flight
        if (background && mutationSeqRef.current !== mutationSnapshot) {
          return;
        }

        lastBgSyncAtRef.current = Date.now();
        setSyncMode(result.mode);
        setSyncMessage(result.message ?? null);
        setSnapshot(result.snapshot);
        if (options?.notifyOnSuccess) {
          showToast(
            result.mode === 'supabase'
              ? `Synced (${result.snapshot.dailyLogs.length} days · ${result.snapshot.mealEntries.length} meals)`
              : result.message || 'Could not sync with cloud',
          );
        }
      } finally {
        if (!background) {
          setSyncing(false);
        }
      }
    },
    [showToast],
  );

  const scheduleBackgroundSync = useCallback(
    (targetUserId: string, delayMs = 450, minIntervalMs = 1500) => {
      if (pendingBgSyncTimerRef.current) {
        window.clearTimeout(pendingBgSyncTimerRef.current);
      }
      pendingBgSyncTimerRef.current = window.setTimeout(() => {
        pendingBgSyncTimerRef.current = null;
        if (loadedUserIdRef.current !== targetUserId) return;
        if (Date.now() - lastBgSyncAtRef.current < minIntervalMs) return;
        void loadAccountData(targetUserId, { background: true });
      }, delayMs);
    },
    [loadAccountData],
  );

  const refreshSession = useCallback(async () => {
    if (!supabase) {
      loadedUserIdRef.current = null;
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
        loadedUserIdRef.current = null;
        setSyncMode('local');
        setSyncMessage(null);
        setUserEmail(null);
        setUserId(null);
        setSnapshot(null);
        return;
      }

      setUserEmail(sessionUser.email ?? null);
      setUserId(sessionUser.id);
      loadedUserIdRef.current = sessionUser.id;

      await loadAccountData(sessionUser.id);
    } finally {
      setAuthChecking(false);
    }
  }, [loadAccountData]);

  useEffect(() => {
    if (!supabase) {
      setAuthChecking(false);
      return;
    }

    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      const nextUser = session?.user ?? null;

      if (!nextUser) {
        loadedUserIdRef.current = null;
        fetchSeqRef.current += 1;
        setUserEmail(null);
        setUserId(null);
        setSnapshot(null);
        setSyncMode('local');
        setSyncMessage(null);
        setSettingsOpen(false);
        setActiveTab('dashboard');
        setAuthChecking(false);
        return;
      }

      setUserEmail(nextUser.email ?? null);
      setUserId(nextUser.id);
      setAuthChecking(false);

      // Avoid double-fetching on TOKEN_REFRESHED or duplicate SIGNED_IN for same user
      if (loadedUserIdRef.current === nextUser.id && event === 'TOKEN_REFRESHED') {
        return;
      }

      const isNewUser = loadedUserIdRef.current !== nextUser.id;
      loadedUserIdRef.current = nextUser.id;
      if (isNewUser || event === 'INITIAL_SESSION' || event === 'SIGNED_IN') {
        void loadAccountData(nextUser.id, { background: !isNewUser });
      }
    });

    return () => {
      sub.subscription.unsubscribe();
      if (pendingBgSyncTimerRef.current) {
        window.clearTimeout(pendingBgSyncTimerRef.current);
      }
    };
  }, [loadAccountData]);

  // Keep devices aligned automatically via Supabase Realtime + foreground/online refresh
  useEffect(() => {
    if (!userId || syncMode !== 'supabase') return;

    const unsubscribeRealtime = subscribeToAccountChanges(userId, () => {
      // Short debounce collapses bursts (e.g. Check All) into one clean snapshot refresh
      scheduleBackgroundSync(userId, 500, 300);
    });

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        scheduleBackgroundSync(userId, 150, 2000);
      }
    };
    const handleFocus = () => {
      scheduleBackgroundSync(userId, 150, 2000);
    };
    const handleOnline = () => {
      scheduleBackgroundSync(userId, 200, 0);
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('focus', handleFocus);
    window.addEventListener('online', handleOnline);

    return () => {
      unsubscribeRealtime();
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('focus', handleFocus);
      window.removeEventListener('online', handleOnline);
    };
  }, [userId, syncMode, scheduleBackgroundSync]);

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
      mutationSeqRef.current += 1;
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
      // Patch ONLY the changed fields so concurrent edits on different devices never clobber each other
      trackWrite(syncDailyLogPatchToSupabase(effectiveUserId, selectedDate, patch, syncMode));
    },
    [currentDailyLog, effectiveUserId, selectedDate, syncMode, trackWrite],
  );

  const handleSaveProfile = useCallback(
    (nextProfile: Profile) => {
      mutationSeqRef.current += 1;
      const updated = { ...nextProfile, id: effectiveUserId };
      setSnapshot((prev) => (prev ? { ...prev, profile: updated } : prev));
      trackWrite(syncProfileToSupabase(updated, syncMode));
      showToast('Daily targets saved');
    },
    [effectiveUserId, showToast, syncMode, trackWrite],
  );

  const resolveVirtualMealId = useCallback(
    (meal: MealEntry): string => {
      if (meal.food_template_id && !meal.food_template_id.startsWith('tpl-')) {
        return deterministicMealId(effectiveUserId, selectedDate, meal.food_template_id);
      }
      return createId();
    },
    [effectiveUserId, selectedDate],
  );

  // Toggle any todo food item (materializes a deterministic staple row on first tick)
  const handleToggleMeal = useCallback(
    (meal: MealEntry) => {
      mutationSeqRef.current += 1;
      if (isVirtualTodoId(meal.id)) {
        const persistedId = resolveVirtualMealId(meal);
        const persisted: MealEntry = {
          ...meal,
          id: persistedId,
          user_id: effectiveUserId,
          consumed: true,
        };
        setSnapshot((prev) => {
          if (!prev) return prev;
          const exists = prev.mealEntries.some((m) => m.id === persistedId);
          return {
            ...prev,
            mealEntries: exists
              ? prev.mealEntries.map((m) => (m.id === persistedId ? persisted : m))
              : [...prev.mealEntries, persisted],
          };
        });
        trackWrite(syncMealInsertToSupabase([persisted], syncMode));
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
      if (updatedRow) trackWrite(syncMealUpdateToSupabase(updatedRow, syncMode));
    },
    [effectiveUserId, resolveVirtualMealId, syncMode, trackWrite],
  );

  // Update portion multiplier on any todo food item (persists and ticks automatically if virtual)
  const handleUpdateMultiplier = useCallback(
    (meal: MealEntry, multiplier: number) => {
      mutationSeqRef.current += 1;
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
        const persistedId = resolveVirtualMealId(meal);
        const persisted: MealEntry = {
          ...meal,
          ...scaledFields,
          id: persistedId,
          user_id: effectiveUserId,
          consumed: true,
        };
        setSnapshot((prev) => {
          if (!prev) return prev;
          const exists = prev.mealEntries.some((m) => m.id === persistedId);
          return {
            ...prev,
            mealEntries: exists
              ? prev.mealEntries.map((m) => (m.id === persistedId ? persisted : m))
              : [...prev.mealEntries, persisted],
          };
        });
        trackWrite(syncMealInsertToSupabase([persisted], syncMode));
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
      if (updatedRow) trackWrite(syncMealUpdateToSupabase(updatedRow, syncMode));
    },
    [effectiveUserId, resolveVirtualMealId, syncMode, trackWrite],
  );

  // Tick every unchecked staple/custom food for the current day
  const handleCheckAllStaples = useCallback(() => {
    mutationSeqRef.current += 1;
    const toInsert: MealEntry[] = [];
    const toUpdate: MealEntry[] = [];

    for (const m of todoMealsForDate) {
      if (m.consumed) continue;
      if (isVirtualTodoId(m.id)) {
        toInsert.push({
          ...m,
          id: resolveVirtualMealId(m),
          user_id: effectiveUserId,
          consumed: true,
        });
      } else {
        toUpdate.push({ ...m, consumed: true });
      }
    }

    if (toInsert.length === 0 && toUpdate.length === 0) return;

    const updateMap = new Map(toUpdate.map((u) => [u.id, u]));
    setSnapshot((prev) => {
      if (!prev) return prev;
      const existingIds = new Set(prev.mealEntries.map((m) => m.id));
      const insertMap = new Map(toInsert.map((ins) => [ins.id, ins]));
      const mergedExisting = prev.mealEntries.map(
        (m) => updateMap.get(m.id) ?? insertMap.get(m.id) ?? m,
      );
      const brandNew = toInsert.filter((ins) => !existingIds.has(ins.id));
      return {
        ...prev,
        mealEntries: [...mergedExisting, ...brandNew],
      };
    });

    if (toInsert.length > 0) trackWrite(syncMealInsertToSupabase(toInsert, syncMode));
    for (const u of toUpdate) trackWrite(syncMealUpdateToSupabase(u, syncMode));
    showToast('All items ticked and added to totals');
  }, [effectiveUserId, resolveVirtualMealId, showToast, syncMode, todoMealsForDate, trackWrite]);

  // Uncheck all items for the current day (keeps staples visible in todo list)
  const handleUncheckAllMeals = useCallback(() => {
    const toUpdate = savedMealsForDate
      .filter((m) => m.consumed)
      .map((m) => ({ ...m, consumed: false }));

    if (toUpdate.length === 0) return;
    mutationSeqRef.current += 1;

    const updateMap = new Map(toUpdate.map((u) => [u.id, u]));
    setSnapshot((prev) =>
      prev
        ? {
            ...prev,
            mealEntries: prev.mealEntries.map((m) => updateMap.get(m.id) ?? m),
          }
        : prev,
    );

    for (const u of toUpdate) trackWrite(syncMealUpdateToSupabase(u, syncMode));
    showToast('All ticks cleared for this day');
  }, [savedMealsForDate, showToast, syncMode, trackWrite]);

  const handleDeleteCustomMeal = useCallback(
    (mealId: string) => {
      mutationSeqRef.current += 1;
      setSnapshot((prev) =>
        prev
          ? {
              ...prev,
              mealEntries: prev.mealEntries.filter((m) => m.id !== mealId),
            }
          : prev,
      );
      trackWrite(syncMealDeleteToSupabase([mealId], effectiveUserId, syncMode));
    },
    [effectiveUserId, syncMode, trackWrite],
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
      mutationSeqRef.current += 1;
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
      trackWrite(syncMealInsertToSupabase([entry], syncMode));
      showToast(`Added ${input.name}`);
    },
    [effectiveUserId, selectedDate, showToast, syncMode, trackWrite],
  );

  const handleUpdateCustomMeal = useCallback(
    (mealId: string, values: FoodEditorValues) => {
      mutationSeqRef.current += 1;
      let updatedEntry: MealEntry | null = null;
      setSnapshot((prev) =>
        prev
          ? {
              ...prev,
              mealEntries: prev.mealEntries.map((m) => {
                if (m.id !== mealId) return m;
                const mult = m.multiplier > 0 ? m.multiplier : 1;
                updatedEntry = {
                  ...m,
                  name: values.name,
                  base_quantity: values.quantity,
                  base_calories: values.calories,
                  base_protein: values.protein,
                  base_carbs: values.carbs,
                  base_fat: values.fat,
                  quantity_label: scaleQuantityLabel(values.quantity, mult),
                  calories: Math.round(values.calories * mult),
                  protein: Number((values.protein * mult).toFixed(1)),
                  carbs: Number((values.carbs * mult).toFixed(1)),
                  fat: Number((values.fat * mult).toFixed(1)),
                };
                return updatedEntry;
              }),
            }
          : prev,
      );
      if (updatedEntry) {
        trackWrite(syncMealUpdateToSupabase(updatedEntry, syncMode));
      }
      showToast(`Updated ${values.name}`);
    },
    [showToast, syncMode, trackWrite],
  );

  const handleAddStaple = useCallback(
    (values: FoodEditorValues) => {
      mutationSeqRef.current += 1;
      const maxOrder = (snapshot?.foodTemplates ?? []).reduce(
        (max, t) => Math.max(max, t.sort_order ?? 0),
        0,
      );
      const nextTemplate: FoodTemplate = {
        id: createId(),
        user_id: effectiveUserId,
        name: values.name,
        default_quantity: values.quantity,
        calories: values.calories,
        protein: values.protein,
        carbs: values.carbs,
        fat: values.fat,
        is_active: true,
        sort_order: maxOrder + 1,
      };
      setSnapshot((prev) =>
        prev
          ? { ...prev, foodTemplates: [...prev.foodTemplates, nextTemplate] }
          : prev,
      );
      trackWrite(syncFoodTemplateInsertToSupabase(nextTemplate, syncMode));
      showToast(`Added staple: ${values.name}`);
    },
    [effectiveUserId, showToast, snapshot?.foodTemplates, syncMode, trackWrite],
  );

  const handleUpdateStaple = useCallback(
    (templateId: string, values: FoodEditorValues) => {
      mutationSeqRef.current += 1;
      let updatedTemplate: FoodTemplate | null = null;
      const updatedMeals: MealEntry[] = [];

      setSnapshot((prev) => {
        if (!prev) return prev;

        const foodTemplates = prev.foodTemplates.map((t) => {
          if (t.id !== templateId) return t;
          updatedTemplate = {
            ...t,
            name: values.name,
            default_quantity: values.quantity,
            calories: values.calories,
            protein: values.protein,
            carbs: values.carbs,
            fat: values.fat,
          };
          return updatedTemplate;
        });

        // Recalculate matching entry on the currently selected day while preserving its multiplier and tick state
        const mealEntries = prev.mealEntries.map((m) => {
          if (m.log_date !== selectedDate || m.food_template_id !== templateId) {
            return m;
          }
          const mult = m.multiplier > 0 ? m.multiplier : 1;
          const nextMeal: MealEntry = {
            ...m,
            name: values.name,
            base_quantity: values.quantity,
            base_calories: values.calories,
            base_protein: values.protein,
            base_carbs: values.carbs,
            base_fat: values.fat,
            quantity_label: scaleQuantityLabel(values.quantity, mult),
            calories: Math.round(values.calories * mult),
            protein: Number((values.protein * mult).toFixed(1)),
            carbs: Number((values.carbs * mult).toFixed(1)),
            fat: Number((values.fat * mult).toFixed(1)),
          };
          updatedMeals.push(nextMeal);
          return nextMeal;
        });

        return { ...prev, foodTemplates, mealEntries };
      });

      if (updatedTemplate) {
        trackWrite(syncFoodTemplateUpdateToSupabase(updatedTemplate, syncMode));
      }
      for (const m of updatedMeals) {
        trackWrite(syncMealUpdateToSupabase(m, syncMode));
      }
      showToast(`Updated ${values.name}`);
    },
    [selectedDate, showToast, syncMode, trackWrite],
  );

  const handleDeleteStaple = useCallback(
    (templateId: string) => {
      mutationSeqRef.current += 1;
      let deactivatedTemplate: FoodTemplate | null = null;
      const deletedUntickedIds: string[] = [];

      setSnapshot((prev) => {
        if (!prev) return prev;
        const foodTemplates = prev.foodTemplates.map((t) => {
          if (t.id !== templateId) return t;
          deactivatedTemplate = { ...t, is_active: false };
          return deactivatedTemplate;
        });
        const mealEntries = prev.mealEntries.filter((m) => {
          const shouldRemove =
            m.log_date === selectedDate &&
            m.food_template_id === templateId &&
            !m.consumed;
          if (shouldRemove) deletedUntickedIds.push(m.id);
          return !shouldRemove;
        });
        return { ...prev, foodTemplates, mealEntries };
      });

      if (deactivatedTemplate) {
        trackWrite(syncFoodTemplateUpdateToSupabase(deactivatedTemplate, syncMode));
      }
      if (deletedUntickedIds.length > 0) {
        trackWrite(syncMealDeleteToSupabase(deletedUntickedIds, effectiveUserId, syncMode));
      }
      showToast('Removed from daily staples');
    },
    [effectiveUserId, selectedDate, showToast, syncMode, trackWrite],
  );

  const handleSyncNow = useCallback(() => {
    if (!userId) return;
    void loadAccountData(userId, { background: false, notifyOnSuccess: true });
  }, [userId, loadAccountData]);

  const handleImportBackup = useCallback(
    async (imported: AppDataSnapshot) => {
      if (!userId) return;
      setSyncing(true);
      try {
        const res = await uploadSnapshotToSupabase(imported, userId);
        if (!res.ok) {
          showToast(res.error ? `Import failed: ${res.error}` : 'Import failed');
          return;
        }
        await loadAccountData(userId, { background: false, notifyOnSuccess: false });
        showToast('Backup uploaded & synced to cloud');
      } finally {
        setSyncing(false);
      }
    },
    [userId, loadAccountData, showToast],
  );

  const handleResetDemoData = useCallback(() => {
    if (syncMode === 'supabase' && userId) {
      void loadAccountData(userId, { background: false, notifyOnSuccess: true });
      return;
    }
    const fresh = resetLocalSnapshot(effectiveUserId);
    setSnapshot(fresh);
    setSelectedDate(getTodayISO());
    showToast('Reset to 14-day starter cut data');
  }, [effectiveUserId, loadAccountData, showToast, syncMode, userId]);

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
              {syncMessage ||
                'Signed in, but your Supabase tables or permissions need setup to sync across devices.'}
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
            foodTemplates={snapshot.foodTemplates}
            onToggleMeal={handleToggleMeal}
            onUpdateMultiplier={handleUpdateMultiplier}
            onDeleteCustomMeal={handleDeleteCustomMeal}
            onAddCustomMeal={handleAddCustomMeal}
            onUpdateCustomMeal={handleUpdateCustomMeal}
            onAddStaple={handleAddStaple}
            onUpdateStaple={handleUpdateStaple}
            onDeleteStaple={handleDeleteStaple}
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
        syncing={syncing}
        onSyncNow={handleSyncNow}
        onImportBackup={handleImportBackup}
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
          className="fixed bottom-20 md:bottom-auto md:top-20 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-full bg-[#1a1a1a]/95 backdrop-blur-md border border-[#a3e635]/40 text-xs font-medium text-[#f5f5f5] shadow-xl pointer-events-none whitespace-nowrap max-w-[92vw] truncate"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
