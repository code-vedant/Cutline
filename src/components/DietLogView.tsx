import { FormEvent, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Pencil,
  Plus,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import { addDaysISO, getDisplayDate } from '../data/defaults';
import { FoodTemplate, MealEntry, Profile } from '../types';
import {
  FoodEditorMode,
  FoodEditorSheet,
  FoodEditorValues,
} from './FoodEditorSheet';

interface DietLogViewProps {
  profile: Profile;
  selectedDate: string;
  onSelectDate: (date: string) => void;
  meals: MealEntry[];
  foodTemplates: FoodTemplate[];
  onToggleMeal: (meal: MealEntry) => void;
  onUpdateMultiplier: (meal: MealEntry, multiplier: number) => void;
  onDeleteCustomMeal: (mealId: string) => void;
  onAddCustomMeal: (meal: {
    name: string;
    quantity_label: string;
    calories: number;
    protein: number;
    carbs: number;
    fat: number;
  }) => void;
  onUpdateCustomMeal: (mealId: string, values: FoodEditorValues) => void;
  onAddStaple: (values: FoodEditorValues) => void;
  onUpdateStaple: (templateId: string, values: FoodEditorValues) => void;
  onDeleteStaple: (templateId: string) => void;
  onCheckAllStaples: () => void;
  onUncheckAllMeals: () => void;
}

const MULTIPLIERS = [0.5, 0.75, 1, 1.25, 1.5, 2];

export function DietLogView({
  profile,
  selectedDate,
  onSelectDate,
  meals,
  foodTemplates,
  onToggleMeal,
  onUpdateMultiplier,
  onDeleteCustomMeal,
  onAddCustomMeal,
  onUpdateCustomMeal,
  onAddStaple,
  onUpdateStaple,
  onDeleteStaple,
  onCheckAllStaples,
  onUncheckAllMeals,
}: DietLogViewProps) {
  const [showCustomForm, setShowCustomForm] = useState(false);
  const [editorMode, setEditorMode] = useState<FoodEditorMode | null>(null);

  const [name, setName] = useState('');
  const [quantity, setQuantity] = useState('1 serving');
  const [calories, setCalories] = useState('');
  const [protein, setProtein] = useState('');
  const [carbs, setCarbs] = useState('');
  const [fat, setFat] = useState('');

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

  const kcalRemaining = Math.round(profile.daily_kcal_target - totals.calories);
  const isOver = kcalRemaining < 0;

  const stapleMeals = meals.filter((m) => Boolean(m.food_template_id));
  const customMeals = meals.filter((m) => !m.food_template_id);

  const handleSubmitCustom = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    onAddCustomMeal({
      name: name.trim(),
      quantity_label: quantity.trim() || '1 serving',
      calories: Math.max(0, Math.round(parseFloat(calories || '0'))),
      protein: Math.max(0, Number(parseFloat(protein || '0').toFixed(1))),
      carbs: Math.max(0, Number(parseFloat(carbs || '0').toFixed(1))),
      fat: Math.max(0, Number(parseFloat(fat || '0').toFixed(1))),
    });
    setName('');
    setQuantity('1 serving');
    setCalories('');
    setProtein('');
    setCarbs('');
    setFat('');
    setShowCustomForm(false);
  };

  const renderCustomFields = () => (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
      <label className="lg:col-span-2 block space-y-1">
        <span className="text-xs text-[#9ca3af]">Item name</span>
        <input
          type="text"
          required
          placeholder="e.g. Whey Scoop or Chai"
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="w-full h-12 sm:h-11 rounded-2xl sm:rounded-xl bg-[#0d0d0d] border border-[#262626] px-3.5 text-[16px] sm:text-sm text-[#f5f5f5] placeholder:text-[#525252] focus:border-[#a3e635] focus:outline-none"
        />
      </label>

      <div className="grid grid-cols-2 sm:contents gap-3">
        <label className="block space-y-1">
          <span className="text-xs text-[#9ca3af]">Quantity</span>
          <input
            type="text"
            placeholder="1 scoop"
            value={quantity}
            onChange={(e) => setQuantity(e.target.value)}
            className="w-full h-12 sm:h-11 rounded-2xl sm:rounded-xl bg-[#0d0d0d] border border-[#262626] px-3.5 text-[16px] sm:text-sm text-[#f5f5f5] placeholder:text-[#525252] focus:border-[#a3e635] focus:outline-none"
          />
        </label>

        <label className="block space-y-1">
          <span className="text-xs text-[#9ca3af]">Calories</span>
          <input
            type="number"
            inputMode="numeric"
            required
            min="0"
            placeholder="120"
            value={calories}
            onChange={(e) => setCalories(e.target.value)}
            className="font-num w-full h-12 sm:h-11 rounded-2xl sm:rounded-xl bg-[#0d0d0d] border border-[#262626] px-3.5 text-[16px] sm:text-sm text-[#f5f5f5] focus:border-[#a3e635] focus:outline-none"
          />
        </label>
      </div>

      <div className="lg:col-span-2 grid grid-cols-3 gap-2">
        <label className="block space-y-1">
          <span className="text-xs text-[#38bdf8]">P (g)</span>
          <input
            type="number"
            inputMode="decimal"
            step="0.1"
            min="0"
            placeholder="24"
            value={protein}
            onChange={(e) => setProtein(e.target.value)}
            className="font-num w-full h-12 sm:h-11 rounded-2xl sm:rounded-xl bg-[#0d0d0d] border border-[#262626] px-2.5 text-[16px] sm:text-sm text-[#f5f5f5] focus:border-[#38bdf8] focus:outline-none"
          />
        </label>
        <label className="block space-y-1">
          <span className="text-xs text-[#fbbf24]">C (g)</span>
          <input
            type="number"
            inputMode="decimal"
            step="0.1"
            min="0"
            placeholder="3"
            value={carbs}
            onChange={(e) => setCarbs(e.target.value)}
            className="font-num w-full h-12 sm:h-11 rounded-2xl sm:rounded-xl bg-[#0d0d0d] border border-[#262626] px-2.5 text-[16px] sm:text-sm text-[#f5f5f5] focus:border-[#fbbf24] focus:outline-none"
          />
        </label>
        <label className="block space-y-1">
          <span className="text-xs text-[#fb7185]">F (g)</span>
          <input
            type="number"
            inputMode="decimal"
            step="0.1"
            min="0"
            placeholder="1.5"
            value={fat}
            onChange={(e) => setFat(e.target.value)}
            className="font-num w-full h-12 sm:h-11 rounded-2xl sm:rounded-xl bg-[#0d0d0d] border border-[#262626] px-2.5 text-[16px] sm:text-sm text-[#f5f5f5] focus:border-[#fb7185] focus:outline-none"
          />
        </label>
      </div>
    </div>
  );

  const openEditForMeal = (meal: MealEntry, isCustom: boolean) => {
    const mult = meal.multiplier > 0 ? meal.multiplier : 1;
    if (!isCustom && meal.food_template_id) {
      const tpl = foodTemplates.find((t) => t.id === meal.food_template_id);
      const baseQty = tpl?.default_quantity ?? meal.base_quantity ?? meal.quantity_label;
      const baseKcal = tpl?.calories ?? meal.base_calories ?? meal.calories / mult;
      const baseP = tpl?.protein ?? meal.base_protein ?? meal.protein / mult;
      const baseC = tpl?.carbs ?? meal.base_carbs ?? meal.carbs / mult;
      const baseF = tpl?.fat ?? meal.base_fat ?? meal.fat / mult;

      setEditorMode({
        kind: 'edit-staple',
        templateId: meal.food_template_id,
        activeMultiplier: mult,
        initial: {
          name: tpl?.name ?? meal.name,
          quantity: baseQty,
          calories: baseKcal,
          protein: baseP,
          carbs: baseC,
          fat: baseF,
        },
      });
      return;
    }

    setEditorMode({
      kind: 'edit-custom',
      mealId: meal.id,
      activeMultiplier: mult,
      initial: {
        name: meal.name,
        quantity: meal.base_quantity ?? meal.quantity_label,
        calories: meal.base_calories ?? meal.calories / mult,
        protein: meal.base_protein ?? meal.protein / mult,
        carbs: meal.base_carbs ?? meal.carbs / mult,
        fat: meal.base_fat ?? meal.fat / mult,
      },
    });
  };

  const renderTodoRow = (meal: MealEntry, isCustom: boolean) => (
    <div
      key={meal.id}
      className={`px-4 sm:px-5 py-3.5 sm:py-4 transition-colors ${
        meal.consumed ? 'bg-[#a3e635]/[0.04]' : 'bg-transparent'
      }`}
    >
      <div className="flex items-center justify-between gap-2.5 sm:gap-3">
        {/* Tap row to toggle */}
        <button
          type="button"
          onClick={() => onToggleMeal(meal)}
          className="flex items-center gap-3 text-left min-w-0 flex-1 active:opacity-80 cursor-pointer group"
        >
          <span
            className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full sm:rounded-lg border transition-all ${
              meal.consumed
                ? 'bg-[#a3e635] border-[#a3e635] text-[#0a0a0a]'
                : 'border-[#3f3f46] bg-[#0d0d0d] group-hover:border-[#a3e635]/60'
            }`}
          >
            {meal.consumed && <Check className="w-3.5 h-3.5" strokeWidth={3} />}
          </span>
          <div className="min-w-0">
            <p
              className={`text-[13.5px] sm:text-sm font-medium leading-snug truncate ${
                meal.consumed ? 'text-[#f5f5f5]' : 'text-[#9ca3af]'
              }`}
            >
              {meal.name}
            </p>
            <p className="text-[11px] text-[#6b7280] mt-0.5 truncate">
              {meal.quantity_label}
            </p>
          </div>
        </button>

        {/* Right: Calories/Macros + edit / delete */}
        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
          <div className="font-num text-right mr-0.5">
            <p
              className={`text-[13.5px] sm:text-sm font-semibold ${
                meal.consumed ? 'text-[#a3e635]' : 'text-[#6b7280]'
              }`}
            >
              {Math.round(meal.calories)}
              <span className="hidden sm:inline font-normal text-xs ml-0.5">kcal</span>
            </p>
            <p className="text-[10px] sm:text-[11px] text-[#6b7280]">
              <span className={meal.consumed ? 'text-[#38bdf8]' : 'text-[#525252]'}>
                {meal.protein.toFixed(1).replace(/\.0$/, '')}P
              </span>
              {' · '}
              <span className={meal.consumed ? 'text-[#fbbf24]' : 'text-[#525252]'}>
                {meal.carbs.toFixed(0)}C
              </span>
              <span className="hidden sm:inline">
                {' · '}
                <span className={meal.consumed ? 'text-[#fb7185]' : 'text-[#525252]'}>
                  {meal.fat.toFixed(1).replace(/\.0$/, '')}F
                </span>
              </span>
            </p>
          </div>

          <button
            type="button"
            onClick={() => openEditForMeal(meal, isCustom)}
            className="flex h-8 w-8 items-center justify-center rounded-full text-[#525252] hover:text-[#e5e5e5] hover:bg-white/[0.06] active:bg-white/[0.1] cursor-pointer transition-colors"
            aria-label={`Edit ${meal.name}`}
          >
            <Pencil className="w-3.5 h-3.5" />
          </button>

          {isCustom && (
            <button
              type="button"
              onClick={() => onDeleteCustomMeal(meal.id)}
              className="flex h-8 w-8 items-center justify-center rounded-full text-[#525252] hover:text-[#fb7185] hover:bg-[#fb7185]/10 cursor-pointer"
              aria-label={`Delete ${meal.name}`}
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Single-line horizontally scrollable portion multiplier strip */}
      <div className="flex items-center gap-1.5 mt-2.5 pl-9 overflow-x-auto no-scrollbar">
        {MULTIPLIERS.map((m) => {
          const active = Math.abs((meal.multiplier ?? 1) - m) < 0.01;
          return (
            <button
              key={m}
              type="button"
              onClick={() => onUpdateMultiplier(meal, m)}
              className={`font-num px-2.5 py-1 rounded-lg text-[11px] font-medium shrink-0 active:scale-95 transition-all cursor-pointer ${
                active
                  ? 'bg-[#a3e635]/20 text-[#a3e635]'
                  : 'bg-[#1a1a1a] text-[#737373] hover:text-[#f5f5f5]'
              }`}
            >
              {m}×
            </button>
          );
        })}
      </div>
    </div>
  );

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Header & Date Switcher */}
      <div className="flex items-center justify-between gap-3">
        <div className="hidden sm:block">
          <p className="text-xs font-medium text-[#9ca3af]">
            Tick the foods you ate today — calculations update live
          </p>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-[#f5f5f5] mt-1">
            Diet Log
          </h1>
        </div>

        <div className="flex items-center justify-between sm:justify-end gap-2 w-full sm:w-auto">
          <button
            type="button"
            onClick={() => onSelectDate(addDaysISO(selectedDate, -1))}
            className="h-10 w-10 flex items-center justify-center rounded-2xl sm:rounded-xl bg-[#141414] border border-[#262626] text-[#9ca3af] active:scale-95 cursor-pointer"
            aria-label="Previous day"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="font-num text-xs sm:text-sm font-medium text-[#e5e5e5] px-4 h-10 flex items-center rounded-2xl sm:rounded-xl bg-[#141414] border border-[#262626] whitespace-nowrap">
            {getDisplayDate(selectedDate)}
          </span>
          <button
            type="button"
            onClick={() => onSelectDate(addDaysISO(selectedDate, 1))}
            className="h-10 w-10 flex items-center justify-center rounded-2xl sm:rounded-xl bg-[#141414] border border-[#262626] text-[#9ca3af] active:scale-95 cursor-pointer"
            aria-label="Next day"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Live Macro Summary Strip (Compact 4-column horizontal row even on phones) */}
      <section className="surface-card rounded-3xl sm:rounded-2xl p-3.5 sm:p-5 grid grid-cols-4 gap-2 sm:gap-5 text-center sm:text-left">
        <div>
          <p className="text-[10px] sm:text-xs text-[#9ca3af]">Kcal</p>
          <p
            className={`font-num text-base sm:text-2xl font-bold mt-0.5 sm:mt-1 ${
              isOver ? 'text-[#fb7185]' : 'text-[#a3e635]'
            }`}
          >
            {Math.round(totals.calories)}
          </p>
          <p className="font-num text-[10px] sm:text-xs text-[#6b7280] leading-tight">
            {isOver ? `+${Math.abs(kcalRemaining)}` : `${kcalRemaining} left`}
          </p>
        </div>

        <div>
          <p className="text-[10px] sm:text-xs text-[#9ca3af]">Protein</p>
          <p className="font-num text-base sm:text-2xl font-bold text-[#38bdf8] mt-0.5 sm:mt-1">
            {totals.protein.toFixed(0)}g
          </p>
          <p className="font-num text-[10px] sm:text-xs text-[#6b7280] leading-tight">
            / {profile.daily_protein_target}g
          </p>
        </div>

        <div>
          <p className="text-[10px] sm:text-xs text-[#9ca3af]">Carbs</p>
          <p className="font-num text-base sm:text-2xl font-bold text-[#fbbf24] mt-0.5 sm:mt-1">
            {totals.carbs.toFixed(0)}g
          </p>
          <p className="font-num text-[10px] sm:text-xs text-[#6b7280] leading-tight">
            / {profile.daily_carbs_target}g
          </p>
        </div>

        <div>
          <p className="text-[10px] sm:text-xs text-[#9ca3af]">Fats</p>
          <p className="font-num text-base sm:text-2xl font-bold text-[#fb7185] mt-0.5 sm:mt-1">
            {totals.fat.toFixed(0)}g
          </p>
          <p className="font-num text-[10px] sm:text-xs text-[#6b7280] leading-tight">
            / {profile.daily_fat_target}g
          </p>
        </div>
      </section>

      {/* Action Bar */}
      <div className="flex items-center gap-2 sm:gap-3">
        <button
          type="button"
          onClick={allTicked ? onUncheckAllMeals : onCheckAllStaples}
          className={`flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 rounded-2xl sm:rounded-xl text-xs sm:text-sm font-semibold active:scale-[0.98] transition-all cursor-pointer whitespace-nowrap ${
            allTicked
              ? 'bg-[#1a1a1a] border border-[#333333] text-[#e5e5e5]'
              : 'bg-[#a3e635] text-[#0a0a0a] hover:bg-[#bef264]'
          }`}
        >
          {allTicked ? (
            <>
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Uncheck All</span>
            </>
          ) : (
            <>
              <Check className="w-4 h-4" strokeWidth={2.6} />
              <span>Tick All Staples</span>
            </>
          )}
        </button>

        <button
          type="button"
          onClick={() => setShowCustomForm(true)}
          className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 rounded-2xl sm:rounded-xl bg-[#141414] border border-[#262626] text-xs sm:text-sm font-medium text-[#e5e5e5] active:scale-[0.98] transition-all cursor-pointer whitespace-nowrap"
        >
          <Plus className="w-4 h-4 text-[#a3e635]" />
          <span>Add Custom</span>
        </button>

        {tickedMeals.length > 0 && !allTicked && (
          <button
            type="button"
            onClick={onUncheckAllMeals}
            className="hidden sm:inline-flex ml-auto items-center gap-1.5 min-h-[40px] px-3 rounded-xl text-xs font-medium text-[#9ca3af] hover:text-[#f5f5f5] cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset Ticks</span>
          </button>
        )}
      </div>

      {/* Desktop Inline Form */}
      {showCustomForm && (
        <form
          onSubmit={handleSubmitCustom}
          className="hidden sm:block surface-card rounded-2xl p-5 space-y-4 border-[#a3e635]/30"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#f5f5f5]">Add custom snack or meal</h2>
            <button
              type="button"
              onClick={() => setShowCustomForm(false)}
              className="text-xs text-[#9ca3af] hover:text-[#f5f5f5] cursor-pointer"
            >
              Cancel
            </button>
          </div>
          {renderCustomFields()}
          <div className="flex justify-end">
            <button
              type="submit"
              className="inline-flex items-center gap-2 h-10 px-5 rounded-xl bg-[#a3e635] text-[#0a0a0a] text-sm font-semibold hover:bg-[#bef264] cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Add &amp; Tick</span>
            </button>
          </div>
        </form>
      )}

      {/* Mobile Bottom Sheet for Custom Food */}
      {showCustomForm && (
        <div
          className="sm:hidden fixed inset-0 z-50 flex items-end bg-black/75 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Add custom food"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowCustomForm(false);
          }}
        >
          <form
            onSubmit={handleSubmitCustom}
            className="w-full rounded-t-3xl bg-[#141414] border-t border-[#262626] p-5 pb-safe space-y-4 max-h-[90dvh] overflow-y-auto"
          >
            <div className="flex justify-center -mt-2 pb-1">
              <div className="h-1 w-10 rounded-full bg-[#3f3f46]" />
            </div>
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-[#f5f5f5]">Add custom food</h2>
              <button
                type="button"
                onClick={() => setShowCustomForm(false)}
                className="h-9 w-9 flex items-center justify-center rounded-full text-[#9ca3af] hover:bg-white/[0.06]"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {renderCustomFields()}
            <button
              type="submit"
              className="w-full h-12 rounded-2xl bg-[#a3e635] text-[#0a0a0a] text-sm font-semibold active:scale-[0.98] transition-transform inline-flex items-center justify-center gap-2"
            >
              <Plus className="w-4 h-4" />
              <span>Add &amp; Tick</span>
            </button>
          </form>
        </div>
      )}

      {/* Staple Foods Todo List */}
      <section className="surface-card rounded-3xl sm:rounded-2xl overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 sm:py-4 border-b border-[#222222] flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm sm:text-base font-semibold text-[#f5f5f5]">
              Daily staples
            </h2>
            <p className="text-[11px] sm:text-xs text-[#6b7280] mt-0.5">
              {stapleMeals.filter((m) => m.consumed).length} / {stapleMeals.length} ticked · tap pencil to edit
            </p>
          </div>
          <div className="flex items-center gap-2">
            {tickedMeals.length > 0 && !allTicked && (
              <button
                type="button"
                onClick={onUncheckAllMeals}
                className="sm:hidden text-xs font-medium text-[#9ca3af] active:text-[#f5f5f5] px-2 py-1"
              >
                Reset
              </button>
            )}
            <button
              type="button"
              onClick={() => setEditorMode({ kind: 'add-staple' })}
              className="inline-flex items-center gap-1 h-8 px-3 rounded-xl bg-[#1a1a1a] border border-[#2a2a2a] text-xs font-medium text-[#e5e5e5] hover:border-[#a3e635]/50 hover:text-[#a3e635] active:scale-95 transition-all cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5 text-[#a3e635]" />
              <span>Staple</span>
            </button>
          </div>
        </div>
        <div className="divide-y divide-[#1f1f1f]">
          {stapleMeals.map((meal) => renderTodoRow(meal, false))}
        </div>
      </section>

      {/* Custom One-Off Extras */}
      {customMeals.length > 0 && (
        <section className="surface-card rounded-3xl sm:rounded-2xl overflow-hidden">
          <div className="px-4 sm:px-5 py-3.5 sm:py-4 border-b border-[#222222] flex items-center justify-between">
            <h2 className="text-sm sm:text-base font-semibold text-[#f5f5f5]">
              Custom items ({customMeals.length})
            </h2>
          </div>
          <div className="divide-y divide-[#1f1f1f]">
            {customMeals.map((meal) => renderTodoRow(meal, true))}
          </div>
        </section>
      )}

      {editorMode && (
        <FoodEditorSheet
          mode={editorMode}
          onClose={() => setEditorMode(null)}
          onSave={(values) => {
            if (editorMode.kind === 'add-staple') {
              onAddStaple(values);
            } else if (editorMode.kind === 'edit-staple') {
              onUpdateStaple(editorMode.templateId, values);
            } else {
              onUpdateCustomMeal(editorMode.mealId, values);
            }
            setEditorMode(null);
          }}
          onDelete={
            editorMode.kind === 'edit-staple'
              ? () => {
                  onDeleteStaple(editorMode.templateId);
                  setEditorMode(null);
                }
              : editorMode.kind === 'edit-custom'
                ? () => {
                    onDeleteCustomMeal(editorMode.mealId);
                    setEditorMode(null);
                  }
                : undefined
          }
        />
      )}
    </div>
  );
}
