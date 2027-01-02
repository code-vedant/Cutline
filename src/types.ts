export type ActiveTab = 'dashboard' | 'diet' | 'progress';

export interface Profile {
  id: string;
  start_weight_kg: number;
  target_weight_kg: number;
  daily_kcal_target: number;
  daily_protein_target: number;
  daily_carbs_target: number;
  daily_fat_target: number;
  daily_steps_target: number;
}

export interface DailyLog {
  id: string;
  user_id: string;
  log_date: string; // YYYY-MM-DD
  weight_kg: number | null;
  steps: number;
  sleep_hours: number | null;
  water_liters: number;
  notes: string;
}

export interface FoodTemplate {
  id: string;
  user_id: string;
  name: string;
  default_quantity: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  is_active: boolean;
  sort_order: number;
}

export interface MealEntry {
  id: string;
  user_id: string;
  log_date: string; // YYYY-MM-DD
  food_template_id: string | null;
  name: string;
  quantity_label: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  consumed: boolean;
  multiplier: number;
  // Base values preserved so portion multiplier adjustments stay accurate
  base_quantity?: string;
  base_calories?: number;
  base_protein?: number;
  base_carbs?: number;
  base_fat?: number;
  created_at?: string;
}

export interface AppDataSnapshot {
  profile: Profile;
  dailyLogs: DailyLog[];
  foodTemplates: FoodTemplate[];
  mealEntries: MealEntry[];
}

export type SyncMode = 'local' | 'supabase' | 'needs_migration';
