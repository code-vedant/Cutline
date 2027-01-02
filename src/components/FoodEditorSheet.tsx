import { FormEvent, useState } from 'react';
import { Check, Plus, Trash2, X } from 'lucide-react';
import { scaleQuantityLabel } from '../data/defaults';

export interface FoodEditorValues {
  name: string;
  quantity: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
}

export type FoodEditorMode =
  | { kind: 'add-staple' }
  | {
      kind: 'edit-staple';
      templateId: string;
      initial: FoodEditorValues;
      activeMultiplier: number;
    }
  | {
      kind: 'edit-custom';
      mealId: string;
      initial: FoodEditorValues;
      activeMultiplier: number;
    };

interface FoodEditorSheetProps {
  mode: FoodEditorMode;
  onClose: () => void;
  onSave: (values: FoodEditorValues) => void;
  onDelete?: () => void;
}

export function FoodEditorSheet({
  mode,
  onClose,
  onSave,
  onDelete,
}: FoodEditorSheetProps) {
  const initial: FoodEditorValues =
    mode.kind === 'add-staple'
      ? {
          name: '',
          quantity: '100g',
          calories: 0,
          protein: 0,
          carbs: 0,
          fat: 0,
        }
      : mode.initial;

  const [name, setName] = useState(initial.name);
  const [quantity, setQuantity] = useState(initial.quantity);
  const [calories, setCalories] = useState(
    mode.kind === 'add-staple' ? '' : String(Math.round(initial.calories)),
  );
  const [protein, setProtein] = useState(
    mode.kind === 'add-staple' ? '' : String(initial.protein),
  );
  const [carbs, setCarbs] = useState(
    mode.kind === 'add-staple' ? '' : String(initial.carbs),
  );
  const [fat, setFat] = useState(
    mode.kind === 'add-staple' ? '' : String(initial.fat),
  );
  const [confirmDelete, setConfirmDelete] = useState(false);

  const parsedP = Math.max(0, parseFloat(protein || '0') || 0);
  const parsedC = Math.max(0, parseFloat(carbs || '0') || 0);
  const parsedF = Math.max(0, parseFloat(fat || '0') || 0);
  const parsedKcal = Math.max(0, Math.round(parseFloat(calories || '0') || 0));
  const macroKcal = Math.round(parsedP * 4 + parsedC * 4 + parsedF * 9);
  const showAutoKcal =
    macroKcal > 0 && Math.abs(macroKcal - parsedKcal) >= 5;

  const activeMultiplier =
    mode.kind === 'add-staple' ? 1 : mode.activeMultiplier;
  const showMultiplierPreview =
    activeMultiplier !== 1 && (parsedKcal > 0 || quantity.trim().length > 0);

  const title =
    mode.kind === 'add-staple'
      ? 'Add daily staple'
      : mode.kind === 'edit-staple'
        ? 'Edit staple'
        : 'Edit custom item';

  const subtitle =
    mode.kind === 'add-staple'
      ? 'Shows up on your daily checklist every day.'
      : mode.kind === 'edit-staple'
        ? activeMultiplier !== 1
          ? 'Editing base 1× portion · updates today and future days.'
          : 'Updates this staple for today and future days.'
        : 'Updates this item for the selected day.';

  const submitLabel =
    mode.kind === 'add-staple' ? 'Add Staple' : 'Save Changes';

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) return;

    onSave({
      name: trimmedName,
      quantity: quantity.trim() || '1 serving',
      calories: parsedKcal,
      protein: Number(parsedP.toFixed(1)),
      carbs: Number(parsedC.toFixed(1)),
      fat: Number(parsedF.toFixed(1)),
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-black/75 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <form
        onSubmit={handleSubmit}
        className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-[#141414] border-t sm:border border-[#262626] p-5 pb-safe sm:p-6 space-y-4 max-h-[90dvh] overflow-y-auto shadow-2xl"
      >
        <div className="flex sm:hidden justify-center -mt-2 pb-1">
          <div className="h-1 w-10 rounded-full bg-[#3f3f46]" />
        </div>

        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-base sm:text-lg font-semibold text-[#f5f5f5]">
              {title}
            </h2>
            <p className="text-xs text-[#9ca3af] mt-0.5">{subtitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="h-9 w-9 shrink-0 flex items-center justify-center rounded-full text-[#9ca3af] hover:text-[#f5f5f5] hover:bg-white/[0.06] cursor-pointer"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-3.5">
          <label className="block space-y-1">
            <span className="text-xs text-[#9ca3af]">Food name</span>
            <input
              type="text"
              required
              placeholder="e.g. Paneer (low fat)"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full h-12 sm:h-11 rounded-2xl sm:rounded-xl bg-[#0d0d0d] border border-[#262626] px-3.5 text-[16px] sm:text-sm text-[#f5f5f5] placeholder:text-[#525252] focus:border-[#a3e635] focus:outline-none"
            />
          </label>

          <div className="grid grid-cols-2 gap-3">
            <label className="block space-y-1">
              <span className="text-xs text-[#9ca3af]">
                {activeMultiplier !== 1 ? 'Base portion (1×)' : 'Portion'}
              </span>
              <input
                type="text"
                required
                placeholder="200g"
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                className="w-full h-12 sm:h-11 rounded-2xl sm:rounded-xl bg-[#0d0d0d] border border-[#262626] px-3.5 text-[16px] sm:text-sm text-[#f5f5f5] placeholder:text-[#525252] focus:border-[#a3e635] focus:outline-none"
              />
            </label>

            <label className="block space-y-1">
              <div className="flex items-center justify-between gap-1">
                <span className="text-xs text-[#9ca3af]">Calories</span>
                {showAutoKcal && (
                  <button
                    type="button"
                    onClick={() => setCalories(String(macroKcal))}
                    className="font-num text-[10px] font-medium text-[#a3e635] hover:text-[#bef264] cursor-pointer"
                  >
                    Use {macroKcal}
                  </button>
                )}
              </div>
              <input
                type="number"
                inputMode="numeric"
                required
                min="0"
                placeholder="250"
                value={calories}
                onChange={(e) => setCalories(e.target.value)}
                className="font-num w-full h-12 sm:h-11 rounded-2xl sm:rounded-xl bg-[#0d0d0d] border border-[#262626] px-3.5 text-[16px] sm:text-sm text-[#f5f5f5] focus:border-[#a3e635] focus:outline-none"
              />
            </label>
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            <label className="block space-y-1">
              <span className="text-xs text-[#38bdf8]">Protein (g)</span>
              <input
                type="number"
                inputMode="decimal"
                step="0.1"
                min="0"
                placeholder="0"
                value={protein}
                onChange={(e) => setProtein(e.target.value)}
                className="font-num w-full h-12 sm:h-11 rounded-2xl sm:rounded-xl bg-[#0d0d0d] border border-[#262626] px-3 text-[16px] sm:text-sm text-[#f5f5f5] focus:border-[#38bdf8] focus:outline-none"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-xs text-[#fbbf24]">Carbs (g)</span>
              <input
                type="number"
                inputMode="decimal"
                step="0.1"
                min="0"
                placeholder="0"
                value={carbs}
                onChange={(e) => setCarbs(e.target.value)}
                className="font-num w-full h-12 sm:h-11 rounded-2xl sm:rounded-xl bg-[#0d0d0d] border border-[#262626] px-3 text-[16px] sm:text-sm text-[#f5f5f5] focus:border-[#fbbf24] focus:outline-none"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-xs text-[#fb7185]">Fat (g)</span>
              <input
                type="number"
                inputMode="decimal"
                step="0.1"
                min="0"
                placeholder="0"
                value={fat}
                onChange={(e) => setFat(e.target.value)}
                className="font-num w-full h-12 sm:h-11 rounded-2xl sm:rounded-xl bg-[#0d0d0d] border border-[#262626] px-3 text-[16px] sm:text-sm text-[#f5f5f5] focus:border-[#fb7185] focus:outline-none"
              />
            </label>
          </div>

          {showMultiplierPreview && (
            <div className="rounded-xl bg-[#0d0d0d] border border-[#222222] px-3.5 py-2.5 flex items-center justify-between text-xs">
              <span className="text-[#9ca3af]">
                At {activeMultiplier}× today
              </span>
              <span className="font-num text-[#e5e5e5] font-medium">
                {scaleQuantityLabel(quantity.trim() || '1 serving', activeMultiplier)} ·{' '}
                <span className="text-[#a3e635]">
                  {Math.round(parsedKcal * activeMultiplier)} kcal
                </span>
              </span>
            </div>
          )}
        </div>

        <div className="flex flex-col gap-2.5 pt-1">
          <button
            type="submit"
            className="w-full h-12 sm:h-11 rounded-2xl sm:rounded-xl bg-[#a3e635] text-[#0a0a0a] text-sm font-semibold hover:bg-[#bef264] active:scale-[0.98] transition-all inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            {mode.kind === 'add-staple' ? (
              <Plus className="w-4 h-4" />
            ) : (
              <Check className="w-4 h-4" strokeWidth={2.5} />
            )}
            <span>{submitLabel}</span>
          </button>

          {onDelete && mode.kind !== 'add-staple' && (
            <div className="flex items-center justify-center">
              {!confirmDelete ? (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl text-xs font-medium text-[#737373] hover:text-[#fb7185] hover:bg-[#fb7185]/10 transition-colors cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>
                    {mode.kind === 'edit-staple'
                      ? 'Remove from daily staples'
                      : 'Delete custom item'}
                  </span>
                </button>
              ) : (
                <div className="flex items-center gap-2">
                  <span className="text-xs text-[#fb7185]">
                    {mode.kind === 'edit-staple'
                      ? 'Hide from daily list?'
                      : 'Delete this item?'}
                  </span>
                  <button
                    type="button"
                    onClick={onDelete}
                    className="h-8 px-3 rounded-lg bg-[#fb7185]/15 border border-[#fb7185]/40 text-xs font-semibold text-[#fb7185] hover:bg-[#fb7185]/25 cursor-pointer"
                  >
                    Confirm
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="h-8 px-2.5 rounded-lg text-xs text-[#9ca3af] hover:text-[#f5f5f5] cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </form>
    </div>
  );
}
