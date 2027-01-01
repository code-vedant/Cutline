import {
  buildInitialDemoSnapshot,
  DEFAULT_PROFILE,
  LOCAL_USER_ID,
  STAPLE_FOOD_SEEDS,
} from '../data/defaults';
import {
  AppDataSnapshot,
  DailyLog,
  FoodTemplate,
  MealEntry,
  Profile,
  SyncMode,
} from '../types';
import { supabase } from './supabase';

const STORAGE_KEY_PREFIX = 'cutline_tracker_v1';

function storageKeyFor(userId?: string): string {
  return userId && userId !== LOCAL_USER_ID
    ? `${STORAGE_KEY_PREFIX}_${userId}`
    : STORAGE_KEY_PREFIX;
}

export function loadLocalSnapshot(userId?: string): AppDataSnapshot {
  const key = storageKeyFor(userId);
  try {
    const raw = localStorage.getItem(key);
    if (!raw) {
      const seeded = buildInitialDemoSnapshot();
      saveLocalSnapshot(seeded, userId);
      return seeded;
    }
    const parsed = JSON.parse(raw) as AppDataSnapshot;
    if (!parsed || !parsed.profile || !Array.isArray(parsed.foodTemplates)) {
      const seeded = buildInitialDemoSnapshot();
      saveLocalSnapshot(seeded, userId);
      return seeded;
    }
    return {
      profile: parsed.profile,
      dailyLogs: Array.isArray(parsed.dailyLogs) ? parsed.dailyLogs : [],
      foodTemplates: parsed.foodTemplates,
      mealEntries: Array.isArray(parsed.mealEntries) ? parsed.mealEntries : [],
    };
  } catch {
    return buildInitialDemoSnapshot();
  }
}

export function saveLocalSnapshot(snapshot: AppDataSnapshot, userId?: string): void {
  try {
    localStorage.setItem(storageKeyFor(userId), JSON.stringify(snapshot));
  } catch {
    // Ignore storage quota errors silently
  }
}

export function resetLocalSnapshot(userId?: string): AppDataSnapshot {
  const seeded = buildInitialDemoSnapshot();
  saveLocalSnapshot(seeded, userId);
  return seeded;
}

function isMissingTableError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const err = error as { code?: string; message?: string };
  return (
    err.code === '42P01' ||
    err.code === 'PGRST205' ||
    Boolean(err.message?.includes('does not exist')) ||
    Boolean(err.message?.includes('Could not find the table'))
  );
}

export async function loadSupabaseSnapshot(userId: string): Promise<{
  snapshot: AppDataSnapshot;
  mode: SyncMode;
  message?: string;
}> {
  if (!supabase) {
    return { snapshot: loadLocalSnapshot(userId), mode: 'local' };
  }

  try {
    const { data: profileData, error: profileErr } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .maybeSingle();

    if (profileErr) {
      if (isMissingTableError(profileErr)) {
        return {
          snapshot: loadLocalSnapshot(userId),
          mode: 'needs_migration',
          message:
            'Connected to Supabase Auth, but database tables are not created yet. Open Account → SQL Schema & Seed to run the migration.',
        };
      }
      throw profileErr;
    }

    let profile: Profile;
    if (!profileData) {
      const newProfile: Profile = {
        ...DEFAULT_PROFILE,
        id: userId,
      };
      const { error: insertProfileErr } = await supabase.from('profiles').upsert(newProfile);
      if (insertProfileErr) throw insertProfileErr;
      profile = newProfile;
    } else {
      profile = {
        id: profileData.id,
        start_weight_kg: Number(profileData.start_weight_kg),
        target_weight_kg: Number(profileData.target_weight_kg),
        daily_kcal_target: Number(profileData.daily_kcal_target),
        daily_protein_target: Number(profileData.daily_protein_target),
        daily_carbs_target: Number(profileData.daily_carbs_target),
        daily_fat_target: Number(profileData.daily_fat_target),
        daily_steps_target: Number(profileData.daily_steps_target),
      };
    }

    const [logsRes, templatesRes, mealsRes] = await Promise.all([
      supabase.from('daily_logs').select('*').eq('user_id', userId).order('log_date', { ascending: true }),
      supabase.from('food_templates').select('*').eq('user_id', userId).order('sort_order', { ascending: true }),
      supabase.from('meal_entries').select('*').eq('user_id', userId).order('created_at', { ascending: true }),
    ]);

    if (logsRes.error) throw logsRes.error;
    if (templatesRes.error) throw templatesRes.error;
    if (mealsRes.error) throw mealsRes.error;

    let foodTemplates: FoodTemplate[] = (templatesRes.data ?? []).map((t) => ({
      ...t,
      calories: Number(t.calories),
      protein: Number(t.protein),
      carbs: Number(t.carbs),
      fat: Number(t.fat),
      sort_order: Number(t.sort_order ?? 0),
    }));

    if (foodTemplates.length === 0) {
      const seedRows = STAPLE_FOOD_SEEDS.map((s) => ({ ...s, user_id: userId }));
      const { data: insertedTemplates, error: seedErr } = await supabase
        .from('food_templates')
        .insert(seedRows)
        .select('*');
      if (!seedErr && insertedTemplates) {
        foodTemplates = insertedTemplates.map((t) => ({
          ...t,
          calories: Number(t.calories),
          protein: Number(t.protein),
          carbs: Number(t.carbs),
          fat: Number(t.fat),
          sort_order: Number(t.sort_order ?? 0),
        }));
      }
    }

    const dailyLogs: DailyLog[] = (logsRes.data ?? []).map((l) => ({
      id: l.id,
      user_id: l.user_id,
      log_date: l.log_date,
      weight_kg: l.weight_kg !== null ? Number(l.weight_kg) : null,
      steps: Number(l.steps ?? 0),
      sleep_hours: l.sleep_hours !== null ? Number(l.sleep_hours) : null,
      water_liters: Number(l.water_liters ?? 0),
      notes: l.notes ?? '',
    }));

    const mealEntries: MealEntry[] = (mealsRes.data ?? []).map((m) => {
      const mult = Number(m.multiplier ?? 1);
      return {
        ...m,
        calories: Number(m.calories),
        protein: Number(m.protein),
        carbs: Number(m.carbs),
        fat: Number(m.fat),
        multiplier: mult,
        base_calories: mult > 0 ? Number(m.calories) / mult : Number(m.calories),
        base_protein: mult > 0 ? Number(m.protein) / mult : Number(m.protein),
        base_carbs: mult > 0 ? Number(m.carbs) / mult : Number(m.carbs),
        base_fat: mult > 0 ? Number(m.fat) / mult : Number(m.fat),
      };
    });

    return {
      snapshot: {
        profile,
        dailyLogs,
        foodTemplates,
        mealEntries,
      },
      mode: 'supabase',
    };
  } catch (err) {
    console.warn('Supabase sync fallback to local cache:', err);
    return {
      snapshot: loadLocalSnapshot(userId),
      mode: isMissingTableError(err) ? 'needs_migration' : 'local',
      message: isMissingTableError(err)
        ? 'Run the SQL migration in Account → SQL Schema & Seed to enable cloud persistence.'
        : 'Could not reach Supabase tables right now. Using local cache for your account.',
    };
  }
}

export async function syncProfileToSupabase(profile: Profile, syncMode: SyncMode): Promise<void> {
  if (!supabase || syncMode !== 'supabase' || profile.id === LOCAL_USER_ID) return;
  const { error } = await supabase.from('profiles').upsert({
    id: profile.id,
    start_weight_kg: profile.start_weight_kg,
    target_weight_kg: profile.target_weight_kg,
    daily_kcal_target: profile.daily_kcal_target,
    daily_protein_target: profile.daily_protein_target,
    daily_carbs_target: profile.daily_carbs_target,
    daily_fat_target: profile.daily_fat_target,
    daily_steps_target: profile.daily_steps_target,
  });
  if (error) console.warn('Failed to sync profile:', error.message);
}

export async function syncDailyLogToSupabase(log: DailyLog, syncMode: SyncMode): Promise<void> {
  if (!supabase || syncMode !== 'supabase' || log.user_id === LOCAL_USER_ID) return;
  const { error } = await supabase.from('daily_logs').upsert(
    {
      user_id: log.user_id,
      log_date: log.log_date,
      weight_kg: log.weight_kg,
      steps: log.steps,
      sleep_hours: log.sleep_hours,
      water_liters: log.water_liters,
      notes: log.notes,
    },
    { onConflict: 'user_id,log_date' },
  );
  if (error) console.warn('Failed to sync daily_log:', error.message);
}

export async function syncMealInsertToSupabase(entries: MealEntry[], syncMode: SyncMode): Promise<void> {
  if (!supabase || syncMode !== 'supabase' || entries.length === 0) return;
  const rows = entries.map((m) => ({
    id: m.id,
    user_id: m.user_id,
    log_date: m.log_date,
    food_template_id: m.food_template_id && m.food_template_id.startsWith('tpl-') ? null : m.food_template_id,
    name: m.name,
    quantity_label: m.quantity_label,
    calories: Math.round(m.calories),
    protein: m.protein,
    carbs: m.carbs,
    fat: m.fat,
    consumed: m.consumed,
    multiplier: m.multiplier,
  }));
  const { error } = await supabase.from('meal_entries').insert(rows);
  if (error) console.warn('Failed to insert meal_entries:', error.message);
}

export async function syncMealUpdateToSupabase(entry: MealEntry, syncMode: SyncMode): Promise<void> {
  if (!supabase || syncMode !== 'supabase' || entry.user_id === LOCAL_USER_ID) return;
  const { error } = await supabase
    .from('meal_entries')
    .update({
      quantity_label: entry.quantity_label,
      calories: Math.round(entry.calories),
      protein: entry.protein,
      carbs: entry.carbs,
      fat: entry.fat,
      consumed: entry.consumed,
      multiplier: entry.multiplier,
    })
    .eq('id', entry.id)
    .eq('user_id', entry.user_id);
  if (error) console.warn('Failed to update meal_entry:', error.message);
}

export async function syncMealDeleteToSupabase(
  ids: string[],
  userId: string,
  syncMode: SyncMode,
): Promise<void> {
  if (!supabase || syncMode !== 'supabase' || userId === LOCAL_USER_ID || ids.length === 0) return;
  const { error } = await supabase.from('meal_entries').delete().in('id', ids).eq('user_id', userId);
  if (error) console.warn('Failed to delete meal_entries:', error.message);
}
