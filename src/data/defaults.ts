import {
  AppDataSnapshot,
  DailyLog,
  FoodTemplate,
  MealEntry,
  Profile,
} from '../types';

export const LOCAL_USER_ID = 'local-user';

export const DEFAULT_PROFILE: Profile = {
  id: LOCAL_USER_ID,
  start_weight_kg: 66.0,
  target_weight_kg: 61.0,
  daily_kcal_target: 1650,
  daily_protein_target: 125,
  daily_carbs_target: 211,
  daily_fat_target: 31,
  daily_steps_target: 10000,
};

export const STAPLE_FOOD_SEEDS: Omit<FoodTemplate, 'id' | 'user_id'>[] = [
  {
    name: 'Cooked Chicken Breast',
    default_quantity: '200g',
    calories: 330,
    protein: 62,
    carbs: 0,
    fat: 7,
    is_active: true,
    sort_order: 1,
  },
  {
    name: 'Soya Chunks (dry weight)',
    default_quantity: '55g',
    calories: 190,
    protein: 28,
    carbs: 18,
    fat: 0.5,
    is_active: true,
    sort_order: 2,
  },
  {
    name: 'Bhuna Chana',
    default_quantity: '60g',
    calories: 220,
    protein: 13,
    carbs: 35,
    fat: 3.5,
    is_active: true,
    sort_order: 3,
  },
  {
    name: 'Rolled Oats (dry weight)',
    default_quantity: '50g',
    calories: 190,
    protein: 6,
    carbs: 33,
    fat: 3.5,
    is_active: true,
    sort_order: 4,
  },
  {
    name: 'Amul Taaza Toned Milk',
    default_quantity: '120ml',
    calories: 70,
    protein: 3.6,
    carbs: 6,
    fat: 3.6,
    is_active: true,
    sort_order: 5,
  },
  {
    name: 'Mixed Seeds',
    default_quantity: '10g',
    calories: 55,
    protein: 2,
    carbs: 2,
    fat: 4.5,
    is_active: true,
    sort_order: 6,
  },
  {
    name: 'Banana, medium',
    default_quantity: '1 medium',
    calories: 105,
    protein: 1,
    carbs: 27,
    fat: 0.3,
    is_active: true,
    sort_order: 7,
  },
  {
    name: 'Cooked White Rice',
    default_quantity: '240g',
    calories: 310,
    protein: 6,
    carbs: 68,
    fat: 0.7,
    is_active: true,
    sort_order: 8,
  },
  {
    name: 'Cooking Oil / Ghee',
    default_quantity: '1.5 tsp',
    calories: 70,
    protein: 0,
    carbs: 0,
    fat: 7.5,
    is_active: true,
    sort_order: 9,
  },
  {
    name: 'Veggies & Vitamin Add-ons',
    default_quantity: '100g palak, 1 carrot, 1/2 capsicum, cucumber, onion, 1/2 lemon',
    calories: 110,
    protein: 3,
    carbs: 22,
    fat: 0,
    is_active: true,
    sort_order: 10,
  },
];

export function formatDateISO(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function parseDateISO(dateStr: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function addDaysISO(dateStr: string, delta: number): string {
  const d = parseDateISO(dateStr);
  d.setDate(d.getDate() + delta);
  return formatDateISO(d);
}

export function getTodayISO(): string {
  return formatDateISO(new Date());
}

export function getShortDayLabel(dateStr: string): string {
  return parseDateISO(dateStr).toLocaleDateString('en-US', { weekday: 'short' });
}

export function getDisplayDate(dateStr: string): string {
  const today = getTodayISO();
  const yesterday = addDaysISO(today, -1);
  const d = parseDateISO(dateStr);
  const formatted = d.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
  if (dateStr === today) return `Today · ${formatted}`;
  if (dateStr === yesterday) return `Yesterday · ${formatted}`;
  return formatted;
}

export function createId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'id-' + Math.random().toString(36).slice(2) + '-' + Date.now().toString(36);
}

/**
 * Generates a deterministic RFC-4122-shaped UUID from (userId, logDate, foodTemplateId)
 * so two devices ticking the same unticked staple simultaneously upsert the exact same row
 * in Supabase instead of creating duplicates.
 */
export function deterministicMealId(
  userId: string,
  logDate: string,
  foodTemplateId: string,
): string {
  const input = `cutline:${userId}:${logDate}:${foodTemplateId}`;
  // Compute 4 independent 32-bit FNV-1a-style hashes for 128 bits of entropy
  const seeds = [0x811c9dc5, 0x9e3779b1, 0x85ebca6b, 0xc2b2ae35];
  const words = seeds.map((seed, sIdx) => {
    let h = seed >>> 0;
    for (let i = 0; i < input.length; i++) {
      h ^= input.charCodeAt(i) + sIdx * 31;
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    // Final avalanche mix
    h ^= h >>> 16;
    h = Math.imul(h, 0x85ebca6b) >>> 0;
    h ^= h >>> 13;
    h = Math.imul(h, 0xc2b2ae35) >>> 0;
    h ^= h >>> 16;
    return h >>> 0;
  });

  // Set UUID version 5-ish nibble & RFC-4122 variant bits
  const hex = words.map((w) => w.toString(16).padStart(8, '0')).join('');
  const variantNibble = ((parseInt(hex[16], 16) & 0x3) | 0x8).toString(16);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-5${hex.slice(13, 16)}-${variantNibble}${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

export function scaleQuantityLabel(baseLabel: string, multiplier: number): string {
  if (multiplier === 1) return baseLabel;
  const match = baseLabel.match(/^(\d+(?:\.\d+)?)\s*(g|ml|tsp|tbsp|medium|scoop|slice|egg|pc)?$/i);
  if (match) {
    const val = parseFloat(match[1]) * multiplier;
    const rounded = Number.isInteger(val) ? String(val) : val.toFixed(1).replace(/\.0$/, '');
    const unit = match[2] ?? '';
    const space = unit === 'g' || unit === 'ml' ? '' : ' ';
    return `${rounded}${space}${unit}`.trim();
  }
  return `${multiplier}× ${baseLabel}`;
}

export function buildFoodTemplates(userId = LOCAL_USER_ID): FoodTemplate[] {
  return STAPLE_FOOD_SEEDS.map((seed, idx) => ({
    ...seed,
    id: `tpl-staple-${idx + 1}`,
    user_id: userId,
  }));
}

export function buildStandardMealsForDate(
  dateStr: string,
  templates: FoodTemplate[],
  userId = LOCAL_USER_ID,
  consumed = false,
): MealEntry[] {
  return templates
    .filter((t) => t.is_active)
    .sort((a, b) => a.sort_order - b.sort_order)
    .map((t) => ({
      id: createId(),
      user_id: userId,
      log_date: dateStr,
      food_template_id: t.id,
      name: t.name,
      quantity_label: t.default_quantity,
      calories: Math.round(t.calories),
      protein: Number(t.protein),
      carbs: Number(t.carbs),
      fat: Number(t.fat),
      consumed,
      multiplier: 1,
      base_quantity: t.default_quantity,
      base_calories: t.calories,
      base_protein: t.protein,
      base_carbs: t.carbs,
      base_fat: t.fat,
    }));
}

export function buildEmptyAccountSnapshot(userId: string): AppDataSnapshot {
  return {
    profile: { ...DEFAULT_PROFILE, id: userId },
    dailyLogs: [],
    foodTemplates: buildFoodTemplates(userId),
    mealEntries: [],
  };
}

/**
 * Merges all active food staple templates with the saved meal_entries for a given date
 * so the Diet Log always acts like a todo checklist where every staple is visible and
 * ticking an item adds it to the day's live calorie & macro calculations.
 * Deduplicates multiple saved rows referencing the same staple template so cross-device
 * races never double-count calories, and anchors base macros to the template to avoid
 * integer rounding drift after cloud reloads.
 */
export function buildTodoMealsForDate(
  dateStr: string,
  templates: FoodTemplate[],
  savedEntriesForDate: MealEntry[],
  userId: string,
): MealEntry[] {
  const activeTemplates = [...templates]
    .filter((t) => t.is_active)
    .sort((a, b) => a.sort_order - b.sort_order);

  const matchedIds = new Set<string>();

  const pickCanonicalEntry = (matches: MealEntry[]): MealEntry => {
    if (matches.length === 1) return matches[0];
    return [...matches].sort((a, b) => {
      if (a.consumed !== b.consumed) return a.consumed ? -1 : 1;
      const aTime = a.created_at ? Date.parse(a.created_at) : 0;
      const bTime = b.created_at ? Date.parse(b.created_at) : 0;
      return bTime - aTime;
    })[0];
  };

  const stapleRows: MealEntry[] = activeTemplates.map((tpl) => {
    const matches = savedEntriesForDate.filter(
      (m) =>
        m.food_template_id === tpl.id ||
        (!m.food_template_id && m.name.toLowerCase() === tpl.name.toLowerCase()),
    );

    if (matches.length > 0) {
      // Mark ALL matching rows as matched so duplicates never leak into customRows
      for (const m of matches) matchedIds.add(m.id);
      const existing = pickCanonicalEntry(matches);
      const mult = existing.multiplier > 0 ? existing.multiplier : 1;
      return {
        ...existing,
        food_template_id: existing.food_template_id ?? tpl.id,
        // Always anchor base values to the active template to avoid rounding drift on reload
        base_quantity: tpl.default_quantity,
        base_calories: tpl.calories,
        base_protein: tpl.protein,
        base_carbs: tpl.carbs,
        base_fat: tpl.fat,
        multiplier: mult,
      };
    }

    // Unchecked virtual todo row until the user ticks it or changes its portion
    return {
      id: `todo-${dateStr}-${tpl.id}`,
      user_id: userId,
      log_date: dateStr,
      food_template_id: tpl.id,
      name: tpl.name,
      quantity_label: tpl.default_quantity,
      calories: Math.round(tpl.calories),
      protein: Number(tpl.protein),
      carbs: Number(tpl.carbs),
      fat: Number(tpl.fat),
      consumed: false,
      multiplier: 1,
      base_quantity: tpl.default_quantity,
      base_calories: tpl.calories,
      base_protein: tpl.protein,
      base_carbs: tpl.carbs,
      base_fat: tpl.fat,
    };
  });

  const customRows = savedEntriesForDate.filter((m) => !matchedIds.has(m.id));
  return [...stapleRows, ...customRows];
}

/**
 * Generates realistic initial 14-day cut history (66.0 kg -> ~64.3 kg)
 * so charts, rolling average, and adherence heatmap are meaningful on first open.
 * Today's staples start unticked so the user can tick items off live.
 */
export function buildInitialDemoSnapshot(): AppDataSnapshot {
  const today = getTodayISO();
  const templates = buildFoodTemplates(LOCAL_USER_ID);

  const sampleWeights = [
    66.0, 65.8, 65.9, 65.6, 65.4, 65.5, 65.2,
    65.1, 64.9, 65.0, 64.7, 64.6, 64.5, 64.3,
  ];
  const sampleSteps = [
    10420, 11250, 8640, 10890, 12130, 10180, 9450,
    11560, 10310, 11840, 10720, 9820, 12340, 10960,
  ];
  const sampleSleep = [
    7.2, 7.5, 6.8, 7.4, 7.8, 7.0, 8.1,
    7.3, 6.9, 7.6, 7.4, 7.2, 7.7, 7.5,
  ];
  const sampleWater = [
    3.0, 3.2, 2.5, 3.5, 3.4, 3.0, 2.8,
    3.5, 3.2, 3.6, 3.3, 3.0, 3.5, 3.2,
  ];
  const kcalHitPattern = [
    true, true, false, true, true, true, true,
    true, true, true, false, true, true, true,
  ];
  const proteinHitPattern = [
    true, true, true, true, true, true, false,
    true, true, true, true, true, true, true,
  ];

  const dailyLogs: DailyLog[] = [];
  const mealEntries: MealEntry[] = [];

  for (let i = 0; i < 14; i++) {
    const offset = i - 14;
    const dateStr = addDaysISO(today, offset);

    dailyLogs.push({
      id: `log-${dateStr}`,
      user_id: LOCAL_USER_ID,
      log_date: dateStr,
      weight_kg: sampleWeights[i],
      steps: sampleSteps[i],
      sleep_hours: sampleSleep[i],
      water_liters: sampleWater[i],
      notes: '',
    });

    const meals = buildStandardMealsForDate(dateStr, templates, LOCAL_USER_ID, true);
    if (!kcalHitPattern[i]) {
      meals.push({
        id: createId(),
        user_id: LOCAL_USER_ID,
        log_date: dateStr,
        food_template_id: null,
        name: 'Evening Chai & Biscuit Snack',
        quantity_label: '1 serving',
        calories: 240,
        protein: 4,
        carbs: 34,
        fat: 9,
        consumed: true,
        multiplier: 1,
      });
    }
    if (!proteinHitPattern[i]) {
      const soya = meals.find((m) => m.name.startsWith('Soya Chunks'));
      if (soya) soya.consumed = false;
    }
    mealEntries.push(...meals);
  }

  dailyLogs.push({
    id: `log-${today}`,
    user_id: LOCAL_USER_ID,
    log_date: today,
    weight_kg: 64.2,
    steps: 6420,
    sleep_hours: 7.4,
    water_liters: 1.5,
    notes: '',
  });

  return {
    profile: { ...DEFAULT_PROFILE },
    dailyLogs,
    foodTemplates: templates,
    mealEntries,
  };
}
