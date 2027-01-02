import {
  buildEmptyAccountSnapshot,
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
const PAGE_SIZE = 1000;

export interface SyncResult {
  ok: boolean;
  error?: string;
}

function storageKeyFor(userId?: string): string {
  return userId && userId !== LOCAL_USER_ID
    ? `${STORAGE_KEY_PREFIX}_${userId}`
    : STORAGE_KEY_PREFIX;
}

function readCachedSnapshot(userId?: string): AppDataSnapshot | null {
  try {
    const raw = localStorage.getItem(storageKeyFor(userId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AppDataSnapshot;
    if (!parsed || !parsed.profile || !Array.isArray(parsed.foodTemplates)) {
      return null;
    }
    return {
      profile: parsed.profile,
      dailyLogs: Array.isArray(parsed.dailyLogs) ? parsed.dailyLogs : [],
      foodTemplates: parsed.foodTemplates,
      mealEntries: Array.isArray(parsed.mealEntries) ? parsed.mealEntries : [],
    };
  } catch {
    return null;
  }
}

export function loadLocalSnapshot(userId?: string): AppDataSnapshot {
  const cached = readCachedSnapshot(userId);
  if (cached) return cached;
  const seeded =
    userId && userId !== LOCAL_USER_ID
      ? buildEmptyAccountSnapshot(userId)
      : buildInitialDemoSnapshot();
  saveLocalSnapshot(seeded, userId);
  return seeded;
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

function isPermissionError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const err = error as { code?: string; message?: string };
  return (
    err.code === '42501' ||
    Boolean(err.message?.toLowerCase().includes('permission denied'))
  );
}

function formatSupabaseError(error: unknown): string {
  if (!error || typeof error !== 'object') return 'Unknown database error';
  const err = error as { code?: string; message?: string };
  const msg = err.message ?? 'Unknown database error';
  return err.code ? `${msg} (${err.code})` : msg;
}

/**
 * Serializes async Supabase writes per key (e.g. per daily_log date or meal id)
 * so rapid typing or quick taps always arrive in chronological order.
 */
const writeQueues = new Map<string, Promise<unknown>>();

function enqueueWrite<T>(key: string, task: () => Promise<T>): Promise<T> {
  const prev = writeQueues.get(key) ?? Promise.resolve();
  const next = prev.catch(() => undefined).then(task);
  writeQueues.set(key, next);
  void next.finally(() => {
    if (writeQueues.get(key) === next) {
      writeQueues.delete(key);
    }
  });
  return next;
}

/**
 * Fetches all rows from a PostgREST query using pagination so accounts with
 * >1,000 meal_entries or daily_logs never silently truncate on any device.
 */
async function fetchAllRows<T>(
  table: string,
  userId: string,
  orderColumn: string,
): Promise<T[]> {
  if (!supabase) return [];
  const rows: T[] = [];
  let from = 0;

  while (true) {
    const to = from + PAGE_SIZE - 1;
    const { data, error } = await supabase
      .from(table)
      .select('*')
      .eq('user_id', userId)
      .order(orderColumn, { ascending: true })
      .order('id', { ascending: true })
      .range(from, to);

    if (error) throw error;
    const batch = (data ?? []) as T[];
    rows.push(...batch);
    if (batch.length < PAGE_SIZE) break;
    from += PAGE_SIZE;
  }

  return rows;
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
          snapshot: readCachedSnapshot(userId) ?? buildEmptyAccountSnapshot(userId),
          mode: 'needs_migration',
          message:
            'Connected to Supabase Auth, but database tables are not created yet. Open Account → SQL Setup to run the migration.',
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

    const [logsRaw, templatesRaw, mealsRaw] = await Promise.all([
      fetchAllRows<Record<string, unknown>>('daily_logs', userId, 'log_date'),
      fetchAllRows<Record<string, unknown>>('food_templates', userId, 'sort_order'),
      fetchAllRows<Record<string, unknown>>('meal_entries', userId, 'created_at'),
    ]);

    let foodTemplates: FoodTemplate[] = templatesRaw.map((t) => ({
      id: String(t.id),
      user_id: String(t.user_id),
      name: String(t.name),
      default_quantity: String(t.default_quantity),
      calories: Number(t.calories),
      protein: Number(t.protein),
      carbs: Number(t.carbs),
      fat: Number(t.fat),
      is_active: Boolean(t.is_active),
      sort_order: Number(t.sort_order ?? 0),
    }));

    if (foodTemplates.length === 0) {
      // Prefer the atomic PostgreSQL RPC so two devices logging in together never double-seed
      const { error: rpcErr } = await supabase.rpc('seed_default_food_templates', {
        target_user_id: userId,
      });

      if (!rpcErr) {
        const refetched = await fetchAllRows<Record<string, unknown>>(
          'food_templates',
          userId,
          'sort_order',
        );
        foodTemplates = refetched.map((t) => ({
          id: String(t.id),
          user_id: String(t.user_id),
          name: String(t.name),
          default_quantity: String(t.default_quantity),
          calories: Number(t.calories),
          protein: Number(t.protein),
          carbs: Number(t.carbs),
          fat: Number(t.fat),
          is_active: Boolean(t.is_active),
          sort_order: Number(t.sort_order ?? 0),
        }));
      } else {
        const seedRows = STAPLE_FOOD_SEEDS.map((s) => ({ ...s, user_id: userId }));
        const { data: insertedTemplates, error: seedErr } = await supabase
          .from('food_templates')
          .insert(seedRows)
          .select('*');
        if (!seedErr && insertedTemplates) {
          foodTemplates = insertedTemplates
            .map((t) => ({
              id: String(t.id),
              user_id: String(t.user_id),
              name: String(t.name),
              default_quantity: String(t.default_quantity),
              calories: Number(t.calories),
              protein: Number(t.protein),
              carbs: Number(t.carbs),
              fat: Number(t.fat),
              is_active: Boolean(t.is_active),
              sort_order: Number(t.sort_order ?? 0),
            }))
            .sort((a, b) => a.sort_order - b.sort_order);
        }
      }
    }

    const dailyLogs: DailyLog[] = logsRaw.map((l) => ({
      id: String(l.id),
      user_id: String(l.user_id),
      log_date: String(l.log_date),
      weight_kg: l.weight_kg !== null && l.weight_kg !== undefined ? Number(l.weight_kg) : null,
      steps: Number(l.steps ?? 0),
      sleep_hours:
        l.sleep_hours !== null && l.sleep_hours !== undefined ? Number(l.sleep_hours) : null,
      water_liters: Number(l.water_liters ?? 0),
      notes: String(l.notes ?? ''),
    }));

    const mealEntries: MealEntry[] = mealsRaw.map((m) => {
      const mult = Number(m.multiplier ?? 1);
      const safeMult = mult > 0 ? mult : 1;
      return {
        id: String(m.id),
        user_id: String(m.user_id),
        log_date: String(m.log_date),
        food_template_id: m.food_template_id ? String(m.food_template_id) : null,
        name: String(m.name),
        quantity_label: String(m.quantity_label),
        calories: Number(m.calories),
        protein: Number(m.protein),
        carbs: Number(m.carbs),
        fat: Number(m.fat),
        consumed: Boolean(m.consumed),
        multiplier: safeMult,
        base_calories: Number(m.calories) / safeMult,
        base_protein: Number(m.protein) / safeMult,
        base_carbs: Number(m.carbs) / safeMult,
        base_fat: Number(m.fat) / safeMult,
        created_at: m.created_at ? String(m.created_at) : undefined,
      };
    });

    const snapshot: AppDataSnapshot = {
      profile,
      dailyLogs,
      foodTemplates,
      mealEntries,
    };
    saveLocalSnapshot(snapshot, userId);

    return {
      snapshot,
      mode: 'supabase',
    };
  } catch (err) {
    console.warn('Supabase load error, using cached account snapshot:', err);
    const missing = isMissingTableError(err);
    const denied = isPermissionError(err);
    return {
      snapshot: readCachedSnapshot(userId) ?? buildEmptyAccountSnapshot(userId),
      mode: missing || denied ? 'needs_migration' : 'local',
      message: missing
        ? 'Run the SQL migration in Account → SQL Setup to create your Supabase tables.'
        : denied
          ? 'Database permission denied (42501). Run the GRANT statements in Account → SQL Setup so your signed-in account can read and write tables.'
          : `Could not sync with Supabase: ${formatSupabaseError(err)}`,
    };
  }
}

/**
 * Uploads an exported JSON backup (e.g. logs stuck in another browser's localStorage)
 * into Supabase so all devices converge on the same account data.
 */
export async function uploadSnapshotToSupabase(
  snapshot: AppDataSnapshot,
  userId: string,
): Promise<SyncResult> {
  if (!supabase || userId === LOCAL_USER_ID) {
    return { ok: false, error: 'Sign in with Supabase first' };
  }

  try {
    const { error: profileErr } = await supabase.from('profiles').upsert({
      id: userId,
      start_weight_kg: snapshot.profile.start_weight_kg,
      target_weight_kg: snapshot.profile.target_weight_kg,
      daily_kcal_target: snapshot.profile.daily_kcal_target,
      daily_protein_target: snapshot.profile.daily_protein_target,
      daily_carbs_target: snapshot.profile.daily_carbs_target,
      daily_fat_target: snapshot.profile.daily_fat_target,
      daily_steps_target: snapshot.profile.daily_steps_target,
    });
    if (profileErr) return { ok: false, error: formatSupabaseError(profileErr) };

    const templateIdMap = new Map<string, string>();
    const realTemplates = snapshot.foodTemplates.filter((t) => !t.id.startsWith('tpl-'));
    if (realTemplates.length > 0) {
      const { error: tplErr } = await supabase.from('food_templates').upsert(
        realTemplates.map((t) => ({
          id: t.id,
          user_id: userId,
          name: t.name,
          default_quantity: t.default_quantity,
          calories: Math.round(t.calories),
          protein: t.protein,
          carbs: t.carbs,
          fat: t.fat,
          is_active: t.is_active,
          sort_order: t.sort_order,
        })),
        { onConflict: 'id' },
      );
      if (tplErr) return { ok: false, error: formatSupabaseError(tplErr) };
    }

    // Map any local tpl-staple-* IDs to the user's real Supabase food_template UUIDs by name
    const { data: dbTemplates } = await supabase
      .from('food_templates')
      .select('id, name')
      .eq('user_id', userId);
    const dbByName = new Map(
      (dbTemplates ?? []).map((t) => [String(t.name).toLowerCase(), String(t.id)]),
    );
    for (const t of snapshot.foodTemplates) {
      if (t.id.startsWith('tpl-')) {
        const mapped = dbByName.get(t.name.toLowerCase());
        if (mapped) templateIdMap.set(t.id, mapped);
      } else {
        templateIdMap.set(t.id, t.id);
      }
    }

    if (snapshot.dailyLogs.length > 0) {
      const { error: logsErr } = await supabase.from('daily_logs').upsert(
        snapshot.dailyLogs.map((l) => ({
          user_id: userId,
          log_date: l.log_date,
          weight_kg: l.weight_kg,
          steps: l.steps,
          sleep_hours: l.sleep_hours,
          water_liters: l.water_liters,
          notes: l.notes ?? '',
        })),
        { onConflict: 'user_id,log_date' },
      );
      if (logsErr) return { ok: false, error: formatSupabaseError(logsErr) };
    }

    const validMeals = snapshot.mealEntries
      .filter((m) => !m.id.startsWith('todo-'))
      .map((m) => ({
        id: m.id,
        user_id: userId,
        log_date: m.log_date,
        food_template_id: m.food_template_id
          ? templateIdMap.get(m.food_template_id) ??
            (m.food_template_id.startsWith('tpl-') ? null : m.food_template_id)
          : null,
        name: m.name,
        quantity_label: m.quantity_label,
        calories: Math.round(m.calories),
        protein: m.protein,
        carbs: m.carbs,
        fat: m.fat,
        consumed: m.consumed,
        multiplier: m.multiplier > 0 ? m.multiplier : 1,
      }));

    if (validMeals.length > 0) {
      const { error: mealsErr } = await supabase
        .from('meal_entries')
        .upsert(validMeals, { onConflict: 'id' });
      if (mealsErr) return { ok: false, error: formatSupabaseError(mealsErr) };
    }

    return { ok: true };
  } catch (err) {
    return { ok: false, error: formatSupabaseError(err) };
  }
}

export async function syncProfileToSupabase(
  profile: Profile,
  syncMode: SyncMode,
): Promise<SyncResult> {
  if (!supabase || syncMode !== 'supabase' || profile.id === LOCAL_USER_ID) {
    return { ok: true };
  }
  return enqueueWrite(`profile:${profile.id}`, async () => {
    if (!supabase) return { ok: false, error: 'Supabase not configured' };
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
    if (error) {
      console.warn('Failed to sync profile:', error.message);
      return { ok: false, error: error.message };
    }
    return { ok: true };
  });
}

/**
 * Updates ONLY the changed fields of a daily_log so concurrent edits on different
 * devices (e.g. phone edits weight, laptop edits steps) never overwrite each other.
 */
export async function syncDailyLogPatchToSupabase(
  userId: string,
  logDate: string,
  patch: Partial<Omit<DailyLog, 'id' | 'user_id' | 'log_date'>>,
  syncMode: SyncMode,
): Promise<SyncResult> {
  if (!supabase || syncMode !== 'supabase' || userId === LOCAL_USER_ID) {
    return { ok: true };
  }
  const fields: Record<string, unknown> = {};
  if ('weight_kg' in patch) fields.weight_kg = patch.weight_kg;
  if ('steps' in patch) fields.steps = patch.steps;
  if ('sleep_hours' in patch) fields.sleep_hours = patch.sleep_hours;
  if ('water_liters' in patch) fields.water_liters = patch.water_liters;
  if ('notes' in patch) fields.notes = patch.notes;
  if (Object.keys(fields).length === 0) return { ok: true };

  return enqueueWrite(`daily_log:${userId}:${logDate}`, async () => {
    if (!supabase) return { ok: false, error: 'Supabase not configured' };

    const { data: updated, error: updateErr } = await supabase
      .from('daily_logs')
      .update(fields)
      .eq('user_id', userId)
      .eq('log_date', logDate)
      .select('id')
      .maybeSingle();

    if (updateErr) {
      console.warn('Failed to update daily_log:', updateErr.message);
      return { ok: false, error: updateErr.message };
    }

    if (updated) return { ok: true };

    const { error: insertErr } = await supabase.from('daily_logs').insert({
      user_id: userId,
      log_date: logDate,
      ...fields,
    });

    if (insertErr) {
      // Another device inserted the row milliseconds earlier — apply our patch via update
      if (insertErr.code === '23505') {
        const { error: retryErr } = await supabase
          .from('daily_logs')
          .update(fields)
          .eq('user_id', userId)
          .eq('log_date', logDate);
        if (retryErr) {
          console.warn('Failed to retry daily_log update:', retryErr.message);
          return { ok: false, error: retryErr.message };
        }
        return { ok: true };
      }
      console.warn('Failed to insert daily_log:', insertErr.message);
      return { ok: false, error: insertErr.message };
    }

    return { ok: true };
  });
}

export async function syncMealInsertToSupabase(
  entries: MealEntry[],
  syncMode: SyncMode,
): Promise<SyncResult> {
  if (!supabase || syncMode !== 'supabase' || entries.length === 0) {
    return { ok: true };
  }
  const userId = entries[0].user_id;
  if (userId === LOCAL_USER_ID) return { ok: true };

  return enqueueWrite(`meals:${userId}:${entries[0].log_date}`, async () => {
    if (!supabase) return { ok: false, error: 'Supabase not configured' };
    const rows = entries.map((m) => ({
      id: m.id,
      user_id: m.user_id,
      log_date: m.log_date,
      food_template_id:
        m.food_template_id && m.food_template_id.startsWith('tpl-') ? null : m.food_template_id,
      name: m.name,
      quantity_label: m.quantity_label,
      calories: Math.round(m.calories),
      protein: m.protein,
      carbs: m.carbs,
      fat: m.fat,
      consumed: m.consumed,
      multiplier: m.multiplier,
    }));
    const { error } = await supabase
      .from('meal_entries')
      .upsert(rows, { onConflict: 'id' });
    if (error) {
      console.warn('Failed to upsert meal_entries:', error.message);
      return { ok: false, error: error.message };
    }
    return { ok: true };
  });
}

export async function syncMealUpdateToSupabase(
  entry: MealEntry,
  syncMode: SyncMode,
): Promise<SyncResult> {
  if (!supabase || syncMode !== 'supabase' || entry.user_id === LOCAL_USER_ID) {
    return { ok: true };
  }
  return enqueueWrite(`meals:${entry.user_id}:${entry.log_date}`, async () => {
    if (!supabase) return { ok: false, error: 'Supabase not configured' };
    const { error } = await supabase
      .from('meal_entries')
      .update({
        name: entry.name,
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
    if (error) {
      console.warn('Failed to update meal_entry:', error.message);
      return { ok: false, error: error.message };
    }
    return { ok: true };
  });
}

export async function syncMealDeleteToSupabase(
  ids: string[],
  userId: string,
  syncMode: SyncMode,
): Promise<SyncResult> {
  if (!supabase || syncMode !== 'supabase' || userId === LOCAL_USER_ID || ids.length === 0) {
    return { ok: true };
  }
  const { error } = await supabase.from('meal_entries').delete().in('id', ids).eq('user_id', userId);
  if (error) {
    console.warn('Failed to delete meal_entries:', error.message);
    return { ok: false, error: error.message };
  }
  return { ok: true };
}

export async function syncFoodTemplateInsertToSupabase(
  template: FoodTemplate,
  syncMode: SyncMode,
): Promise<SyncResult> {
  if (
    !supabase ||
    syncMode !== 'supabase' ||
    template.user_id === LOCAL_USER_ID ||
    template.id.startsWith('tpl-')
  ) {
    return { ok: true };
  }
  const { error } = await supabase.from('food_templates').upsert(
    {
      id: template.id,
      user_id: template.user_id,
      name: template.name,
      default_quantity: template.default_quantity,
      calories: Math.round(template.calories),
      protein: template.protein,
      carbs: template.carbs,
      fat: template.fat,
      is_active: template.is_active,
      sort_order: template.sort_order,
    },
    { onConflict: 'id' },
  );
  if (error) {
    console.warn('Failed to insert food_template:', error.message);
    return { ok: false, error: error.message };
  }
  return { ok: true };
}

export async function syncFoodTemplateUpdateToSupabase(
  template: FoodTemplate,
  syncMode: SyncMode,
): Promise<SyncResult> {
  if (
    !supabase ||
    syncMode !== 'supabase' ||
    template.user_id === LOCAL_USER_ID ||
    template.id.startsWith('tpl-')
  ) {
    return { ok: true };
  }
  const { error } = await supabase
    .from('food_templates')
    .update({
      name: template.name,
      default_quantity: template.default_quantity,
      calories: Math.round(template.calories),
      protein: template.protein,
      carbs: template.carbs,
      fat: template.fat,
      is_active: template.is_active,
      sort_order: template.sort_order,
    })
    .eq('id', template.id)
    .eq('user_id', template.user_id);
  if (error) {
    console.warn('Failed to update food_template:', error.message);
    return { ok: false, error: error.message };
  }
  return { ok: true };
}

/**
 * Subscribes to real-time PostgreSQL changes for the signed-in user across all
 * synced tables so edits made on another device propagate automatically.
 */
export function subscribeToAccountChanges(
  userId: string,
  onChange: () => void,
): () => void {
  if (!supabase || userId === LOCAL_USER_ID) return () => {};

  const channel = supabase
    .channel(`cutline-sync-${userId}`)
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'profiles', filter: `id=eq.${userId}` },
      onChange,
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'daily_logs', filter: `user_id=eq.${userId}` },
      onChange,
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'food_templates', filter: `user_id=eq.${userId}` },
      onChange,
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'meal_entries', filter: `user_id=eq.${userId}` },
      onChange,
    )
    .subscribe();

  return () => {
    void supabase?.removeChannel(channel);
  };
}
