-- Cutline: Seed Script for the 10 Pre-Seeded Staple Foods (1,650 kcal total)
-- Totals: 1,650 kcal | 124.6g P | 211.0g C | 31.1g F
--
-- Option A: Seed a specific user already in auth.users
-- Replace YOUR_USER_UUID below and run in the Supabase SQL Editor.

do $$
declare
  v_user_id uuid := 'YOUR_USER_UUID';
begin
  if v_user_id::text = 'YOUR_USER_UUID' then
    raise notice 'Replace YOUR_USER_UUID with your auth.users id before running this block.';
    return;
  end if;

  insert into public.profiles (
    id,
    start_weight_kg,
    target_weight_kg,
    daily_kcal_target,
    daily_protein_target,
    daily_carbs_target,
    daily_fat_target,
    daily_steps_target
  )
  values (v_user_id, 66.0, 61.0, 1650, 125, 211, 31, 10000)
  on conflict (id) do nothing;

  perform public.seed_default_food_templates(v_user_id);
end;
$$;

-- Option B: Seed every existing user in auth.users who does not yet have food_templates
select public.seed_default_food_templates(u.id)
from auth.users u
where not exists (
  select 1 from public.food_templates ft where ft.user_id = u.id
);

-- Reference values for the 10 staples:
-- 1.  Cooked Chicken Breast       | 200g        | 330 kcal | 62.0g P |  0.0g C | 7.0g F
-- 2.  Soya Chunks (dry weight)    | 55g         | 190 kcal | 28.0g P | 18.0g C | 0.5g F
-- 3.  Bhuna Chana                 | 60g         | 220 kcal | 13.0g P | 35.0g C | 3.5g F
-- 4.  Rolled Oats (dry weight)    | 50g         | 190 kcal |  6.0g P | 33.0g C | 3.5g F
-- 5.  Amul Taaza Toned Milk       | 120ml       |  70 kcal |  3.6g P |  6.0g C | 3.6g F
-- 6.  Mixed Seeds                 | 10g         |  55 kcal |  2.0g P |  2.0g C | 4.5g F
-- 7.  Banana, medium              | 1 medium    | 105 kcal |  1.0g P | 27.0g C | 0.3g F
-- 8.  Cooked White Rice           | 240g        | 310 kcal |  6.0g P | 68.0g C | 0.7g F
-- 9.  Cooking Oil / Ghee          | 1.5 tsp     |  70 kcal |  0.0g P |  0.0g C | 7.5g F
-- 10. Veggies & Vitamin Add-ons   | 100g palak+ | 110 kcal |  3.0g P | 22.0g C | 0.0g F
