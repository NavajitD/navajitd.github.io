/* ═══════════════════════════════════════════════════
   CONFIG SETTINGS
   ═══════════════════════════════════════════════════ */
const { auth, db } = startFirebase({
  apiKey: "AIzaSyCoNi8TvF5IvS59Yn_5LIkB74LoOY8RmtM",
  authDomain: "healthee-7e468.firebaseapp.com",
  projectId: "healthee-7e468",
  storageBucket: "healthee-7e468.firebasestorage.app",
  messagingSenderId: "343148263862",
  appId: "1:343148263862:web:7b104ed9f00c5d74296917"
});

const MAX_USERS = 25;
const DEFAULT_HEIGHT_CM = 162;

/* ═══════════════════════════════════════════════════
   STATE
   ═══════════════════════════════════════════════════ */
let currentUser = null;
let userProfile = null;  // users/{uid}.profile
let eventsData = [];     // users/{uid}.events
let currentTab = "fuel";
let selectedDate = null; // the day on screen, always the one dayData holds
let dayData = null;

/* ═══════════════════════════════════════════════════
   CONSTANTS: Plan, workouts, supplements, targets
   ═══════════════════════════════════════════════════ */
const TARGETS = {
  calTraining: 2050, calRest: 1850,
  protein: 137, carbs: 220, fat: 62, fiber: 30,
  water: 3500, sleep: 8, steps: 8000, burn: 400
};

const MEAL_ICONS = { "Breakfast": "coffee", "Mid-Morning": "apple", "Lunch": "sun", "Afternoon": "coffee", "Dinner": "sunset", "Before Bed": "moon", "Snack": "cookie" };

// Clock hour (IST) by which each plan slot is normally finished — sits inside
// the inferMealFromTime() buckets so the two never disagree. Drives pacing.
// Tuned to the evening-shift day: wake + gym mid-morning, packed lunch eaten
// late at work, office dinner ~8pm, hot milk + laddoo after the commute home.
const MEAL_CLOCK = { "Breakfast": 10, "Mid-Morning": 12.5, "Lunch": 15.5, "Afternoon": 18, "Dinner": 20.5, "Before Bed": 23 };
const DAY_START_HOUR = 8; // nothing expected before this (later wake on evening shift)

// A supplement shows in the day's checklist only when it's DUE, so the list itself
// is the routine aid: dailies appear every day, `everyDays:N` appears every Nth day
// (Shelcal on alternate days), `monthlyDay:D` appears on that date each month (Uprise
// D3 on the 1st). `freq` is the label shown on the row. See isSupplementDue().
// Creatine lives in the post-workout shake and Shilajit in the before-bed milk
// (both in the meal plan); the checkboxes below are the rest of the stack.
const SUPPLEMENTS = [
  { id: "creatine", name: "Creatine (3–5g)", freq: "daily", icon: "zap", micros: {} },
  { id: "ashwagandha", name: "Ashwagandha extract", freq: "daily", icon: "leaf", micros: {} },
  { id: "zincovit", name: "Zincovit", freq: "daily", icon: "pill", micros: { "vitamin_a_ug": 600, "vitamin_b6": 2, "vitamin_b12": 1, "vitamin_c_mg": 40, "vitamin_d_ug": 10, "zinc_mg": 10, "iron_mg": 10, "magnesium_mg": 15 } },
  { id: "omega3", name: "Fish oil (Omega-3)", freq: "daily", icon: "fish", micros: {} },
  { id: "shelcal", name: "Shelcal XT (calcium)", freq: "every 2 days", icon: "bone", everyDays: 2, micros: { "calcium_mg": 600, "vitamin_d_ug": 10 } },
  { id: "vitd", name: "Uprise D3 (60k IU)", freq: "monthly · 1st", icon: "sun", monthlyDay: 1, micros: {} }
];

// One-tap rescue foods for the "I'm hungry" flow. tier 'free' = high-volume
// <65 kcal; tier 'protein' = protein/fiber-dense. Logged via addFood as-is.
const RESCUE_FOODS = [
  { id: 'rf_cucumber', name: 'Cucumber, salt + lemon', desc: '1 whole, ~200g', cal: 30, protein: 1, carbs: 7, fat: 0, fiber: 1.5, tier: 'free', icon: 'salad' },
  { id: 'rf_tomato', name: 'Tomatoes, salted', desc: '2 medium', cal: 36, protein: 2, carbs: 8, fat: 0, fiber: 2.4, tier: 'free', icon: 'salad' },
  { id: 'rf_carrot', name: 'Carrot sticks', desc: '100g', cal: 41, protein: 1, carbs: 10, fat: 0, fiber: 2.8, tier: 'free', icon: 'carrot' },
  { id: 'rf_blackcof', name: 'Black coffee, no sugar', desc: '1 cup', cal: 5, protein: 0, carbs: 1, fat: 0, fiber: 0, tier: 'free', icon: 'coffee' },
  { id: 'rf_greentea', name: 'Green tea', desc: '1 cup', cal: 2, protein: 0, carbs: 0, fat: 0, fiber: 0, tier: 'free', icon: 'coffee' },
  { id: 'rf_chaas', name: 'Chaas / buttermilk', desc: '200ml, salted', cal: 40, protein: 3, carbs: 4, fat: 1.5, fiber: 0, tier: 'free', icon: 'milk' },
  { id: 'rf_soup', name: 'Clear veg soup', desc: '300ml', cal: 60, protein: 2, carbs: 10, fat: 1, fiber: 2, tier: 'free', icon: 'soup' },
  { id: 'rf_eggwhite', name: 'Boiled egg whites ×3', desc: '3 whites', cal: 51, protein: 11, carbs: 1, fat: 0, fiber: 0, tier: 'protein', icon: 'egg' },
  { id: 'rf_guava', name: 'Guava', desc: '1 medium', cal: 70, protein: 2.6, carbs: 14, fat: 1, fiber: 5.4, tier: 'protein', icon: 'apple' },
  { id: 'rf_egg', name: 'Boiled egg', desc: '1 whole', cal: 78, protein: 6, carbs: 1, fat: 5, fiber: 0, tier: 'protein', icon: 'egg' },
  { id: 'rf_paneer', name: 'Paneer cubes, low-fat', desc: '50g raw', cal: 88, protein: 10, carbs: 2, fat: 4.5, fiber: 0, tier: 'protein', icon: 'square' },
  { id: 'rf_greek', name: 'Thick / hung curd', desc: '150g', cal: 90, protein: 9, carbs: 6, fat: 3, fiber: 0, tier: 'protein', icon: 'milk' },
  { id: 'rf_curd', name: 'Curd (dahi)', desc: '150g toned', cal: 90, protein: 5, carbs: 7, fat: 4, fiber: 0, tier: 'protein', icon: 'milk' },
  { id: 'rf_apple', name: 'Apple', desc: '1 medium', cal: 95, protein: 0.5, carbs: 25, fat: 0.3, fiber: 4.4, tier: 'protein', icon: 'apple' },
  { id: 'rf_sprouts', name: 'Sprouts chaat', desc: '100g moong', cal: 105, protein: 7, carbs: 19, fat: 0.5, fiber: 7, tier: 'protein', icon: 'sprout' },
  { id: 'rf_chana', name: 'Roasted chana', desc: '30g', cal: 110, protein: 6, carbs: 18, fat: 2, fiber: 5, tier: 'protein', icon: 'bean' },
  { id: 'rf_whey', name: 'Whey in water', desc: '1 scoop', cal: 120, protein: 24, carbs: 2, fat: 1.5, fiber: 0, tier: 'protein', icon: 'cup-soda' }
];

const SKINCARE_TASKS = [
  { id: "am_cleanser", label: "AM: Cleanse face (salicylic acid)", req: true },
  { id: "am_spf", label: "AM: Moisturizer + SPF 30+", req: true },
  { id: "pm_cleanser", label: "PM: Cleanse face", req: true },
  { id: "pm_moisturizer", label: "PM: Moisturize (non-comedogenic)", req: true },
  { id: "pm_spot", label: "PM: Spot-treat (adapalene/SA)", req: false }
];

const HAIRCARE_TASKS = [
  { id: "hc_keto", label: "Ketoconazole shampoo", days: [1, 5] },
  { id: "hc_rotate", label: "Rotation shampoo", days: [3] },
  { id: "hc_rinse", label: "Water rinse only", days: [2, 4] },
  { id: "hc_mask", label: "Repair mask (weekly)", days: [6] },
  { id: "hc_light", label: "Light day (rinse or none)", days: [0] },
  { id: "hc_cond", label: "Conditioner (lengths)", days: [1, 3, 5] },
  { id: "hc_serum", label: "Serum/oil on ends", days: [0, 1, 3, 5, 6] }
];

const WORKOUT_PLAN = {
  1: { name: "Upper Push (V-taper Shoulders + Chest)", exercises: ["Incline DB Press 4×6-10", "Flat Press 3×8-12", "Seated OHP 3×6-10", "Cable/Pec-Deck Fly 2-3×12-15", "Lateral Raise (cable) 4×12-20", "Triceps Rope Pressdown 3×10-15", "Push-ups 2×failure (optional)"] },
  2: { name: "Lower (Squat Focus) + Core", exercises: ["Back Squat/Hack Squat 4×5-8", "Romanian Deadlift 3×6-10", "Leg Press 3×10-15", "Lying Leg Curl 3×10-15", "Standing Calf Raises 4×8-12", "Hanging Knee Raises 3×10-15"] },
  // Dedicated core day (mid-week). rest:true keeps it on the lower (rest)
  // calorie target — the deficit, not crunches, is what trims the midsection;
  // the oblique work builds the taper underneath.
  3: { name: "Core & Obliques", rest: true, exercises: ["Hanging Knee Raises 3×10-15", "Cable Woodchop 3×10/side", "Russian Twists 3×20/side", "Side Plank 3×30-45s/side", "Ab Wheel/Cable Crunch 3×8-15", "Plank Hold 3×30-45s", "Dead Bug 3×10/side", "15 min incline walk (fat-burn finisher)"] },
  4: { name: "Upper Pull (Back Width + Arms)", exercises: ["Pull-ups/Lat Pulldown 4×6-12", "Chest-Supported Row 3×8-12", "Seated Cable Row 3×10-15", "Rear Delt Fly 3×12-20", "Face Pulls 2×12-20", "Barbell/DB Curls 3×8-12", "Hammer Curls 2-3×10-15"] },
  5: { name: "Lower (Hinge/Glute) + Abs", exercises: ["Trap Bar/RDL Heavy 3-4×4-8", "Bulgarian Split Squat 3×8-12/side", "Hip Thrust 3×8-12", "Leg Extension 2×12-15", "Seated Calf Raise 3×10-15", "Ab Wheel/Cable Crunch 3×8-15", "Farmer's Carries 3×30-45s (optional)"] },
  6: { name: "Active Recovery (Mobility + Walk)", exercises: ["30-45 min easy walk", "Couch stretch 60s/side", "Deep squat hold 60s", "Thoracic openers 6/side", "Hamstring floss 10/side", "Shoulder wall slides 10 reps"] },
  0: { name: "Social 5K + Long Mobility", exercises: ["5 min walk warm-up", "5K run (conversational pace)", "5 min walk cool-down", "Hamstring stretch 60s/side", "Hip flexor stretch 60s/side", "Calf stretch 45s/side", "Thoracic spine mobility 5 min"] }
};

// Evening-shift meal plan, satiety-tuned — each ritual is its OWN line item so it
// can be tapped straight from the plan (wake-up lime water, post-workout shake,
// bedtime milk and laddoo are separate, not bundled into one breakfast/night row).
// The day: wake to a mug of hot water + lime, gym (BCA then lift), post-workout
// whey + creatine in water, breakfast, read/learn, then pack the tiffin. Lunch is
// eaten late at work; dinner Mon–Fri is the office thali (~8pm: rice/roti + veg or
// non-veg curry + dal + thin raita + salad); Sat/Sun are days off so dinner is a
// home thali. Bedtime is hot skimmed milk (shilajit) + a gond laddoo after the
// commute. Cook 2×/week (Sun + Wed) for breakfasts, packed lunches and snacks.
// Every dinner opens with the salad, no drink item tops 200 kcal, fiber lands
// 33-40g, protein ≥137g, and daily totals hit target exactly: 2050 train / 1850 rest.
const MEAL_PLAN = {
  1: {
    label: "Mon", tag: "Upper Push", meals: [
      { meal: "Breakfast", name: "Hot Water + Lime", desc: "1 mug hot water with 1 tsp lime juice, on waking", cal: 5, protein: 0, carbs: 1, fat: 0, fiber: 0 },
      { meal: "Breakfast", name: "Post-Workout Shake", desc: "40g whey concentrate + creatine in cold water, back from the gym", cal: 150, protein: 30, carbs: 4, fat: 2, fiber: 0 },
      { meal: "Breakfast", name: "Veg Oats + Boiled Egg", desc: "Microwave veg oats + 1 boiled egg", cal: 300, protein: 12, carbs: 44, fat: 7, fiber: 6 },
      { meal: "Mid-Morning", name: "Guava + Roasted Chana", desc: "1 guava + 30g roasted chana — pack it, zero prep", cal: 170, protein: 9, carbs: 30, fat: 3, fiber: 8 },
      { meal: "Lunch", name: "Packed Tiffin: Chicken Curry + Rice + Big Salad + Curd", desc: "Sun-batch: 130g chicken curry, ¾ cup rice, salad box, curd — eaten late at work", cal: 470, protein: 38, carbs: 46, fat: 14, fiber: 7 },
      { meal: "Afternoon", name: "Sprouts Chaat + Chaas", desc: "Sun-batch sprouts box + chaas at work — zero prep", cal: 180, protein: 14, carbs: 20, fat: 4, fiber: 6 },
      { meal: "Dinner", name: "Salad First → Office Thali: Chicken Curry + Rice + Dal + Thin Raita", desc: "Served at office ~8pm: start with the salad, then rice + curry + dal + thin raita", cal: 515, protein: 32, carbs: 51, fat: 18, fiber: 8 },
      { meal: "Before Bed", name: "Hot Skimmed Milk (Shilajit)", desc: "200ml hot skimmed milk with shilajit mixed in, home ~midnight", cal: 90, protein: 8, carbs: 12, fat: 1, fiber: 0 },
      { meal: "Before Bed", name: "Gond Laddoo", desc: "1 gond laddoo from the stocked jar", cal: 170, protein: 3, carbs: 18, fat: 10, fiber: 1 }
    ]
  },
  2: {
    label: "Tue", tag: "Lower Squat", meals: [
      { meal: "Breakfast", name: "Hot Water + Lime", desc: "1 mug hot water with 1 tsp lime juice, on waking", cal: 5, protein: 0, carbs: 1, fat: 0, fiber: 0 },
      { meal: "Breakfast", name: "Post-Workout Shake", desc: "40g whey concentrate + creatine in water, back from the gym", cal: 150, protein: 30, carbs: 4, fat: 2, fiber: 0 },
      { meal: "Breakfast", name: "Paneer Chilla ×2 + Banana", desc: "One pan: 2 paneer chillas + 1 banana", cal: 410, protein: 17, carbs: 52, fat: 13, fiber: 7 },
      { meal: "Mid-Morning", name: "Apple + Roasted Chana", desc: "1 apple + 30g roasted chana — zero prep", cal: 180, protein: 8, carbs: 34, fat: 3, fiber: 7 },
      { meal: "Lunch", name: "Packed Tiffin: Chicken Curry + Rice + Big Salad + Curd", desc: "Sun-batch tiffin — just heat at work", cal: 460, protein: 37, carbs: 45, fat: 14, fiber: 7 },
      { meal: "Afternoon", name: "Curd Bowl + Seeds + Cucumber", desc: "Curd + 1 tbsp mixed seeds + cucumber sticks — zero prep", cal: 160, protein: 13, carbs: 12, fat: 7, fiber: 3 },
      { meal: "Dinner", name: "Salad First → Office Thali: Egg Curry + Rice + Dal + Thin Raita", desc: "Served at office ~8pm: salad first, then rice + egg curry + dal + thin raita", cal: 425, protein: 33, carbs: 39, fat: 12, fiber: 8 },
      { meal: "Before Bed", name: "Hot Skimmed Milk (Shilajit)", desc: "200ml hot skimmed milk with shilajit mixed in, home ~midnight", cal: 90, protein: 8, carbs: 12, fat: 1, fiber: 0 },
      { meal: "Before Bed", name: "Gond Laddoo", desc: "1 gond laddoo from the stocked jar", cal: 170, protein: 3, carbs: 18, fat: 10, fiber: 1 }
    ]
  },
  3: {
    label: "Wed", tag: "Core Day", meals: [
      { meal: "Breakfast", name: "Hot Water + Lime", desc: "1 mug hot water with 1 tsp lime juice, on waking", cal: 5, protein: 0, carbs: 1, fat: 0, fiber: 0 },
      { meal: "Breakfast", name: "Post-Core Shake", desc: "40g whey + creatine in water, after the core session", cal: 150, protein: 30, carbs: 4, fat: 2, fiber: 0 },
      { meal: "Breakfast", name: "Masala Oats + Boiled Egg", desc: "Microwave masala oats + 1 boiled egg", cal: 290, protein: 12, carbs: 42, fat: 7, fiber: 6 },
      { meal: "Mid-Morning", name: "Guava + Roasted Chana", desc: "1 guava + 30g roasted chana — zero prep", cal: 160, protein: 9, carbs: 28, fat: 3, fiber: 8 },
      { meal: "Lunch", name: "Packed Tiffin: Chicken Curry + Rice + Big Salad + Curd", desc: "Last Sun-batch chicken portion — heat at work", cal: 450, protein: 37, carbs: 44, fat: 13, fiber: 7 },
      { meal: "Afternoon", name: "Sprouts Chaat + 2 Boiled Eggs", desc: "Sprouts box + 2 pre-boiled eggs at work — zero prep", cal: 170, protein: 17, carbs: 16, fat: 5, fiber: 6 },
      { meal: "Dinner", name: "Salad First → Office Thali: Veg Curry + Roti + Dal + Thin Raita", desc: "Served at office ~8pm: salad first, then roti + veg curry + extra dal + thin raita", cal: 415, protein: 24, carbs: 53, fat: 12, fiber: 10 },
      { meal: "Before Bed", name: "Hot Skimmed Milk (Shilajit)", desc: "200ml hot skimmed milk with shilajit, home ~midnight", cal: 90, protein: 8, carbs: 12, fat: 1, fiber: 0 },
      { meal: "Before Bed", name: "Gond Laddoo (small)", desc: "1 small gond laddoo (rest-cal day)", cal: 120, protein: 2, carbs: 14, fat: 7, fiber: 1 }
    ]
  },
  4: {
    label: "Thu", tag: "Upper Pull", meals: [
      { meal: "Breakfast", name: "Hot Water + Lime", desc: "1 mug hot water with 1 tsp lime juice, on waking", cal: 5, protein: 0, carbs: 1, fat: 0, fiber: 0 },
      { meal: "Breakfast", name: "Post-Workout Shake", desc: "40g whey concentrate + creatine in cold water, back from the gym", cal: 150, protein: 30, carbs: 4, fat: 2, fiber: 0 },
      { meal: "Breakfast", name: "Veg Oats + Boiled Egg", desc: "Microwave veg oats + 1 boiled egg", cal: 300, protein: 12, carbs: 44, fat: 7, fiber: 6 },
      { meal: "Mid-Morning", name: "Orange + Roasted Chana", desc: "1 orange + 30g roasted chana — zero prep", cal: 170, protein: 8, carbs: 32, fat: 3, fiber: 7 },
      { meal: "Lunch", name: "Packed Tiffin: Paneer Bhurji + Rice + Big Salad + Curd", desc: "Wed-batch: 100g bhurji, rice, salad box, curd — eaten late at work", cal: 490, protein: 34, carbs: 46, fat: 18, fiber: 8 },
      { meal: "Afternoon", name: "Sprouts Chaat + Chaas", desc: "Wed-batch sprouts box + chaas — zero prep", cal: 180, protein: 15, carbs: 20, fat: 4, fiber: 6 },
      { meal: "Dinner", name: "Salad First → Office Thali: Chicken Curry + Rice + Dal + Thin Raita", desc: "Served at office ~8pm: salad first, then rice + curry + extra dal + thin raita", cal: 495, protein: 34, carbs: 49, fat: 15, fiber: 8 },
      { meal: "Before Bed", name: "Hot Skimmed Milk (Shilajit)", desc: "200ml hot skimmed milk with shilajit mixed in, home ~midnight", cal: 90, protein: 8, carbs: 12, fat: 1, fiber: 0 },
      { meal: "Before Bed", name: "Gond Laddoo", desc: "1 gond laddoo from the stocked jar", cal: 170, protein: 3, carbs: 18, fat: 10, fiber: 1 }
    ]
  },
  5: {
    label: "Fri", tag: "Lower Hinge", meals: [
      { meal: "Breakfast", name: "Hot Water + Lime", desc: "1 mug hot water with 1 tsp lime juice, on waking", cal: 5, protein: 0, carbs: 1, fat: 0, fiber: 0 },
      { meal: "Breakfast", name: "Post-Workout Shake", desc: "40g whey concentrate + creatine in water, back from the gym", cal: 150, protein: 30, carbs: 4, fat: 2, fiber: 0 },
      { meal: "Breakfast", name: "Paneer Chilla ×2 + Banana", desc: "One pan: 2 paneer chillas + 1 banana", cal: 410, protein: 17, carbs: 52, fat: 13, fiber: 7 },
      { meal: "Mid-Morning", name: "Apple + Roasted Chana", desc: "1 apple + 30g roasted chana — zero prep", cal: 180, protein: 8, carbs: 34, fat: 3, fiber: 7 },
      { meal: "Lunch", name: "Packed Tiffin: Rajma + Rice + Big Salad + Curd + Egg", desc: "Wed-batch rajma + rice + salad box + curd + 1 boiled egg — eaten late at work", cal: 470, protein: 28, carbs: 56, fat: 12, fiber: 12 },
      { meal: "Afternoon", name: "Curd Bowl + Seeds + Cucumber", desc: "Curd + seeds + cucumber sticks — zero prep", cal: 150, protein: 12, carbs: 12, fat: 6, fiber: 3 },
      { meal: "Dinner", name: "Salad First → Office Thali: Chicken Curry + Rice + Dal + Thin Raita", desc: "Served at office ~8pm: salad first, then rice + curry + extra dal + thin raita", cal: 425, protein: 36, carbs: 37, fat: 12, fiber: 8 },
      { meal: "Before Bed", name: "Hot Skimmed Milk (Shilajit)", desc: "200ml hot skimmed milk with shilajit mixed in, home ~midnight", cal: 90, protein: 8, carbs: 12, fat: 1, fiber: 0 },
      { meal: "Before Bed", name: "Gond Laddoo", desc: "1 gond laddoo from the stocked jar", cal: 170, protein: 3, carbs: 18, fat: 10, fiber: 1 }
    ]
  },
  6: {
    label: "Sat", tag: "Rest Day", meals: [
      { meal: "Breakfast", name: "Hot Water + Lime", desc: "1 mug hot water with 1 tsp lime juice, on waking", cal: 5, protein: 0, carbs: 1, fat: 0, fiber: 0 },
      { meal: "Breakfast", name: "Masala Oats + 3 Boiled Eggs + Curd", desc: "Microwave oats + 3 boiled eggs + curd. Creatine in a glass of water (rest day)", cal: 420, protein: 34, carbs: 40, fat: 13, fiber: 6 },
      { meal: "Mid-Morning", name: "Papaya + Roasted Chana", desc: "Papaya bowl + 30g roasted chana — zero prep", cal: 160, protein: 9, carbs: 28, fat: 3, fiber: 7 },
      { meal: "Lunch", name: "Chicken + Rice + Big Salad + Curd", desc: "Day off — 130g chicken, rice, salad, curd", cal: 450, protein: 36, carbs: 44, fat: 13, fiber: 8 },
      { meal: "Afternoon", name: "Sprouts Chaat + 2 Boiled Eggs", desc: "Sprouts box + 2 pre-boiled eggs — zero prep", cal: 180, protein: 17, carbs: 18, fat: 5, fiber: 6 },
      { meal: "Dinner", name: "Salad First → Home Thali: Paneer/Chicken + Roti + Dal", desc: "Day off: start with the salad, then a home thali", cal: 425, protein: 34, carbs: 39, fat: 14, fiber: 9 },
      { meal: "Before Bed", name: "Hot Skimmed Milk (Shilajit)", desc: "200ml hot skimmed milk with shilajit, home before bed", cal: 90, protein: 8, carbs: 12, fat: 1, fiber: 0 },
      { meal: "Before Bed", name: "Gond Laddoo (small)", desc: "1 small gond laddoo (rest-cal day)", cal: 120, protein: 2, carbs: 14, fat: 7, fiber: 1 }
    ]
  },
  0: {
    label: "Sun", tag: "5K + Prep Day", meals: [
      { meal: "Breakfast", name: "Hot Water + Lime", desc: "1 mug hot water with 1 tsp lime juice, on waking", cal: 5, protein: 0, carbs: 1, fat: 0, fiber: 0 },
      { meal: "Breakfast", name: "Post-Run Shake", desc: "40g whey + creatine in water, after the 5K", cal: 150, protein: 30, carbs: 4, fat: 2, fiber: 0 },
      { meal: "Breakfast", name: "Oats + 2 Boiled Eggs + Curd", desc: "Microwave oats + 2 boiled eggs + curd, after the run", cal: 280, protein: 20, carbs: 30, fat: 10, fiber: 6 },
      { meal: "Mid-Morning", name: "Banana + Roasted Chana", desc: "1 banana + 30g roasted chana — zero prep", cal: 160, protein: 8, carbs: 32, fat: 2, fiber: 7 },
      { meal: "Lunch", name: "Fresh Chicken Rice Bowl + Raita + Salad", desc: "Sun cook day: 150g chicken folded into fresh rice + raita + salad", cal: 470, protein: 40, carbs: 46, fat: 13, fiber: 8 },
      { meal: "Afternoon", name: "Sprouts Chaat + Egg Whites", desc: "Fresh sprouts box + 3 boiled egg whites — zero prep", cal: 160, protein: 18, carbs: 18, fat: 4, fiber: 6 },
      { meal: "Dinner", name: "Salad First → Dal + Rice + 2 Eggs (home)", desc: "Day off: start with the salad, then Sun-batch dal + rice + 2 pre-boiled eggs", cal: 415, protein: 28, carbs: 45, fat: 13, fiber: 9 },
      { meal: "Before Bed", name: "Hot Skimmed Milk (Shilajit)", desc: "200ml hot skimmed milk with shilajit, home before bed", cal: 90, protein: 8, carbs: 12, fat: 1, fiber: 0 },
      { meal: "Before Bed", name: "Gond Laddoo (small)", desc: "1 small gond laddoo (rest-cal day)", cal: 120, protein: 2, carbs: 14, fat: 7, fiber: 1 }
    ]
  }
};

// Weekly batch-prep guide shown in the meal-plan modal. Dinners are the office
// thali — no dinner cooking at home; prep covers breakfasts, packed lunches and
// snacks so the tiffin is grab-and-go before you leave for the evening shift.
const PREP_GUIDE = [
  {
    title: "Sunday · ~70 min (after 5K)", items: [
      "Rice cooker: 4-5 cups rice → fridge boxes for the packed tiffins (keeps 4 days)",
      "Pressure cooker: chicken curry 550-650g → 3 lunch tiffins (Mon/Tue/Wed)",
      "Same cooker, 2nd round: dal pot → Sun dinner + a couple of tiffin toppers",
      "Boil 10 eggs alongside (breakfasts + snacks)",
      "Salad kit: cucumber + carrot + beetroot sticks, onion + tomato box (keeps 3 days)",
      "Rinse + 3-min boil 300g sprouts → snack boxes",
      "Soak rajma for Wednesday",
      "Keep shilajit + a lime by the kettle for the daily rituals (laddoos already stocked)"
    ]
  },
  {
    title: "Wednesday · ~40 min (before the shift)", items: [
      "Paneer bhurji ×2 — one pan (Thu + Fri lunch tiffins)",
      "Pressure-cook soaked rajma (Fri lunch tiffin)",
      "Boil 6 eggs · top up salad kit + sprouts · top up rice if low",
      "Pack tomorrow's tiffin the night before so it's grab-and-go at 1pm",
      "Mon–Fri dinner is the office thali — nothing to cook; Sat/Sun is a fresh home thali"
    ]
  }
];

const DELIGHTS = [
  { id: "walking", icon: "footprints", name: "Walking Around" },
  { id: "fellowship", icon: "users", name: "Fellowship" },
  { id: "deliciousness", icon: "chef-hat", name: "Deliciousness" },
  { id: "transcendence", icon: "sparkles", name: "Transcendence" },
  { id: "goofing", icon: "laugh", name: "Goofing" },
  { id: "amelioration", icon: "trending-up", name: "Amelioration" },
  { id: "coitus", icon: "heart", name: "Coitus" },
  { id: "enthrallment", icon: "drama", name: "Enthrallment" },
  { id: "wildcard", icon: "shuffle", name: "WILDCARD" }
];

const PELVIC_EXERCISES = [
  { id: "pf_slow", label: "Slow contractions (3-5s squeeze × 10)", kcal: 3 },
  { id: "pf_fast", label: "Fast pulses (× 10)", kcal: 2 },
  { id: "pf_set2_slow", label: "Set 2: Slow contractions × 10", kcal: 3 },
  { id: "pf_set2_fast", label: "Set 2: Fast pulses × 10", kcal: 2 }
];

const WARMUP_PLAN = {
  1: [{ id: "wu1_1", label: "Arm circles 30s each direction", kcal: 5 }, { id: "wu1_2", label: "Band pull-aparts × 15", kcal: 8 }, { id: "wu1_3", label: "Wall slides × 10", kcal: 5 }, { id: "wu1_4", label: "Push-up walkouts × 5", kcal: 10 }, { id: "wu1_5", label: "Empty bar OHP × 10", kcal: 8 }],
  2: [{ id: "wu2_1", label: "Leg swings (front/side) 10/side", kcal: 8 }, { id: "wu2_2", label: "Bodyweight squats × 15", kcal: 12 }, { id: "wu2_3", label: "Hip circles × 10/side", kcal: 5 }, { id: "wu2_4", label: "Glute bridges × 15", kcal: 10 }, { id: "wu2_5", label: "Ankle circles × 10/side", kcal: 3 }],
  3: [{ id: "wu3_1", label: "Cat-cow × 10", kcal: 5 }, { id: "wu3_2", label: "Arm swings 30s", kcal: 5 }, { id: "wu3_3", label: "Hip circles × 10/side", kcal: 5 }, { id: "wu3_4", label: "Ankle bounces × 20", kcal: 5 }, { id: "wu3_5", label: "Neck rolls × 5/side", kcal: 3 }],
  4: [{ id: "wu4_1", label: "Band pull-aparts × 15", kcal: 8 }, { id: "wu4_2", label: "Cat-cow × 10", kcal: 5 }, { id: "wu4_3", label: "Dead hangs 15s × 2", kcal: 8 }, { id: "wu4_4", label: "Scapular push-ups × 10", kcal: 8 }, { id: "wu4_5", label: "Light cable row × 12", kcal: 10 }],
  5: [{ id: "wu5_1", label: "Leg swings 10/side", kcal: 8 }, { id: "wu5_2", label: "Hip hinges × 10 (bodyweight)", kcal: 8 }, { id: "wu5_3", label: "Glute bridges × 15", kcal: 10 }, { id: "wu5_4", label: "Bird dogs × 8/side", kcal: 8 }, { id: "wu5_5", label: "Ankle circles × 10/side", kcal: 3 }],
  6: [{ id: "wu6_1", label: "Jumping jacks × 20", kcal: 10 }, { id: "wu6_2", label: "Arm circles 30s", kcal: 5 }, { id: "wu6_3", label: "Leg swings 10/side", kcal: 8 }, { id: "wu6_4", label: "Bodyweight squats × 10", kcal: 8 }, { id: "wu6_5", label: "Push-ups × 10", kcal: 10 }],
  0: [{ id: "wu0_1", label: "Walk warm-up 3 min", kcal: 12 }, { id: "wu0_2", label: "Ankle circles × 10/side", kcal: 3 }, { id: "wu0_3", label: "Leg swings 10/side", kcal: 8 }, { id: "wu0_4", label: "High knees × 20", kcal: 10 }, { id: "wu0_5", label: "Butt kicks × 20", kcal: 10 }]
};

const COOLDOWN_PLAN = {
  1: [{ id: "cd1_1", label: "Doorway pec stretch 30s/side", kcal: 3 }, { id: "cd1_2", label: "Overhead tricep stretch 30s/side", kcal: 3 }, { id: "cd1_3", label: "Cross-body shoulder stretch 30s/side", kcal: 3 }, { id: "cd1_4", label: "Lat hang stretch 20s", kcal: 3 }, { id: "cd1_5", label: "Thoracic twist 6/side", kcal: 5 }],
  2: [{ id: "cd2_1", label: "Standing quad stretch 30s/side", kcal: 3 }, { id: "cd2_2", label: "Seated hamstring fold 45s", kcal: 3 }, { id: "cd2_3", label: "Kneeling hip flexor stretch 30s/side", kcal: 3 }, { id: "cd2_4", label: "Wall calf stretch 30s/side", kcal: 3 }, { id: "cd2_5", label: "Pigeon pose 30s/side", kcal: 5 }],
  3: [{ id: "cd3_1", label: "Child's pose 45s", kcal: 3 }, { id: "cd3_2", label: "Supine spinal twist 30s/side", kcal: 3 }, { id: "cd3_3", label: "Butterfly stretch 45s", kcal: 3 }, { id: "cd3_4", label: "Cat-cow × 8", kcal: 5 }, { id: "cd3_5", label: "2 min slow nasal breathing", kcal: 3 }],
  4: [{ id: "cd4_1", label: "Lat doorway stretch 30s/side", kcal: 3 }, { id: "cd4_2", label: "Bicep wall stretch 30s/side", kcal: 3 }, { id: "cd4_3", label: "Rear delt stretch 30s/side", kcal: 3 }, { id: "cd4_4", label: "Thoracic openers 6/side", kcal: 5 }, { id: "cd4_5", label: "Child's pose 45s", kcal: 3 }],
  5: [{ id: "cd5_1", label: "Seated hamstring stretch 45s/side", kcal: 3 }, { id: "cd5_2", label: "Hip flexor stretch 30s/side", kcal: 3 }, { id: "cd5_3", label: "Figure-4 glute stretch 30s/side", kcal: 3 }, { id: "cd5_4", label: "Supine lower back twist 30s/side", kcal: 3 }, { id: "cd5_5", label: "Standing calf stretch 30s/side", kcal: 3 }],
  6: [{ id: "cd6_1", label: "Full body hang 20s × 2", kcal: 5 }, { id: "cd6_2", label: "Chest doorway stretch 30s/side", kcal: 3 }, { id: "cd6_3", label: "Quad stretch 30s/side", kcal: 3 }, { id: "cd6_4", label: "Child's pose 45s", kcal: 3 }, { id: "cd6_5", label: "2 min slow breathing", kcal: 3 }],
  0: [{ id: "cd0_1", label: "Hamstring stretch 60s/side", kcal: 5 }, { id: "cd0_2", label: "Hip flexor stretch 60s/side", kcal: 5 }, { id: "cd0_3", label: "Calf stretch 45s/side", kcal: 3 }, { id: "cd0_4", label: "Thoracic spine mobility 3 min", kcal: 8 }, { id: "cd0_5", label: "Slow breathing 2 min", kcal: 3 }]
};

// Female plans: balanced with athletic shaping — strong legs, toned upper body, defined core
const WORKOUT_PLAN_F = {
  1: { name: "Lower Body (Glute & Hamstring)", exercises: ["Hip Thrust 4×8-12", "Romanian Deadlift 3×8-12", "Bulgarian Split Squat 3×10-12/side", "Lying Leg Curl 3×10-15", "Standing Calf Raises 3×12-15", "Hanging Knee Raises 3×10-15"] },
  2: { name: "Upper Body Push + Pull", exercises: ["Incline DB Press 3×8-12", "Seated Cable Row 3×10-12", "Shoulder Press 3×8-12", "Lat Pulldown 3×10-12", "Lateral Raise 3×12-15", "Tricep Rope Pressdown 2×12-15", "Bicep Curls 2×10-15"] },
  3: { name: "Active Recovery (Mobility + Walk)", exercises: ["30-45 min easy walk", "Couch stretch 60s/side", "Deep squat hold 60s", "Pigeon pose 60s/side", "Cat-cow × 10", "Thoracic openers 6/side"] },
  4: { name: "Lower Body (Quad & Posterior)", exercises: ["Back Squat/Goblet Squat 4×6-10", "Leg Press 3×10-15", "Walking Lunges 3×12/side", "Leg Extension 3×12-15", "Hip Abduction 3×15-20", "Seated Calf Raise 3×12-15"] },
  5: { name: "Upper Body + Core Sculpt", exercises: ["Push-ups 3×8-15", "Single-Arm DB Row 3×10-12/side", "Arnold Press 3×10-12", "Face Pulls 3×12-20", "Cable Woodchop 3×10/side", "Plank Hold 3×30-45s", "Dead Bug 3×10/side"] },
  6: { name: "Full Body Pump (Optional)", exercises: ["Banded Hip Thrust 3×15-20", "Lateral Raise 4×12-20", "Sumo Deadlift 3×10-12", "Cable Pull-through 3×12-15", "Incline Curls 3×10-15", "10 min easy incline walk"] },
  0: { name: "Social 5K + Long Mobility", exercises: ["5 min walk warm-up", "5K run (conversational pace)", "5 min walk cool-down", "Hamstring stretch 60s/side", "Hip flexor stretch 60s/side", "Pigeon pose 60s/side", "Full body foam roll 5 min"] }
};

const WARMUP_PLAN_F = {
  1: [{ id: "wuf1_1", label: "Glute bridges × 15", kcal: 10 }, { id: "wuf1_2", label: "Leg swings (front/side) 10/side", kcal: 8 }, { id: "wuf1_3", label: "Hip circles × 10/side", kcal: 5 }, { id: "wuf1_4", label: "Bodyweight squats × 10", kcal: 8 }, { id: "wuf1_5", label: "Ankle circles × 10/side", kcal: 3 }],
  2: [{ id: "wuf2_1", label: "Arm circles 30s each direction", kcal: 5 }, { id: "wuf2_2", label: "Band pull-aparts × 15", kcal: 8 }, { id: "wuf2_3", label: "Wall slides × 10", kcal: 5 }, { id: "wuf2_4", label: "Push-up walkouts × 5", kcal: 10 }, { id: "wuf2_5", label: "Cat-cow × 8", kcal: 5 }],
  3: [{ id: "wuf3_1", label: "Cat-cow × 10", kcal: 5 }, { id: "wuf3_2", label: "Arm swings 30s", kcal: 5 }, { id: "wuf3_3", label: "Hip circles × 10/side", kcal: 5 }, { id: "wuf3_4", label: "Ankle bounces × 20", kcal: 5 }, { id: "wuf3_5", label: "Neck rolls × 5/side", kcal: 3 }],
  4: [{ id: "wuf4_1", label: "Leg swings (front/side) 10/side", kcal: 8 }, { id: "wuf4_2", label: "Bodyweight squats × 15", kcal: 12 }, { id: "wuf4_3", label: "Glute bridges × 15", kcal: 10 }, { id: "wuf4_4", label: "Hip circles × 10/side", kcal: 5 }, { id: "wuf4_5", label: "Ankle circles × 10/side", kcal: 3 }],
  5: [{ id: "wuf5_1", label: "Arm circles 30s", kcal: 5 }, { id: "wuf5_2", label: "Band pull-aparts × 12", kcal: 6 }, { id: "wuf5_3", label: "Scapular push-ups × 10", kcal: 8 }, { id: "wuf5_4", label: "Dead hangs 15s × 2", kcal: 8 }, { id: "wuf5_5", label: "Cat-cow × 8", kcal: 5 }],
  6: [{ id: "wuf6_1", label: "Jumping jacks × 20", kcal: 10 }, { id: "wuf6_2", label: "Glute bridges × 15", kcal: 10 }, { id: "wuf6_3", label: "Leg swings 10/side", kcal: 8 }, { id: "wuf6_4", label: "Bodyweight squats × 10", kcal: 8 }, { id: "wuf6_5", label: "Hip circles × 10/side", kcal: 5 }],
  0: [{ id: "wuf0_1", label: "Walk warm-up 3 min", kcal: 12 }, { id: "wuf0_2", label: "Ankle circles × 10/side", kcal: 3 }, { id: "wuf0_3", label: "Leg swings 10/side", kcal: 8 }, { id: "wuf0_4", label: "High knees × 20", kcal: 10 }, { id: "wuf0_5", label: "Butt kicks × 20", kcal: 10 }]
};

const COOLDOWN_PLAN_F = {
  1: [{ id: "cdf1_1", label: "Standing quad stretch 30s/side", kcal: 3 }, { id: "cdf1_2", label: "Pigeon pose 45s/side", kcal: 5 }, { id: "cdf1_3", label: "Seated hamstring fold 45s", kcal: 3 }, { id: "cdf1_4", label: "Figure-4 glute stretch 30s/side", kcal: 3 }, { id: "cdf1_5", label: "Child's pose 45s", kcal: 3 }],
  2: [{ id: "cdf2_1", label: "Doorway pec stretch 30s/side", kcal: 3 }, { id: "cdf2_2", label: "Cross-body shoulder stretch 30s/side", kcal: 3 }, { id: "cdf2_3", label: "Overhead tricep stretch 30s/side", kcal: 3 }, { id: "cdf2_4", label: "Lat hang stretch 20s", kcal: 3 }, { id: "cdf2_5", label: "Thoracic twist 6/side", kcal: 5 }],
  3: [{ id: "cdf3_1", label: "Child's pose 45s", kcal: 3 }, { id: "cdf3_2", label: "Supine spinal twist 30s/side", kcal: 3 }, { id: "cdf3_3", label: "Butterfly stretch 45s", kcal: 3 }, { id: "cdf3_4", label: "Cat-cow × 8", kcal: 5 }, { id: "cdf3_5", label: "2 min slow nasal breathing", kcal: 3 }],
  4: [{ id: "cdf4_1", label: "Standing quad stretch 30s/side", kcal: 3 }, { id: "cdf4_2", label: "Kneeling hip flexor stretch 30s/side", kcal: 3 }, { id: "cdf4_3", label: "Wall calf stretch 30s/side", kcal: 3 }, { id: "cdf4_4", label: "Pigeon pose 30s/side", kcal: 5 }, { id: "cdf4_5", label: "Seated hamstring fold 45s", kcal: 3 }],
  5: [{ id: "cdf5_1", label: "Lat doorway stretch 30s/side", kcal: 3 }, { id: "cdf5_2", label: "Bicep wall stretch 30s/side", kcal: 3 }, { id: "cdf5_3", label: "Rear delt stretch 30s/side", kcal: 3 }, { id: "cdf5_4", label: "Child's pose 45s", kcal: 3 }, { id: "cdf5_5", label: "Supine spinal twist 30s/side", kcal: 3 }],
  6: [{ id: "cdf6_1", label: "Figure-4 glute stretch 30s/side", kcal: 3 }, { id: "cdf6_2", label: "Standing quad stretch 30s/side", kcal: 3 }, { id: "cdf6_3", label: "Hip flexor stretch 30s/side", kcal: 3 }, { id: "cdf6_4", label: "Full body hang 20s × 2", kcal: 5 }, { id: "cdf6_5", label: "2 min slow breathing", kcal: 3 }],
  0: [{ id: "cdf0_1", label: "Hamstring stretch 60s/side", kcal: 5 }, { id: "cdf0_2", label: "Hip flexor stretch 60s/side", kcal: 5 }, { id: "cdf0_3", label: "Pigeon pose 60s/side", kcal: 5 }, { id: "cdf0_4", label: "Full body foam roll 3 min", kcal: 8 }, { id: "cdf0_5", label: "Slow breathing 2 min", kcal: 3 }]
};

// Non-binary / balanced plans: even upper-lower split
const WORKOUT_PLAN_NB = {
  1: { name: "Upper Push (Shoulders + Chest)", exercises: ["Incline DB Press 3×8-12", "Shoulder Press 3×8-12", "Cable Fly 2×12-15", "Lateral Raise 3×12-20", "Tricep Rope Pressdown 3×10-15", "Push-ups 2×failure (optional)"] },
  2: { name: "Lower Body (Squat Focus)", exercises: ["Back Squat/Goblet Squat 4×6-10", "Romanian Deadlift 3×8-12", "Walking Lunges 3×12/side", "Leg Curl 3×10-15", "Standing Calf Raises 3×12-15", "Hanging Knee Raises 3×10-15"] },
  3: { name: "Active Recovery (Mobility + Walk)", exercises: ["30-45 min easy walk", "Couch stretch 60s/side", "Deep squat hold 60s", "Pigeon pose 60s/side", "Thoracic openers 6/side", "Shoulder wall slides 10 reps"] },
  4: { name: "Upper Pull (Back + Arms)", exercises: ["Pull-ups/Lat Pulldown 4×6-12", "Chest-Supported Row 3×8-12", "Face Pulls 3×12-20", "Barbell/DB Curls 3×8-12", "Rear Delt Fly 3×12-20", "Hammer Curls 2×10-15"] },
  5: { name: "Lower Body (Hinge/Glute) + Core", exercises: ["Trap Bar Deadlift 3×4-8", "Bulgarian Split Squat 3×10-12/side", "Hip Thrust 3×10-12", "Leg Extension 2×12-15", "Seated Calf Raise 3×10-15", "Plank Hold 3×30-45s", "Farmer's Carries 3×30-45s"] },
  6: { name: "Full Body Pump (Optional)", exercises: ["Push-ups 3×10-15", "Lateral Raise 4×12-20", "Cable Row 3×12-15", "Bodyweight Squats 3×15", "Incline Curls 3×10-15", "10 min easy incline walk"] },
  0: { name: "Social 5K + Long Mobility", exercises: ["5 min walk warm-up", "5K run (conversational pace)", "5 min walk cool-down", "Hamstring stretch 60s/side", "Hip flexor stretch 60s/side", "Calf stretch 45s/side", "Thoracic spine mobility 5 min"] }
};
// The workout, warm-up and cool-down weeks for the user's gender. The non-binary
// workouts are balanced already, so they share the default warm-up and cool-down.
const isFemale = () => userProfile?.gender === 'female';
function getWorkoutPlan() {
  if (userProfile?.gender === 'nonbinary') return WORKOUT_PLAN_NB;
  return isFemale() ? WORKOUT_PLAN_F : WORKOUT_PLAN;
}
function getWarmupPlan() { return isFemale() ? WARMUP_PLAN_F : WARMUP_PLAN; }
function getCooldownPlan() { return isFemale() ? COOLDOWN_PLAN_F : COOLDOWN_PLAN; }

const EXERCISE_KCAL = {
  "Incline DB Press 4×6-10": 60, "Flat Press 3×8-12": 50, "Seated OHP 3×6-10": 45, "Cable/Pec-Deck Fly 2-3×12-15": 25, "Lateral Raise (cable) 4×12-20": 30, "Triceps Rope Pressdown 3×10-15": 20, "Push-ups 2×failure (optional)": 15,
  "Back Squat/Hack Squat 4×5-8": 80, "Romanian Deadlift 3×6-10": 60, "Leg Press 3×10-15": 55, "Lying Leg Curl 3×10-15": 30, "Standing Calf Raises 4×8-12": 25, "Hanging Knee Raises 3×10-15": 20,
  "30-45 min easy walk": 150, "Couch stretch 60s/side": 5, "Deep squat hold 60s": 8, "Thoracic openers 6/side": 5, "Hamstring floss 10/side": 5, "Shoulder wall slides 10 reps": 3,
  "Pull-ups/Lat Pulldown 4×6-12": 55, "Chest-Supported Row 3×8-12": 45, "Seated Cable Row 3×10-15": 40, "Rear Delt Fly 3×12-20": 25, "Face Pulls 2×12-20": 20, "Barbell/DB Curls 3×8-12": 30, "Hammer Curls 2-3×10-15": 20,
  "Trap Bar/RDL Heavy 3-4×4-8": 75, "Bulgarian Split Squat 3×8-12/side": 50, "Hip Thrust 3×8-12": 45, "Leg Extension 2×12-15": 25, "Seated Calf Raise 3×10-15": 20, "Ab Wheel/Cable Crunch 3×8-15": 25, "Farmer's Carries 3×30-45s (optional)": 20,
  "Lateral Raise 5×12-20": 30, "Cable Fly 3×12-15": 25, "Rope Pushdown 3×12-15": 20, "Incline Curls 3×10-15": 20, "Calves 4×10-15": 25, "10 min easy incline walk": 40,
  "5 min walk warm-up": 20, "5K run (conversational pace)": 280, "5 min walk cool-down": 20, "Hamstring stretch 60s/side": 5, "Hip flexor stretch 60s/side": 5, "Calf stretch 45s/side": 3, "Thoracic spine mobility 5 min": 8,
  // Female plan exercises
  "Hip Thrust 4×8-12": 55, "Bulgarian Split Squat 3×10-12/side": 50, "Cable Kickbacks 3×12-15/side": 25, "Incline DB Press 3×8-12": 45, "Seated Cable Row 3×10-12": 40, "Shoulder Press 3×8-12": 40, "Lat Pulldown 3×10-12": 40, "Lateral Raise 3×12-15": 25, "Tricep Rope Pressdown 2×12-15": 15, "Bicep Curls 2×10-15": 15, "Pigeon pose 60s/side": 5, "Cat-cow × 10": 5, "Back Squat/Goblet Squat 4×6-10": 75, "Walking Lunges 3×12/side": 45, "Leg Extension 3×12-15": 25, "Hip Abduction 3×15-20": 20, "Seated Calf Raise 3×12-15": 20, "Push-ups 3×8-15": 20, "Single-Arm DB Row 3×10-12/side": 40, "Arnold Press 3×10-12": 40, "Cable Woodchop 3×10/side": 25, "Plank Hold 3×30-45s": 15, "Dead Bug 3×10/side": 12, "Banded Hip Thrust 3×15-20": 35, "Sumo Deadlift 3×10-12": 50, "Step-ups 3×12/side": 35, "Cable Pull-through 3×12-15": 25, "20 min moderate cardio (elliptical/cycling)": 160, "Full body foam roll 5 min": 10,
  // NB plan exercises
  "Cable Fly 2×12-15": 20, "Hip Thrust 3×10-12": 45, "Ab Wheel/Cable Crunch 3×10-15": 25, "Cable Row 3×12-15": 25, "Bodyweight Squats 3×15": 15, "Push-ups 3×10-15": 20, "Trap Bar Deadlift 3×4-8": 70, "Farmer's Carries 3×30-45s": 20, "Full body foam roll 3 min": 6, "Standing Calf Raises 3×12-15": 20,
  // Labels used in plans that were previously missing from this map
  "Face Pulls 3×12-20": 25, "Lateral Raise 4×12-20": 30, "Lateral Raise 3×12-20": 25, "Tricep Rope Pressdown 3×10-15": 20, "Leg Curl 3×10-15": 30, "Hammer Curls 2×10-15": 15, "Romanian Deadlift 3×8-12": 55,
  // Dedicated core day
  "Russian Twists 3×20/side": 20, "Side Plank 3×30-45s/side": 15, "15 min incline walk (fat-burn finisher)": 90
};

/* ═══════════════════════════════════════════════════
   EQUIPMENT VARIANTS — each standard exercise can swap to a
   no-equipment or alternative-machine version. Checks are stored
   per variant label; kcal is credited for whichever variant was
   actually done, so switching modes never double-counts.
   ═══════════════════════════════════════════════════ */
const EQUIP_MODES = [["none", "No equipment"], ["std", "Standard"], ["alt", "Alternative"]];
const EXERCISE_VARIANTS = {
  // Upper push
  "Incline DB Press 4×6-10": { none: ["Decline Push-ups 4×8-15", 35], alt: ["Machine Chest Press 4×6-10", 55] },
  "Incline DB Press 3×8-12": { none: ["Decline Push-ups 3×8-15", 30], alt: ["Machine Chest Press 3×8-12", 40] },
  "Flat Press 3×8-12": { none: ["Push-ups 3×failure", 30], alt: ["Machine Chest Press 3×8-12", 45] },
  "Seated OHP 3×6-10": { none: ["Pike Push-ups 3×6-12", 30], alt: ["Machine Shoulder Press 3×6-10", 40] },
  "Shoulder Press 3×8-12": { none: ["Pike Push-ups 3×6-10", 28], alt: ["Machine Shoulder Press 3×8-12", 38] },
  "Arnold Press 3×10-12": { none: ["Pike Push-ups 3×6-10", 28], alt: ["Machine Shoulder Press 3×10-12", 38] },
  "Cable/Pec-Deck Fly 2-3×12-15": { none: ["Wide Push-ups 2×12-20", 20], alt: ["DB Fly 3×12-15", 25] },
  "Cable Fly 3×12-15": { none: ["Wide Push-ups 3×12-20", 20], alt: ["DB Fly 3×12-15", 25] },
  "Cable Fly 2×12-15": { none: ["Wide Push-ups 2×12-20", 15], alt: ["DB Fly 2×12-15", 20] },
  "Lateral Raise (cable) 4×12-20": { none: ["Lateral Raise (bottles/backpack) 4×15-25", 20], alt: ["Lateral Raise (DB) 4×12-20", 30] },
  "Lateral Raise 5×12-20": { none: ["Lateral Raise (bottles/backpack) 5×15-25", 20], alt: ["Lateral Raise (cable) 5×12-20", 30] },
  "Lateral Raise 4×12-20": { none: ["Lateral Raise (bottles/backpack) 4×15-25", 20], alt: ["Lateral Raise (cable) 4×12-20", 30] },
  "Lateral Raise 3×12-20": { none: ["Lateral Raise (bottles/backpack) 3×15-25", 15], alt: ["Lateral Raise (cable) 3×12-20", 25] },
  "Lateral Raise 3×12-15": { none: ["Lateral Raise (bottles/backpack) 3×15-20", 15], alt: ["Lateral Raise (cable) 3×12-15", 25] },
  "Triceps Rope Pressdown 3×10-15": { none: ["Bench Dips 3×10-15", 20], alt: ["Overhead DB Extension 3×10-15", 20] },
  "Tricep Rope Pressdown 3×10-15": { none: ["Bench Dips 3×10-15", 20], alt: ["Overhead DB Extension 3×10-15", 20] },
  "Tricep Rope Pressdown 2×12-15": { none: ["Bench Dips 2×12-15", 14], alt: ["Overhead DB Extension 2×12-15", 15] },
  "Rope Pushdown 3×12-15": { none: ["Bench Dips 3×12-15", 18], alt: ["Overhead DB Extension 3×12-15", 20] },
  // Upper pull
  "Pull-ups/Lat Pulldown 4×6-12": { none: ["Doorframe Towel Row 4×8-12", 35], alt: ["Assisted Pull-ups 4×6-12", 50] },
  "Lat Pulldown 3×10-12": { none: ["Doorframe Towel Row 3×10-12", 28], alt: ["Assisted Pull-ups 3×6-10", 38] },
  "Chest-Supported Row 3×8-12": { none: ["Inverted Row (table) 3×8-12", 35], alt: ["Single-Arm DB Row 3×8-12/side", 45] },
  "Seated Cable Row 3×10-15": { none: ["Backpack Row 3×12-15", 30], alt: ["Machine Row 3×10-15", 40] },
  "Seated Cable Row 3×10-12": { none: ["Inverted Row (table) 3×8-12", 30], alt: ["Machine Row 3×10-12", 40] },
  "Cable Row 3×12-15": { none: ["Inverted Row (table) 3×10-12", 28], alt: ["Machine Row 3×12-15", 25] },
  "Single-Arm DB Row 3×10-12/side": { none: ["Inverted Row (table) 3×8-12", 30], alt: ["Seated Cable Row 3×10-12", 40] },
  "Rear Delt Fly 3×12-20": { none: ["Reverse Snow Angels 3×12-15", 15], alt: ["Reverse Pec-Deck 3×12-20", 25] },
  "Face Pulls 2×12-20": { none: ["Prone Y-W-T Raises 2×10", 12], alt: ["Reverse Pec-Deck 2×12-20", 20] },
  "Face Pulls 3×12-20": { none: ["Prone Y-W-T Raises 3×10", 15], alt: ["Reverse Pec-Deck 3×12-20", 25] },
  "Barbell/DB Curls 3×8-12": { none: ["Curls (backpack) 3×10-15", 18], alt: ["Curls (cable) 3×10-15", 25] },
  "Bicep Curls 2×10-15": { none: ["Curls (backpack) 2×12-15", 10], alt: ["Curls (cable) 2×10-15", 15] },
  "Incline Curls 3×10-15": { none: ["Curls (backpack) 3×12-15", 12], alt: ["Curls (cable) 3×12-15", 20] },
  "Hammer Curls 2-3×10-15": { none: ["Hammer Curls (backpack) 2×12-15", 12], alt: ["Hammer Curls (rope cable) 2-3×10-15", 20] },
  "Hammer Curls 2×10-15": { none: ["Hammer Curls (backpack) 2×12-15", 12], alt: ["Hammer Curls (rope cable) 2×10-15", 15] },
  // Squat pattern
  "Back Squat/Hack Squat 4×5-8": { none: ["Tempo + Jump Squats 4×12-15", 55], alt: ["Goblet Squat (heavy) 4×8-10", 65] },
  "Back Squat/Goblet Squat 4×6-10": { none: ["Tempo + Jump Squats 4×12-15", 50], alt: ["Leg Press 4×8-12", 65] },
  "Leg Press 3×10-15": { none: ["Bulgarian Split Squat (BW) 3×12-15/side", 45], alt: ["Goblet Squat 3×10-15", 50] },
  "Leg Extension 2×12-15": { none: ["Wall Sit 2×30-45s", 20], alt: ["Goblet Squat (slow) 2×12-15", 25] },
  "Leg Extension 3×12-15": { none: ["Wall Sit 3×30-45s", 18], alt: ["Goblet Squat (slow) 3×12-15", 25] },
  "Bulgarian Split Squat 3×8-12/side": { none: ["Bulgarian Split Squat (BW) 3×12-15/side", 40], alt: ["Walking Lunges (DB) 3×10-12/side", 45] },
  "Bulgarian Split Squat 3×10-12/side": { none: ["Bulgarian Split Squat (BW) 3×12-15/side", 40], alt: ["Walking Lunges (DB) 3×10-12/side", 45] },
  "Walking Lunges 3×12/side": { none: ["Walking Lunges (BW) 3×15/side", 35], alt: ["Split Squats (DB) 3×10-12/side", 40] },
  // Hinge pattern
  "Romanian Deadlift 3×6-10": { none: ["Single-Leg Hip Hinge 3×10-12/side", 35], alt: ["DB RDL 3×8-12", 55] },
  "Romanian Deadlift 3×8-12": { none: ["Single-Leg Hip Hinge 3×10-12/side", 30], alt: ["DB RDL 3×10-12", 50] },
  "Trap Bar/RDL Heavy 3-4×4-8": { none: ["Single-Leg RDL (slow) 3×8-10/side", 40], alt: ["Barbell RDL / Rack Pull 3-4×5-8", 70] },
  "Trap Bar Deadlift 3×4-8": { none: ["Single-Leg RDL (slow) 3×8-10/side", 40], alt: ["Barbell RDL / Rack Pull 3×5-8", 65] },
  "Sumo Deadlift 3×10-12": { none: ["Tempo Sumo Squat 3×15", 30], alt: ["DB Sumo Deadlift 3×10-12", 45] },
  "Cable Pull-through 3×12-15": { none: ["Glute Bridge (pause) 3×15", 20], alt: ["DB RDL (light) 3×12-15", 25] },
  // Glutes
  "Hip Thrust 3×8-12": { none: ["Single-Leg Glute Bridge 3×12-15/side", 30], alt: ["Glute Bridge (barbell) 3×10-12", 40] },
  "Hip Thrust 3×10-12": { none: ["Single-Leg Glute Bridge 3×12-15/side", 30], alt: ["Glute Bridge (barbell) 3×10-12", 40] },
  "Hip Thrust 4×8-12": { none: ["Single-Leg Glute Bridge 4×12-15/side", 35], alt: ["Glute Bridge (barbell) 4×10-12", 50] },
  "Banded Hip Thrust 3×15-20": { none: ["Single-Leg Glute Bridge 3×15/side", 30], alt: ["Hip Thrust (DB) 3×12-15", 40] },
  "Hip Abduction 3×15-20": { none: ["Side-Lying Leg Raises 3×15-20/side", 15], alt: ["Banded Lateral Walks 3×15 steps", 18] },
  // Hamstrings / calves
  "Lying Leg Curl 3×10-15": { none: ["Sliding Leg Curl 3×6-10", 25], alt: ["Seated Leg Curl 3×10-15", 30] },
  "Leg Curl 3×10-15": { none: ["Sliding Leg Curl 3×6-10", 25], alt: ["Seated Leg Curl 3×10-15", 30] },
  "Standing Calf Raises 4×8-12": { none: ["Single-Leg Calf Raise (stair) 4×12-15/side", 25], alt: ["Calf Press (leg press) 4×10-15", 25] },
  "Standing Calf Raises 3×12-15": { none: ["Single-Leg Calf Raise (stair) 3×15/side", 18], alt: ["Calf Press (leg press) 3×12-15", 20] },
  "Calves 4×10-15": { none: ["Single-Leg Calf Raise (stair) 4×15/side", 20], alt: ["Calf Press (leg press) 4×10-15", 25] },
  "Seated Calf Raise 3×10-15": { none: ["Bent-Knee Calf Raise 3×15-20", 15], alt: ["Standing Calf Raises (DB) 3×12-15", 20] },
  "Seated Calf Raise 3×12-15": { none: ["Bent-Knee Calf Raise 3×15-20", 15], alt: ["Standing Calf Raises (DB) 3×12-15", 20] },
  // Core / carries
  "Hanging Knee Raises 3×10-15": { none: ["Lying Leg Raises 3×12-15", 15], alt: ["Captain's Chair Knee Raise 3×10-15", 20] },
  "Ab Wheel/Cable Crunch 3×8-15": { none: ["Crunches + Mountain Climbers 3×15-20", 20], alt: ["Weighted Crunches (plate) 3×10-15", 25] },
  "Cable Woodchop 3×10/side": { none: ["Standing Trunk Rotations 3×15/side", 15], alt: ["Russian Twists (plate) 3×12/side", 20] },
  "Farmer's Carries 3×30-45s (optional)": { none: ["Farmer's Carries (backpack) 3×30-45s", 15], alt: ["Farmer's Carries (DB) 3×30-45s", 20] },
  "Farmer's Carries 3×30-45s": { none: ["Farmer's Carries (backpack) 3×30-45s", 15], alt: ["Farmer's Carries (DB) 3×30-45s", 20] }
};

/* Offline how-to cues per movement (shown via the ⓘ icon; works with no network).
   Keyed by base movement name — set/rep counts and trailing "(...)" modifiers are stripped before lookup. */
const EXERCISE_TIPS = {
  "Incline DB Press": ["Bench at 30°, dumbbells over upper chest, feet planted flat.", "Lower slowly until DBs reach chest level, elbows ~45° from torso.", "Press up and slightly back toward your eyes; squeeze at top without clanging.", "Avoid: flaring elbows straight out or bouncing weight off the chest."],
  "Flat Press": ["Lie flat, shoulder blades pinched back and down, slight arch, feet planted.", "Lower the bar/DBs to mid-chest with control (2s down).", "Press up over the shoulders, keeping wrists stacked over elbows.", "Avoid: lifting hips off the bench or half-reps."],
  "Machine Chest Press": ["Set seat so handles line up with mid-chest; shoulder blades back into the pad.", "Press to almost-locked elbows, pause a beat, return slowly.", "Keep chest proud — don't let shoulders roll forward at the stretch.", "Avoid: slamming the stack or shortening the range."],
  "Seated OHP": ["Sit tall, back against pad, DBs/bar at shoulder height, forearms vertical.", "Press straight overhead until arms lock out by your ears.", "Lower under control to chin/shoulder level each rep.", "Avoid: over-arching the lower back — brace your core."],
  "Arnold Press": ["Start with DBs at shoulders, palms facing you.", "Rotate palms outward as you press overhead in one smooth arc.", "Reverse the rotation on the way down; keep core tight.", "Avoid: rushing the rotation — it's one continuous movement."],
  "Cable/Pec-Deck Fly": ["Set handles/pads at chest height; slight bend in elbows throughout.", "Hug a barrel: bring hands together in a wide arc, squeeze chest 1s.", "Open only until you feel a chest stretch — not shoulder strain.", "Avoid: turning it into a press by bending elbows more as you tire."],
  "DB Fly": ["Lie on a flat/incline bench, DBs above chest, slight elbow bend.", "Lower in a wide arc until you feel a deep chest stretch.", "Bring DBs together over the chest like hugging a tree.", "Avoid: going too deep or too heavy — this is a stretch-and-squeeze move."],
  "Push-ups": ["Hands under shoulders, body one straight line from head to heels.", "Lower chest to just above the floor, elbows ~45° from torso.", "Push the floor away and squeeze glutes throughout.", "Avoid: sagging hips or flaring elbows out at 90°."],
  "Wide Push-ups": ["Hands ~1.5× shoulder width, fingers slightly out.", "Lower until chest nearly touches; feel the stretch across the chest.", "Press up without letting hips sag.", "Avoid: shallow reps — full range is the point."],
  "Decline Push-ups": ["Feet on a bench/step, hands under shoulders on the floor.", "Lower until forehead nearly touches; body stays rigid.", "Targets upper chest — same line as an incline press.", "Avoid: piking hips up; keep one straight line."],
  "Pike Push-ups": ["From push-up position, walk feet in and lift hips high into an inverted V.", "Bend elbows to lower the crown of your head toward the floor.", "Press back up — this mimics an overhead press.", "Avoid: bending knees or shifting weight back as you press."],
  "Lateral Raise": ["Stand tall, slight elbow bend, weights (DBs, cables, or filled bottles) at sides.", "Raise out to the side until elbows reach shoulder height, pinkies slightly up.", "Lower 2× slower than you lift.", "Avoid: shrugging traps or swinging with momentum — go lighter instead."],
  "Rear Delt Fly": ["Hinge at hips ~45°, flat back, slight elbow bend.", "Raise arms out wide, leading with elbows, squeeze rear shoulders.", "Pause 1s at the top of each rep.", "Avoid: standing upright and turning it into a shrug or row."],
  "Reverse Pec-Deck": ["Face the pad, arms forward on the handles at shoulder height.", "Sweep arms back in a wide arc, squeezing shoulder blades together.", "Control the return — don't let the stack yank you.", "Avoid: bending elbows to press instead of fly."],
  "Reverse Snow Angels": ["Lie face-down, arms by your sides, thumbs up.", "Lift chest slightly and sweep arms overhead like a snow angel.", "Keep arms hovering off the floor the whole set.", "Avoid: rushing — 3s per sweep."],
  "Prone Y-W-T Raises": ["Lie face-down; make a Y, then W, then T shape with your arms.", "Lift arms off the floor at each position, thumbs pointing up, hold 2s.", "Squeeze shoulder blades down and together.", "Avoid: cranking the neck up — keep your gaze at the floor."],
  "Face Pulls": ["Set rope at upper-chest height; grab with thumbs pointing back.", "Pull toward your forehead, elbows high and wide.", "Finish with a slight external rotation — knuckles by your ears.", "Avoid: leaning back and rowing to the chest."],
  "Triceps Rope Pressdown": ["Elbows pinned to your sides, rope at chest height.", "Press down until arms lock, splitting the rope ends apart at the bottom.", "Only forearms move; 1s squeeze at lockout.", "Avoid: letting elbows drift forward or using body weight."],
  "Bench Dips": ["Hands on a bench/chair edge behind you, legs extended forward.", "Lower until upper arms are parallel to the floor, elbows pointing straight back.", "Press up through your palms, chest tall.", "Avoid: shoulders shrugging to ears or dipping too deep."],
  "Overhead DB Extension": ["Hold one DB with both hands overhead, elbows by your ears.", "Lower the DB behind your head until forearms touch biceps.", "Extend back up without moving the upper arms.", "Avoid: flaring elbows wide — keep them pointing forward."],
  "Barbell/DB Curls": ["Stand tall, elbows pinned to your ribs.", "Curl to shoulder height, squeeze 1s, lower for a slow 3-count.", "Full extension at the bottom every rep.", "Avoid: swinging hips or lifting elbows to cheat the weight up."],
  "Hammer Curls": ["Neutral grip (palms facing each other), elbows at your sides.", "Curl straight up, keeping the thumb-side leading.", "Slow negatives build the forearm and brachialis.", "Avoid: rocking the torso for momentum."],
  "Pull-ups/Lat Pulldown": ["Grip slightly wider than shoulders; start from a dead hang / full stretch.", "Drive elbows down toward your back pockets; chin over bar or bar to upper chest.", "Lower with a 2-3s negative — that's half the exercise.", "Avoid: half range, kipping, or leaning way back on pulldowns."],
  "Assisted Pull-ups": ["Set assist weight so you fail around the target reps.", "Same cues as pull-ups: dead hang start, elbows to back pockets.", "Reduce assistance a little each week.", "Avoid: kneeing off the pad for momentum."],
  "Doorframe Towel Row": ["Loop a towel around a doorframe handle/post, lean back with straight arms.", "Row your chest to your hands, squeezing shoulder blades.", "Walk feet forward for harder, back for easier.", "Avoid: bending at the hips — body stays a straight plank."],
  "Inverted Row": ["Lie under a sturdy table/bar, grab the edge, body straight, heels on floor.", "Pull chest to the edge, squeezing shoulder blades together.", "Elevate feet to make it harder.", "Avoid: hips sagging — squeeze glutes the whole set."],
  "Chest-Supported Row": ["Chest on an incline bench/pad, arms hanging with DBs.", "Row elbows back and up, squeezing shoulder blades 1s at top.", "Chest stays glued to the pad — no cheating possible.", "Avoid: shrugging; pull with the mid-back, not the traps."],
  "Seated Cable Row": ["Sit tall, knees soft, grab the handle with a flat back.", "Pull to your belly button, elbows tight, chest proud.", "Let the weight stretch your lats forward between reps — without rounding your back.", "Avoid: heaving backward with the lower back."],
  "Machine Row": ["Chest against the pad, arms fully extended to start.", "Drive elbows straight back, squeeze shoulder blades 1s.", "Return slowly to a full stretch.", "Avoid: pulling with biceps — think 'elbows to the wall behind you'."],
  "Backpack Row": ["Load a backpack with books; hinge forward, flat back, pack in both hands.", "Row to your lower ribs, elbows tight to the body.", "Pause 1s at the top of each rep.", "Avoid: rounding the spine — hinge from the hips."],
  "Single-Arm DB Row": ["One knee and hand on the bench, flat back, DB hanging straight down.", "Row the DB to your hip (not your armpit), elbow tight.", "Full stretch at the bottom without rotating open.", "Avoid: twisting the torso to heave the weight up."],
  "Back Squat/Hack Squat": ["Bar on upper traps (or shoulders on hack pads), feet shoulder-width, toes slightly out.", "Brace, then sit down between your heels — knees track over toes.", "Hit at least parallel; drive up through the whole foot.", "Avoid: knees caving in or heels lifting — elevate heels if mobility is tight."],
  "Goblet Squat": ["Hold one DB/kettlebell vertically against your chest, elbows down.", "Squat between your heels, elbows tracking inside the knees.", "Chest stays tall throughout; stand up by pushing the floor away.", "Avoid: letting the weight pull you forward onto your toes."],
  "Tempo + Jump Squats": ["Alternate: 3s-down slow squat, then an explosive jump squat, and repeat.", "Land soft — toes first, knees bent, straight into the next rep.", "Bodyweight only; the tempo makes it hard.", "Avoid: stiff-leg landings or cutting depth as you tire."],
  "Bodyweight Squats": ["Feet shoulder-width, arms forward for balance.", "Sit hips back and down to at least parallel, chest up.", "Push through the whole foot to stand tall.", "Avoid: knees collapsing inward."],
  "Leg Press": ["Feet shoulder-width, mid-platform; back and hips glued to the pad.", "Lower until knees near your chest — without your lower back rolling up.", "Press through the whole foot; don't lock knees hard at the top.", "Avoid: short bouncy reps or letting hips lift off the seat."],
  "Wall Sit": ["Back flat on a wall, thighs parallel to the floor, knees at 90°.", "Weight through the heels, hands off the thighs.", "Breathe steadily and hold the time.", "Avoid: sliding up as it burns — set your height and keep it."],
  "Romanian Deadlift": ["Soft knees, bar/DBs against your thighs, shoulders back.", "Push hips straight back; slide the weight down your legs.", "Stop at a strong hamstring stretch (~mid-shin), then drive hips forward.", "Avoid: rounding the back or bending knees into a squat."],
  "DB RDL": ["DBs in front of thighs, soft knees, flat back.", "Hips travel back, DBs stay skimming the legs.", "Squeeze glutes to stand — don't yank with the back.", "Avoid: looking up hard; keep a neutral neck."],
  "Single-Leg Hip Hinge": ["Stand on one leg, soft knee, arms forward for balance.", "Hinge at the hip; rear leg extends straight back as a counterweight.", "Torso and rear leg form one line; feel the standing hamstring.", "Avoid: rotating hips open — keep them square to the floor."],
  "Single-Leg RDL": ["Same as the hip hinge, holding weight (or slow bodyweight) on the standing side.", "3s down, feel the hamstring stretch, 1s up.", "Tap the floor lightly for balance if needed.", "Avoid: rushing — slow is the whole point."],
  "Barbell RDL / Rack Pull": ["Set the bar at knee height in a rack (or use RDL from the floor of the thighs).", "Hinge, grip, flat back, lats tight — drag the bar up the thighs.", "Finish tall with glutes squeezed; no lean-back.", "Avoid: jerking the bar off the pins or rounding over."],
  "Trap Bar Deadlift": ["Stand mid-bar, feet hip-width; grip handles, hips back, chest up.", "Push the floor away — hips and shoulders rise together.", "Lock out tall, then lower with control along the same path.", "Avoid: letting hips shoot up first or slamming reps."],
  "Sumo Deadlift": ["Wide stance, toes out ~30°, grip inside the knees.", "Knees track over toes; chest up, back flat.", "Drive the floor apart with your feet and stand tall.", "Avoid: hips rising before the chest."],
  "Tempo Sumo Squat": ["Wide stance, toes out, hands at chest.", "3s down, 1s pause at the bottom, drive up.", "Feel the inner thighs and glutes.", "Avoid: heels lifting — sit between the heels."],
  "Bulgarian Split Squat": ["Rear foot on a bench/chair, front foot ~2ft forward.", "Drop the back knee straight down until the front thigh is parallel.", "Front knee tracks over the toes; torso slightly forward for glutes.", "Avoid: bouncing off the back leg or a too-short stance."],
  "Split Squats": ["Long lunge stance, feet planted (no stepping).", "Lower the back knee to just above the floor, front heel heavy.", "Drive up through the front foot.", "Avoid: pushing off the back toes."],
  "Walking Lunges": ["Step forward into a lunge, back knee just above the floor.", "Push through the front heel to step through into the next lunge.", "Torso tall, core braced; add DBs to progress.", "Avoid: short choppy steps — knee should make a 90° angle."],
  "Leg Extension": ["Ankles behind the pad, knees aligned with the machine's pivot.", "Extend to full lockout and squeeze the quads 1s.", "Lower slowly — 2-3s negative.", "Avoid: kicking the weight up with momentum."],
  "Sliding Leg Curl": ["Lie on your back, heels on a towel/sliders on a smooth floor, hips bridged.", "Slide heels away until legs are nearly straight — hips stay up.", "Drag heels back toward your glutes.", "Avoid: dropping hips as legs extend; that's the hard part to fight."],
  "Lying Leg Curl": ["Pad just above the heels, hips pressed into the bench.", "Curl heels to glutes, squeeze 1s at the top.", "Lower for a slow 3-count to full stretch.", "Avoid: hips popping up — that steals the hamstring work."],
  "Seated Leg Curl": ["Back flat on pad, lap pad snug, legs extended.", "Curl heels down and under; squeeze hamstrings hard.", "Slow return to full stretch.", "Avoid: sliding forward in the seat as you curl."],
  "Nordic Curl Negatives": ["Anchor ankles (partner/bench), kneel tall, hips extended.", "Lower your torso forward as slowly as possible, hamstrings fighting.", "Catch yourself with hands and push back up.", "Avoid: breaking at the hips — body stays a straight line."],
  "Hip Thrust": ["Upper back on a bench, feet planted so shins are vertical at the top.", "Drive through heels; squeeze glutes to full hip lockout.", "Chin tucked, ribs down — posterior pelvic tilt at the top, hold 1s.", "Avoid: arching the lower back or pushing through the toes."],
  "Glute Bridge": ["Lie on the floor, heels close to glutes.", "Drive hips up, squeeze glutes 1-2s at the top.", "Lower with control; don't rest at the bottom.", "Avoid: pushing through the lower back — think 'tuck and lift'."],
  "Single-Leg Glute Bridge": ["Bridge position, one leg extended straight or knee hugged to chest.", "Drive up through the planted heel; hips stay level.", "Pause 1s at the top of every rep.", "Avoid: the free-side hip dropping — that's the cheat."],
  "Cable Pull-through": ["Face away from a low cable, rope between your legs.", "Hinge forward letting the rope pull through, then snap hips forward.", "Squeeze glutes at lockout; arms are just hooks.", "Avoid: squatting it — this is a hinge."],
  "Hip Abduction": ["Sit tall in the machine, pads outside the knees.", "Push knees apart with control, pause at the widest point.", "Resist the pads on the way back in.", "Avoid: rocking the torso to move more weight."],
  "Side-Lying Leg Raises": ["Lie on your side, body straight, top leg extended.", "Lift the top leg 45°, toes pointing slightly down.", "2s up, pause, 3s down — no swinging.", "Avoid: rolling the hips backward to lift higher."],
  "Banded Lateral Walks": ["Band above knees, quarter-squat stance, chest up.", "Step sideways leading with the knee — keep tension in the band.", "Feet never come closer than hip-width.", "Avoid: standing tall between steps."],
  "Standing Calf Raises": ["Balls of feet on the edge, heels hanging free.", "Full stretch at the bottom (2s), then rise to your tiptoes and squeeze 1s.", "Straight knees to bias the gastrocs.", "Avoid: bouncing out of the stretch."],
  "Single-Leg Calf Raise": ["One foot on a stair edge, hand on the rail for balance only.", "Deep 2s stretch at the bottom, powerful rise, 1s squeeze at top.", "Do all reps on one side, then switch.", "Avoid: using the rail to pull yourself up."],
  "Calf Press": ["On the leg press: balls of feet on the platform's bottom edge, legs extended.", "Let heels drop back for a deep stretch, then press to full point.", "Keep knees almost straight throughout.", "Avoid: rushing — 2s stretch, 1s squeeze every rep."],
  "Seated Calf Raise": ["Knees under the pads, balls of feet on the platform.", "Deep heel drop, then press up onto the toes.", "Bent knees bias the soleus — this one grows with high reps.", "Avoid: partial bouncy reps."],
  "Bent-Knee Calf Raise": ["Stand in a quarter-squat, hands on a wall/chair.", "Keeping knees bent, raise onto your toes and squeeze.", "Slow lower with a full heel drop.", "Avoid: straightening the legs — stay bent to hit the soleus."],
  "Hanging Knee Raises": ["Dead hang from a bar, shoulders active (pulled slightly down).", "Curl knees to your chest by tilting the pelvis up.", "Lower slowly without swinging.", "Avoid: kipping — reset the swing between reps if needed."],
  "Captain's Chair Knee Raise": ["Forearms on the pads, back against the rest.", "Lift knees toward chest, tilting the pelvis up at the top.", "3s lower, no swinging.", "Avoid: just lifting the thighs — the pelvis tilt is the ab work."],
  "Lying Leg Raises": ["Lie flat, hands under the hips for support.", "Raise straight legs to vertical, lower slowly to just above the floor.", "Press the lower back into the floor the entire time.", "Avoid: arching the lower back as legs descend — bend knees if needed."],
  "Ab Wheel/Cable Crunch": ["Ab wheel: kneel and roll out only as far as your core can hold. Cable: kneel facing away or under the stack, rope at your ears.", "Crunch by flexing the spine — bring ribs to hips, exhale hard.", "Slow return, keeping tension.", "Avoid: hinging at the hips instead of flexing the spine."],
  "Weighted Crunches": ["Hold a plate on your chest, knees bent, feet flat.", "Curl ribs toward hips, exhale at the top, 1s squeeze.", "Lower slowly — shoulder blades touch, head doesn't rest.", "Avoid: yanking the neck with your hands."],
  "Crunches + Mountain Climbers": ["Superset: 15-20 slow crunches, straight into 20 mountain climbers.", "Crunch: ribs to hips, exhale hard. Climbers: hips low, knees drive fast.", "Rest 45s between rounds.", "Avoid: letting hips pike up during climbers."],
  "Cable Woodchop": ["Cable at high (or low) setting; stand side-on, arms extended.", "Rotate through the torso pulling the handle across your body.", "Hips and eyes follow the hands; core stays braced.", "Avoid: arms doing the work — the rotation comes from your trunk."],
  "Standing Trunk Rotations": ["Stand tall, arms at chest height, band or bodyweight.", "Rotate the torso side to side slowly, hips mostly still.", "Exhale at the end of each rotation.", "Avoid: whipping — control every degree."],
  "Russian Twists": ["Sit, lean back ~45°, plate at your chest, heels lightly down.", "Rotate the plate side to side, chest tall.", "Slower = harder; touch the plate to the floor each side.", "Avoid: rounding the lower back or just waving your arms."],
  "Plank Hold": ["Forearms down, elbows under shoulders, body one straight line.", "Squeeze glutes, tuck ribs, push the floor away with forearms.", "Breathe — don't hold your breath.", "Avoid: hips sagging or piking; stop the set when form breaks."],
  "Dead Bug": ["Lie on your back, arms up, knees over hips at 90°.", "Lower opposite arm and leg toward the floor, exhaling.", "Lower back stays pressed into the floor the whole rep.", "Avoid: letting the back arch — shorten the range if it does."],
  "Side Plank": ["On your side, elbow under shoulder, feet stacked (or stagger the top foot forward for balance).", "Lift the hips so the body is one straight line; squeeze the down-side oblique.", "Hold tall and breathe steadily; keep the neck long.", "Avoid: letting the hip drop or rolling forward/back."],
  "Farmer's Carries": ["Heavy weight in each hand (DBs, or a loaded backpack in one hand).", "Walk tall and slow — shoulders back, ribs down, grip crushed.", "Breathe behind a braced core.", "Avoid: leaning or shrugging; the carry is a moving plank."],
  "Curls": ["Elbows pinned to your sides — only the forearm moves.", "Curl to shoulder height, squeeze 1s, 3s negative.", "Full stretch at the bottom every rep.", "Avoid: swinging or shortening the range as you tire."],
  // Mobility / recovery day
  "Couch stretch": ["Rear knee against a wall/couch, shin vertical, front foot forward.", "Squeeze the rear glute and tuck hips under — feel the hip flexor stretch.", "Stay tall; breathe into it for the full time.", "Avoid: over-arching the lower back to fake depth."],
  "Deep squat hold": ["Sink into your deepest squat, heels down, elbows prying knees out.", "Keep the chest up and breathe slowly.", "Shift gently side to side to open the hips.", "Avoid: bouncing; hold and breathe."],
  "Thoracic openers": ["On all fours, hand behind head.", "Rotate the elbow down toward the opposite wrist, then open to the ceiling.", "Follow the elbow with your eyes.", "Avoid: rotating from the lower back — motion is upper-back only."],
  "Hamstring floss": ["Lie on your back, hug one thigh vertical.", "Slowly straighten and re-bend the knee, flexing the foot.", "10 controlled reps per side.", "Avoid: yanking the leg straight — it's a glide, not a stretch fight."],
  "Shoulder wall slides": ["Back, head and arms against a wall in a 'W'.", "Slide arms up to a 'Y' keeping wrists and elbows on the wall.", "Ribs stay down — don't arch off the wall.", "Avoid: shrugging as the arms rise."],
  "Pigeon pose": ["Front shin angled on the floor, rear leg extended straight back.", "Square the hips, fold forward over the front leg.", "Breathe into the glute stretch for the full time.", "Avoid: collapsing onto the front hip — keep hips level."],
  "Cat-cow": ["On all fours, hands under shoulders, knees under hips.", "Inhale: drop belly, lift chest and tailbone (cow).", "Exhale: round the spine up, tuck chin and tail (cat).", "Avoid: rushing — move one vertebra at a time."],
  "5K run (conversational pace)": ["You should be able to speak full sentences the whole way.", "Short, quick steps (~170-180/min), land under your hips.", "Relax shoulders and hands; look ahead, not down.", "Avoid: starting too fast — negative-split the second half."]
};
// Aliases: variants that share cues with a canonical entry
[["Lat Pulldown", "Pull-ups/Lat Pulldown"], ["Cable Row", "Seated Cable Row"], ["Leg Curl", "Lying Leg Curl"], ["Calves", "Standing Calf Raises"], ["Tricep Rope Pressdown", "Triceps Rope Pressdown"], ["Rope Pushdown", "Triceps Rope Pressdown"], ["Bicep Curls", "Curls"], ["Incline Curls", "Curls"], ["Barbell/DB Curls", "Curls"], ["DB RDL", "Romanian Deadlift"], ["DB Sumo Deadlift", "Sumo Deadlift"], ["Trap Bar/RDL Heavy", "Trap Bar Deadlift"], ["Back Squat/Goblet Squat", "Back Squat/Hack Squat"], ["Banded Hip Thrust", "Hip Thrust"], ["Shoulder Press", "Seated OHP"], ["Machine Shoulder Press", "Seated OHP"], ["Cable Fly", "Cable/Pec-Deck Fly"], ["Backpack Row", "Single-Arm DB Row"]].forEach(([a, b]) => { if (!EXERCISE_TIPS[a] && EXERCISE_TIPS[b]) EXERCISE_TIPS[a] = EXERCISE_TIPS[b]; });

// Strip set/rep counts and trailing modifiers to get the base movement name
function exBase(label) {
  return String(label)
    .replace(/\s+\d[\d.\-]*\s*×.*$/, "")
    .replace(/\s*×\s*\d.*$/, "")
    .replace(/\s*\(optional\)\s*$/i, "")
    .replace(/\s+\d+(-\d+)?\s*(s|s\/side|\/side|reps|steps|min)$/i, "")
    .trim();
}
// Find offline cues for a label: exact base first, then base minus trailing "(...)"
function exTip(label) {
  const b = exBase(label);
  if (EXERCISE_TIPS[b]) return { name: b, tip: EXERCISE_TIPS[b] };
  const b2 = b.replace(/\s*\([^)]*\)\s*$/, "").trim();
  if (EXERCISE_TIPS[b2]) return { name: b2, tip: EXERCISE_TIPS[b2] };
  return null;
}

function getEquipMode() { const m = localStorage.getItem('HT_equipMode'); return (m === 'none' || m === 'alt') ? m : 'std'; }
function setEquipMode(m) { localStorage.setItem('HT_equipMode', m); render(); }
// Resolve the label+kcal for a slot in a given mode
function exVariant(std, mode) {
  const v = EXERCISE_VARIANTS[std];
  if (mode === 'std' || !v || !v[mode]) return { label: std, kcal: EXERCISE_KCAL[std] || 30 };
  return { label: v[mode][0], kcal: v[mode][1] };
}
// All labels a slot can be logged under (std + its variants)
function exSlotLabels(std) {
  const v = EXERCISE_VARIANTS[std] || {};
  return [std, v.none && v.none[0], v.alt && v.alt[0]].filter(Boolean);
}
// Which variant of this slot (if any) is checked today
function exDoneLabel(std, day = dayData) {
  return exSlotLabels(std).find(l => lwwGet(day.exerciseChecks, l)) || null;
}
// kcal credit for a checked label belonging to a slot
function exKcalOf(label, std) {
  if (label === std) return EXERCISE_KCAL[std] || 30;
  const v = EXERCISE_VARIANTS[std] || {};
  if (v.none && v.none[0] === label) return v.none[1];
  if (v.alt && v.alt[0] === label) return v.alt[1];
  return EXERCISE_KCAL[label] || 30;
}

const MICROS = [
  { key: "vitamin_a_ug", label: "Vit A", unit: "µg", target: 900 },
  { key: "vitamin_d_ug", label: "Vit D", unit: "µg", target: 20 },
  { key: "vitamin_k", label: "Vit K", unit: "µg", target: 120 },
  { key: "vitamin_b6", label: "Vit B6", unit: "mg", target: 1.5 },
  { key: "vitamin_b12", label: "Vit B12", unit: "µg", target: 2.4 },
  { key: "vitamin_c_mg", label: "Vit C", unit: "mg", target: 90 },
  { key: "calcium_mg", label: "Calcium", unit: "mg", target: 1300 },
  { key: "iron_mg", label: "Iron", unit: "mg", target: 18 },
  { key: "magnesium_mg", label: "Magnesium", unit: "mg", target: 420 },
  { key: "sodium_mg", label: "Sodium", unit: "mg", target: 2300 },
  { key: "potassium_mg", label: "Potassium", unit: "mg", target: 4700 },
  { key: "zinc_mg", label: "Zinc", unit: "mg", target: 11 }
];

/* ═══════════════════════════════════════════════════
   HELPERS
   ═══════════════════════════════════════════════════ */
// A Lucide icon as HTML; refreshIcons() then draws it.
function licon(name, size = 16) {
  return `<i data-lucide="${name}" style="width:${size}px;height:${size}px;display:inline-flex"></i>`;
}
function refreshIcons() {
  setTimeout(() => window.lucide?.createIcons(), 10);
}

// Days are 'YYYY-MM-DD' keys in local time; noon keeps date maths clear of DST.
const atNoon = key => new Date(key + "T12:00:00");
function todayStr() { return localYmd(); }
function addDays(key, n) { const d = atNoon(key); d.setDate(d.getDate() + n); return localYmd(d); }
function dow(key) { return atNoon(key).getDay(); }
function fmtDate(key) { return atNoon(key).toLocaleDateString("en-IN", { weekday: "short", month: "short", day: "numeric" }); }
function fmtTime(ts) { return new Date(ts).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }); }
const weeksBetween = (from, to) => Math.floor((atNoon(to) - atNoon(from)) / 604800000);

function num0(x) { const n = +x; return (isFinite(n) && n >= 0) ? n : 0; }
function round1(n) { return Math.round(n * 10) / 10; }
function clamp(n, lo, hi) { return Math.max(lo, Math.min(hi, n)); }
function genId(p = "id") { return `${p}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`; }
function calcBMI(kg) { return kg > 0 ? kg / (((userProfile?.height || DEFAULT_HEIGHT_CM) / 100) ** 2) : 0; }

// The model's reply without the Markdown it was asked not to use.
function plainText(text) {
  return String(text || '').trim()
    .replace(/\*\*(.*?)\*\*/gs, '$1').replace(/\*(.*?)\*/gs, '$1').replace(/_(.*?)_/gs, '$1')
    .replace(/^#{1,6}\s+/gm, '').replace(/^[-*]\s+/gm, '');
}

function emptyDay() {
  return {
    foods: [], waterLogs: [], stepLogs: [], customExercises: [],
    hungerLogs: [],
    supplementChecks: {}, exerciseChecks: {}, skincareChecks: {}, haircareChecks: {},
    pelvicChecks: {}, flexChecks: {}, delightChecks: {}, warmupChecks: {}, cooldownChecks: {},
    sleep: { bedtime: "", wakeup: "", hours: 0 },
    body: { weight: null, bodyFat: null, waist: null, shoulders: null, skeletalMuscle: null, visceralFat: null },
    wildcardName: "", chatHistory: [],
    rev: 0, updatedAt: ""
  };
}

function activeItems(arr) { return (arr || []).filter(x => x && !x.deletedAt); }

function lwwGet(m, k) { const o = (m && typeof m === "object") ? m[k] : null; return o && typeof o === "object" ? !!o.v : !!o; }
function lwwSet(m, k, v) { m = (m && typeof m === "object") ? m : {}; m[k] = { v: !!v, ts: Date.now() }; return m; }
function lwwToggle(m, k) { return lwwSet(m, k, !lwwGet(m, k)); }

// Ease-in ramp: pure function of the date, so historical adherence is
// always scored against the target that applied then. 1 = no ramp.
function rampFactorFor(dateKey) {
  const r = (userProfile || {}).calRamp;
  if (!r || !r.start) return 1;
  const el = Math.floor((atNoon(dateKey) - atNoon(r.start)) / 86400000);
  const total = r.days || 14, startPct = r.startPct || 1.18;
  if (el < 0 || el >= total) return 1;
  const steps = Math.max(1, Math.ceil(total / 7));
  return +(startPct - (startPct - 1) * (Math.floor(el / 7) / steps)).toFixed(4);
}

function getCalTargetFor(dateKey) {
  const w = getWorkoutPlan()[dow(dateKey)];
  const isRest = !w || w.rest === true || w.name.toLowerCase().includes("recovery") || w.name.toLowerCase().includes("mobility") || w.name.toLowerCase().includes("rest");
  const base = isRest ? TARGETS.calRest : TARGETS.calTraining;
  return Math.round(base * rampFactorFor(dateKey) / 10) * 10;
}

function getCalTarget() { return getCalTargetFor(selectedDate); }

/* ─── Calorie pacing: expected-by-now curve derived from MEAL_PLAN ─── */
// Piecewise-linear cumulative kcal by clock hour, rescaled onto the
// (possibly ramped) target so pacing and the ring always agree.
function getPaceCurve(dateKey) {
  const plan = MEAL_PLAN[dow(dateKey)];
  if (!plan) return null;
  const target = getCalTargetFor(dateKey);
  const planTotal = plan.meals.reduce((s, m) => s + num0(m.cal), 0) || target;
  const pts = [{ h: DAY_START_HOUR, cum: 0 }];
  let cum = 0;
  for (const m of plan.meals) {
    cum += num0(m.cal);
    const h = MEAL_CLOCK[m.meal];
    if (h != null) pts.push({ h, cum: cum / planTotal * target });
  }
  return pts.sort((a, b) => a.h - b.h);
}

function expectedByHour(pts, h) {
  if (!pts || !pts.length) return 0;
  if (h <= pts[0].h) return 0;
  const last = pts[pts.length - 1];
  if (h >= last.h) return last.cum;
  for (let i = 1; i < pts.length; i++) {
    if (h <= pts[i].h) {
      const a = pts[i - 1], b = pts[i];
      return a.cum + (b.cum - a.cum) * ((h - a.h) / ((b.h - a.h) || 1));
    }
  }
  return last.cum;
}

// Calories actually due by clock-hour h. A meal logged for a slot whose
// MEAL_CLOCK time is still in the future — e.g. dinner planned in the morning —
// has NOT been eaten yet, so it doesn't count toward pace until its slot
// arrives. That's the whole point: planning the day ahead never reads as
// "ahead of pace". Meals with no clock slot (Snack) are spontaneous → count now.
function consumedByNow(d, h) {
  return activeItems(d?.foods || []).reduce((s, f) => {
    const clock = MEAL_CLOCK[f.meal];
    return s + ((clock == null || clock <= h) ? num0(f.cal) : 0);
  }, 0);
}

// state: early (before breakfast) | none (nothing logged before noon) |
//        on | ahead | behind. Only shown for today.
function getPaceState() {
  if (selectedDate !== todayStr()) return { show: false };
  const pts = getPaceCurve(selectedDate);
  if (!pts || !dayData) return { show: false };
  const h = getISTHourFloat();
  const target = getCalTargetFor(selectedDate);
  const expected = Math.round(expectedByHour(pts, h));
  // Only food whose meal slot is due by now — pre-logged later meals are excluded.
  const actual = Math.round(consumedByNow(dayData, h));
  const band = Math.max(120, Math.round(target * 0.07));
  const expectedPct = expected / target * 100;
  if (h < MEAL_CLOCK["Breakfast"]) return { show: true, state: "early", expected, actual, target, band, expectedPct };
  // Nothing consumed by now (incl. a day planned ahead but not yet eaten) → "none",
  // never "behind": you can't be behind on eating when you've eaten nothing yet.
  if (actual === 0) return { show: true, state: "none", expected, actual, target, band, expectedPct };
  const delta = actual - expected;
  const state = Math.abs(delta) <= band ? "on" : (delta > 0 ? "ahead" : "behind");
  return { show: true, state, expected, actual, target, delta, band, expectedPct };
}

/* ─── Weekly rolling budget (Mon-anchored) ───
   getWeekBudget() is synchronous + cache-only: renderFuel calls it on every
   interaction, so no Firestore may ever run here. The cache is filled by
   _wkPut (live day) and refreshWeekCache (one small 7-doc query, throttled).
   POLICY: the ring target never moves. The bank only produces an advisory
   "practical today" capped at ±200/day; unrepayable residue is forgiven. */
const HT_WK_KEY = 'HT_WK';
let _wkCache = null; // { uid, weekStart, builtAt, days: { 'YYYY-MM-DD': cal } }

function weekStartOf(dateKey) { return addDays(dateKey, -((dow(dateKey) + 6) % 7)); }
function weekDatesOf(dateKey) {
  const monday = weekStartOf(dateKey);
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i));
}

// The cached week, if it is this user's and starts on weekStart.
function _wkFor(weekStart) {
  _wkCache = _wkCache || readStored(HT_WK_KEY);
  const mine = _wkCache && _wkCache.weekStart === weekStart && _wkCache.uid === (currentUser?.uid ?? null);
  return mine ? _wkCache : null;
}
function _wkSave() { writeStored(HT_WK_KEY, _wkCache); }

// Sync, no network — called from saveDay/loadDay so the cache tracks edits.
function _wkPut(dateKey, cal) {
  const weekStart = weekStartOf(dateKey);
  if (!_wkFor(weekStart)) _wkCache = { uid: currentUser?.uid ?? null, weekStart, builtAt: 0, days: {} };
  _wkCache.days[dateKey] = cal;
  _wkSave();
}

function getWeekBudget(dateKey) {
  const dk = dateKey || selectedDate || todayStr(), today = todayStr();
  const week = _wkFor(weekStartOf(dk));

  const cells = weekDatesOf(dk).map(d => {
    let cal = null;
    if (d === selectedDate) cal = dayData ? computeTotals(dayData).cal : 0;
    else if (typeof week?.days[d] === 'number') cal = week.days[d];
    return { date: d, target: getCalTargetFor(d), cal, isToday: d === today, isFuture: d > today };
  });

  let bank = 0, completed = 0, consumed = 0;
  cells.forEach(x => {
    if (x.cal != null && !x.isFuture) consumed += x.cal;
    if (!x.isFuture && !x.isToday && x.cal != null) { bank += (x.target - x.cal); completed++; }
  });
  const daysLeft = Math.max(1, 7 - completed);
  const adj = clamp(Math.round(bank / daysLeft), -200, 200);
  const todayTarget = getCalTargetFor(today);
  return {
    ok: !!week || completed > 0, partial: !week,
    cells, weekTarget: cells.reduce((s, x) => s + x.target, 0),
    consumed, bank: Math.round(bank), completed, daysLeft,
    adj, todayTarget, adjustedToday: todayTarget + adj,
    carry: Math.round(bank - adj * daysLeft) // unrepayable at ±200/day — forgiven, informational only
  };
}

async function refreshWeekCache() {
  if (!currentUser) return;
  const dates = weekDatesOf(todayStr()), { uid } = currentUser;
  if (Date.now() - (_wkFor(dates[0])?.builtAt || 0) < 600000) return;
  try {
    const days = await loadDays(dates[0], dates[6]);
    if (currentUser?.uid !== uid) return;
    _wkCache = {
      uid, weekStart: dates[0], builtAt: Date.now(),
      days: Object.fromEntries(Object.entries(days).map(([key, day]) => [key, computeTotals(day).cal]))
    };
    _wkSave();
    if (dayData && currentTab === 'fuel') render();
  } catch (e) { console.warn('week cache refresh failed (non-fatal)', e); }
}

function computeTotals(d) {
  const foods = activeItems(d?.foods || []);
  const t = { cal: 0, protein: 0, carbs: 0, fat: 0, fiber: 0, micros: {} };
  for (const f of foods) {
    t.cal += num0(f.cal); t.protein += num0(f.protein); t.carbs += num0(f.carbs); t.fat += num0(f.fat); t.fiber += num0(f.fiber);
    if (f.micros && typeof f.micros === "object") for (const [k, v] of Object.entries(f.micros)) { t.micros[k] = (t.micros[k] || 0) + num0(v); }
  }

  getUserSupplements().forEach(s => {
    if (lwwGet(d?.supplementChecks, s.id)) {
      t.cal += num0(s.cal); t.protein += num0(s.protein); t.carbs += num0(s.carbs); t.fat += num0(s.fat); t.fiber += num0(s.fiber);
      if (s.micros) for (const [k, v] of Object.entries(s.micros)) { t.micros[k] = (t.micros[k] || 0) + num0(v); }
    }
  });

  t.cal = Math.round(t.cal); t.protein = Math.round(t.protein * 10) / 10; t.carbs = Math.round(t.carbs * 10) / 10;
  t.fat = Math.round(t.fat * 10) / 10; t.fiber = Math.round(t.fiber * 10) / 10;
  return t;
}

// Fills in the sums a day is stored with.
function recompute(day = dayData, date = selectedDate) {
  day.water = activeItems(day.waterLogs).reduce((s, l) => s + num0(l.ml), 0);
  day.steps = activeItems(day.stepLogs).reduce((s, l) => s + Math.round(num0(l.steps)), 0);
  const w = num0(day.body?.weight);
  const walk = day.steps > 0 ? estimateWalkCal(day.steps, w || 70) : 0;
  const customItems = activeItems(day.customExercises);
  const customNeat = customItems.filter(x => x.isNeat).reduce((s, x) => s + num0(x.kcal), 0);
  const customEx = customItems.filter(x => !x.isNeat).reduce((s, x) => s + num0(x.kcal), 0);
  // Exercise kcal from checked workout items — at most one variant per slot
  // counts, using that variant's own kcal, so equipment-mode switches reconcile
  let exKcal = 0;
  const d = dow(date);
  const wo = getWorkoutPlan()[d];
  if (wo) wo.exercises.forEach(std => { const dl = exDoneLabel(std, day); if (dl) exKcal += exKcalOf(dl, std); });
  (getWarmupPlan()[d] || []).forEach(ex => { if (lwwGet(day.warmupChecks, ex.id)) exKcal += num0(ex.kcal); });
  (getCooldownPlan()[d] || []).forEach(ex => { if (lwwGet(day.cooldownChecks, ex.id)) exKcal += num0(ex.kcal); });
  PELVIC_EXERCISES.forEach(ex => { if (lwwGet(day.pelvicChecks, ex.id)) exKcal += num0(ex.kcal); });
  day.neatCal = Math.round(walk + customNeat);
  day.exerciseCal = Math.round(exKcal + customEx);
  day.calBurned = Math.round(day.neatCal + day.exerciseCal);
}

function estimateWalkCal(steps, kg) {
  const dist = (steps * 0.762) / 1000; const mins = (dist / 5) * 60; return (3.3 * 3.5 * kg / 200) * mins;
}

/* ═══════════════════════════════════════════════════
   SVG Ring
   ═══════════════════════════════════════════════════ */
// markPct (optional): draws a small tick on the track — used for "expected by now" pacing
function svgRing(pct, size = 100, stroke = 7, color = "var(--accent)", markPct = null) {
  const r = (size - stroke) / 2, c = 2 * Math.PI * r;
  const offset = c - (Math.min(pct, 100) / 100) * c;
  let mark = "";
  if (markPct != null && markPct > 0 && markPct <= 100) {
    const w = c * 0.018;
    const mOff = c - (Math.min(markPct, 100) / 100) * c + w / 2;
    mark = `<circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="var(--muted)" stroke-width="${stroke + 3}" stroke-dasharray="${w} ${c - w}" stroke-dashoffset="${mOff}" opacity=".7"/>`;
  }
  return `<svg width="${size}" height="${size}" style="transform:rotate(-90deg)">
  <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="var(--ring-track)" stroke-width="${stroke}"/>${mark}
  <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${color}" stroke-width="${stroke}"
    stroke-dasharray="${c}" stroke-dashoffset="${offset}" stroke-linecap="round" style="transition:stroke-dashoffset .6s ease"/></svg>`;
}

/* ═══════════════════════════════════════════════════
   ONBOARDING WIZARD
   ═══════════════════════════════════════════════════ */
let obStep = 1, obData = null;

function startOnboarding() {
  obStep = 1;
  obData = {
    height: '', weight: '', gender: '', goalText: '', weightGoal: 'lose', weightGoalRate: 0.5, gainRate: 0.3,
    recomposeMusclePct: 30, exerciseGoal: 5, aestheticTargets: {},
    tracks: { trackNutrition: true, trackExercise: true, trackWellness: true, trackSkincare: true, trackHaircare: true, trackTrends: true }
  };
  document.getElementById('onboardScreen').style.display = 'flex';
  renderOnboardStep();
}

function renderOnboardStep() {
  const el = document.getElementById('onboardScreen');
  const dots = [1, 2, 3, 4].map(i => `<div class="onboard-dot ${i === obStep ? 'active' : i < obStep ? 'done' : ''}"></div>`).join('');

  if (obStep === 1) {
    el.innerHTML = `<div class="onboard-card">
      <div class="onboard-step-dots">${dots}</div>
      <div class="onboard-title">About You</div>
      <div class="onboard-subtitle">Let's set up your profile. Don't worry about being exact — you can always update these later.</div>
      <div class="onboard-section">
        <div class="onboard-section-title">Height (cm)</div>
        <input type="number" id="obHeight" class="text-input" value="${obData.height}" placeholder="e.g. 170">
      </div>
      <div class="onboard-section">
        <div class="onboard-section-title">Weight (kg)</div>
        <input type="number" id="obWeight" class="text-input" value="${obData.weight}" placeholder="e.g. 65">
      </div>
      <div class="onboard-section">
        <div class="onboard-section-title">Gender</div>
        <div class="ob-gender-wrap">
          <button class="ob-gender-btn ${obData.gender === 'male' ? 'selected' : ''}" onclick="obSelectGender(this, 'male')">Male</button>
          <button class="ob-gender-btn ${obData.gender === 'female' ? 'selected' : ''}" onclick="obSelectGender(this, 'female')">Female</button>
          <button class="ob-gender-btn ${obData.gender === 'nonbinary' ? 'selected' : ''}" onclick="obSelectGender(this, 'nonbinary')">Non-binary / Queer</button>
        </div>
      </div>
      <div class="ob-nav">
        <button class="btn-primary" onclick="obNext(1)">Next</button>
      </div>
    </div>`;
  } else if (obStep === 2) {
    const showGoalResult = obData._goalSet;
    const wg = obData.weightGoal;
    const amount = (id, value, step, unit) => `<div style="margin-top:.3rem;display:flex;align-items:center;gap:.3rem">
            <input type="number" id="${id}" class="text-input" value="${value}" step="${step}" style="width:70px;height:2rem"><span style="font-size:.68rem;color:var(--muted)">${unit}</span></div>`;
    // The chosen goal has its rate field right below it.
    const goal = (value, label, rate = '') => radioOption('obWG', value, label, wg, { onchange: `obSetWeightGoal('${value}')` }) + (wg === value ? rate : '');

    el.innerHTML = `<div class="onboard-card">
      <div class="onboard-step-dots">${dots}</div>
      <div class="onboard-title">Your Goals</div>
      <div class="onboard-subtitle">Tell us what you'd like to achieve, and we'll set up personalised goals for you.</div>
      <div class="onboard-section">
        <div class="onboard-section-title">What are you looking to achieve?</div>
        <textarea class="ob-textarea" id="obGoalText" placeholder="e.g. I want to lose some belly fat and build lean muscle, while staying active 4-5 days a week">${esc(obData.goalText)}</textarea>
        <button class="ob-ai-btn" id="obAiBtn" onclick="obAskAI()">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 2a2 2 0 0 1 2 2c0 .74-.4 1.39-1 1.73V7h1a7 7 0 0 1 7 7h1a1 1 0 0 1 1 1v3a1 1 0 0 1-1 1h-1.27A7 7 0 0 1 8 18H7a1 1 0 0 1-1-1v-3a1 1 0 0 1 1-1h1a5 5 0 0 1 5-5V5.73c-.6-.34-1-.99-1-1.73a2 2 0 0 1 2-2z"/></svg>
          Set goals with AI
        </button>
      </div>
      <div id="obGoalLoading" style="display:none;text-align:center;padding:1rem;color:var(--muted);font-size:.78rem">Thinking...</div>
      <div class="ob-goal-result ${showGoalResult ? 'visible' : ''}" id="obGoalResult">
        <div class="onboard-section">
          <div class="onboard-section-title">Weight Goal</div>
          ${goal('lose', 'Lose weight', amount('obWeightRate', obData.weightGoalRate, 0.1, 'kg / week'))}
          ${goal('gain', 'Gain weight', amount('obGainRate', obData.gainRate, 0.1, 'kg / week'))}
          ${goal('maintain', 'Maintain')}
          ${goal('recompose', 'Recompose', amount('obMusclePct', obData.recomposeMusclePct, 1, '% muscle mass target'))}
        </div>
        <div class="onboard-section">
          <div class="onboard-section-title">Exercise Goal</div>
          <div style="display:flex;align-items:center;gap:.6rem;padding:.4rem 0">
            <input type="range" id="obExGoal" min="0" max="7" value="${obData.exerciseGoal}" style="flex:1;accent-color:var(--accent)" oninput="obData.exerciseGoal=parseInt(this.value);document.getElementById('obExVal').textContent=this.value">
            <span style="font-size:.78rem;font-weight:600"><span id="obExVal">${obData.exerciseGoal}</span> days/week</span>
          </div>
        </div>
      </div>
      <div class="ob-nav">
        <button class="btn-secondary" onclick="obBack()">Back</button>
        <button class="btn-primary" onclick="obNext(2)">Next</button>
      </div>
    </div>`;
  } else if (obStep === 3) {
    const t = obData.tracks;
    const chipHtml = (key, icon, label) => `<label class="profile-chip"><input type="checkbox" ${t[key] ? 'checked' : ''} style="display:none" onchange="obSetTrack('${key}', this.checked)"> ${licon(icon)} ${label}</label>`;

    // Aesthetic targets sub-section (only if Trends is checked)
    let aesHtml = '';
    if (t.trackTrends) {
      const g = obData.gender;
      const defs = defaultBodyTargets(g);
      const at = obData.aestheticTargets;
      if (g === 'male' || g === 'nonbinary') {
        aesHtml += `<div class="onboard-section" style="margin-top:.6rem">
          <div class="onboard-section-title">Target Shoulder-to-Waist Ratio</div>
          <div style="display:flex;align-items:center;gap:.4rem">
            <input type="number" id="obAesSW" class="text-input" value="${at.swRatio || defs.swRatio}" step="0.05" style="width:80px;height:2rem">
            <span style="font-size:.68rem;color:var(--muted)">(1.4 = good, 1.6 = excellent)</span>
          </div>
        </div>`;
      }
      if (g === 'female' || g === 'nonbinary') {
        aesHtml += `<div class="onboard-section" style="margin-top:.6rem">
          <div class="onboard-section-title">Target Waist-to-Hip Ratio</div>
          <div style="display:flex;align-items:center;gap:.4rem">
            <input type="number" id="obAesWH" class="text-input" value="${at.whRatio || defs.whRatio}" step="0.01" style="width:80px;height:2rem">
            <span style="font-size:.68rem;color:var(--muted)">(0.70 = ideal, < 0.80 = healthy)</span>
          </div>
        </div>`;
      }
    }

    el.innerHTML = `<div class="onboard-card">
      <div class="onboard-step-dots">${dots}</div>
      <div class="onboard-title">What to Track</div>
      <div class="onboard-subtitle">Choose which areas you'd like to keep tabs on. You can change this anytime.</div>
      <div class="onboard-section">
        <div style="display:flex;flex-wrap:wrap;gap:.3rem">
          ${chipHtml('trackNutrition', 'apple', 'Nutrition')}
          ${chipHtml('trackExercise', 'dumbbell', 'Exercise')}
          ${chipHtml('trackWellness', 'heart-pulse', 'Wellness')}
          ${chipHtml('trackSkincare', 'sparkles', 'Skincare')}
          ${chipHtml('trackHaircare', 'wind', 'Haircare')}
          ${chipHtml('trackTrends', 'trending-up', 'Trends')}
        </div>
      </div>
      ${aesHtml}
      <div class="ob-nav">
        <button class="btn-secondary" onclick="obBack()">Back</button>
        <button class="btn-primary" onclick="obNext(3)">Finish Setup</button>
      </div>
    </div>`;
  }
  refreshIcons();
}

function obSelectGender(button, gender) {
  obData.gender = gender;
  document.querySelectorAll('.ob-gender-btn').forEach(b => b.classList.toggle('selected', b === button));
}

function obSetTrack(key, on) {
  obData.tracks[key] = on;
  if (key !== 'trackTrends') return;
  obSaveCurrentStep(); // the body targets below come and go with Trends
  renderOnboardStep();
}

function obSetWeightGoal(goal) {
  obSaveCurrentStep(); // the rates typed so far, before the re-render
  obData.weightGoal = goal;
  renderOnboardStep();
}

// Reference body measurements, until the user sets their own.
function defaultBodyTargets(gender) {
  if (gender === 'female') return { whRatio: 0.70, weight: 55, bodyFat: 20, waist: 68, skeletalMuscle: 22, visceralFat: 4 };
  if (gender === 'nonbinary') return { swRatio: 1.5, whRatio: 0.75, weight: 60, bodyFat: 16, waist: 72, skeletalMuscle: 25, visceralFat: 4 };
  return { swRatio: 1.6, weight: 57, bodyFat: 12, waist: 72, skeletalMuscle: 28, visceralFat: 4 };
}

async function obAskAI() {
  const goalText = document.getElementById('obGoalText')?.value?.trim();
  if (!goalText) { toast('Tell us what you want to achieve', 'warn'); return; }
  obData.goalText = goalText;
  const btn = document.getElementById('obAiBtn');
  const loading = document.getElementById('obGoalLoading');
  btn.disabled = true;
  loading.style.display = 'block';

  try {
    const prompt = `The user is setting up a health tracking app. Their info: height ${obData.height || '?'}cm, weight ${obData.weight || '?'}kg, gender ${obData.gender || 'not specified'}.
They said: "${goalText}"

Based on this, recommend:
1. weightGoal: one of "lose", "gain", "maintain", "recompose"
2. weightGoalRate: kg per week to lose (0.25-1.0), only if goal is "lose"
3. gainRate: kg per week to gain (0.1-0.5), only if goal is "gain"
4. recomposeMusclePct: target skeletal muscle percentage (20-40), only if goal is "recompose"
5. exerciseGoal: recommended workout days per week (1-7)

Return ONLY valid JSON: {"weightGoal":"...","weightGoalRate":0.5,"gainRate":0.3,"recomposeMusclePct":30,"exerciseGoal":5}`;

    const result = await fetchLLM(prompt, 'You are a concise health advisor. Return only the JSON object requested, no explanation.');
    if (result.weightGoal) obData.weightGoal = result.weightGoal;
    if (result.weightGoalRate) obData.weightGoalRate = Math.round(result.weightGoalRate * 10) / 10;
    if (result.gainRate) obData.gainRate = Math.round(result.gainRate * 10) / 10;
    if (result.recomposeMusclePct) obData.recomposeMusclePct = Math.round(result.recomposeMusclePct);
    if (result.exerciseGoal) obData.exerciseGoal = Math.min(7, Math.max(0, Math.round(result.exerciseGoal)));
    obData._goalSet = true;
    renderOnboardStep();
  } catch (e) {
    console.error('Onboarding AI error:', e);
    toast('AI suggestion failed — set goals manually below', 'warn');
    obData._goalSet = true;
    renderOnboardStep();
  } finally {
    btn.disabled = false;
    loading.style.display = 'none';
  }
}

function obBack() {
  // Save current step's editable values
  obSaveCurrentStep();
  obStep--;
  renderOnboardStep();
}

function obSaveCurrentStep() {
  if (obStep === 1) {
    obData.height = document.getElementById('obHeight')?.value || '';
    obData.weight = document.getElementById('obWeight')?.value || '';
  } else if (obStep === 2) {
    obData.goalText = document.getElementById('obGoalText')?.value || '';
    const rateEl = document.getElementById('obWeightRate');
    const gainEl = document.getElementById('obGainRate');
    const muscleEl = document.getElementById('obMusclePct');
    if (rateEl) obData.weightGoalRate = parseFloat(rateEl.value) || 0.5;
    if (gainEl) obData.gainRate = parseFloat(gainEl.value) || 0.3;
    if (muscleEl) obData.recomposeMusclePct = parseFloat(muscleEl.value) || 30;
    obData.exerciseGoal = num0(document.getElementById('obExGoal').value);
  } else if (obStep === 3) {
    const swEl = document.getElementById('obAesSW');
    const whEl = document.getElementById('obAesWH');
    if (swEl) obData.aestheticTargets.swRatio = parseFloat(swEl.value) || 1.6;
    if (whEl) obData.aestheticTargets.whRatio = parseFloat(whEl.value) || 0.70;
  }
}

function obNext(fromStep) {
  obSaveCurrentStep();
  if (fromStep === 1) {
    if (!obData.height || !obData.weight) { toast('Please enter your height and weight', 'warn'); return; }
    if (!obData.gender) { toast('Please select your gender', 'warn'); return; }
    obData.aestheticTargets = defaultBodyTargets(obData.gender);
    obStep = 2;
  } else if (fromStep === 2) {
    // Without the AI step, the first Next only reveals the goal options.
    if (obData._goalSet) obStep = 3;
    obData._goalSet = true;
  } else {
    obFinish();
    return;
  }
  renderOnboardStep();
}

async function obFinish() {
  userProfile = {
    ...getDefaultProfile(),
    height: parseFloat(obData.height) || DEFAULT_HEIGHT_CM,
    weight: parseFloat(obData.weight) || 0,
    gender: obData.gender,
    weightGoal: obData.weightGoal,
    weightGoalRate: obData.weightGoalRate,
    gainRate: obData.gainRate,
    recomposeMusclePct: obData.recomposeMusclePct,
    exerciseGoal: obData.exerciseGoal,
    ...obData.tracks,
    aestheticTargets: obData.aestheticTargets,
    customSkincare: [],
    customHaircare: [],
    customSupplements: [],
    onboardingComplete: true
  };
  saveUser({ profile: userProfile });
  document.getElementById('onboardScreen').style.display = 'none';
  showFTUE();
  await startApp();
  // The weight they gave is also today's first measurement.
  if (dayData && userProfile?.weight > 0 && !dayData.body?.weight) {
    dayData.body = { ...dayData.body, weight: userProfile.weight };
    localStorage.setItem("HT_LAST_WEIGHT", userProfile.weight);
    commitDay();
  }
}

function showFTUE() {
  const overlay = document.createElement('div');
  overlay.className = 'ftue-overlay';
  overlay.innerHTML = `<div class="ftue-card">
    <div style="text-align:center;margin-bottom:1rem">
      <div style="font-size:1.15rem;font-weight:700">You're all set!</div>
      <div style="font-size:.78rem;color:var(--muted);margin-top:.3rem">Here's a quick look at what HealThee can do</div>
    </div>
    <div class="ftue-item"><div class="ftue-item-icon">${licon('flame')}</div><div class="ftue-item-text"><strong>Fuel</strong> — Track meals, calories, macros, water, and supplements</div></div>
    <div class="ftue-item"><div class="ftue-item-icon">${licon('dumbbell')}</div><div class="ftue-item-text"><strong>Move</strong> — Your personalised workout plan, steps, and custom exercises</div></div>
    <div class="ftue-item"><div class="ftue-item-icon">${licon('heart-pulse')}</div><div class="ftue-item-text"><strong>Well</strong> — Log weight, body metrics, sleep, and daily delights</div></div>
    <div class="ftue-item"><div class="ftue-item-icon">${licon('sparkles')}</div><div class="ftue-item-text"><strong>Care</strong> — Skincare & haircare routines, plus an AI health advisor</div></div>
    <div class="ftue-item"><div class="ftue-item-icon">${licon('trending-up')}</div><div class="ftue-item-text"><strong>Stats</strong> — Weekly and monthly trends to track your progress</div></div>
    <div style="background:var(--hover);border-radius:8px;padding:.6rem .75rem;margin-top:.8rem;font-size:.72rem;color:var(--muted);text-align:center">
      Tap your profile photo anytime to update goals, tracking preferences, and more.
    </div>
    <button class="btn-primary" style="width:100%;margin-top:1rem;padding:.65rem" onclick="this.closest('.ftue-overlay').remove()">Let's go!</button>
  </div>`;
  document.body.appendChild(overlay);
  refreshIcons();
}

/* ═══════════════════════════════════════════════════
   AUTH
   ═══════════════════════════════════════════════════ */
// What a signed-in user sees around the day, and how each part is displayed.
const APP_PARTS = { mainApp: 'block', bottomNav: 'block', floatCta: '', ntfBellBtn: 'flex' };
function showApp(visible) {
  for (const [id, display] of Object.entries(APP_PARTS)) document.getElementById(id).style.display = visible ? display : 'none';
}

onSignInChange(async user => {
  currentUser = user;
  document.getElementById("userMenu").style.display = user ? "flex" : "none";
  if (!user) { closeSession(); return; }
  document.getElementById("userAvatar").src = user.photoURL || "";
  try {
    const doc = await userDoc(user.uid).get();
    if (currentUser !== user) return;
    if (!doc.exists) {
      const created = await createUserDoc(user.uid, {
        displayName: user.displayName || "", email: user.email || "", photoURL: user.photoURL || "",
        createdAt: firebase.firestore.FieldValue.serverTimestamp()
      }, MAX_USERS);
      if (created) startOnboarding();
      else document.getElementById("capScreen").style.display = "flex";
      return;
    }
    const { profile, events } = doc.data();
    // Accounts from before onboarding have a profile without the flag.
    const known = profile && (profile.onboardingComplete || profile.height || profile.weightGoal);
    if (!known) { startOnboarding(); return; }
    userProfile = profile;
    if (!profile.onboardingComplete) {
      profile.onboardingComplete = true;
      profile.gender = profile.gender || 'male';
      saveUser({ profile });
    }
    eventsData = Array.isArray(events) ? events : [];
    dropPastEvents();
    startApp();
  } catch (err) {
    toast("Error: " + err.message, "error");
  }
});

// Puts everything of the last user away.
function closeSession() {
  clearTimeout(saveTimer);
  unsent.clear(); // the device keeps its copy until this user is back
  sent.clear();
  userProfile = selectedDate = dayData = dayBase = openingDate = null;
  eventsData = [];
  showApp(false);
  ["capScreen", "onboardScreen"].forEach(id => { document.getElementById(id).style.display = "none"; });
  voiceLogText = '';
  closeModal();
  closeProfileModal();
  closeChatPopup();
  closeVoiceLogModal();
}

async function signOut() {
  await Promise.race([sendUnsent(), new Promise(done => setTimeout(done, 2000))]);
  auth.signOut();
}

function confirmDeleteAccount() {
  return confirmDeletion(async () => {
    clearTimeout(saveTimer);
    forgetUnsent();
    await sending;
    // Best effort: the account must go even if this one can't be read or deleted.
    await userDoc(currentUser.uid).collection('meta').doc('gamification').delete().catch(() => { });
    await deleteUserData(currentUser.uid, ['days']);
  });
}
closeOnBackdrop('deleteModal', closeDeleteModal);

// Earlier versions kept a copy of the last day here that nothing read.
['uid', 'date', 'day', 'profile'].forEach(k => localStorage.removeItem('HT_C_' + k));

/* ═══════════════════════════════════════════════════
   LOADING AND SAVING
   ═══════════════════════════════════════════════════ */
function dayRef(dateKey) { return userDoc(currentUser.uid).collection("days").doc(dateKey); }

// Every day from one date to another, by date, with what is not sent yet.
async function loadDays(from, to) {
  const id = firebase.firestore.FieldPath.documentId();
  const snap = await userDoc(currentUser.uid).collection("days").where(id, ">=", from).where(id, "<=", to).get();
  const days = Object.fromEntries(snap.docs.map(doc => [doc.id, { ...emptyDay(), ...doc.data() }]));
  for (const [date, change] of unsent) if (date >= from && date <= to) days[date] = mergeDay(change, days[date] || emptyDay(), date);
  return days;
}

/* A day can be changed in two places: on two devices, or here while offline,
   without even having seen what is stored. So a change is kept as the day
   before (base) and after (mine), and only the difference goes into what is
   stored by then. It is on the device until the server has it. */

const isMap = x => !!x && typeof x === 'object' && !Array.isArray(x);
const inOrder = x => (isMap(x) ? Object.fromEntries(Object.keys(x).sort().map(k => [k, inOrder(x[k])])) : Array.isArray(x) ? x.map(inOrder) : x);
const isSame = (a, b) => JSON.stringify(inOrder(a)) === JSON.stringify(inOrder(b));
const copyOf = x => JSON.parse(JSON.stringify(x));

// A list by id. Old entries without one go by content, and by how many alike.
function byId(list) {
  const items = {}, alike = {};
  for (const item of list) {
    const key = item?.id || JSON.stringify(item);
    alike[key] = (alike[key] || 0) + 1;
    items[alike[key] > 1 ? `${key} ${alike[key]}` : key] = item;
  }
  return items;
}

// `stored` with what changed from base to mine. Where both changed the same
// thing, mine stays.
function mergeChange(base, mine, stored) {
  if (mine === undefined || isSame(base, mine)) return stored;
  if (Array.isArray(mine) && Array.isArray(stored)) return Object.values(mergeChange(byId(Array.isArray(base) ? base : []), byId(mine), byId(stored)));
  if (!isMap(mine) || !isMap(stored)) return mine;
  const merged = { ...stored };
  for (const key of Object.keys(mine)) merged[key] = mergeChange(isMap(base) ? base[key] : undefined, mine[key], stored[key]);
  return merged;
}
function mergeDay({ base, mine }, stored, date) {
  const day = copyOf(mergeChange(base, mine, stored));
  day.rev = Math.max(num0(stored.rev), num0(mine.rev));
  recompute(day, date);
  return day;
}

const unsent = new Map(); // date → { base, mine }
const sent = new Map(); // date → the day as last stored from here
const unsentKey = (date, uid = currentUser.uid) => `HT_unsent_${uid}_${date}`;

function keepUnsent(date, change) {
  unsent.set(date, change);
  writeStored(unsentKey(date), change);
}
function dropUnsent(date) {
  unsent.delete(date);
  localStorage.removeItem(unsentKey(date));
}
// What this user changed here and closed the app before it was sent.
function findUnsent() {
  const prefix = unsentKey('');
  for (const key of Object.keys(localStorage)) {
    const change = key.startsWith(prefix) && readStored(key);
    if (change?.base && change.mine) unsent.set(key.slice(prefix.length), change);
  }
}
function forgetUnsent() { [...unsent.keys()].forEach(dropUnsent); }

let saveTimer = null, sending = Promise.resolve();

// Sends what waits, one change after the other: after a short pause, so a burst
// of taps is one write, and at once before another day opens or the app goes away.
function sendUnsent() {
  clearTimeout(saveTimer);
  if (!unsent.size) return sending;
  return sending = sending.then(async () => {
    const user = currentUser;
    for (const date of [...unsent.keys()]) {
      if (!user || currentUser !== user || navigator.onLine === false) return;
      try { await sendChange(user, date); } catch (e) {
        console.error("Not saved yet:", e.code || e.message);
        saveTimer = setTimeout(sendUnsent, 30000);
        return;
      }
    }
  });
}

async function sendChange(user, date) {
  const change = unsent.get(date), ref = userDoc(user.uid).collection("days").doc(date);
  if (!change) return;
  const day = await db.runTransaction(async tx => {
    const doc = await tx.get(ref);
    const merged = mergeDay(change, { ...emptyDay(), ...(doc.exists && doc.data()) }, date);
    tx.set(ref, merged, { merge: true });
    return merged;
  });
  ref.get().catch(() => { }); // a transaction leaves the offline copy as it was
  if (currentUser !== user) { localStorage.removeItem(unsentKey(date, user.uid)); return; }
  sent.set(date, day);

  const newer = unsent.get(date);
  if (newer !== change) { // changed again meanwhile: that is still to go
    if (newer?.base === change.base) {
      keepUnsent(date, { base: change.mine, mine: newer.mine });
      if (date === selectedDate) dayBase = change.mine;
    }
    return sendChange(user, date);
  }
  dropUnsent(date);
  if (date !== selectedDate || !dayData) return;
  const isNews = !isSame(day, dayData); // from another device
  dayData = copyOf(day);
  dayBase = day;
  _wkPut(date, computeTotals(day).cal);
  // Not under somebody's fingers: what they are typing would go.
  if (isNews && !document.activeElement?.matches('#tabContent :is(input, textarea, select)')) render();
}

window.addEventListener('online', sendUnsent);

// The day being fetched. The screen, selectedDate and dayData stay on the old
// day until the new one is here, so an edit in between lands on the day it shows.
let openingDate = null;
let dayBase = null; // dayData before the changes that are not sent yet

async function loadDay(date = selectedDate) {
  sendUnsent();
  sent.delete(date);
  openingDate = date;
  const shown = dayData, rev = shown?.rev;
  let stored = null, isCopy = false;
  try {
    const doc = await dayRef(date).get();
    stored = { ...emptyDay(), ...(doc.exists && doc.data()) };
    isCopy = doc.metadata.fromCache;
  } catch (e) { console.error(e); }
  if (openingDate !== date) return; // moved on to another day, or signed out
  openingDate = null;
  if (sent.has(date)) { stored = sent.get(date); isCopy = false; } // sent after the read began
  // Refreshing the day on screen: keep it if it was edited meanwhile, or if the
  // fetch failed.
  if (date === selectedDate && dayData && (!stored || dayData !== shown || dayData.rev !== rev)) return;
  let change = unsent.get(date);
  if (change && stored && !isCopy) {
    change = { base: stored, mine: mergeDay(change, stored, date) };
    keepUnsent(date, change);
  }
  selectedDate = date;
  dayData = copyOf(change?.mine || stored || emptyDay());
  dayBase = change?.base || stored || emptyDay(); // never edited, so not a copy
  _wkPut(selectedDate, computeTotals(dayData).cal);
  render();
}

function shiftDate(dir) { return loadDay(addDays(openingDate || selectedDate, dir)); }

function saveDay() {
  dayData.rev = (dayData.rev || 0) + 1;
  dayData.updatedAt = new Date().toISOString();
  recompute();
  _wkPut(selectedDate, computeTotals(dayData).cal);
  if (currentUser) {
    keepUnsent(selectedDate, { base: dayBase, mine: copyOf(dayData) });
    clearTimeout(saveTimer);
    saveTimer = setTimeout(sendUnsent, 600);
  }
  // Gamification hook — no-op when disabled or module not ready
  try { window.HTGam?.onDaySaved(dayData, selectedDate, htGamContext()); } catch (e) { /* never block save */ }
}

function commitDay(message) {
  saveDay();
  render();
  if (message) toast(message);
}

// Not awaited anywhere: offline, the promise waits for the network, although the
// change is already stored on the device.
function saveUser(fields) {
  return userDoc(currentUser.uid).set(fields, { merge: true })
    .catch(err => toast('Save failed: ' + err.message, 'error'));
}

document.addEventListener('visibilitychange', () => {
  sendUnsent();
  if (document.visibilityState !== 'hidden') _ntfCheck();
});
window.addEventListener('pagehide', sendUnsent);

// Nutrition context for the gamification module (goal XP, auto-challenges).
function htGamContext() {
  try {
    const t = computeTotals(dayData), calT = getCalTargetFor(selectedDate);
    const foods = activeItems(dayData.foods);
    const mealP = {};
    foods.forEach(f => { mealP[f.meal] = (mealP[f.meal] || 0) + num0(f.protein); });
    const hours = foods.map(f => new Date(f.addedAt).getHours()).filter(h => isFinite(h)).sort((a, b) => a - b);
    return {
      totals: t,
      targets: { cal: calT, protein: TARGETS.protein, carbs: TARGETS.carbs, fat: TARGETS.fat },
      mealProtein: mealP,
      snackCount: foods.filter(f => f.meal === 'Snack').length,
      steps: num0(dayData.steps), sleepHours: num0(dayData.sleep?.hours),
      hungerCount: activeItems(dayData.hungerLogs || []).length,
      firstMealHour: hours.length ? hours[0] : null,
      nowHour: getISTHour(), isPast: selectedDate < todayStr()
    };
  } catch (_) { return null; }
}

/* ═══════════════════════════════════════════════════
   INIT + NAV
   ═══════════════════════════════════════════════════ */
// Resolves once today is on screen.
function startApp() {
  showApp(true);
  findUnsent();
  refreshWeekCache(); // fire-and-forget: fills the weekly-budget cache
  _ntfUpdateBellBadge();
  _ntfCheck();
  initGamification();
  return loadDay(todayStr());
}

async function initGamification() {
  if (!window.HTGam) return;
  try {
    await window.HTGam.init({ firebaseDb: db, uid: currentUser.uid, enabled: userProfile.mode === 'gamified' });
    renderGamificationMounts();
  } catch (e) { console.warn('Gamification init failed (non-fatal):', e); }
}

async function setGameMode(mode) {
  if (!userProfile || userProfile.mode === mode) return;
  userProfile.mode = mode;
  saveUser({ profile: { mode } });
  if (window.HTGam?.isReady()) window.HTGam.setEnabled(mode === 'gamified');
  else await initGamification();
  toast(mode === 'gamified' ? '🎮 Gamified mode on' : 'Vanilla mode on');
  if (isProfileOpen()) openProfileModal(); // its gamification sections come and go
  else renderGamificationMounts();
}

function renderGamificationMounts() {
  const hudEl = document.getElementById('htgamHud');
  const wallEl = document.getElementById('htgamTrophyWall');
  const dailyEl = document.getElementById('htgamDailyChallenges');
  if (!window.HTGam || !window.HTGam.isEnabled()) {
    if (hudEl) hudEl.innerHTML = '';
    if (wallEl) wallEl.innerHTML = '';
    if (dailyEl) dailyEl.innerHTML = '';
    return;
  }
  if (hudEl) window.HTGam.renderHud(hudEl);
  if (wallEl) window.HTGam.renderTrophyWall(wallEl);
  if (dailyEl) window.HTGam.renderDailyChallenges(dailyEl, selectedDate);
}

// ── Profile helpers ──
function getDefaultProfile() {
  return {
    height: 162,
    weight: 0, // initial weight from onboarding
    gender: '', // male, female, nonbinary
    weightGoal: 'lose', // gain, lose, maintain, recompose
    weightGoalRate: 0.5, // kg per week (lose/gain)
    gainRate: 0.3, // kg per week (gain)
    recomposeMusclePct: 30, // target skeletal muscle % (recompose)
    exerciseGoal: 5, // days per week
    trackNutrition: true,
    trackExercise: true,
    trackWellness: true,
    trackSkincare: true,
    trackHaircare: true,
    trackTrends: true,
    aestheticTargets: {}, // { swRatio, whRatio, weight, bodyFat, waist, skeletalMuscle, visceralFat }
    customSkincare: null, // null = use defaults (legacy), [] = user-defined list
    customHaircare: null, // null = use defaults (legacy), [] = user-defined list
    customSupplements: null, // null = use defaults (legacy), [] = user-defined list
    calRamp: null, // { start:'YYYY-MM-DD', days:14, startPct:1.18 } — ease-in calorie ramp
    onboardingComplete: false,
    mode: 'vanilla' // vanilla or gamified
  };
}

function saveProfile() {
  userProfile = collectProfileForm();
  saveUser({ profile: userProfile });
  toast("Profile saved", "success");
  closeProfileModal();
  render();
}

// Skincare, haircare and supplements: the user's own list, or the built-in one
// until they change it. Accounts from before lists could be edited have none.
const BUILT_IN_LISTS = { customSkincare: SKINCARE_TASKS, customHaircare: HAIRCARE_TASKS, customSupplements: SUPPLEMENTS };
function userList(field) {
  return Array.isArray(userProfile?.[field]) ? userProfile[field] : BUILT_IN_LISTS[field];
}
function getUserSkincare() { return userList('customSkincare'); }
function getUserHaircare(dayNum) { return userList('customHaircare').filter(t => !t.days?.length || t.days.includes(dayNum)); }
function getUserSupplements() { return userList('customSupplements'); }

// Is a supplement scheduled for this date? Daily by default; `everyDays:N` uses a
// stable epoch-day cadence (so alternate-day items land on a fixed rhythm), and
// `monthlyDay:D` fires on that calendar date. Drives the day's supplement checklist.
function isSupplementDue(s, dateKey) {
  if (!s) return true;
  const d = atNoon(dateKey || todayStr());
  if (num0(s.monthlyDay) > 0) return d.getDate() === s.monthlyDay;
  if (num0(s.everyDays) > 1) return Math.floor(d.getTime() / 86400000) % s.everyDays === 0;
  return true; // daily
}
function getSupplementsForDay(dateKey) {
  return getUserSupplements().filter(s => isSupplementDue(s, dateKey || selectedDate));
}

// Ease-in ramp control (profile modal). days=0 turns it off.
function startCalRamp(days, startPct) {
  if (!userProfile) return;
  userProfile.calRamp = days ? { start: todayStr(), days, startPct } : null;
  saveUser({ profile: { calRamp: userProfile.calRamp } });
  toast(days ? `Ease-in ramp on: ${days} days, starting ${getCalTargetFor(todayStr())} kcal today` : 'Ramp off — back to real targets');
  openProfileModal(); render();
}

function saveList(field, list, message) {
  userProfile[field] = list;
  saveUser({ profile: { [field]: list } });
  render();
  if (isProfileOpen()) openProfileModal();
  if (message) toast(message);
}
function removeFromList(field, id) { saveList(field, userList(field).filter(x => x.id !== id)); }

function addSkincareTask() {
  const label = document.getElementById('scNewLabel').value.trim();
  if (!label) { toast('Enter a step name', 'warn'); return; }
  const amPm = document.getElementById('scNewAmPm').value;
  const freq = document.getElementById('scNewFreq').value;
  saveList('customSkincare', [...getUserSkincare(), { id: genId('sc'), label: `${amPm.toUpperCase()}: ${label}`, amPm, freq, req: true }], 'Step added');
}
function addHaircareTask() {
  const label = document.getElementById('hcNewLabel').value.trim();
  if (!label) { toast('Enter a step name', 'warn'); return; }
  const days = Array.from(document.querySelectorAll('.hcDayCb:checked'), box => +box.value);
  saveList('customHaircare', [...userList('customHaircare'), { id: genId('hc'), label, days }], 'Step added');
}
function addSupplement(inputId) {
  const name = document.getElementById(inputId).value.trim();
  if (!name) { toast('Enter supplement name', 'warn'); return; }
  saveList('customSupplements', [...getUserSupplements(), { id: genId('supp'), name, freq: 'daily', icon: 'pill', micros: {} }], 'Supplement added');
}

// ── Pull-to-refresh ──
(() => {
  const HIDDEN = 'translateX(-50%) translateY(-100%)';
  const ptr = document.getElementById("ptrIndicator");
  let startY = null;

  document.addEventListener("touchstart", e => {
    startY = dayData && window.scrollY === 0 && e.touches.length === 1 ? e.touches[0].clientY : null;
  }, { passive: true });

  document.addEventListener("touchmove", e => {
    if (startY === null) return;
    const dy = e.touches[0].clientY - startY;
    if (dy > 10 && dy < 150) {
      ptr.style.transform = `translateX(-50%) translateY(${Math.min(dy - 20, 40)}px)`;
      ptr.classList.add("visible");
    }
  }, { passive: true });

  document.addEventListener("touchend", async e => {
    if (startY === null) return;
    const pulled = e.changedTouches[0].clientY - startY > 80;
    startY = null;
    if (pulled) {
      ptr.classList.add("refreshing");
      ptr.style.transform = 'translateX(-50%) translateY(30px)';
      await loadDay();
      toast("Refreshed", "success");
    }
    ptr.classList.remove("visible", "refreshing");
    ptr.style.transform = HIDDEN;
  }, { passive: true });
})();

// Debug/E2E hook: drive closure state without auth (harmless in production)
function __htSetState(opts = {}) {
  if (opts.date) selectedDate = opts.date;
  if (opts.tab) currentTab = opts.tab;
  if (opts.freshDay) dayData = emptyDay();
  if (opts.profile !== undefined) userProfile = opts.profile;
  if (opts.hungerLogs) dayData.hungerLogs = opts.hungerLogs;
  if (opts.foods) dayData.foods = opts.foods;
  if (opts.weekCache !== undefined) { _wkCache = opts.weekCache; _wkSave(); }
  if (opts.ramp !== undefined) { userProfile = { ...(userProfile || getDefaultProfile()), calRamp: opts.ramp }; }
  render();
}
function __htDay() { return dayData; }
// Read-only access to closure constants (tests/debugging only)
function __htConst(name) {
  return ({ MEAL_PLAN, PREP_GUIDE, RESCUE_FOODS, MEAL_CLOCK, DAY_START_HOUR, TARGETS, MICROS })[name];
}

function switchTab(tab) {
  currentTab = tab;
  if (tab === 'fuel') refreshWeekCache(); // self-throttled, no await
  document.querySelectorAll(".nav-item").forEach(n => n.classList.toggle("active", n.dataset.tab === tab));
  document.body.className = document.body.className.replace(/\btab-\w+\b/g, '').trim();
  document.body.classList.add('tab-' + tab);
  render();
}

/* ═══════════════════════════════════════════════════
   ACTIONS
   ═══════════════════════════════════════════════════ */
// Everything logged is soft-deleted, so a delete on one device survives a merge
// with another. addItem and dropItems only change dayData; commitDay saves it.
function addItem(list, prefix, item) {
  const entry = { id: genId(prefix), ...item, ts: Date.now(), deletedAt: "" };
  dayData[list] = [...(dayData[list] || []), entry];
  return entry;
}
function dropItems(list, matches) {
  const deletedAt = new Date().toISOString();
  dayData[list] = (dayData[list] || []).map(x => matches(x) ? { ...x, deletedAt } : x);
}

function pushFood(food) {
  const entry = { ...food, id: genId("food"), addedAt: new Date().toISOString(), deletedAt: "" };
  dayData.foods = [...(dayData.foods || []), entry];
  return entry;
}
function addFood(food, note) {
  const entry = pushFood(food);
  commitDay(`✓ ${food.name}${note ? ' · ' + note : ''}`);
  return entry;
}
function removeFood(id) {
  if (!confirm("Remove this food?")) return;
  dropItems('foods', f => f.id === id);
  commitDay("Removed");
}
function addWater(ml) {
  addItem('waterLogs', 'w', { ml: num0(ml) });
  commitDay("+" + ml + "ml water");
}
function removeLog(list, id) {
  dropItems(list, x => x.id === id);
  commitDay();
}
function toggleSupp(id) {
  // Older days logged a ticked supplement as a food; drop it or it counts twice.
  dropItems('foods', f => f.suppId === id);
  toggleCheck('supplementChecks', id);
}
// Toggle a workout slot by index: unchecking clears every variant of the slot;
// checking marks the currently selected equipment mode's variant
function toggleExerciseSlot(i) {
  const wo = getWorkoutPlan()[dow(selectedDate)];
  const std = wo && wo.exercises[i];
  if (!std) return;
  const doneLabel = exDoneLabel(std);
  if (doneLabel) {
    exSlotLabels(std).forEach(l => { if (lwwGet(dayData.exerciseChecks, l)) dayData.exerciseChecks = lwwSet(dayData.exerciseChecks, l, false); });
  } else {
    dayData.exerciseChecks = lwwSet(dayData.exerciseChecks, exVariant(std, getEquipMode()).label, true);
  }
  commitDay();
}
// Offline form-cue popup for a workout slot (ⓘ icon)
function showExTip(i) {
  const std = getWorkoutPlan()[dow(selectedDate)]?.exercises[i];
  if (!std) return;
  const shown = exDoneLabel(std) || exVariant(std, getEquipMode()).label;
  const t = exTip(shown) || exTip(std);
  if (!t) return;
  openModal(esc(t.name), `<div style="font-size:.66rem;color:var(--muted);margin-bottom:.6rem">${esc(shown)} · form guide (works offline)</div>`
    + t.tip.map(line => {
      const warn = /^avoid/i.test(line);
      return `<div style="display:flex;gap:.45rem;font-size:.76rem;line-height:1.5;margin-bottom:.45rem;${warn ? 'color:var(--warn)' : ''}">
      <span style="flex-shrink:0;margin-top:1px">${licon(warn ? 'alert-triangle' : 'check', 13)}</span><span>${esc(line)}</span></div>`;
    }).join(""));
}

// Weekly budget breakdown — opened from the pace chip. The ring target
// never moves; "practical today" is advisory, capped at ±200/day.
function openWeekModal() {
  const wb = getWeekBudget();
  const usedPct = wb.weekTarget ? clamp(wb.consumed / wb.weekTarget * 100, 0, 100) : 0;
  const over = wb.consumed > wb.weekTarget;
  const dayNames = ["M", "T", "W", "T", "F", "S", "S"];
  const cellsHtml = wb.cells.map((x, i) => {
    let bg = "var(--ring-track)", label = "–";
    if (x.cal != null && !x.isFuture && x.cal > 0) {
      const d = x.cal - x.target, band = 0.10 * x.target;
      bg = Math.abs(d) <= band ? "var(--success)" : (d > 0 ? "var(--danger)" : "var(--blue)");
      label = String(x.cal);
    }
    return `<div style="flex:1;text-align:center">
      <div style="height:26px;border-radius:5px;background:${bg};opacity:${x.cal != null && x.cal > 0 && !x.isFuture ? '.85' : '.35'};${x.isToday ? 'outline:2px solid var(--accent);outline-offset:1px' : ''}"></div>
      <div style="font-size:.55rem;color:var(--muted);margin-top:.2rem">${dayNames[i]}</div>
      <div style="font-size:.52rem;color:var(--muted)">${label}</div>
    </div>`;
  }).join("");
  let copy;
  if (wb.partial && wb.completed === 0) {
    copy = "Week data unavailable offline — showing today only.";
  } else if (wb.bank < -50) {
    copy = `The week is ${-wb.bank} kcal over so far. Spread over ${wb.daysLeft} remaining day${wb.daysLeft > 1 ? 's' : ''} that's ${wb.adj}/day — your practical aim today is <b>${wb.adjustedToday}</b>. The ring still says ${wb.todayTarget}; one heavy day never lowers it by more than 200.`
      + (wb.carry < -10 ? ` The remaining ${-wb.carry} is forgiven — next week starts clean.` : "");
  } else if (wb.bank > 50) {
    copy = `You're ${wb.bank} kcal under for the week — banked. Practical room today: <b>${wb.adjustedToday}</b>. No need to "make up" for it; under-eating isn't the goal.`;
  } else {
    copy = `The week is balanced. Today's aim: <b>${wb.todayTarget}</b>.`;
  }
  openModal('This Week', `
      <div class="prog"><div class="prog-header"><span class="prog-label">Week used</span><span class="prog-val">${wb.consumed} / ${wb.weekTarget}</span></div>
        <div class="prog-track"><div class="prog-fill" style="width:${usedPct}%;background:${over ? "var(--danger)" : "var(--success)"}"></div></div></div>
      <div class="stats-row" style="margin:.6rem 0">
        <div class="stat-box"><div class="stat-val" style="color:${wb.bank >= 0 ? "var(--success)" : "var(--danger)"}">${wb.bank >= 0 ? "+" : ""}${wb.bank}</div><div class="stat-label">bank</div></div>
        <div class="stat-box"><div class="stat-val">${wb.adjustedToday}</div><div class="stat-label">practical today</div></div>
        <div class="stat-box"><div class="stat-val">${wb.daysLeft}</div><div class="stat-label">days left</div></div>
      </div>
      <div style="display:flex;gap:.3rem;margin-bottom:.7rem">${cellsHtml}</div>
      <div style="font-size:.72rem;line-height:1.55;color:var(--text)">${copy}</div>`);
}

/* ─── "I'm hungry" one-tap + rescue suggestions ─── */
function hungerTier(remaining) {
  if (remaining > 400) return 'plan';
  if (remaining >= 150) return 'protein';
  return 'volume'; // includes remaining < 0
}

// Next unlogged MEAL_PLAN meal whose clock slot isn't long past. A hunger rescue
// should offer a real, satiating plate — so skip the wake-up lime water and the
// pure-liquid shakes/milk (no fiber): "eat your next meal" means chewed food.
function nextPlannedMeal() {
  const plan = MEAL_PLAN[dow(selectedDate)];
  if (!plan) return null;
  const logged = new Set(activeItems(dayData.foods).map(f => f.name + '|' + f.meal));
  const h = getISTHourFloat();
  const left = plan.meals.filter(m => !logged.has(m.name + '|' + m.meal) && num0(m.cal) >= 50 && num0(m.fiber) > 0);
  if (!left.length) return null;
  return left.find(m => (MEAL_CLOCK[m.meal] ?? 24) >= h - 1.5) || left[0];
}

function rescueOptions(remaining, tier) {
  if (tier === 'volume') return RESCUE_FOODS.filter(f => f.tier === 'free');
  return RESCUE_FOODS
    .filter(f => f.cal <= Math.max(60, remaining) && (f.protein >= 5 || f.fiber >= 4))
    .sort((a, b) => ((b.protein + b.fiber) / b.cal) - ((a.protein + a.fiber) / a.cal))
    .slice(0, 6);
}

let _hungerLastId = null, _hungerTimer = null;
const lastHunger = () => activeItems(dayData.hungerLogs).find(x => x.id === _hungerLastId);

function logHunger(level) {
  if (selectedDate !== todayStr()) { toast('Only for today'); return; }
  _hungerLastId = addItem('hungerLogs', 'hg', { level: num0(level) || 2, resolvedWith: '' }).id;
  saveDay();
  openHungerModal();
}
function setHungerLevel(level) {
  const log = lastHunger();
  if (!log) return;
  log.level = level;
  saveDay();
  openHungerModal();
}
function removeHungerLog(id) {
  removeLog('hungerLogs', id);
  openHungerModal();
}
// Logs the food and notes on the hunger tap that this is what answered it.
function eatForHunger(food) {
  const log = lastHunger();
  if (log && !log.resolvedWith) log.resolvedWith = food.name;
  addFood({ ...food, micros: {} });
  closeModal();
}
function addRescueFood(id) {
  const { tier, icon, ...food } = RESCUE_FOODS.find(x => x.id === id);
  eatForHunger({ ...food, meal: inferMealFromTime(), fromRescue: true });
}
function addPlannedNow() {
  const meal = nextPlannedMeal();
  if (meal) eatForHunger({ ...meal, fromPlan: true });
}
function startHungerWait() {
  let s = 15 * 60;
  clearInterval(_hungerTimer);
  const tick = () => {
    const el = document.getElementById('hgWaitSpan');
    if (el && s > 0) {
      el.textContent = Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0') + ' — a craving usually fades before this hits zero';
      s--;
      return;
    }
    if (el) el.textContent = '15 min done — still hungry? Pick from the list above.';
    clearInterval(_hungerTimer);
  };
  _hungerTimer = setInterval(tick, 1000);
  tick();
}

function openHungerModal() {
  const t = computeTotals(dayData);
  const target = getCalTarget();
  const remaining = target - t.cal;
  const tier = hungerTier(remaining);
  const lvl = lastHunger()?.level || 2;
  const levelSeg = `<div class="equip-seg" style="margin-bottom:.7rem">${[[1, 'Peckish'], [2, 'Hungry'], [3, 'Ravenous']].map(([v, lbl]) =>
    `<button class="${lvl === v ? 'on' : ''}" onclick="setHungerLevel(${v})">${lbl}</button>`).join('')}</div>`;
  const head = remaining >= 0
    ? `You have <b>${remaining} kcal</b> left today.`
    : `You're <b>${-remaining} kcal</b> over today. Here's what's genuinely free —`;

  let body = '';
  if (tier === 'plan') {
    const m = nextPlannedMeal();
    body += m ? `<div style="font-size:.68rem;color:var(--muted);margin-bottom:.35rem">Plenty of room — eat your next planned meal:</div>
      <div class="plan-item" onclick="addPlannedNow()">
        <div><span class="plan-meal-tag">${esc(m.meal)}</span></div>
        <div class="plan-meal-name">${esc(m.name)}</div>
        <div class="plan-meal-desc">${esc(m.desc)}</div>
        <div class="plan-meal-macros"><span>${m.cal} kcal</span><span>P:${m.protein}g</span><span>F:${m.fiber}g fiber</span></div>
      </div>` : '';
    const backups = rescueOptions(remaining, 'protein').slice(0, 3);
    if (backups.length) body += `<div style="font-size:.68rem;color:var(--muted);margin:.5rem 0 .35rem">Or a quick bridge if the meal is far off:</div>`;
    body += backups.map(f => _rescueRow(f)).join('');
  } else if (tier === 'protein') {
    body += `<div style="font-size:.68rem;color:var(--muted);margin-bottom:.35rem">Protein and fiber hold hunger longest per kcal:</div>`;
    body += rescueOptions(remaining, tier).map(f => _rescueRow(f)).join('');
  } else {
    body += `<div style="font-size:.68rem;color:var(--muted);margin-bottom:.35rem">High-volume, near-free:</div>`;
    body += rescueOptions(remaining, tier).map(f => _rescueRow(f)).join('');
    body += `<div style="display:flex;gap:.4rem;margin-top:.6rem">
      <button class="food-btn food-btn-primary" style="flex:1" onclick="addWater(250)">+ 250 ml water</button>
      <button class="food-btn" style="flex:1" onclick="startHungerWait()">Wait 15 min</button>
    </div>
    <div id="hgWaitSpan" style="font-size:.68rem;color:var(--muted);text-align:center;margin-top:.4rem"></div>`;
  }

  const todayLogs = activeItems(dayData.hungerLogs || []);
  const logHtml = todayLogs.length ? `<div style="margin-top:.7rem;border-top:1px solid var(--border);padding-top:.5rem">
    ${todayLogs.map(l => `<div class="log-item"><span style="color:var(--muted)">${fmtTime(l.ts)}</span>
      <span>${['', 'Peckish', 'Hungry', 'Ravenous'][l.level] || 'Hungry'}${l.resolvedWith ? ` <span style="color:var(--muted)">→ ${esc(l.resolvedWith)}</span>` : ''}</span>
      <button class="log-del" onclick="removeHungerLog('${l.id}')">✕</button></div>`).join('')}</div>` : '';

  openModal('Hungry right now', `<div style="font-size:.76rem;margin-bottom:.6rem">${head}</div>${levelSeg}${body}${logHtml}`);
}
function _rescueRow(f) {
  return `<div class="plan-item" style="display:flex;align-items:center;gap:.6rem;padding:.5rem .7rem" onclick="addRescueFood('${f.id}')">
    <span style="color:var(--accent);display:inline-flex">${licon(f.icon, 15)}</span>
    <div style="flex:1;min-width:0"><div style="font-size:.74rem;font-weight:600">${esc(f.name)}</div>
    <div style="font-size:.62rem;color:var(--muted)">${esc(f.desc)}</div></div>
    <div style="font-size:.64rem;color:var(--muted);white-space:nowrap">${f.cal} kcal${f.protein >= 5 ? ` · ${f.protein}g P` : ''}${f.fiber >= 4 ? ` · ${f.fiber}g Fb` : ''}</div>
  </div>`;
}

function toggleCheck(kind, id) {
  dayData[kind] = lwwToggle(dayData[kind], id);
  commitDay();
}
function toggleDelight(id) {
  // Unticking the wildcard also forgets its name
  if (id === 'wildcard' && lwwGet(dayData.delightChecks, 'wildcard')) dayData.wildcardName = '';
  toggleCheck('delightChecks', id);
}

function saveSleep() {
  const hrs = parseFloat(document.getElementById("sleepHours")?.value) || 0;
  const bt = document.getElementById("sleepBed")?.value || "23:00";
  const wu = document.getElementById("sleepWake")?.value || "07:00";
  let h = hrs;
  if (!h) { const [bh, bm] = bt.split(":").map(Number); const [wh, wm] = wu.split(":").map(Number); let m = (wh * 60 + wm) - (bh * 60 + bm); if (m <= 0) m += 1440; h = Math.round(m / 60 * 10) / 10; }
  dayData.sleep = { bedtime: bt, wakeup: wu, hours: h };
  commitDay("Sleep saved");
}

function saveBody() {
  // Measurements the form doesn't show for this user keep what they had.
  const read = (key, id) => {
    const el = document.getElementById(id);
    if (!el) return dayData.body?.[key] ?? null;
    return parseFloat(el.value) > 0 ? round1(parseFloat(el.value)) : null;
  };
  dayData.body = {
    weight: read('weight', "bWeight"), bodyFat: read('bodyFat', "bBodyFat"), waist: read('waist', "bWaist"),
    shoulders: read('shoulders', "bShoulders"), hips: read('hips', "bHips"),
    skeletalMuscle: read('skeletalMuscle', "bSMM"), visceralFat: read('visceralFat', "bVisceral")
  };
  if (dayData.body.weight) localStorage.setItem("HT_LAST_WEIGHT", dayData.body.weight);
  commitDay("Body metrics saved");
}

function addStepEntry() {
  const steps = Math.round(num0(document.getElementById("stepsInput").value));
  if (steps <= 0) { toast("Enter steps"); return; }
  addItem('stepLogs', 'step', { steps });
  commitDay("Steps added");
}

// Activity outside a workout counts as NEAT, not exercise.
const isNeatActivity = text => /walk|step|clean|chore|vacuum|garden|sweep|mop/i.test(text);
async function addCustomExercise() {
  const text = document.getElementById("cxText").value.trim();
  let kcal = Math.round(num0(document.getElementById("cxKcal").value));
  if (!text) { toast("Enter exercise"); return; }

  let note = "Exercise added";
  if (!kcal) {
    toast("Estimating kcal...");
    try {
      const est = await fetchLLM(`Exercise: ${text}`, `You estimate calories burned for exercises. The user weighs ${dayData.body?.weight || 70}kg. Provide a realistic, conservative estimate without exaggerating (e.g. walking is only ~3-4 kcal/min). Reply ONLY with a JSON object containing a single key "kcal". Example: {"kcal": 150}`);
      kcal = Math.round(num0(est.kcal));
      note = `Added, about ${kcal} kcal`;
    } catch (e) {
      console.error("Exercise estimation failed", e);
      note = "Added without kcal: the estimate failed";
    }
  }
  addItem('customExercises', 'cx', { text, kcal, isNeat: isNeatActivity(text) });
  commitDay(note);
}

function saveWildcard() {
  dayData.wildcardName = document.getElementById("wildcardInput").value.trim();
  if (dayData.wildcardName) dayData.delightChecks = lwwSet(dayData.delightChecks, 'wildcard', true);
  commitDay("Wildcard saved");
}

/* ═══════════════════════════════════════════════════
   MODALS
   ═══════════════════════════════════════════════════ */
// Shows a dialog; the ✕ and a tap beside it close it. Title and body are HTML.
function openModal(title, body, { into = 'modalContainer', className = '', close = closeModal } = {}) {
  const container = document.getElementById(into);
  container.innerHTML = `<div class="modal-overlay ${className}"><div class="modal">
    <div class="modal-head"><div class="modal-title">${title}</div><button class="modal-close" aria-label="Close">✕</button></div>
    <div class="modal-body">${body}</div></div></div>`;
  container.onclick = e => { if (e.target.matches('.modal-overlay, .modal-close')) close(); };
  refreshIcons();
}
function closeModal() { document.getElementById("modalContainer").innerHTML = ""; }

const isLogged = meal => activeItems(dayData.foods).some(f => f.name === meal.name && f.meal === meal.meal);

function openPlanModal() {
  const plan = MEAL_PLAN[dow(selectedDate)];
  const items = plan.meals.map((m, i) => {
    const added = isLogged(m);
    return `<div class="plan-item ${added ? "added" : ""}" ${added ? "" : `onclick="addFromPlan(${i})"`}>
    <div><span class="plan-meal-tag">${m.meal}</span>${added ? '<span style="float:right;color:var(--success);font-size:.6rem;font-weight:600">✓ added</span>' : ''}</div>
    <div class="plan-meal-name">${m.name}</div>
    <div class="plan-meal-desc">${m.desc}</div>
    <div class="plan-meal-macros"><span>${m.cal} kcal</span><span>P:${m.protein}g</span><span>C:${m.carbs}g</span><span>F:${m.fat}g</span></div>
  </div>`;
  }).join("");
  const prepHtml = PREP_GUIDE.map(s => `
    <div style="margin-bottom:.5rem"><div style="font-size:.68rem;font-weight:600;color:var(--accent);margin-bottom:.2rem">${s.title}</div>
    ${s.items.map(i => `<div style="font-size:.66rem;color:var(--muted);line-height:1.5;padding-left:.7rem;position:relative"><span style="position:absolute;left:0">·</span>${i}</div>`).join("")}</div>`).join("");
  openModal(`${plan.label} · ${plan.tag}`, `
  <details style="margin-bottom:.6rem;border:1px solid var(--border);border-radius:6px;padding:.5rem .7rem">
    <summary style="font-size:.7rem;font-weight:600;cursor:pointer;color:var(--text)">🍳 Weekly batch-prep guide <span style="color:var(--muted);font-weight:400">(cook 2×, eat all week)</span></summary>
    <div style="margin-top:.5rem">${prepHtml}</div>
  </details>
  ${items}<button class="btn-primary" style="width:100%;margin-top:.5rem" onclick="addAllPlan()">Add all remaining</button>`);
}

// Logged at once with the plan's own numbers; the micronutrients follow when the
// AI answers, if the meal is still on the day being shown.
async function addFromPlan(i) {
  const meal = MEAL_PLAN[dow(selectedDate)].meals[i];
  closeModal();
  const { id } = addFood({ ...meal, fromPlan: true, micros: {} });
  try {
    const { micros } = await estimateMicros(`${meal.name} ${meal.desc}`, meal);
    const entry = activeItems(dayData?.foods).find(f => f.id === id);
    if (!entry || !micros) return;
    entry.micros = micros;
    commitDay();
  } catch (e) { console.warn("Micro estimation failed", e); }
}

function addAllPlan() {
  const left = MEAL_PLAN[dow(selectedDate)].meals.filter(m => !isLogged(m));
  closeModal();
  if (!left.length) return;
  left.forEach(m => pushFood({ ...m, fromPlan: true }));
  commitDay(`✓ ${left.length} planned meal${left.length > 1 ? 's' : ''} added`);
}

/* ─── Add or edit a food ─── */
let editingFood = null, foodPhoto = null, foodPhotoMode = 'meal'; // or 'label'

function editFood(id) {
  const food = activeItems(dayData.foods).find(f => f.id === id);
  if (food) openFoodModal(food);
}

function openFoodModal(food = null) {
  editingFood = food;
  foodPhoto = null;
  foodPhotoMode = 'meal';
  const meals = ['Breakfast', 'Mid-Morning', 'Lunch', 'Afternoon', 'Dinner', 'Before Bed', 'Snack'];
  const meal = food?.meal || inferMealFromTime();
  const macro = (id, key, label) => `<input class="text-input" id="${id}" type="number" placeholder="${label}" value="${food?.[key] || ''}">`;
  openModal(food ? 'Edit Food' : 'Add Custom Food', `
    <div id="cfRecentDishes" style="display:none;margin-bottom:.8rem;padding-bottom:.6rem;border-bottom:1px solid var(--border)"></div>
    <div class="custom-grid">
      <input class="text-input custom-full" id="cfName" placeholder="Name (e.g. Chicken biryani)*" value="${esc(food?.name)}">
      <label class="check-item custom-full" style="padding:0;margin:0;"><input type="checkbox" id="cfIsRecipe" onchange="toggleRecipeMode(this.checked)"><span>Ingredients list / Recipe</span></label>
      <textarea class="text-input custom-full" id="cfDesc" placeholder="Description / portion" rows="2" style="resize:vertical">${esc(food?.desc)}</textarea>
      <select class="text-input custom-full" id="cfMeal">${meals.map(m => `<option${m === meal ? ' selected' : ''}>${m}</option>`).join('')}</select>
    </div>
    <div style="display:flex;gap:.5rem;margin: .5rem 0;" id="cfMacroInputs">
      ${macro('cfCal', 'cal', 'kcal')}${macro('cfPro', 'protein', 'Pro')}${macro('cfCarb', 'carbs', 'Carb')}${macro('cfFat', 'fat', 'Fat')}${macro('cfFib', 'fiber', 'Fib')}
    </div>
    <div style="font-size:.68rem;color:var(--muted);margin-bottom:.6rem;line-height:1.4">Leave macros blank to let AI estimate everything from name/portion.</div>
    <div style="display:flex;gap:.5rem;margin-bottom:.5rem">
      <button id="cfModeMeal" class="filter-btn active" onclick="pickFoodPhoto('meal')" style="flex:1;font-size:.78rem;padding:.5rem .6rem">🍽 Meal</button>
      <button id="cfModeLabel" class="filter-btn" onclick="pickFoodPhoto('label')" style="flex:1;font-size:.78rem;padding:.5rem .6rem">🏷 Label</button>
      <input type="file" id="cfPhotoUpload" accept="image/*" style="display:none" onchange="loadFoodPhoto(this)">
    </div>
    <div id="cfPortionRow" style="display:none;margin-bottom:.5rem">
      <input class="text-input" id="cfPortion" placeholder="Portion (e.g. 250ml, 40g, 2 scoops)">
      <div style="font-size:.65rem;color:var(--muted);margin-top:.25rem">For labels: enter your actual portion to scale the extracted values.</div>
    </div>
    <div id="cfPhotoPreview" style="display:none;margin-bottom:.5rem;border-radius:8px;overflow:hidden;border:1px solid var(--border);position:relative">
      <img id="cfPhotoImg" style="width:100%;display:block;max-height:150px;object-fit:cover;">
      <button onclick="clearFoodPhoto()" style="position:absolute;top:5px;right:5px;background:rgba(0,0,0,.5);color:#fff;border:none;border-radius:50%;width:24px;height:24px;cursor:pointer">✕</button>
    </div>
    <button class="btn-primary" id="cfBtn" style="width:100%" onclick="saveFood()">${food ? 'Save Changes' : 'Add Food'}</button>`);
  if (!food) showRecentFoods();
}

let recentFoods = [];

// Offers what was eaten yesterday and the day before, minus today's.
async function showRecentFoods() {
  if (!currentUser) return;
  const box = document.getElementById('cfRecentDishes');
  const nameOf = f => String(f.name).toLowerCase().trim();
  const days = await Promise.all([-1, -2].map(n => dayRef(addDays(todayStr(), n)).get().then(doc => doc.data(), () => null)));
  if (!box.isConnected) return; // closed meanwhile
  const seen = new Set(activeItems(dayData.foods).map(nameOf));
  recentFoods = days.flatMap(day => activeItems(day?.foods)).filter(f => !seen.has(nameOf(f)) && seen.add(nameOf(f))).slice(0, 10);
  if (!recentFoods.length) return;
  box.innerHTML = `<details open><summary style="font-size:.68rem;color:var(--muted);text-transform:uppercase;letter-spacing:.05em;margin-bottom:.4rem;font-weight:600;cursor:pointer;list-style:none;display:flex;align-items:center;gap:.3rem"><span>Recent</span><span style="margin-left:auto;font-size:.6rem;opacity:.6">${recentFoods.length}</span></summary><div style="max-height:200px;overflow-y:auto">
    ${recentFoods.map((f, i) => `<div class="food-item" style="cursor:pointer;margin-bottom:.25rem" onclick="readdRecentFood(${i})">
      <div class="food-icon">${licon(MEAL_ICONS[f.meal] || 'utensils', 13)}</div>
      <div class="food-info"><div class="food-name" style="font-size:.75rem">${esc(f.name)}</div>
        <div class="food-meta">${esc(f.meal)} · ${Math.round(num0(f.cal))} kcal · P:${Math.round(num0(f.protein))}g</div></div>
      <div style="font-size:.65rem;color:var(--accent);font-weight:600">+ add</div>
    </div>`).join('')}</div></details>`;
  box.style.display = 'block';
  refreshIcons();
}

function readdRecentFood(i) {
  const { name, desc = '', meal, cal, protein, carbs, fat, fiber = 0, micros = {}, estimated = false } = recentFoods[i];
  addFood({ name, desc, meal, cal, protein, carbs, fat, fiber, micros, estimated });
  closeModal();
}

function toggleRecipeMode(on) {
  const desc = document.getElementById('cfDesc');
  document.getElementById('cfMacroInputs').style.display = on ? 'none' : 'flex';
  desc.placeholder = on ? "e.g.\n200g chicken breast\n1 tbsp olive oil\n100g white rice\n1 tsp ghee" : "Description / portion";
  desc.rows = on ? 5 : 2;
}

function setFoodPhotoMode(mode) {
  foodPhotoMode = mode;
  document.getElementById('cfModeMeal').classList.toggle('active', mode === 'meal');
  document.getElementById('cfModeLabel').classList.toggle('active', mode === 'label');
  document.getElementById('cfPortionRow').style.display = mode === 'label' ? 'block' : 'none';
}
function pickFoodPhoto(mode) {
  setFoodPhotoMode(mode);
  document.getElementById('cfPhotoUpload').click();
}
async function loadFoodPhoto(input) {
  const photo = await readPhoto(input);
  if (!photo || !input.isConnected) return;
  foodPhoto = photo;
  document.getElementById('cfPhotoImg').src = photo;
  document.getElementById('cfPhotoPreview').style.display = 'block';
}
function clearFoodPhoto() {
  foodPhoto = null;
  document.getElementById('cfPhotoPreview').style.display = 'none';
  setFoodPhotoMode('meal');
}

// The first photo in a file input, small enough to send. Empties the input, so
// the same photo can be picked again.
async function readPhoto(input) {
  const file = input.files[0];
  input.value = '';
  if (!file) return null;
  try { return await shrinkPhoto(file, 1600); } catch (e) { toast(e.message, 'error'); return null; }
}

async function saveFood() {
  const field = id => document.getElementById(id).value.trim();
  const button = document.getElementById("cfBtn");
  const editing = editingFood, photo = foodPhoto;
  const name = field('cfName'), desc = field('cfDesc'), meal = field('cfMeal');
  const isRecipe = document.getElementById('cfIsRecipe').checked;
  const typed = { cal: num0(field('cfCal')), protein: num0(field('cfPro')), carbs: num0(field('cfCarb')), fat: num0(field('cfFat')), fiber: num0(field('cfFib')) };
  const hasMacros = !photo && !isRecipe && !hasNoMacros(typed);
  if (!photo && !isRecipe && !name) { toast("Enter a name"); return; }
  if (!photo && isRecipe && !desc) { toast("Enter ingredients", "warn"); return; }

  const label = button.textContent;
  const showStatus = text => { button.textContent = text; };
  button.disabled = true;
  showStatus("Estimating...");
  if (hasMacros && !typed.cal) typed.cal = Math.round(typed.protein * 4 + typed.carbs * 4 + typed.fat * 9);

  let found; // { cal, protein, …, micros, note } and any name or desc read from the photo
  try {
    if (photo) found = await foodFromPhoto({ name, desc, photo, isLabel: foodPhotoMode === 'label', portion: field('cfPortion') }, showStatus);
    else if (isRecipe) found = await foodFromRecipe(name, desc, showStatus);
    else if (hasMacros) found = { ...typed, ...await microsFor(name, desc, typed), estimated: false };
    else found = await foodFromName(name, desc, showStatus);
  } catch (e) {
    console.error("Estimation failed", e);
    if (!hasMacros) {
      toast("The AI estimate failed. Try again, or enter the macros yourself.", "error");
      button.textContent = label;
      button.disabled = false;
      return;
    }
    found = { ...typed, estimated: false, note: 'without micros' };
  }

  const { note, ...data } = found;
  const food = { micros: {}, estimated: true, desc, ...data, name: name || data.name || 'Recipe', meal };
  if (editing) {
    dayData.foods = dayData.foods.map(f => f.id === editing.id ? { ...f, ...food } : f);
    commitDay(`Updated: ${food.name}${note ? ' · ' + note : ''}`);
  } else addFood(food, note);
  if (button.isConnected) closeModal();
}

/* ─── What the AI is asked about food ─── */
const MACROS = ['cal', 'protein', 'carbs', 'fat', 'fiber'];
const MACROS_JSON = MACROS.map(k => `"${k}":number`).join(',');
const MICROS_JSON = `"micros":{${MICROS.map(m => `"${m.key}":number`).join(',')}}`;
const FOOD_JSON = `{"name":string,${MACROS_JSON},${MICROS_JSON}}`;

const hasNoMacros = f => !['cal', 'protein', 'carbs', 'fat'].some(k => num0(f?.[k]) > 0);

// The macros of a food, times `factor`, as whole kcal and tenths of a gram.
function macrosOf(food, factor = 1) {
  return Object.fromEntries(MACROS.map(k => [k, k === 'cal' ? Math.round(num0(food?.[k]) * factor) : round1(num0(food?.[k]) * factor)]));
}
// Total of [macros per 100 g, grams] pairs.
function sumPer100g(parts) {
  const total = {};
  MACROS.forEach(k => { total[k] = parts.reduce((sum, [food, grams]) => sum + num0(food[k]) * grams / 100, 0); });
  return total;
}
const macroLine = f => `${f.cal}kcal, P:${f.protein}g, C:${f.carbs}g, F:${f.fat}g`;

function estimateMicros(food, macros) {
  return fetchLLM(`Food: ${food}. Macros: ${macroLine(macros)}.`,
    `You are a nutrition estimator for Indian foods. You MUST estimate realistic non-zero micronutrients based on the food name and macros. Reply ONLY with JSON: {"fiber":number,${MICROS_JSON}}`);
}

// Asks for a whole food, and once more if the answer is all zeros.
async function estimateFood(prompt, system) {
  const ask = () => fetchLLM(prompt, `${system} All values must be realistic and non-zero where applicable. Reply ONLY with JSON: ${FOOD_JSON}`);
  let est = await ask();
  if (hasNoMacros(est)) est = await ask();
  if (hasNoMacros(est)) throw new Error('No macros in the estimate');
  return { ...macrosOf(est), micros: est.micros || {} };
}

// Macros typed by the user: only the fiber they left out and the micros are asked.
async function microsFor(name, desc, typed) {
  const noMicros = est => !Object.values(est?.micros || {}).some(v => num0(v) > 0);
  let est = await estimateMicros(`${name} ${desc}`, typed);
  if (noMicros(est)) est = await estimateMicros(`${name} ${desc}`, typed);
  return { fiber: typed.fiber || num0(est.fiber), micros: est.micros || {}, note: 'micros estimated' };
}

async function foodFromName(name, desc, showStatus) {
  let est = await estimateFood(`Food: ${name} ${desc}. Assume 1 standard Indian serving size. Include all macros (protein, carbs, fat) — carbs should account for any sauce, gravy, onions, spices, or starchy components.`,
    'You are a nutrition estimator for Indian foods. Estimate ALL macros (cal, protein, carbs, fat), fiber, and micronutrients for a standard serving. Carbs must include starchy components, sauces, and gravies.');
  showStatus("Validating...");
  try {
    est = await estimateFood(`I estimated nutrition for "${name}": ${macroLine(est)}, fiber:${est.fiber}g. Does this look accurate for a typical Indian serving? If any value is clearly wrong (e.g. zero carbs for a rice dish, unrealistically high protein), correct it. Otherwise return the same values unchanged.`,
      'You are a nutrition fact-checker for Indian foods. Validate or correct the given estimate.');
  } catch (e) { console.warn('Validation pass failed, keeping the first estimate:', e.message); }
  return { ...est, note: 'AI estimate' };
}

async function foodFromRecipe(name, desc, showStatus) {
  const lines = desc.split('\n').map(l => l.trim()).filter(Boolean);
  if (/\d/.test(desc)) {
    showStatus("Looking up ingredients...");
    return estimateFromIngredients(lines, name);
  }
  const est = await estimateFood(`Recipe/Ingredients:\n${desc}${name ? '\nDish name: ' + name : ''}`,
    'You are a recipe/food nutrition analyzer for Indian foods. Given ingredients or a dish description, estimate the TOTAL macros and micronutrients for the entire prepared dish (1 standard Indian serving).');
  return { ...est, note: 'AI estimate' };
}

async function foodFromPhoto(input, showStatus) {
  try {
    return await (input.isLabel ? foodFromLabel : foodFromMealPhoto)(input, showStatus);
  } catch (e) { console.warn("Photo analysis failed:", e.message); }
  const { name, desc } = input;
  if (!name && !desc) throw new Error("Image analysis unavailable. Please add a food name.");
  showStatus("Estimating (text)...");
  const est = await estimateFood(`Food: ${name} ${desc}. Assume 1 standard Indian serving.`, 'You are a nutrition estimator for Indian foods. Estimate ALL macros and micros.');
  return { name: 'Food from photo', ...est, desc: desc || 'From photo', note: 'from the text, the photo failed' };
}

// Reads the printed values, then scales them from the label's serving to the user's.
async function foodFromLabel({ desc, photo, portion }, showStatus) {
  showStatus("Reading label...");
  const label = await fetchVisionLLM('Extract ALL nutrition values exactly as shown on this label. Include the serving size. Do not estimate — read the exact printed values.',
    `You are a nutrition label OCR expert. Extract the exact macro values from the nutrition label in this image. Also extract the serving size shown on the label. Reply ONLY with this JSON: {"name":string,"servingSize":string,"servingSizeG":number,${MACROS_JSON},${MICROS_JSON}}`, photo);
  if (hasNoMacros(label)) throw new Error('No values on the label');
  const grams = portion && label.servingSizeG > 0 ? parseAmount(portion)?.grams : 0;
  const factor = grams > 0 ? grams / label.servingSizeG : 1;
  return {
    name: label.name || 'Label food',
    ...macrosOf(label, factor),
    micros: Object.fromEntries(Object.entries(label.micros || {}).map(([k, v]) => [k, round1(num0(v) * factor)])),
    desc: desc || `Label (${label.servingSize || ''}${portion ? ' → ' + portion : ''})`,
    estimated: false,
    note: factor === 1 ? 'label scanned' : `label scaled to ${portion}`
  };
}

// What is on the plate and how much of it, then the macros per 100 g of each.
async function foodFromMealPhoto({ name, desc, photo }, showStatus) {
  showStatus("Identifying foods...");
  const seen = await fetchVisionLLM('List every food item you can see in this image with an estimated weight in grams.',
    'You are a food recognition expert. Identify every distinct food item visible in this image and estimate its weight in grams. Reply ONLY with JSON: {"items":[{"name":string,"weightG":number}]}', photo);
  const items = seen?.items || [];
  if (!items.length) throw new Error('No food seen');

  showStatus("Estimating macros...");
  const { items: per100g = [] } = await fetchLLM(`Provide macros per 100g for each of these foods: ${items.map(it => it.name).join(', ')}`,
    `You are a nutrition database. For each food item in the list, in the same order, provide macros per 100g. Reply ONLY with JSON: {"items":[{"name":string,${MACROS_JSON}}]}`);
  const nameOf = x => String(x.name).toLowerCase();
  const macros = macrosOf(sumPer100g(items.map((it, i) => [per100g.find(x => nameOf(x) === nameOf(it)) || per100g[i] || {}, it.weightG || 100])));
  if (!macros.cal) throw new Error('No macros for the foods seen');

  const listed = items.map(it => `${it.name} ~${it.weightG}g`).join(', ');
  const est = await estimateMicros(name || listed, macros).catch(() => null);
  return { name: items.map(it => it.name).join(' + '), ...macros, micros: est?.micros || {}, desc: desc || listed, note: 'meal analysed' };
}

/* ═══════════════════════════════════════════════════
   PROFILE MODAL
   ═══════════════════════════════════════════════════ */
function openProfileModal() {
  openModal('My Profile', renderProfileModal(), { into: 'profileModalContainer', className: 'profile-modal', close: closeProfileModal });
  renderGamificationMounts();
}
function closeProfileModal() { document.getElementById("profileModalContainer").innerHTML = ""; }
const isProfileOpen = () => !!document.querySelector('#profileModalContainer .modal-overlay');

function collectProfileForm() {
  const prev = userProfile || {};
  const number = (id, fallback) => parseFloat(document.getElementById(id)?.value) || fallback;
  const picked = (name, fallback) => document.querySelector(`input[name="${name}"]:checked`)?.value || fallback;
  const ticked = id => document.getElementById(id).checked;
  const targets = { ...prev.aestheticTargets };
  if (document.getElementById("profAesSW")) targets.swRatio = number("profAesSW", 1.6);
  if (document.getElementById("profAesWH")) targets.whRatio = number("profAesWH", 0.70);
  // What the form doesn't show (lists, ramp, weight, mode) stays as it was.
  return {
    ...getDefaultProfile(),
    ...prev,
    height: number("profHeight", DEFAULT_HEIGHT_CM),
    gender: picked("profGender", prev.gender || 'male'),
    weightGoal: picked("profWeightGoal", 'lose'),
    weightGoalRate: number("profWeightRate", 0.5),
    gainRate: number("profGainRate", 0.3),
    recomposeMusclePct: number("profMusclePct", 30),
    exerciseGoal: num0(document.getElementById("profExGoal").value),
    trackNutrition: ticked("profTrackNut"),
    trackExercise: ticked("profTrackEx"),
    trackWellness: ticked("profTrackWell"),
    trackSkincare: ticked("profTrackSkin"),
    trackHaircare: ticked("profTrackHair"),
    trackTrends: ticked("profTrackTrends"),
    aestheticTargets: targets,
    onboardingComplete: true
  };
}

// One radio choice drawn as a row; `extra` is HTML at its right-hand side.
function radioOption(name, value, label, chosen, { extra = '', style = '', onchange = '' } = {}) {
  return `<label class="profile-option" style="${style}">
          <input type="radio" name="${name}" value="${value}" ${chosen === value ? 'checked' : ''} onchange="${onchange}"> ${label}${extra}
        </label>`;
}
function trackChip(id, icon, label, on) {
  return `<label class="profile-chip"><input type="checkbox" id="${id}" ${on ? 'checked' : ''} style="display:none"> ${licon(icon)} ${label}</label>`;
}

function renderProfileModal() {
  const p = userProfile || getDefaultProfile();
  const g = p.gender || 'male';
  const at = p.aestheticTargets || {};
  const amount = (id, value, step, unit) => `<div style="margin-left:auto;display:flex;align-items:center;gap:.3rem">
            <input type="number" id="${id}" value="${value}" step="${step}" class="profile-inline-input" onclick="event.stopPropagation()"> <span style="font-size:.68rem;color:var(--muted)">${unit}</span>
          </div>`;

  // Build aesthetic targets section based on gender
  let aesHtml = '';
  if (g === 'male' || g === 'nonbinary') {
    aesHtml += `<div class="form-row" style="margin-top:.4rem"><div class="form-field"><label>Target S:W Ratio</label><input type="number" id="profAesSW" value="${at.swRatio || 1.6}" step="0.05" class="profile-inline-input" style="width:100%"></div></div>`;
  }
  if (g === 'female' || g === 'nonbinary') {
    aesHtml += `<div class="form-row" style="margin-top:.4rem"><div class="form-field"><label>Target W:H Ratio</label><input type="number" id="profAesWH" value="${at.whRatio || 0.70}" step="0.01" class="profile-inline-input" style="width:100%"></div></div>`;
  }

  return `
      <div class="profile-section">
        <div class="profile-section-title">${licon('ruler')} Measurements</div>
        <div class="form-row">
          <div class="form-field"><label>Height (cm)</label>
            <input type="number" id="profHeight" value="${p.height}" class="profile-inline-input" style="width:100%">
          </div>
        </div>
      </div>

      <div class="profile-section">
        <div class="profile-section-title">${licon('user')} Gender</div>
        <div style="display:flex;gap:.3rem;flex-wrap:wrap">
          ${[['male', 'Male'], ['female', 'Female'], ['nonbinary', 'Non-binary']].map(([value, label]) =>
    radioOption('profGender', value, label, g, { style: 'flex:1;min-width:70px;justify-content:center' })).join('')}
        </div>
      </div>

      <div class="profile-section">
        <div class="profile-section-title">${licon('target')} Weight Goal</div>
        ${radioOption('profWeightGoal', 'lose', 'Lose', p.weightGoal, { extra: amount('profWeightRate', p.weightGoalRate, 0.1, 'kg / wk') })}
        ${radioOption('profWeightGoal', 'maintain', 'Maintain', p.weightGoal)}
        ${radioOption('profWeightGoal', 'gain', 'Gain', p.weightGoal, { extra: amount('profGainRate', p.gainRate || 0.3, 0.1, 'kg / wk') })}
        ${radioOption('profWeightGoal', 'recompose', 'Recompose', p.weightGoal, { extra: amount('profMusclePct', p.recomposeMusclePct || 30, 1, '% muscle') })}
      </div>

      <div class="profile-section">
        <div class="profile-section-title">${licon('activity')} Exercise Goal</div>
        <div style="display:flex;align-items:center;gap:.6rem;padding:.4rem 0">
          <input type="range" id="profExGoal" min="0" max="7" value="${p.exerciseGoal}" style="flex:1;accent-color:var(--accent)" oninput="document.getElementById('profExGoalVal').textContent=this.value">
          <span style="font-size:.78rem;font-weight:600"><span id="profExGoalVal">${p.exerciseGoal}</span> days/week</span>
        </div>
      </div>

      <div class="profile-section">
        <div class="profile-section-title">${licon('layout-dashboard')} Want to Track</div>
        <div style="display:flex;flex-wrap:wrap;gap:.3rem">
          ${trackChip('profTrackNut', 'apple', 'Nutrition', p.trackNutrition)}
          ${trackChip('profTrackEx', 'dumbbell', 'Exercise', p.trackExercise)}
          ${trackChip('profTrackWell', 'heart-pulse', 'Wellness', p.trackWellness)}
          ${trackChip('profTrackSkin', 'sparkles', 'Skincare', p.trackSkincare)}
          ${trackChip('profTrackHair', 'wind', 'Haircare', p.trackHaircare)}
          ${trackChip('profTrackTrends', 'trending-up', 'Trends', p.trackTrends)}
        </div>
        ${aesHtml}
      </div>

      <div class="profile-section">
        <div class="profile-section-title">${licon('trending-down')} Ease-In Calorie Ramp</div>
        <div style="font-size:.66rem;color:var(--muted);margin-bottom:.4rem">Coming back after eating freely? Start ~18% above target and step down weekly — avoids the restrict-binge whiplash.</div>
        <div class="equip-seg">
          <button class="${!p.calRamp ? 'on' : ''}" onclick="startCalRamp(0)">Off</button>
          <button class="${p.calRamp && p.calRamp.days === 10 ? 'on' : ''}" onclick="startCalRamp(10, 1.15)">10 days</button>
          <button class="${p.calRamp && p.calRamp.days === 14 ? 'on' : ''}" onclick="startCalRamp(14, 1.18)">14 days</button>
        </div>
        ${(() => {
          if (!p.calRamp || !p.calRamp.start) return '';
          const f = rampFactorFor(todayStr());
          if (f <= 1) return `<div style="font-size:.66rem;color:var(--muted);margin-top:.35rem">Ramp finished — you're at your real target.</div>`;
          const wk = weeksBetween(p.calRamp.start, todayStr()) + 1;
          const end = atNoon(addDays(p.calRamp.start, p.calRamp.days || 14));
          return `<div style="font-size:.66rem;color:var(--warn);margin-top:.35rem">Active: week ${wk} · today ${getCalTargetFor(todayStr())} kcal · ends ${end.toLocaleDateString("en-IN", { day: "numeric", month: "short" })}</div>`;
        })()}
      </div>

      <div class="profile-section">
        <div class="profile-section-title">${licon('gamepad-2')} App Mode</div>
        <div class="mode-toggle-wrap">
          <div class="mode-toggle" id="modeToggle" data-mode="${p.mode || 'vanilla'}" onclick="
            const t=this;const m=t.dataset.mode==='vanilla'?'gamified':'vanilla';
            t.dataset.mode=m;
            t.querySelector('.mode-knob').style.transform=m==='gamified'?'translateX(calc(100% + 2px))':'';
            t.querySelector('.mode-label-left').style.opacity=m==='vanilla'?'1':'0.45';
            t.querySelector('.mode-label-right').style.opacity=m==='gamified'?'1':'0.45';
            setGameMode(m);
          ">
            <span class="mode-label-left" style="opacity:${p.mode === 'gamified' ? '0.45' : '1'}">${licon('layout-dashboard', 13)} Vanilla</span>
            <div class="mode-knob" style="transform:${p.mode === 'gamified' ? 'translateX(calc(100% + 2px))' : ''}"></div>
            <span class="mode-label-right" style="opacity:${p.mode === 'gamified' ? '1' : '0.45'}">${licon('sword', 13)} Gamified</span>
          </div>
        </div>
        ${p.mode === 'gamified' ? `
          <div id="htgamHud" style="margin-top:10px"></div>
          <div style="margin-top:14px;font-size:12px;opacity:.7">Today&rsquo;s challenges</div>
          <div id="htgamDailyChallenges" style="margin-top:6px"></div>
          <div style="margin-top:14px;font-size:12px;opacity:.7">Trophy Wall</div>
          <div id="htgamTrophyWall" style="margin-top:6px"></div>
        ` : ''}
      </div>

      <div class="profile-section">
        <div class="profile-section-title">${licon('pill')} Supplements</div>
        ${(() => {
          const suppItems = getUserSupplements();
          if (!suppItems.length) return `<div style="font-size:.75rem;color:var(--muted);padding:.3rem 0">No supplements yet</div>`;
          return suppItems.map(s => `<div style="display:flex;align-items:center;gap:.4rem;padding:.3rem 0;border-bottom:1px solid var(--border)">
            <span style="font-size:.78rem;flex:1">${esc(s.name)}</span>
            <button class="log-del" onclick="removeFromList('customSupplements','${s.id}')">✕</button>
          </div>`).join('');
        })()}
        <div class="form-row form-row-btn" style="margin-top:.5rem">
          <div class="form-field"><input type="text" id="profSuppName" placeholder="New supplement name" style="width:100%"></div>
          <button class="btn-primary" style="height:2.4rem;white-space:nowrap" onclick="addSupplement('profSuppName')">Add</button>
        </div>
      </div>

      <button class="btn-primary" style="width:100%;padding:.7rem;margin-top:.5rem" onclick="saveProfile()">Save</button>

      <div class="danger-zone" style="margin-top:2rem">
        <button class="btn-secondary" style="width:100%;margin-bottom:.5rem" onclick="signOut()">Sign Out</button>
        <button class="delete-btn" style="width:100%" onclick="closeProfileModal();openDeleteModal()">Delete Account & Data</button>
      </div>

    </div>
  </div></div>`;
}


/* ═══════════════════════════════════════════════════
   RENDER ENGINE
   ═══════════════════════════════════════════════════ */
/* ═══════════════════════════════════════════════════
   IN-APP NUDGES — dismissible reminders shown on open
   Each rule: when(ctx) decides if it applies right now; body(ctx) is the
   message. Only shown for today, in #nudgeBar above the tab content, and a
   dismissal (✕) is remembered for the rest of the day. Add a rule here and it
   just works — the bar re-evaluates on every render. Kept separate from the
   opt-in OS notification engine below (this needs no permission, fires on open).
   ═══════════════════════════════════════════════════ */
const NUDGES = [
  {
    id: 'sleep', icon: 'moon', tone: 'info', title: 'Time to wind down',
    when: c => c.h >= 23 || c.h < 5,
    body: () => 'It’s late — wrap up and aim for 7–8h of sleep before your next shift.'
  },
  {
    id: 'water', icon: 'droplets', tone: 'warn', title: 'Drink some water',
    when: c => c.h >= 11 && c.h <= 24 && c.waterDeficitMl >= 700,
    body: c => `You're about ${c.waterBehindGlasses} glass${c.waterBehindGlasses > 1 ? 'es' : ''} behind pace — ${(c.waterDeficitMl / 1000).toFixed(1)} L to catch up. Sip some now.`
  },
  {
    id: 'logmeals', icon: 'utensils', tone: 'info', title: 'Log your meals',
    when: c => c.h >= 14 && c.foods === 0,
    body: () => 'Nothing logged yet today — add your meals so the ring and pacing stay honest.'
  },
  {
    id: 'supps', icon: 'pill', tone: 'accent', title: 'Supplements due',
    when: c => c.h >= 12 && c.suppsDue > 0,
    body: c => `${c.suppsDue} supplement${c.suppsDue > 1 ? 's' : ''} scheduled today still unticked.`
  }
];

function nudgeCtx() {
  const h = getISTHourFloat();
  // Water expected-by-now over the waking window (DAY_START_HOUR → midnight).
  const frac = Math.max(0, Math.min(1, (h - DAY_START_HOUR) / (24 - DAY_START_HOUR)));
  const waterDeficitMl = Math.max(0, Math.round(TARGETS.water * frac - num0(dayData.water)));
  const suppsDue = getSupplementsForDay(selectedDate).filter(s => !lwwGet(dayData.supplementChecks, s.id)).length;
  return {
    h, waterDeficitMl, waterBehindGlasses: Math.max(1, Math.round(waterDeficitMl / 250)),
    foods: activeItems(dayData.foods).length, suppsDue
  };
}

const NUDGE_DISMISS_KEY = 'HT_nudge_dismiss';
function _nudgeDismissed() {
  const saved = readStored(NUDGE_DISMISS_KEY);
  return saved?.date === todayStr() ? saved.ids : [];
}
function dismissNudge(id) {
  writeStored(NUDGE_DISMISS_KEY, { date: todayStr(), ids: [..._nudgeDismissed(), id] });
  renderNudgeBar();
}

function evalNudges() {
  if (!dayData || selectedDate !== todayStr()) return [];
  const c = nudgeCtx();
  const dismissed = new Set(_nudgeDismissed());
  return NUDGES.filter(n => !dismissed.has(n.id) && n.when(c))
    .map(n => ({ id: n.id, icon: n.icon, tone: n.tone, title: n.title, text: n.body(c) }));
}

function renderNudgeBar() {
  const bar = document.getElementById('nudgeBar');
  if (!bar) return;
  bar.innerHTML = evalNudges().map(n => `
    <div class="nudge ${n.tone === 'warn' ? 'warn' : n.tone === 'info' ? 'info' : ''}">
      <span class="nudge-icon">${licon(n.icon, 16)}</span>
      <div class="nudge-body"><div class="nudge-title">${esc(n.title)}</div><div class="nudge-text">${esc(n.text)}</div></div>
      <button class="nudge-close" onclick="dismissNudge('${n.id}')" aria-label="Dismiss">✕</button>
    </div>`).join('');
  refreshIcons();
}

function render() {
  if (!dayData) return; // still loading
  recompute();
  const isToday = selectedDate === todayStr();
  document.getElementById("dateLabel").textContent = isToday ? "Today · " + fmtDate(selectedDate) : fmtDate(selectedDate);
  const content = document.getElementById("tabContent");
  if (currentTab === "fuel") content.innerHTML = renderFuel();
  else if (currentTab === "move") content.innerHTML = renderMove();
  else if (currentTab === "well") content.innerHTML = renderBody();
  else if (currentTab === "care") {
    content.innerHTML = renderCare();
    setTimeout(() => { const c = document.getElementById("chatMessages"); if (c) c.scrollTop = c.scrollHeight; }, 50);
  }
  else if (currentTab === "stats") loadStats();
  renderNudgeBar();
  refreshIcons();
}

/* ─── FUEL TAB ─── */
function renderFuel() {
  const t = computeTotals(dayData);
  const calTarget = getCalTarget();
  const calPct = (t.cal / calTarget) * 100;
  const remaining = calTarget - t.cal;
  const pace = getPaceState();
  const wb = getWeekBudget();
  const burned = dayData.calBurned || 0;
  const bmrEstimate = getBMR(dayData.body?.weight || parseFloat(localStorage.getItem("HT_LAST_WEIGHT")) || 57, dayData.body?.bodyFat || 15);
  const net = t.cal > 0 ? Math.round(t.cal - bmrEstimate - burned) : 0;
  const totalMacro = (t.protein + t.carbs + t.fat) || 1;
  // Show the diary in meal-time order (Breakfast → … → Before Bed), then by
  // log time within a slot, so it reads top-to-bottom through the day.
  const mealSort = m => (MEAL_CLOCK[m] != null ? MEAL_CLOCK[m] : 24);
  const foods = activeItems(dayData.foods).slice()
    .sort((a, b) => (mealSort(a.meal) - mealSort(b.meal)) || (num0(a.ts) - num0(b.ts)));
  const waterMl = num0(dayData.water);
  const waterPct = (waterMl / TARGETS.water) * 100;

  const foodList = foods.length === 0 ? `<div class="empty-state"><div class="empty-icon">${licon('utensils', 24)}</div>No foods logged yet</div>` :
    foods.map(f => `<div class="food-item" style="cursor:pointer" onclick="editFood('${f.id}')">
    <div class="food-icon">${licon(MEAL_ICONS[f.meal] || 'utensils', 13)}</div>
    <div class="food-info"><div class="food-name">${esc(f.name)}${f.estimated ? ' <span style="color:var(--muted);font-size:.58rem">AI</span>' : ""}</div>
      <div class="food-meta">${esc(f.meal)} · P:${Math.round(num0(f.protein))}g C:${Math.round(num0(f.carbs))}g F:${Math.round(num0(f.fat))}g</div></div>
    <div class="food-cal">${Math.round(num0(f.cal))}</div>
    <button class="food-remove" onclick="event.stopPropagation();removeFood('${f.id}')">✕</button>
  </div>`).join("");

  const allSupps = getUserSupplements();
  const suppItems = getSupplementsForDay(selectedDate); // only what's due today
  let suppList = suppItems.map(s => {
    const taken = lwwGet(dayData.supplementChecks, s.id);
    return `<div class="supp-item ${taken ? "taken" : ""}" onclick="toggleSupp('${s.id}')">
    <span class="supp-icon">${licon(s.icon || 'pill')}</span><span class="supp-name">${esc(s.name)}</span>
    <span class="supp-freq">${esc(s.freq)}</span><span class="supp-check">${taken ? "✓" : ""}</span><button class="log-del" onclick="event.stopPropagation();removeFromList('customSupplements','${s.id}')">✕</button>
    </div>`;
  }).join("");
  if (!allSupps.length) {
    suppList = `<div class="empty-state"><div class="empty-icon">${licon('pill', 24)}</div>No supplements — add yours below</div>`;
  } else if (!suppItems.length) {
    suppList = `<div class="empty-state"><div class="empty-icon">${licon('check-circle', 24)}</div>Nothing scheduled today</div>`;
  }

  // Micros
  const met = MICROS.filter(m => (t.micros[m.key] || 0) >= m.target).length;
  const microsHtml = MICROS.map(m => {
    const val = num0(t.micros[m.key]); const pct = m.target ? clamp(val / m.target * 100, 0, 100) : 0;
    return `<div class="prog"><div class="prog-header"><span class="prog-label">${m.label}</span><span class="prog-val">${Math.round(val)}/${m.target}${m.unit}</span></div>
    <div class="prog-track"><div class="prog-fill" style="width:${pct}%;background:var(--accent)"></div></div></div>`;
  }).join("");

  // Pacing chip: leading indicator, informative never shaming
  const paceMeta = {
    early: { col: "var(--muted)", txt: t.cal > 0 ? `${remaining} kcal left — the day is wide open` : `Before breakfast — ${calTarget} to play with` },
    none: { col: "var(--muted)", txt: `Nothing logged yet` },
    on: { col: "var(--success)", txt: `On pace · ${pace.actual} of ~${pace.expected} by now` },
    ahead: { col: "var(--warn)", txt: `${pace.delta} ahead of pace — go lighter from here` },
    behind: { col: "var(--blue)", txt: `${-(pace.delta || 0)} behind pace — you have room` }
  }[pace.state] || { col: "var(--muted)", txt: "" };
  const wkTag = wb.ok && wb.completed > 0 ? `week ${wb.bank >= 0 ? "+" : ""}${wb.bank}` : "week";
  const paceRow = pace.show ? `<div class="stats-row" style="margin-top:.5rem">
    <div class="stat-box" style="text-align:left;display:flex;align-items:center;gap:.4rem;cursor:pointer" onclick="openWeekModal()">
      <span style="color:${paceMeta.col};display:inline-flex">${licon('gauge', 13)}</span>
      <span style="font-size:.72rem;font-weight:600">${paceMeta.txt}</span>
      <span style="margin-left:auto;font-size:.6rem;color:var(--muted);display:inline-flex;align-items:center;gap:.1rem;white-space:nowrap">${wkTag} ${licon('chevron-right', 11)}</span>
    </div></div>` : "";
  const rampOn = rampFactorFor(selectedDate) > 1;
  const rampWk = rampOn ? weeksBetween(userProfile.calRamp.start, selectedDate) + 1 : 0;

  return `
  <div class="card">
    <div class="ring-wrap">
      <div class="ring-container" style="width:100px;height:100px">
        ${svgRing(calPct, 100, 7, t.cal > calTarget ? "var(--danger)" : "var(--accent)", pace.show ? pace.expectedPct : null)}
        <div class="ring-center"><div class="ring-big">${t.cal}</div><div class="ring-small">/ ${calTarget}${rampOn ? `<br><span style="font-size:.55rem;color:var(--warn)">ease-in wk ${rampWk}</span>` : ""}</div></div>
      </div>
      <div class="ring-info">
        <div class="prog"><div class="prog-header"><span class="prog-label">Protein</span><span class="prog-val" style="color:var(--accent)">${t.protein}/${TARGETS.protein}g</span></div>
          <div class="prog-track"><div class="prog-fill" style="width:${Math.min(100, t.protein / TARGETS.protein * 100)}%;background:var(--accent)"></div></div></div>
        <div class="prog"><div class="prog-header"><span class="prog-label">Carbs</span><span class="prog-val" style="color:var(--warn)">${t.carbs}/${TARGETS.carbs}g</span></div>
          <div class="prog-track"><div class="prog-fill" style="width:${Math.min(100, t.carbs / TARGETS.carbs * 100)}%;background:var(--warn)"></div></div></div>
        <div class="prog"><div class="prog-header"><span class="prog-label">Fats</span><span class="prog-val" style="color:var(--orange)">${t.fat}/${TARGETS.fat}g</span></div>
          <div class="prog-track"><div class="prog-fill" style="width:${Math.min(100, t.fat / TARGETS.fat * 100)}%;background:var(--orange)"></div></div></div>
        <div style="display:flex;height:10px;border-radius:5px;overflow:hidden;background:var(--ring-track);margin-top:.3rem">
          <div style="width:${t.protein / totalMacro * 100}%;background:var(--accent);transition:width .5s"></div>
          <div style="width:${t.carbs / totalMacro * 100}%;background:var(--warn);transition:width .5s"></div>
          <div style="width:${t.fat / totalMacro * 100}%;background:var(--orange);transition:width .5s"></div></div>
      </div>
    </div>
    ${paceRow}
    <div class="stats-row">
      <div class="stat-box"><div class="stat-val" style="color:${remaining >= 0 ? "var(--success)" : "var(--danger)"}">${remaining}</div><div class="stat-label">kcal left</div></div>
      <div class="stat-box"><div class="stat-val">${(() => { const fiberGoal = Math.round(14 * calTarget / 1000); const fiberLeft = Math.max(0, Math.round((fiberGoal - t.fiber) * 10) / 10); return fiberLeft + 'g'; })()}</div><div class="stat-label">fiber left</div></div>
      <div class="stat-box"><div class="stat-val" style="color:var(--success)">${burned}</div><div class="stat-label">burned</div></div>
      <div class="stat-box"><div class="stat-val">${net}</div><div class="stat-label">net</div></div>
    </div>
    <details class="micros-details"><summary><span>Micronutrients</span><span style="font-size:.75rem;font-weight:600;text-transform:none;letter-spacing:0">${met}/${MICROS.length} met</span></summary>
      <div class="micros-scroll">${microsHtml}</div></details>
  </div>
  <div class="card">
    <div class="card-title">${licon('utensils')} Food Log</div>
    <div class="food-actions">
      <button class="food-btn food-btn-primary" onclick="openPlanModal()">+ from plan</button>
      <button class="food-btn" onclick="openFoodModal()">+ custom</button>
      ${selectedDate === todayStr() ? `<button class="food-btn" onclick="logHunger()" style="display:inline-flex;align-items:center;gap:.25rem">${licon('flame', 12)} I'm hungry</button>` : ''}
    </div>
    ${foodList}
  </div>
  <div class="card">
    <div class="card-title">${licon('droplet')} Water</div>
    <div class="water-head"><span>${(waterMl / 1000).toFixed(1)} / ${(TARGETS.water / 1000).toFixed(1)} L</span><span class="water-amt">${Math.round(waterPct)}%</span></div>
    <div class="water-bar"><div class="water-fill" style="width:${Math.min(100, waterPct)}%"></div></div>
    <div style="display:flex;gap:.4rem;margin-top:.5rem;align-items:stretch">
      <button class="food-btn food-btn-primary" style="padding:.45rem .8rem;font-size:.78rem;white-space:nowrap;border-radius:8px" onclick="addWater(250)">+ 250 ml</button>
      <div style="flex:1;display:flex;align-items:center;border:1px solid var(--input-border);border-radius:8px;background:var(--input-bg);padding:0 .6rem;gap:.3rem">
        <input type="number" id="waterInlineInput" placeholder="ml" min="0" step="10" style="border:none;background:transparent;outline:none;font-family:var(--font);font-size:.8rem;color:var(--text);width:100%;padding:.45rem 0">
      </div>
      <button class="btn-secondary" style="padding:.45rem .8rem;font-size:.78rem;border-radius:8px;white-space:nowrap" onclick="const v=parseInt(document.getElementById('waterInlineInput').value)||0;if(v>0){addWater(v);document.getElementById('waterInlineInput').value=''}else{toast('Enter amount')}">Add</button>
    </div>
    ${activeItems(dayData.waterLogs).length ? `<div style="margin-top:.5rem">${activeItems(dayData.waterLogs).sort((a, b) => a.ts - b.ts).map(l =>
    `<div class="log-item"><span style="color:var(--muted)">${fmtTime(l.ts)}</span><span style="font-weight:600;color:var(--accent)">+${l.ml}ml</span><button class="log-del" onclick="removeLog('waterLogs','${l.id}')">✕</button></div>`
  ).join("")}</div>` : ""}
  </div>
  <div class="card">
    <div class="card-title">${licon('pill')} Supplements</div>
    ${suppList}
    <details style="margin-top:.5rem">
      <summary style="font-size:.72rem;color:var(--accent);cursor:pointer;font-weight:600">+ Add supplement</summary>
      <div class="form-row form-row-btn" style="margin-top:.4rem">
        <div class="form-field"><label>Name</label><input type="text" id="suppNewName" placeholder="e.g. Magnesium 400mg"></div>
        <button class="btn-primary" style="height:2.4rem" onclick="addSupplement('suppNewName')">Add</button>
      </div>
    </details>
  </div>`;
}

/* ─── MOVE TAB ─── */
function renderMove() {
  const dayNum = dow(selectedDate);
  const workout = getWorkoutPlan()[dayNum];
  const warmup = getWarmupPlan()[dayNum] || [];
  const cooldown = getCooldownPlan()[dayNum] || [];
  const steps = dayData.steps || 0;
  const stepLogs = activeItems(dayData.stepLogs || []).sort((a, b) => a.ts - b.ts);
  const customs = activeItems(dayData.customExercises || []).sort((a, b) => a.ts - b.ts);

  const exerciseCal = dayData.exerciseCal || 0;
  const neatCal = dayData.neatCal || 0;
  const exPct = exerciseCal / 400 * 100;
  const neatPct = neatCal / 600 * 100;

  const so = (k) => localStorage.getItem('HT_move_' + k) === '1';
  const sToggle = "localStorage.setItem('HT_move_'+ this.dataset.key, this.open?'1':'0')";

  // Warmup checklist
  const warmupDone = warmup.every(t => lwwGet(dayData.warmupChecks, t.id));
  const warmupHtml = warmup.map(t => {
    const on = lwwGet(dayData.warmupChecks, t.id);
    return `<div class="check-item" onclick="toggleCheck('warmupChecks','${t.id}')"><input type="checkbox" ${on ? "checked" : ""}><span style="${on ? 'text-decoration:line-through;opacity:.6' : ''}">${esc(t.label)}</span></div>`;
  }).join("");

  // Workout checklist — equipment-mode aware; a completed slot shows the
  // variant that was actually done, whatever mode is selected now
  const equipMode = getEquipMode();
  const hasVariants = workout && workout.exercises.some(ex => EXERCISE_VARIANTS[ex]);
    const equipSeg = hasVariants ? `<div class="equip-seg">${EQUIP_MODES.map(([k, lbl]) =>
    `<button class="${equipMode === k ? 'on' : ''}" onclick="setEquipMode('${k}')">${lbl}</button>`).join("")}</div>` : "";
  const workoutHtml = workout ? workout.exercises.map((std, i) => {
    const doneLabel = exDoneLabel(std);
    const display = doneLabel || exVariant(std, equipMode).label;
    const done = !!doneLabel;
    const tip = exTip(display) || exTip(std);
    return `<div class="check-item" onclick="toggleExerciseSlot(${i})"><input type="checkbox" ${done ? "checked" : ""}><span style="${done ? 'text-decoration:line-through;opacity:.6' : ''}">${esc(display)}</span>${tip ? `<button class="ex-info" onclick="event.stopPropagation();showExTip(${i})" aria-label="How to do this exercise">${licon('info', 14)}</button>` : ''}</div>`;
  }).join("") : `<div class="empty-state"><div class="empty-icon">${licon('coffee', 24)}</div>Rest and recover</div>`;

  // Cooldown checklist
  const cooldownDone = cooldown.every(t => lwwGet(dayData.cooldownChecks, t.id));
  const cooldownHtml = cooldown.map(t => {
    const on = lwwGet(dayData.cooldownChecks, t.id);
    return `<div class="check-item" onclick="toggleCheck('cooldownChecks','${t.id}')"><input type="checkbox" ${on ? "checked" : ""}><span style="${on ? 'text-decoration:line-through;opacity:.6' : ''}">${esc(t.label)}</span></div>`;
  }).join("");

  // Pelvic floor checklist
  const pfDone = PELVIC_EXERCISES.every(t => lwwGet(dayData.pelvicChecks, t.id));
  const pfHtml = PELVIC_EXERCISES.map(t => {
    const on = lwwGet(dayData.pelvicChecks, t.id);
    return `<div class="check-item" onclick="toggleCheck('pelvicChecks','${t.id}')"><input type="checkbox" ${on ? "checked" : ""}><span>${esc(t.label)}</span></div>`;
  }).join("");

  return `
  <div class="card" style="display:flex;justify-content:space-around;padding:1.2rem 0">
    <div class="ring-container" style="width:105px;height:105px">
      ${svgRing(exPct, 105, 8, "var(--accent)")}
      <div class="ring-center"><div class="ring-big">${Math.round(exerciseCal)}</div><div class="ring-small" style="font-size:0.58rem;margin-top:2px">/ 400<br>EXERCISE</div></div>
    </div>
    <div class="ring-container" style="width:105px;height:105px">
      ${svgRing(neatPct, 105, 8, "var(--blue)")}
      <div class="ring-center"><div class="ring-big">${Math.round(neatCal)}</div><div class="ring-small" style="font-size:0.58rem;margin-top:2px">/ 600<br>NEAT</div></div>
    </div>
  </div>
  <div class="card">
    <div class="card-title">${licon('footprints')} Steps & Activity</div>
    <div style="font-size:.78rem;margin-bottom:.4rem">Total: <b>${steps}</b> steps </div>
    <div class="form-row form-row-btn">
      <div class="form-field"><label>Add Steps</label><input type="number" id="stepsInput" placeholder="e.g. 3000"></div>
      <button class="btn-primary" style="height:2.4rem" onclick="addStepEntry()">Add</button>
    </div>
    ${stepLogs.map(l => `<div class="log-item"><span>+${l.steps} steps</span><span style="color:var(--muted);font-size:.65rem">${fmtTime(l.ts)}</span><button class="log-del" onclick="removeLog('stepLogs','${l.id}')">✕</button></div>`).join("")}
  </div>
  <div class="card">
    <details class="move-section" data-key="warmup" ${so('warmup') ? 'open' : ''} ontoggle="${sToggle}">
      <summary>${licon('flame')} Warmup ${warmupDone ? `<span style="margin-left:.3rem;color:var(--success)">${licon('check-circle', 14)}</span>` : ''}</summary>
      <div class="section-body">${warmupHtml}</div>
    </details>
  </div>
  <div class="card">
    <details class="move-section" data-key="workout" ${so('workout') ? 'open' : ''} ontoggle="${sToggle}">
      <summary>${licon('dumbbell')} ${workout ? esc(workout.name) : 'Rest Day'}</summary>
      <div class="section-body">${equipSeg}${workoutHtml}</div>
    </details>
  </div>
  <div class="card">
    <details class="move-section" data-key="cooldown" ${so('cooldown') ? 'open' : ''} ontoggle="${sToggle}">
      <summary>${licon('wind')} Cooldown ${cooldownDone ? `<span style="margin-left:.3rem;color:var(--success)">${licon('check-circle', 14)}</span>` : ''}</summary>
      <div class="section-body">${cooldownHtml}</div>
    </details>
  </div>
  <div class="card">
    <details class="move-section" data-key="pelvic" ${so('pelvic') ? 'open' : ''} ontoggle="${sToggle}">
      <summary>${licon('activity')} Pelvic Floor Training ${pfDone ? `<span style="margin-left:.3rem;color:var(--success)">${licon('check-circle', 14)}</span>` : ''}</summary>
      <div class="section-body">
        <div style="font-size:.68rem;color:var(--muted);margin-bottom:.4rem">3-4×/week · 6-8 min</div>
        ${pfHtml}
      </div>
    </details>
  </div>
  <div class="card">
    <div class="card-title">${licon('zap')} Custom Exercise</div>
    <div class="form-row form-row-btn">
      <div class="form-field" style="flex:2"><label>Description</label><input id="cxText" placeholder="e.g. 20 min swimming"></div>
      <div class="form-field" style="flex:1"><label>kcal</label><input type="number" id="cxKcal" placeholder="opt"></div>
      <button class="btn-primary" style="height:2.4rem" onclick="addCustomExercise()">Add</button>
    </div>
    ${customs.map(x => `<div class="log-item"><span>${esc(x.text)} <span style="color:var(--muted)">(${x.kcal || 0} kcal)</span></span><button class="log-del" onclick="removeLog('customExercises','${x.id}')">✕</button></div>`).join("")}
  </div>`;
}

/* ─── BODY TAB ─── */
function renderBody() {
  const so = (k) => localStorage.getItem('HT_move_' + k) === '1';
  const sToggle = "localStorage.setItem('HT_move_'+ this.dataset.key, this.open?'1':'0')";
  const b = dayData.body || {};
  const bmi = b.weight ? calcBMI(b.weight) : null;
  const gender = (userProfile || {}).gender || 'male';
  const swRatio = (b.shoulders && b.waist) ? (b.shoulders / b.waist) : null;
  const whRatio = (b.waist && b.hips) ? (b.waist / b.hips) : null;
  const h = dayData.sleep?.hours || 0;
  const sleepPct = h ? (h / TARGETS.sleep) * 100 : 0;

  // BMI label + colour
  const bmiCat = !bmi ? '' : bmi < 18.5 ? 'Underweight' : bmi < 25 ? 'Normal weight' : bmi < 30 ? 'Overweight' : 'Obese';
  const bmiCol = !bmi ? '' : bmi < 18.5 ? 'var(--blue)' : bmi < 25 ? 'var(--success)' : bmi < 30 ? 'var(--warn)' : 'var(--danger)';

  // S:W ratio label + colour (men / non-binary)
  const swCat = !swRatio ? '' : swRatio >= 1.5 ? 'Excellent' : swRatio >= 1.4 ? 'Good' : swRatio >= 1.3 ? 'Average' : 'Develop shoulders';
  const swCol = !swRatio ? '' : swRatio >= 1.4 ? 'var(--success)' : swRatio >= 1.3 ? 'var(--warn)' : 'var(--danger)';
  // W:H ratio label + colour (women / non-binary)
  const whCat = !whRatio ? '' : whRatio <= 0.75 ? 'Excellent' : whRatio <= 0.80 ? 'Good' : whRatio <= 0.85 ? 'Average' : 'Needs attention';
  const whCol = !whRatio ? '' : whRatio <= 0.75 ? 'var(--success)' : whRatio <= 0.80 ? 'var(--warn)' : 'var(--danger)';

  const showShoulders = gender === 'male' || gender === 'nonbinary';
  const showHips = gender === 'female' || gender === 'nonbinary';
  let ratioHtml = '';
  if (showShoulders && swRatio) {
    ratioHtml += `<div style="display:flex;align-items:center;justify-content:space-between;background:var(--input-bg);border:1px solid var(--border);border-radius:8px;padding:.4rem .75rem;margin-top:.5rem">
      <span style="font-size:.72rem;color:var(--muted)">Shoulder : Waist</span>
      <span style="font-size:1rem;font-weight:700;color:${swCol}">${swRatio.toFixed(2)}</span>
      <span style="font-size:.72rem;font-weight:600;color:${swCol}">${swCat}</span>
    </div>`;
  }
  if (showHips && whRatio) {
    ratioHtml += `<div style="display:flex;align-items:center;justify-content:space-between;background:var(--input-bg);border:1px solid var(--border);border-radius:8px;padding:.4rem .75rem;margin-top:.5rem">
      <span style="font-size:.72rem;color:var(--muted)">Waist : Hip</span>
      <span style="font-size:1rem;font-weight:700;color:${whCol}">${whRatio.toFixed(2)}</span>
      <span style="font-size:.72rem;font-weight:600;color:${whCol}">${whCat}</span>
    </div>`;
  }

  return `
  <div class="card">
    <div class="card-title">${licon('scale')} Weight (kg)</div>
    <div class="form-field" style="margin-bottom:.1rem"><input type="number" id="bWeight" step="0.1" value="${b.weight || ""}"></div>
    ${bmi ? `
    <div style="display:flex;align-items:center;justify-content:space-between;background:var(--input-bg);border:1px solid var(--border);border-radius:8px;padding:.4rem .75rem;margin-top:.4rem">
      <span style="font-size:.72rem;color:var(--muted)">BMI</span>
      <span style="font-size:1rem;font-weight:700;color:${bmiCol}">${bmi.toFixed(1)}</span>
      <span style="font-size:.72rem;font-weight:600;color:${bmiCol}">${bmiCat}</span>
    </div>` : ''}
    <details class="move-section" data-key="aes" ${so('aes') ? 'open' : ''} ontoggle="${sToggle}" style="margin-top:.7rem">
      <summary>${licon('ruler')} More Metrics</summary>
      <div class="section-body">
        <div class="custom-grid">
          <div class="form-field"><label>Body Fat %</label><input type="number" id="bBodyFat" step="0.1" value="${b.bodyFat || ""}"></div>
          <div class="form-field"><label>Waist (cm)</label><input type="number" id="bWaist" step="0.1" value="${b.waist || ""}"></div>
          ${showShoulders ? `<div class="form-field"><label>Shoulders (cm)</label><input type="number" id="bShoulders" step="0.1" value="${b.shoulders || ""}"></div>` : ''}
          ${showHips ? `<div class="form-field"><label>Hips (cm)</label><input type="number" id="bHips" step="0.1" value="${b.hips || ""}"></div>` : ''}
          <div class="form-field"><label>Skeletal Muscle (kg)</label><input type="number" id="bSMM" step="0.1" value="${b.skeletalMuscle || ""}"></div>
          <div class="form-field"><label>Visceral Fat Level</label><input type="number" id="bVisceral" step="0.1" value="${b.visceralFat || ""}"></div>
        </div>
        ${ratioHtml}
      </div>
    </details>
    <button class="btn-primary" style="width:100%;margin-top:.75rem" onclick="saveBody()">Save</button>
  </div>
  <div class="card">
    <div class="card-title">${licon('moon')} Sleep</div>
    <div class="water-head" style="margin-bottom:.2rem">
      <div>${h.toFixed(1)} / ${TARGETS.sleep.toFixed(1)} h</div>
      <div class="water-amt" style="color:var(--purple)">${Math.round(sleepPct)}%</div>
    </div>
    <div class="water-bar" style="margin-bottom:1rem">
      <div class="water-fill" style="width:${Math.min(100, Math.max(0, sleepPct))}%;background:linear-gradient(90deg, var(--purple), #a78bfa)"></div>
    </div>
    <div class="form-row form-row-btn" style="flex-wrap:nowrap">
      <div class="form-field"><label>Hours</label><input type="number" id="sleepHours" step="0.1" value="${h || ""}" placeholder="e.g. 7.5"></div>
      <div class="form-field"><label>Bedtime</label><input type="time" id="sleepBed" value="${dayData.sleep?.bedtime || "23:00"}"></div>
      <div class="form-field"><label>Wake</label><input type="time" id="sleepWake" value="${dayData.sleep?.wakeup || "07:00"}"></div>
    </div>
    <button class="btn-primary" style="width:100%;margin-top:.4rem;" onclick="saveSleep()">Save</button>
  </div>
  <div class="card">
    <div class="card-title">${licon('sparkles')} Nine Daily Delights</div>
    <div style="font-size:.68rem;color:var(--muted);margin-bottom:.5rem">Check off the moments that made today good</div>
    ${DELIGHTS.map(d => {
    const on = lwwGet(dayData.delightChecks, d.id);
    const name = d.id === "wildcard" ? (dayData.wildcardName || d.name) : d.name;
    return `<div class="delight-item ${on ? "checked" : ""}" onclick="toggleDelight('${d.id}')">
        <div class="delight-dot">${on ? "✓" : ""}</div>
        <span class="delight-emoji">${licon(d.icon)}</span>
        <span class="delight-name">${esc(name)}</span>
      </div>`;
  }).join("")}
    <div class="form-row" style="margin-top:.5rem">
      <div class="form-field"><label>Wildcard Name</label><input type="text" id="wildcardInput" value="${esc(dayData.wildcardName || "")}" placeholder="Your own delight..."></div>
      <button class="btn-secondary" onclick="saveWildcard()">Set</button>
    </div>
  </div>`;
}

/* ─── CARE TAB ─── */
function renderCare() {
  const scTasks = getUserSkincare();
  const scReq = scTasks.filter(t => t.req !== false);
  const scDone = scReq.length > 0 && scReq.every(t => lwwGet(dayData.skincareChecks, t.id));
  const hcTasks = getUserHaircare(dow(selectedDate));
  const hcDone = hcTasks.length > 0 && hcTasks.every(t => lwwGet(dayData.haircareChecks, t.id));
  const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

  return `
  <div class="card">
    <div class="card-title">${licon('droplets')} Skincare <span class="card-title-status" style="color:var(--success)">${scDone ? licon('check-circle', 14) : ""}</span></div>
    ${scTasks.length ? scTasks.map(t => {
    const on = lwwGet(dayData.skincareChecks, t.id);
    return `<label class="check-item" style="position:relative;padding-right:1.6rem"><input type="checkbox" ${on ? "checked" : ""} onchange="toggleCheck('skincareChecks','${t.id}')"><span>${esc(t.label)}${t.req === false ? ' <span class="opt-tag">(optional)</span>' : ""}${t.freq && t.freq !== 'daily' ? ` <span class="opt-tag">(${esc(t.freq)})</span>` : ""}</span><button class="log-del" style="position:absolute;right:0;top:50%;transform:translateY(-50%)" onclick="event.preventDefault();event.stopPropagation();removeFromList('customSkincare','${t.id}')">✕</button></label>`;
  }).join("") : `<div class="empty-state"><div class="empty-icon">${licon('sparkles', 24)}</div>No skincare steps yet — add yours below</div>`}
    <details style="margin-top:.5rem">
      <summary style="font-size:.72rem;color:var(--accent);cursor:pointer;font-weight:600">+ Add step</summary>
      <div style="margin-top:.4rem">
        <div class="form-row" style="flex-wrap:nowrap;gap:.3rem">
          <div class="form-field" style="flex:3"><label>Step</label><input type="text" id="scNewLabel" placeholder="e.g. Cleanse face"></div>
          <div class="form-field" style="flex:1;min-width:60px"><label>When</label><select id="scNewAmPm" style="width:100%;height:2.4rem;font-family:var(--font);font-size:.8rem;border:1px solid var(--input-border);border-radius:5px;background:var(--input-bg);color:var(--text)"><option value="am">AM</option><option value="pm">PM</option></select></div>
        </div>
        <div class="form-row" style="flex-wrap:nowrap;gap:.3rem;margin-top:.3rem">
          <div class="form-field" style="flex:2"><label>Frequency</label><select id="scNewFreq" style="width:100%;height:2.4rem;font-family:var(--font);font-size:.8rem;border:1px solid var(--input-border);border-radius:5px;background:var(--input-bg);color:var(--text)"><option value="daily">Daily</option><option value="2-3x/week">2-3x/week</option><option value="weekly">Weekly</option><option value="as needed">As needed</option></select></div>
          <button class="btn-primary" style="height:2.4rem;align-self:flex-end" onclick="addSkincareTask()">Add</button>
        </div>
      </div>
    </details>
  </div>
  <div class="card">
    <div class="card-title">${licon('wind')} Haircare <span class="card-title-status" style="color:var(--success)">${hcDone ? licon('check-circle', 14) : ""}</span></div>
    ${hcTasks.length ? hcTasks.map(t => {
    const on = lwwGet(dayData.haircareChecks, t.id);
    return `<label class="check-item" style="position:relative;padding-right:1.6rem"><input type="checkbox" ${on ? "checked" : ""} onchange="toggleCheck('haircareChecks','${t.id}')"><span>${esc(t.label)}${t.days && t.days.length && t.days.length < 7 ? ` <span class="opt-tag">(${t.days.map(d => dayNames[d]).join(', ')})</span>` : ''}</span><button class="log-del" style="position:absolute;right:0;top:50%;transform:translateY(-50%)" onclick="event.preventDefault();event.stopPropagation();removeFromList('customHaircare','${t.id}')">✕</button></label>`;
  }).join("") : `<div class="empty-state"><div class="empty-icon">${licon('wind', 24)}</div>No haircare steps for today — add yours below</div>`}
    <details style="margin-top:.5rem">
      <summary style="font-size:.72rem;color:var(--accent);cursor:pointer;font-weight:600">+ Add step</summary>
      <div style="margin-top:.4rem">
        <div class="form-row" style="flex-wrap:nowrap;gap:.3rem">
          <div class="form-field" style="flex:3"><label>Step</label><input type="text" id="hcNewLabel" placeholder="e.g. Shampoo"></div>
        </div>
        <div class="form-row" style="flex-wrap:nowrap;gap:.3rem;margin-top:.3rem">
          <div class="form-field" style="flex:3"><label>Days (blank = every day)</label>
            <div style="display:flex;gap:.2rem;flex-wrap:wrap">${[0, 1, 2, 3, 4, 5, 6].map(d => `<label style="display:flex;align-items:center;gap:.15rem;font-size:.68rem;cursor:pointer"><input type="checkbox" class="hcDayCb" value="${d}" style="accent-color:var(--accent);width:14px;height:14px">${dayNames[d]}</label>`).join('')}</div>
          </div>
          <button class="btn-primary" style="height:2.4rem;align-self:flex-end" onclick="addHaircareTask()">Add</button>
        </div>
      </div>
    </details>
  </div>
  <div class="card">
    <div class="card-title">${licon('message-circle')} Healthee Mate</div>
    <div style="display:flex;gap:.3rem;margin-bottom:.5rem;flex-wrap:wrap">
      <button class="food-btn" onclick="askAdvisor('Am I hitting my protein target today?','care')">Protein</button>
      <button class="food-btn" onclick="askAdvisor('What micronutrients am I low on today?','care')">Micros</button>
      <button class="food-btn" onclick="openEventsModal()">Events</button>
    </div>
    <div class="chat-messages" id="chatMessages">
      ${renderChat()}
    </div>
    <div class="chat-input-row" style="position:relative;display:flex;align-items:center;gap:.3rem">
      <button class="icon-btn" style="position:absolute;left:8px;background:none;border:none;padding:0;font-size:1.1rem;color:var(--muted)" onclick="document.getElementById('chatPhotoInput').click()">${licon('camera')}</button>
      <input type="file" id="chatPhotoInput" accept="image/*" style="display:none" onchange="handleChatPhoto(this,'care')">
      <input class="chat-input" id="chatInput" placeholder="Ask about your health..." style="padding-left:2.5rem" onkeydown="if(event.key==='Enter')askAdvisor(null,'care')">
      <button class="mic-btn" id="careMicBtn" onclick="toggleVoice('care')" aria-label="Voice input">
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <rect x="9" y="2" width="6" height="11" rx="3"/>
          <path d="M19 10v2a7 7 0 0 1-14 0v-2"/>
          <line x1="12" y1="19" x2="12" y2="22"/>
          <line x1="8" y1="22" x2="16" y2="22"/>
        </svg>
      </button>
      <button class="chat-send" id="chatSendBtn" onclick="askAdvisor(null,'care')">Send</button>
    </div>
    <div id="chatPhotoPreviewContainer" style="display:none;margin-top:.5rem;position:relative;width:max-content">
      <img id="chatPhotoPreview" style="max-height:80px;border-radius:8px;border:1px solid var(--border)">
      <button onclick="clearChatPhoto()" style="position:absolute;top:-5px;right:-5px;background:var(--danger);color:#fff;border:none;border-radius:50%;width:20px;height:20px;font-size:.6rem;cursor:pointer">✕</button>
    </div>
  </div>`;
}

// ── Amounts: "200g", "1/2 cup", "2 scoops chicken" ────────────────
const UNIT_GRAMS = {
  g: 1, gm: 1, gram: 1, kg: 1000, ml: 1, milliliter: 1, millilitre: 1, l: 1000, liter: 1000, litre: 1000,
  tsp: 5, teaspoon: 5, tbsp: 15, tablespoon: 15, cup: 240, oz: 28.3, lb: 453.6, scoop: 30
};
// { count, grams, rest }: grams is NaN for a unit it doesn't know, which
// may be the first word of a name ("2 eggs"). Null without a leading number.
function parseAmount(text) {
  const m = text.toLowerCase().trim().match(/^(\d*\.?\d+)(?:\s*\/\s*(\d+))?\s*([a-z]+)?\s*(.*)$/);
  if (!m) return null;
  const count = m[1] / (m[2] || 1), unit = m[3] || 'g';
  return { count, grams: count * (UNIT_GRAMS[unit] ?? UNIT_GRAMS[unit.replace(/s$/, '')]), unit, rest: m[4] };
}

// ── Embedded ingredient nutrition database (per 100g unless noted) ─
const INGREDIENT_DB = {
  // Proteins
  'chicken breast': { cal: 165, protein: 31, carbs: 0, fat: 3.6, fiber: 0 },
  'chicken thigh': { cal: 209, protein: 26, carbs: 0, fat: 11, fiber: 0 },
  'chicken': { cal: 165, protein: 31, carbs: 0, fat: 3.6, fiber: 0 },
  'egg': { cal: 155, protein: 13, carbs: 1.1, fat: 11, fiber: 0, serveG: 50 },
  'paneer': { cal: 265, protein: 18, carbs: 3.4, fat: 20, fiber: 0 },
  'tofu': { cal: 76, protein: 8, carbs: 1.9, fat: 4.8, fiber: 0.3 },
  'dal': { cal: 116, protein: 9, carbs: 20, fat: 0.4, fiber: 8 },
  'lentils': { cal: 116, protein: 9, carbs: 20, fat: 0.4, fiber: 8 },
  'moong dal': { cal: 105, protein: 7.6, carbs: 19.2, fat: 0.4, fiber: 1.6 },
  'chana dal': { cal: 164, protein: 8.4, carbs: 27.2, fat: 2.7, fiber: 8 },
  'toor dal': { cal: 112, protein: 7.2, carbs: 19.5, fat: 0.4, fiber: 2.3 },
  'rajma': { cal: 127, protein: 8.7, carbs: 22.8, fat: 0.5, fiber: 6.4 },
  'chole': { cal: 164, protein: 8.9, carbs: 27.4, fat: 2.6, fiber: 7.6 },
  'chickpeas': { cal: 164, protein: 8.9, carbs: 27.4, fat: 2.6, fiber: 7.6 },
  'kidney beans': { cal: 127, protein: 8.7, carbs: 22.8, fat: 0.5, fiber: 6.4 },
  'tuna': { cal: 116, protein: 25.5, carbs: 0, fat: 0.5, fiber: 0 },
  'salmon': { cal: 208, protein: 20, carbs: 0, fat: 13, fiber: 0 },
  'mutton': { cal: 294, protein: 25, carbs: 0, fat: 21, fiber: 0 },
  'fish': { cal: 105, protein: 22, carbs: 0, fat: 1.5, fiber: 0 },
  'shrimp': { cal: 99, protein: 24, carbs: 0.2, fat: 0.3, fiber: 0 },
  'soya chunks': { cal: 345, protein: 52, carbs: 33, fat: 0.5, fiber: 13 },
  'tempeh': { cal: 193, protein: 19, carbs: 9.4, fat: 11, fiber: 0 },
  // Grains / carbs
  'white rice': { cal: 130, protein: 2.7, carbs: 28, fat: 0.3, fiber: 0.4 },
  'brown rice': { cal: 123, protein: 2.6, carbs: 25.6, fat: 1, fiber: 1.6 },
  'rice': { cal: 130, protein: 2.7, carbs: 28, fat: 0.3, fiber: 0.4 },
  'roti': { cal: 297, protein: 9, carbs: 56, fat: 3.9, fiber: 2.7, serveG: 35 },
  'chapati': { cal: 297, protein: 9, carbs: 56, fat: 3.9, fiber: 2.7, serveG: 35 },
  'wheat flour': { cal: 340, protein: 10, carbs: 71, fat: 1.7, fiber: 2.7 },
  'atta': { cal: 340, protein: 10, carbs: 71, fat: 1.7, fiber: 2.7 },
  'maida': { cal: 348, protein: 9, carbs: 74, fat: 1, fiber: 0.4 },
  'bread': { cal: 265, protein: 9, carbs: 49, fat: 3.2, fiber: 2.7 },
  'oats': { cal: 389, protein: 17, carbs: 66, fat: 7, fiber: 11 },
  'quinoa': { cal: 120, protein: 4.4, carbs: 21.3, fat: 1.9, fiber: 2.8 },
  'pasta': { cal: 131, protein: 5, carbs: 25, fat: 1.1, fiber: 1.8 },
  'poha': { cal: 333, protein: 7, carbs: 76, fat: 0.7, fiber: 1.5 },
  'semolina': { cal: 360, protein: 12.7, carbs: 72, fat: 1.1, fiber: 3.9 },
  'suji': { cal: 360, protein: 12.7, carbs: 72, fat: 1.1, fiber: 3.9 },
  'besan': { cal: 387, protein: 22.5, carbs: 58, fat: 6.7, fiber: 10.8 },
  // Dairy
  'milk': { cal: 42, protein: 3.4, carbs: 4.8, fat: 1, fiber: 0 },
  'whole milk': { cal: 61, protein: 3.2, carbs: 4.8, fat: 3.3, fiber: 0 },
  'curd': { cal: 61, protein: 3.5, carbs: 4.7, fat: 3.4, fiber: 0 },
  'yogurt': { cal: 61, protein: 3.5, carbs: 4.7, fat: 3.4, fiber: 0 },
  'greek yogurt': { cal: 59, protein: 10, carbs: 3.6, fat: 0.4, fiber: 0 },
  'cheese': { cal: 402, protein: 25, carbs: 1.3, fat: 33, fiber: 0 },
  'butter': { cal: 717, protein: 0.9, carbs: 0.1, fat: 81, fiber: 0 },
  'ghee': { cal: 900, protein: 0, carbs: 0, fat: 99.7, fiber: 0 },
  'cream': { cal: 340, protein: 2.8, carbs: 2.8, fat: 36, fiber: 0 },
  'whey protein': { cal: 400, protein: 80, carbs: 8, fat: 5, fiber: 0 },
  'casein protein': { cal: 380, protein: 78, carbs: 7, fat: 4, fiber: 0 },
  'protein powder': { cal: 400, protein: 80, carbs: 8, fat: 5, fiber: 0 },
  // Fats / oils
  'olive oil': { cal: 884, protein: 0, carbs: 0, fat: 100, fiber: 0 },
  'coconut oil': { cal: 862, protein: 0, carbs: 0, fat: 100, fiber: 0 },
  'vegetable oil': { cal: 884, protein: 0, carbs: 0, fat: 100, fiber: 0 },
  'mustard oil': { cal: 884, protein: 0, carbs: 0, fat: 100, fiber: 0 },
  'oil': { cal: 884, protein: 0, carbs: 0, fat: 100, fiber: 0 },
  // Vegetables
  'onion': { cal: 40, protein: 1.1, carbs: 9.3, fat: 0.1, fiber: 1.7 },
  'tomato': { cal: 18, protein: 0.9, carbs: 3.9, fat: 0.2, fiber: 1.2 },
  'spinach': { cal: 23, protein: 2.9, carbs: 3.6, fat: 0.4, fiber: 2.2 },
  'potato': { cal: 77, protein: 2, carbs: 17, fat: 0.1, fiber: 2.2 },
  'sweet potato': { cal: 86, protein: 1.6, carbs: 20, fat: 0.1, fiber: 3 },
  'carrot': { cal: 41, protein: 0.9, carbs: 9.6, fat: 0.2, fiber: 2.8 },
  'broccoli': { cal: 34, protein: 2.8, carbs: 6.6, fat: 0.4, fiber: 2.6 },
  'cauliflower': { cal: 25, protein: 1.9, carbs: 5, fat: 0.3, fiber: 2 },
  'capsicum': { cal: 31, protein: 1, carbs: 6, fat: 0.3, fiber: 2.1 },
  'bell pepper': { cal: 31, protein: 1, carbs: 6, fat: 0.3, fiber: 2.1 },
  'cucumber': { cal: 15, protein: 0.7, carbs: 3.6, fat: 0.1, fiber: 0.5 },
  'eggplant': { cal: 25, protein: 1, carbs: 5.9, fat: 0.2, fiber: 3 },
  'brinjal': { cal: 25, protein: 1, carbs: 5.9, fat: 0.2, fiber: 3 },
  'pumpkin': { cal: 26, protein: 1, carbs: 6.5, fat: 0.1, fiber: 0.5 },
  'bitter gourd': { cal: 17, protein: 1, carbs: 3.7, fat: 0.2, fiber: 2.8 },
  'bottle gourd': { cal: 14, protein: 0.6, carbs: 3.4, fat: 0.1, fiber: 0.5 },
  'cabbage': { cal: 25, protein: 1.3, carbs: 5.8, fat: 0.1, fiber: 2.5 },
  'green beans': { cal: 31, protein: 1.8, carbs: 7, fat: 0.1, fiber: 3.4 },
  'peas': { cal: 81, protein: 5.4, carbs: 14.5, fat: 0.4, fiber: 5.7 },
  'corn': { cal: 86, protein: 3.3, carbs: 19, fat: 1.4, fiber: 2.7 },
  'mushroom': { cal: 22, protein: 3.1, carbs: 3.3, fat: 0.3, fiber: 1 },
  'garlic': { cal: 149, protein: 6.4, carbs: 33, fat: 0.5, fiber: 2.1 },
  'ginger': { cal: 80, protein: 1.8, carbs: 18, fat: 0.8, fiber: 2 },
  'green chilli': { cal: 40, protein: 2, carbs: 9, fat: 0.4, fiber: 1.5 },
  // Nuts / seeds
  'almonds': { cal: 579, protein: 21, carbs: 22, fat: 50, fiber: 12.5 },
  'cashews': { cal: 553, protein: 18, carbs: 30, fat: 44, fiber: 3.3 },
  'walnuts': { cal: 654, protein: 15, carbs: 14, fat: 65, fiber: 6.7 },
  'peanuts': { cal: 567, protein: 26, carbs: 16, fat: 49, fiber: 8.5 },
  'peanut butter': { cal: 588, protein: 25, carbs: 20, fat: 50, fiber: 6 },
  'chia seeds': { cal: 486, protein: 17, carbs: 42, fat: 31, fiber: 34 },
  'flax seeds': { cal: 534, protein: 18, carbs: 29, fat: 42, fiber: 27 },
  'sesame seeds': { cal: 573, protein: 18, carbs: 23, fat: 50, fiber: 12 },
  // Fruits
  'banana': { cal: 89, protein: 1.1, carbs: 23, fat: 0.3, fiber: 2.6 },
  'apple': { cal: 52, protein: 0.3, carbs: 14, fat: 0.2, fiber: 2.4 },
  'mango': { cal: 60, protein: 0.8, carbs: 15, fat: 0.4, fiber: 1.6 },
  'orange': { cal: 47, protein: 0.9, carbs: 12, fat: 0.1, fiber: 2.4 },
  'strawberry': { cal: 32, protein: 0.7, carbs: 7.7, fat: 0.3, fiber: 2 },
  'blueberry': { cal: 57, protein: 0.7, carbs: 14, fat: 0.3, fiber: 2.4 },
  // Sauces / condiments
  'soy sauce': { cal: 53, protein: 8.1, carbs: 4.9, fat: 0.6, fiber: 0.8 },
  'tomato sauce': { cal: 82, protein: 1.5, carbs: 18.8, fat: 0.4, fiber: 1.5 },
  'coconut milk': { cal: 230, protein: 2.3, carbs: 5.5, fat: 23.8, fiber: 2.2 },
  'honey': { cal: 304, protein: 0.3, carbs: 82, fat: 0, fiber: 0.2 },
  'sugar': { cal: 387, protein: 0, carbs: 100, fat: 0, fiber: 0 },
  'jaggery': { cal: 375, protein: 0.4, carbs: 98, fat: 0.1, fiber: 0 },
};

// Fuzzy ingredient DB lookup
function lookupIngredientDB(name) {
  const n = name.toLowerCase().trim();
  if (INGREDIENT_DB[n]) return INGREDIENT_DB[n];
  // Partial match: find a key that is contained in the name or vice versa
  const keys = Object.keys(INGREDIENT_DB);
  for (const k of keys) { if (n.includes(k) || k.includes(n)) return INGREDIENT_DB[k]; }
  return null;
}

// "200g chicken breast" → { name, amountG }
function parseIngredientLine(line) {
  const amount = parseAmount(line);
  if (!amount || !(amount.rest || Number.isNaN(amount.grams))) return { name: line.trim().toLowerCase(), amountG: 100 };
  const { count, grams, unit, rest } = amount;
  if (grams >= 0) return { name: rest, amountG: grams };
  // Pieces: "2 eggs", "1 large banana"
  const name = `${unit} ${rest}`.trim();
  return { name, amountG: count * (lookupIngredientDB(name)?.serveG || 100) };
}

// Totals from the table above; the AI only fills in what isn't there.
async function estimateFromIngredients(lines, dishName) {
  const items = lines.map(parseIngredientLine).map(it => ({ ...it, db: lookupIngredientDB(it.name) }));
  const known = items.filter(it => it.db), unknown = items.filter(it => !it.db);
  const parts = known.map(it => [it.db, it.amountG]);

  if (unknown.length) {
    const est = await fetchLLM(`Estimate the combined total nutrition for these ingredients: ${unknown.map(u => `${u.amountG}g ${u.name}`).join(', ')}`,
      `You are a nutrition estimator. Reply ONLY with JSON: {${MACROS_JSON}}`);
    parts.push([est, 100]); // already a total, not per 100 g
  }
  const macros = macrosOf(sumPer100g(parts));
  const est = await estimateMicros(`${dishName || 'Recipe'}, ingredients: ${lines.join(', ')}`, macros).catch(() => null);
  const note = [known.length && `${known.length} from the table`, unknown.length && `${unknown.length} by AI`].filter(Boolean).join(', ');
  return { ...macros, micros: est?.micros || {}, note };
}

/* ─── AI calls ─── */
const TEXT_MODEL = 'llama-3.3-70b-versatile', SMALL_MODEL = 'llama-3.1-8b-instant';

// Falls back to a smaller model when the usual one is missing, busy or over its limit.
async function fetchLLM(prompt, system, isJson = true) {
  try {
    return await requestLLM({ prompt, system, model: TEXT_MODEL, isJson });
  } catch (e) {
    const unavailable = [404, 429, 502, 503].includes(e.status)
      || /model_not_found|does not exist|not_found_error|overloaded|unavailable|capacity/.test(e.message);
    if (!unavailable) throw e;
    console.warn(`${TEXT_MODEL} unavailable, using ${SMALL_MODEL}:`, e.message);
    return requestLLM({ prompt, system, model: SMALL_MODEL, isJson });
  }
}
function fetchVisionLLM(prompt, system, image, isJson = true) {
  return requestLLM({ prompt, system, model: VISION_MODEL, image, isJson });
}

/* ─── STATS TAB ─── */
let statsWeek = 'this'; // 'this' or 'last'
let statsPeriod = 7;

function setStatsWeek(w) { statsWeek = w; loadStats(); }
function setStatsPeriod(p) { statsPeriod = p; loadStats(); }

function getBMR(weight, bodyFat) {
  if (weight && bodyFat) {
    const leanMass = weight * (1 - bodyFat / 100);
    return 370 + (21.6 * leanMass);
  }
  return 1323;
}

function meanOf(values, digits = 1) {
  const known = values.filter(v => v);
  return known.length ? +(known.reduce((a, b) => a + b, 0) / known.length).toFixed(digits) : null;
}

async function loadStats() {
  const content = document.getElementById("tabContent");
  content.innerHTML = `<div class="empty-state"><div class="dot-pulse"><span></span><span></span><span></span></div><p style="margin-top:.5rem">Loading trends...</p></div>`;
  try {
    const today = todayStr();
    const allDaysMap = await loadDays(addDays(today, -90), today);
    if (currentTab !== 'stats') return; // another tab was opened meanwhile

    // Opportunistically fill the weekly-budget cache — the data is already here
    weekDatesOf(today).forEach(dk => { if (allDaysMap[dk] && dk !== selectedDate) _wkPut(dk, computeTotals(allDaysMap[dk]).cal); });

    const getDayData = (dk) => {
      const dd = allDaysMap[dk] || emptyDay();
      const t = computeTotals(dd);
      const water = num0(dd.water || activeItems(dd.waterLogs || []).reduce((s, l) => s + num0(l.ml), 0));
      const exCal = num0(dd.exerciseCal) + num0(dd.neatCal) || (() => {
        const steps = activeItems(dd.stepLogs || []).reduce((s, l) => s + num0(l.steps), 0);
        const custom = activeItems(dd.customExercises || []).reduce((s, x) => s + num0(x.kcal), 0);
        return Math.round(estimateWalkCal(steps, 70) + custom);
      })();
      const microsMet = MICROS.filter(m => (t.micros[m.key] || 0) >= m.target).length;
      const delightCount = DELIGHTS.filter(d => lwwGet(dd.delightChecks, d.id)).length;
      // Adherence + hunger signals (additive; inert to existing charts)
      const calTarget = getCalTargetFor(dk);
      const proteinLunch = Math.round(activeItems(dd.foods || []).filter(f => f.meal === 'Lunch').reduce((s, f) => s + num0(f.protein), 0));
      const hLogs = activeItems(dd.hungerLogs || []);
      return {
        date: dk, day: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][dow(dk)],
        cal: t.cal, protein: t.protein, fiber: t.fiber, water, sleep: num0(dd.sleep?.hours),
        weight: dd.body?.weight || null, bodyFat: dd.body?.bodyFat || null,
        waist: dd.body?.waist || null, shoulders: dd.body?.shoulders || null, hips: dd.body?.hips || null,
        skeletalMuscle: dd.body?.skeletalMuscle || null, visceralFat: dd.body?.visceralFat || null,
        exCal, microsMet, delightCount,
        calTarget, proteinLunch,
        hungerCount: hLogs.length,
        hungerHours: hLogs.map(h => new Date(num0(h.ts)).getHours()),
        inBand: t.cal > 0 ? (Math.abs(t.cal - calTarget) <= 0.10 * calTarget) : null,
        calDelta: t.cal > 0 ? t.cal - calTarget : null
      };
    };

    // ── SECTION 1: WEEKLY REVIEW ──
    const weekDays = weekDatesOf(statsWeek === 'last' ? addDays(today, -7) : today).filter(d => d <= today).map(getDayData);
    const wLen = weekDays.length;
    const statsGender = (userProfile || {}).gender || 'male';
    const weekMean = (key, digits) => meanOf(weekDays.map(d => d[key]), digits);
    const avgW = weekMean('weight'), avgBMI = avgW ? calcBMI(avgW) : null;
    const avgBf = weekMean('bodyFat'), avgWaist = weekMean('waist'), avgSMM = weekMean('skeletalMuscle'), avgVF = weekMean('visceralFat');
    const avgSW = meanOf(weekDays.map(d => d.shoulders && d.waist && d.shoulders / d.waist), 2);
    const avgWH = meanOf(weekDays.map(d => d.waist && d.hips && d.waist / d.hips), 2);
    const avgWater = weekMean('water', 0) || 0;
    const daysActive = weekDays.filter(d => d.exCal > 0).length;
    const daysDelight = weekDays.filter(d => d.delightCount >= 3).length;
    const so = (k) => localStorage.getItem('HT_stats_' + k) === '1';
    const sToggle = "localStorage.setItem('HT_stats_'+this.dataset.key,this.open?'1':'0')";

      const weekReview = `
    <div class="card">
      <div class="card-title">📅 Week in Review</div>
      <div style="display:flex;gap:.3rem;margin-bottom:.6rem">
        <button class="filter-btn ${statsWeek === 'this' ? 'active' : ''}" onclick="setStatsWeek('this')">This Week</button>
        <button class="filter-btn ${statsWeek === 'last' ? 'active' : ''}" onclick="setStatsWeek('last')">Last Week</button>
      </div>
      <div class="stats-row">
        ${avgW ? `<div class="stat-box"><div class="stat-val">${avgW}</div><div class="stat-label">avg weight</div></div>` : ''}
        ${avgBMI ? `<div class="stat-box"><div class="stat-val">${avgBMI.toFixed(1)}</div><div class="stat-label">avg BMI</div></div>` : ''}
      </div>
      ${(avgBf || avgWaist || avgSW || avgWH || avgSMM || avgVF) ? `
      <details class="move-section" data-key="weekAes" ${so('weekAes') ? 'open' : ''} ontoggle="${sToggle}" style="margin-top:.6rem">
        <summary>${licon('ruler')} Aesthetic Metrics</summary>
        <div class="section-body"><div class="stats-row" style="margin-top:0">
          ${avgBf !== null ? `<div class="stat-box"><div class="stat-val">${avgBf}%</div><div class="stat-label">Body Fat</div></div>` : ''}
          ${avgWaist ? `<div class="stat-box"><div class="stat-val">${avgWaist}</div><div class="stat-label">Waist</div></div>` : ''}
          ${(statsGender === 'male' || statsGender === 'nonbinary') && avgSW ? `<div class="stat-box"><div class="stat-val">${avgSW}</div><div class="stat-label">S:W Ratio</div></div>` : ''}
          ${(statsGender === 'female' || statsGender === 'nonbinary') && avgWH ? `<div class="stat-box"><div class="stat-val">${avgWH}</div><div class="stat-label">W:H Ratio</div></div>` : ''}
          ${avgSMM ? `<div class="stat-box"><div class="stat-val">${avgSMM}</div><div class="stat-label">Skeletal Muscle</div></div>` : ''}
          ${avgVF !== null ? `<div class="stat-box"><div class="stat-val">${avgVF}</div><div class="stat-label">Visceral Fat</div></div>` : ''}
        </div></div>
      </details>` : ''}
      <div class="stats-row" style="margin-top:.5rem">
        <div class="stat-box"><div class="stat-val">${(avgWater / 1000).toFixed(1)}L</div><div class="stat-label">avg water</div></div>
        <div class="stat-box"><div class="stat-val">${daysActive}/${wLen}</div><div class="stat-label">days active</div></div>
        <div class="stat-box"><div class="stat-val">${daysDelight}/${wLen}</div><div class="stat-label">days of delight</div></div>
      </div>
    </div>`;

    // ── SECTION 2: PERIOD TRENDS ──
    const pDays = Array.from({ length: statsPeriod }, (_, i) => getDayData(addDays(today, i + 1 - statsPeriod)));

    // Net cal = intake - BMR - exercise (including NEAT)
    let currentBmr = 1323;
    const lastW = pDays.slice().reverse().find(d => d.weight);
    const lastBf = pDays.slice().reverse().find(d => d.bodyFat);
    if (lastW) { currentBmr = getBMR(lastW.weight, lastBf?.bodyFat || 15); }
    else { currentBmr = getBMR(parseFloat(localStorage.getItem("HT_LAST_WEIGHT")) || 57, 15); }

    pDays.forEach(d => { d.netCal = d.cal > 0 ? Math.round(d.cal - currentBmr - d.exCal) : null; });

    // Aggregate to weekly averages for 30d/90d
    const trendData = statsPeriod <= 7 ? pDays : aggregateWeekly(pDays, 'hungerCount');

    // ── Adherence (±10% band — under-eating is a miss, not a win) ──
    const aLogged = pDays.filter(d => d.cal > 0);
    const aInBand = aLogged.filter(d => d.inBand).length;
    const adherePct = aLogged.length ? Math.round(aInBand / aLogged.length * 100) : 0;
    const avgDelta = aLogged.length ? Math.round(aLogged.reduce((s, d) => s + d.calDelta, 0) / aLogged.length) : 0;
    const overDays = aLogged.filter(d => d.calDelta > 0.10 * d.calTarget).length;
    let bandStreak = 0;
    while (pDays[pDays.length - 1 - bandStreak]?.inBand) bandStreak++;
    const bandStrip = `<div style="display:flex;gap:1px;margin-top:.5rem">${pDays.map(d => {
      let bg = 'var(--ring-track)';
      if (d.inBand === true) bg = 'var(--success)';
      else if (d.inBand === false) bg = d.calDelta > 0 ? 'var(--danger)' : 'var(--blue)';
      return `<div title="${d.date}" style="flex:1;min-width:2px;height:14px;border-radius:2px;background:${bg};opacity:.85"></div>`;
    }).join('')}</div>
    <div style="display:flex;justify-content:space-between;font-size:.55rem;color:var(--muted);margin-top:.2rem"><span>${pDays[0]?.date.slice(5) || ''}</span><span>green in-band · red over · blue under</span><span>${pDays[pDays.length - 1]?.date.slice(5) || ''}</span></div>`;
    const adherenceHtml = `
    <div class="card">
      <div class="card-title">${licon('target')} Calorie Adherence</div>
      <div class="stats-row">
        <div class="stat-box"><div class="stat-val" style="color:${adherePct >= 70 ? 'var(--success)' : adherePct >= 40 ? 'var(--warn)' : 'var(--danger)'}">${adherePct}%</div><div class="stat-label">in ±10% band</div></div>
        <div class="stat-box"><div class="stat-val">${bandStreak}</div><div class="stat-label">band streak</div></div>
        <div class="stat-box"><div class="stat-val">${avgDelta >= 0 ? '+' : ''}${avgDelta}</div><div class="stat-label">avg delta</div></div>
        <div class="stat-box"><div class="stat-val">${overDays}</div><div class="stat-label">days over</div></div>
      </div>
      ${bandStrip}
    </div>`;

    // ── Hunger patterns (from "I'm hungry" taps) ──
    const allH = pDays.flatMap(d => d.hungerHours);
    let hungerHtml = '';
    if (allH.length < 5) {
      hungerHtml = `<div style="font-size:.72rem;color:var(--muted)">Not enough data yet — tap "I'm hungry" on the Fuel tab when you're struggling and patterns will appear here.</div>`;
    } else {
      const buckets = [];
      for (let h = 6; h <= 23; h++) buckets.push({ day: String(h).padStart(2, '0'), n: allH.filter(x => x === h).length });
      const modeH = buckets.reduce((a, b) => b.n > a.n ? b : a, buckets[0]);
      const meanHC = a => a.length ? a.reduce((s, d) => s + d.hungerCount, 0) / a.length : null;
      const shortS = pDays.filter(d => d.sleep > 0 && d.sleep < 7), longS = pDays.filter(d => d.sleep >= 7);
      const loP = aLogged.filter(d => d.proteinLunch > 0 && d.proteinLunch < 30), hiP = aLogged.filter(d => d.proteinLunch >= 30);
      const lines = [`Most common hunger hour: <b>${+modeH.day > 12 ? (+modeH.day - 12) + ' PM' : modeH.day + ' AM'}</b>.`];
      if (shortS.length >= 3 && longS.length >= 3 && meanHC(longS) > 0) {
        const ratio = (meanHC(shortS) / meanHC(longS)).toFixed(1);
        if (ratio > 1.2) lines.push(`On nights under 7h sleep you tap hungry <b>${ratio}×</b> as often.`);
      }
      if (loP.length >= 3 && hiP.length >= 3 && meanHC(hiP) > 0) {
        const ratio = (meanHC(loP) / meanHC(hiP)).toFixed(1);
        if (ratio > 1.2) lines.push(`Lunches under 30g protein → <b>${ratio}×</b> the hunger taps.`);
      }
      hungerHtml = `${chartBarsRef(buckets, 'n', 'var(--warn)', null)}
        <div style="font-size:.72rem;line-height:1.6;margin-top:.5rem">${lines.map(l => `<div>· ${l}</div>`).join('')}</div>`;
    }
    const hungerCard = `
    <div class="card"><details class="move-section" data-key="hungerPat" ${so('hungerPat') ? 'open' : ''} ontoggle="${sToggle}">
      <summary>${licon('flame')} Hunger Patterns</summary><div class="section-body">${hungerHtml}</div></details></div>`;

    // Honest calorie reference line — averages the per-day target (ramp-aware)
    const avgTarget = Math.round(pDays.reduce((s, d) => s + d.calTarget, 0) / (pDays.length || 1));

    // Aesthetic trend lines (only for 30d/90d) — gender-aware
    let aestheticHtml = '';
    if (statsPeriod >= 30) {
      const profGender = (userProfile || {}).gender || 'male';
      const at = (userProfile || {}).aestheticTargets || {};
      const defAt = defaultBodyTargets(profGender);
      const aesMetrics = [
        { key: 'weight', label: 'Weight', unit: 'kg', ref: at.weight || defAt.weight, color: 'var(--accent)' },
        { key: 'bodyFat', label: 'Body Fat %', unit: '%', ref: at.bodyFat || defAt.bodyFat, color: 'var(--orange)' },
        { key: 'waist', label: 'Waist', unit: 'cm', ref: at.waist || defAt.waist, color: 'var(--warn)' },
        { key: 'skeletalMuscle', label: 'Skeletal Muscle', unit: 'kg', ref: at.skeletalMuscle || defAt.skeletalMuscle, color: 'var(--success)' },
        { key: 'visceralFat', label: 'Visceral Fat', unit: '', ref: at.visceralFat || defAt.visceralFat, color: 'var(--danger)' }
      ];
      let aesInner = aesMetrics.map(m => {
        const pts = pDays.filter(d => d[m.key] !== null);
        return pts.length >= 2 ? `<div style="margin-bottom:.5rem"><div class="chart-title">${m.label} (ref: ${m.ref}${m.unit})</div>${lineChart(pts, m.key, m.color, m.unit, m.ref)}</div>` : '';
      }).join('');
      // S:W ratio for men / non-binary
      if (profGender === 'male' || profGender === 'nonbinary') {
        const swDays = pDays.filter(d => d.shoulders && d.waist);
        const swData = swDays.map(d => ({ ...d, swRatio: Math.round(d.shoulders / d.waist * 100) / 100 }));
        const swRef = at.swRatio || defAt.swRatio || 1.6;
        if (swData.length >= 2) {
          aesInner += `<div style="margin-bottom:.5rem"><div class="chart-title">S:W Ratio (ref: ${swRef})</div>${lineChart(swData, 'swRatio', 'var(--purple)', '', swRef)}</div>`;
        }
      }
      // W:H ratio for women / non-binary
      if (profGender === 'female' || profGender === 'nonbinary') {
        const whDays = pDays.filter(d => d.waist && d.hips);
        const whData = whDays.map(d => ({ ...d, whRatio: Math.round(d.waist / d.hips * 100) / 100 }));
        const whRef = at.whRatio || defAt.whRatio || 0.70;
        if (whData.length >= 2) {
          aesInner += `<div style="margin-bottom:.5rem"><div class="chart-title">W:H Ratio (ref: ${whRef})</div>${lineChart(whData, 'whRatio', 'var(--purple)', '', whRef)}</div>`;
        }
      }
      if (aesInner) {
        aestheticHtml = `<div class="card"><details class="move-section" data-key="trendAes" ${so('trendAes') ? 'open' : ''} ontoggle="${sToggle}">
          <summary>${licon('ruler')} Aesthetic Metrics</summary><div class="section-body">${aesInner}</div></details></div>`;
      }
    }

    const trendHtml = `
    <div style="display:flex;gap:.3rem;margin-bottom:.75rem;justify-content:center">
      <button class="filter-btn ${statsPeriod === 7 ? 'active' : ''}" onclick="setStatsPeriod(7)">Last 7 days</button>
      <button class="filter-btn ${statsPeriod === 30 ? 'active' : ''}" onclick="setStatsPeriod(30)">Last 30 days</button>
      <button class="filter-btn ${statsPeriod === 90 ? 'active' : ''}" onclick="setStatsPeriod(90)">Last 90 days</button>
    </div>
    ${adherenceHtml}
    ${hungerCard}
    <div class="card"><details class="move-section" data-key="tProtein" ${so('tProtein') ? 'open' : ''} ontoggle="${sToggle}">
      <summary>${licon('egg')} Protein Intake</summary><div class="section-body">${lineChart(trendData, 'protein', 'var(--success)', 'g', TARGETS.protein)}</div></details></div>
    <div class="card"><details class="move-section" data-key="tCal" ${so('tCal') ? 'open' : ''} ontoggle="${sToggle}">
      <summary>${licon('flame')} Calorie Intake</summary><div class="section-body">${lineChart(trendData, 'cal', 'var(--accent)', 'kcal', avgTarget)}</div></details></div>
    <div class="card"><details class="move-section" data-key="tNet" ${so('tNet') ? 'open' : ''} ontoggle="${sToggle}">
      <summary>${licon('scale')} Net Calories</summary><div class="section-body">${lineChart(trendData, 'netCal', 'var(--warn)', 'kcal', -250)}</div></details></div>
    <div class="card"><details class="move-section" data-key="tMicro" ${so('tMicro') ? 'open' : ''} ontoggle="${sToggle}">
      <summary>${licon('pill')} Micronutrient Coverage</summary><div class="section-body">${chartBarsRef(trendData, 'microsMet', 'var(--purple)', MICROS.length + 1)}</div></details></div>
    <div class="card"><details class="move-section" data-key="tSleep" ${so('tSleep') ? 'open' : ''} ontoggle="${sToggle}">
      <summary>${licon('moon')} Sleep</summary><div class="section-body">${lineChart(trendData, 'sleep', 'var(--purple)', 'h', 7)}</div></details></div>
    ${aestheticHtml}`;

    content.innerHTML = weekReview + trendHtml;
    refreshIcons();
  } catch (e) { content.innerHTML = `<div class="empty-state"><div class="empty-icon" style="color:var(--warn)">${licon('triangle-alert', 24)}</div>Failed to load stats</div>`; refreshIcons(); console.error(e); }
}

// Aggregate daily data into weekly averages
function aggregateWeekly(days, extraKey) {
  const weeks = []; let week = [];
  days.forEach((d, i) => {
    week.push(d);
    const dow = new Date(d.date + 'T12:00:00').getDay();
    if (dow === 0 || i === days.length - 1) {
      if (week.length > 0) {
        const avg = (k) => { const vs = week.filter(x => x[k] !== null && x[k] !== undefined).map(x => num0(x[k])); return vs.length ? Math.round(vs.reduce((a, b) => a + b, 0) / vs.length * 10) / 10 : 0; };
        const wk = { date: week[0].date, day: week[0].date.slice(5), label: week[0].date.slice(5), cal: avg('cal'), protein: avg('protein'), sleep: avg('sleep'), water: avg('water'), microsMet: avg('microsMet'), weight: avg('weight'), bodyFat: avg('bodyFat'), waist: avg('waist'), skeletalMuscle: avg('skeletalMuscle'), visceralFat: avg('visceralFat') };
        if (extraKey) wk[extraKey] = avg(extraKey);
        wk.netCal = avg('netCal');
        weeks.push(wk);
      }
      week = [];
    }
  });
  return weeks;
}

function chartBarsRef(data, key, color, maxVal, refVal) {
  const vals = data.map(d => num0(d[key]));
  if (!maxVal) maxVal = Math.max(...vals, 1);
  if (refVal && refVal > maxVal) maxVal = refVal * 1.1;
  const refPct = refVal ? (1 - refVal / maxVal) * 100 : null;
  const showLabels = data.length <= 14;
  return `<div style="position:relative"><div class="chart-bars">${data.map((d, i) => {
    const v = num0(d[key]); const h = maxVal > 0 ? (v / maxVal) * 75 : 0;
    const tipLabel = `${d.day || d.date?.slice(5) || ''}: ${v}`;
    return `<div class="chart-bar-wrap" tabindex="0" role="button" onclick="this.classList.toggle('active')" onblur="this.classList.remove('active')" style="position:relative">
      <div class="chart-bar-val">${showLabels ? (v || '') : ''}</div>
      <div class="chart-bar" style="height:${Math.max(2, h)}px;background:${color}"></div>
      ${showLabels ? `<div class="chart-bar-label">${d.day || d.date?.slice(5) || ''}</div>` : ''}
      <div class="chart-tip-bar" style="position:absolute;bottom:calc(${Math.max(2, h)}px + 22px);left:50%;transform:translateX(-50%);background:var(--card);border:1px solid var(--border);border-radius:4px;padding:2px 5px;font-size:.68rem;white-space:nowrap;z-index:10">${tipLabel}</div>
    </div>`;
  }).join("")}</div>${refPct !== null ? `<div style="position:absolute;left:0;right:0;top:calc(${refPct}% + 11px);border-top:1.5px dashed var(--muted);opacity:.5"><span style="position:absolute;right:0;top:-13px;font-size:.65rem;color:var(--muted)">${refVal}</span></div>` : ''}</div>`;
}

// Line chart with axes, spherical markers, and optional reference line
function lineChart(data, key, color, unit, refVal) {
  let pts = data.map((d, i) => ({ i, v: d[key] !== null && d[key] !== undefined ? +d[key] : NaN, label: d.day || d.date?.slice(5) || '', date: d.date })).filter(p => isFinite(p.v));
  if (key !== 'netCal' && key !== 'microsMet') pts = pts.filter(p => p.v !== 0);
  if (pts.length < 1) return `<div class="empty-state">Not enough data to show</div>`;
  const W = 340, H = 110, L = 38, R = 15, T = 10, B = 22;
  let minV = Math.min(...pts.map(p => p.v)), maxV = Math.max(...pts.map(p => p.v));
  if (refVal !== undefined) { minV = Math.min(minV, refVal); maxV = Math.max(maxV, refVal); }
  if (minV === maxV) { minV -= 1; maxV += 1; } else { const pad = (maxV - minV) * .12; minV -= pad; maxV += pad; }
  const xFor = i => pts.length > 1 ? L + (i / (data.length - 1)) * (W - L - R) : L + (W - L - R) / 2;
  const yFor = v => T + (1 - ((v - minV) / (maxV - minV))) * (H - T - B);
  const poly = pts.map(p => `${xFor(p.i).toFixed(1)},${yFor(p.v).toFixed(1)}`).join(" ");
  // Y-axis: 4 ticks
  const yTicks = [0, 1, 2, 3].map(i => { const v = minV + (maxV - minV) * i / 3; return { v, y: yFor(v) }; });
  // X-axis labels: first, middle, last
  const xLabels = [{ i: 0, p: data[0], align: 'start' }, { i: Math.floor(data.length / 2), p: data[Math.floor(data.length / 2)], align: 'middle' }, { i: data.length - 1, p: data[data.length - 1], align: 'end' }];
  const refLine = refVal !== undefined ? `<line x1="${L}" y1="${yFor(refVal).toFixed(1)}" x2="${W - R}" y2="${yFor(refVal).toFixed(1)}" stroke="var(--muted)" stroke-width=".5" stroke-dasharray="3,2" opacity=".6"/><text x="${W - R - 2}" y="${yFor(refVal) - 3}" fill="var(--muted)" font-size="7" text-anchor="end" opacity=".8">${refVal}${unit ? ' ' + unit : ''}</text>` : '';
  // Tooltip: clamp tip box inside SVG bounds
  const tipW = 42, tipH = 15;
  const tipPoints = pts.map((p, idx) => {
    const cx = xFor(p.i), cy = yFor(p.v);
    let tx = cx - tipW / 2; let ty = cy - tipH - 4;
    if (tx < L) tx = L; if (tx + tipW > W - R) tx = W - R - tipW;
    if (ty < T) ty = cy + 6;
    const label = `${p.label || p.date?.slice(5) || ''}  ${p.v}${unit ? unit : ''}`;
    return { cx, cy, tx, ty, label, idx };
  });
  return `<div class="trend"><svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;display:block" ontouchstart="">
  <!-- grid lines -->
  ${yTicks.map(t => `<line x1="${L}" y1="${t.y.toFixed(1)}" x2="${W - R}" y2="${t.y.toFixed(1)}" stroke="var(--border)" stroke-width=".3"/>`).join('')}
  <!-- y-axis labels -->
  ${yTicks.map(t => `<text x="${L - 3}" y="${t.y.toFixed(1)}" fill="var(--muted)" font-size="7" text-anchor="end" dominant-baseline="middle">${Math.round(t.v)}</text>`).join('')}
  <!-- ref line -->
  ${refLine}
  <!-- data line -->
  <polyline points="${poly}" fill="none" stroke="${color}" stroke-width="1" stroke-linecap="round" stroke-linejoin="round"/>
  <!-- data points with tooltips -->
  ${tipPoints.map(p => `<g class="chart-pt" tabindex="0" role="button" onclick="this.classList.toggle('active')" onblur="this.classList.remove('active')">
    <circle cx="${p.cx.toFixed(1)}" cy="${p.cy.toFixed(1)}" r="5" fill="transparent"/>
    <circle cx="${p.cx.toFixed(1)}" cy="${p.cy.toFixed(1)}" r="2.5" fill="${color}" stroke="var(--bg)" stroke-width=".8"/>
    <g class="chart-tip">
      <rect x="${p.tx.toFixed(1)}" y="${p.ty.toFixed(1)}" width="${tipW}" height="${tipH}" rx="3" fill="var(--card)" stroke="var(--border)" stroke-width=".6"/>
      <text x="${(p.tx + tipW / 2).toFixed(1)}" y="${(p.ty + 10).toFixed(1)}" fill="var(--text)" font-size="7" text-anchor="middle">${p.label}</text>
    </g>
  </g>`).join('')}
  <!-- x-axis labels -->
  ${xLabels.map(x => `<text x="${xFor(x.i).toFixed(1)}" y="${H - 3}" fill="var(--muted)" font-size="7" text-anchor="${x.align}">${x.p.label || x.p.date?.slice(5) || ''}</text>`).join('')}
  <!-- axis lines -->
  <line x1="${L}" y1="${T}" x2="${L}" y2="${H - B}" stroke="var(--border)" stroke-width=".5"/>
  <line x1="${L}" y1="${H - B}" x2="${W - R}" y2="${H - B}" stroke="var(--border)" stroke-width=".5"/>
</svg></div>`;
}

/* ═══════════════════════════════════════════════════
   AI ADVISOR
   ═══════════════════════════════════════════════════ */
// The chat appears twice, in the Care tab ('care') and in the popup ('popup'),
// with the same conversation.
const CHAT_IDS = {
  care: { input: 'chatInput', send: 'chatSendBtn', mic: 'careMicBtn', messages: 'chatMessages', preview: 'chatPhotoPreview', previewBox: 'chatPhotoPreviewContainer' },
  popup: { input: 'popupChatInput', send: 'popupChatSendBtn', mic: 'popupMicBtn', messages: 'popupChatMessages', preview: 'chatPhotoPreviewPopup', previewBox: 'chatPhotoPreviewContainerPopup' }
};
const chatEl = (where, part) => document.getElementById(CHAT_IDS[where][part]); // null while the Care tab is closed

const chatMessage = msg => `<div class="chat-msg ${msg.role === 'user' ? 'user' : 'assistant'}">${esc(plainText(msg.text))}</div>`;
function renderChat() { return (dayData.chatHistory || []).map(chatMessage).join(''); }

let chatPhoto = null;
async function handleChatPhoto(input, where) {
  const photo = await readPhoto(input);
  if (!photo) return;
  chatPhoto = photo;
  if (!chatEl(where, 'preview')) return;
  chatEl(where, 'preview').src = photo;
  chatEl(where, 'previewBox').style.display = 'block';
}
function clearChatPhoto() {
  chatPhoto = null;
  Object.keys(CHAT_IDS).forEach(where => { if (chatEl(where, 'previewBox')) chatEl(where, 'previewBox').style.display = 'none'; });
}

async function askAdvisor(quick, where) {
  const input = chatEl(where, 'input'), btn = chatEl(where, 'send');
  const photo = chatPhoto;
  const userMsg = quick || input?.value.trim() || (photo && "Analyze this image.");
  if (!userMsg) return;
  appendChat("user", userMsg);
  if (input) input.value = "";
  clearChatPhoto();
  if (btn) { btn.disabled = true; btn.textContent = "..."; }

  const t = computeTotals(dayData); const calTarget = getCalTarget();
  const microStr = MICROS.map(m => `${m.label}: ${(t.micros[m.key] || 0).toFixed(1)}/${m.target}${m.unit}`).join(', ');
  const eventsStr = eventsData.length > 0
    ? '\nSaved events: ' + eventsData.map(e => `${e.name} on ${e.date || '?'} ${e.time || ''} at ${e.location || '?'}${e.bookingRequired ? ' (booking required)' : ''}`).join('; ')
    : '';
  const pace = getPaceState();
  const wb = getWeekBudget();
  const paceStr = pace.show && pace.state !== 'early' ? `\nPacing: ~${pace.expected} kcal expected by now (${pace.state})` : '';
  const weekStr = wb.ok && wb.completed > 0 ? `\nWeek bank: ${wb.bank >= 0 ? '+' : ''}${wb.bank} kcal vs weekly budget; practical aim today ${wb.adjustedToday} kcal` : '';
  const hungerStr = activeItems(dayData.hungerLogs || []).length ? `\nHunger taps today: ${activeItems(dayData.hungerLogs).length}` : '';
  const summary = `Date: ${selectedDate}, Cal: ${t.cal}/${calTarget}, Protein: ${t.protein}/${TARGETS.protein}g, Carbs: ${t.carbs}/${TARGETS.carbs}g, Fat: ${t.fat}/${TARGETS.fat}g, Fiber: ${t.fiber}g, Water: ${dayData.water || 0}/${TARGETS.water}ml, Sleep: ${dayData.sleep?.hours || 0}/${TARGETS.sleep}h, Steps: ${dayData.steps || 0}, Burned: ${dayData.calBurned || 0} kcal${paceStr}${weekStr}${hungerStr}\nMicros logged so far: ${microStr}\nFoods: ${activeItems(dayData.foods).map(f => f.name).join(", ") || "none"}${eventsStr}`;
  // Run food & water detection BEFORE LLM so we can tell the bot what was actually logged
  const loggedFood = await checkAndLogFoodIntent(userMsg);
  const loggedWater = await checkAndLogWaterIntent(userMsg);
  const foodNote = loggedFood ? ` [App auto-logged food: ${loggedFood}]` : '';
  const waterNote = loggedWater ? ` [App auto-logged water: ${loggedWater}ml]` : '';

  const sys = `You are "HealThee Mate", a concise, warm, and highly capable health advisor for an Indian user doing a recomposition (cutting body fat, building muscle). Currency INR. Goals: ~${calTarget} kcal today, ${TARGETS.protein}g protein. Adherence means staying within ~10% of the calorie goal — being far under is NOT better than on-target; never praise under-eating. Keep responses under 120 words. Use plain text only — do not use markdown, asterisks, bold, bullet points, or any special formatting.
When asked about micro gaps, macros, water, fiber, or exercise, base your answer strictly on the numerical totals provided below. DO NOT guess or calculate nutrients from the "Foods" array.
If the message includes "[App auto-logged food: X]", briefly acknowledge that X was logged to the food diary, then give your normal advice.
If the message includes "[App auto-logged water: Xml]", briefly acknowledge that X ml water was logged, then give your normal advice.
IMPORTANT: Only say something was logged if the matching auto-logged tag appears in the message.
If the user asks for a recipe or cooking advice, check their macro constraints and suggest something that fits.
If the user uploaded a menu photo, identify the healthiest, highest-protein option that fits their goals.
Do NOT output JSON. Output regular conversational text only.`;

  const prompt = `My current stats:\n${summary}\n\nMessage: ${userMsg}${foodNote}${waterNote}`;

  try {
    const reply = await (photo ? fetchVisionLLM(prompt, sys, photo, false) : fetchLLM(prompt, sys, false));
    appendChat("assistant", plainText(reply));
    // After confirming a log, briefly switch to the Fuel tab so the user can see it
    if (loggedFood || loggedWater) {
      const popupWasOpen = !document.getElementById('chatPopupOverlay').classList.contains('hidden');
      setTimeout(() => {
        if (popupWasOpen) closeChatPopup();
        switchTab('fuel');
        setTimeout(() => { if (popupWasOpen) openChatPopup(); }, 2200);
      }, 900);
    }
  } catch (e) {
    appendChat("assistant", `Error: ${e.message}`);
    console.error(e);
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = "Send"; }
  }
}

function appendChat(role, text) {
  if (!dayData) return; // signed out while the answer was on its way
  const msg = { role, text };
  dayData.chatHistory = [...(dayData.chatHistory || []), msg];
  saveDay();
  Object.keys(CHAT_IDS).forEach(where => {
    const list = chatEl(where, 'messages');
    if (!list) return;
    list.insertAdjacentHTML('beforeend', chatMessage(msg));
    list.scrollTop = list.scrollHeight;
  });
}

function openChatPopup() {
  if (!dayData) return;
  const list = chatEl('popup', 'messages');
  list.innerHTML = renderChat();
  document.getElementById('chatPopupOverlay').classList.remove('hidden');
  list.scrollTop = list.scrollHeight;
  setTimeout(() => chatEl('popup', 'input').focus(), 150);
}
function closeChatPopup() {
  document.getElementById('chatPopupOverlay').classList.add('hidden');
  if (chatVoice) chatVoice.where = null; // closed while listening: don't send it
  stopChatVoice();
}
closeOnBackdrop('chatPopupOverlay', closeChatPopup);

/* ─── Speaking to the advisor: one phrase, sent as soon as it ends ─── */
let chatVoice = null; // { where, dictation } while listening

function toggleVoice(where) {
  if (chatVoice) { stopChatVoice(); return; }
  if (!canDictate()) { toast("Voice input not supported on this browser"); return; }
  const mic = chatEl(where, 'mic');
  const voice = chatVoice = { where, dictation: null };
  voice.dictation = startDictation({
    lang: 'en-IN',
    once: true,
    onStart() { mic.classList.add('recording'); toast("Listening..."); },
    onText() { },
    onEnd(text, error) {
      chatVoice = null;
      mic.classList.remove('recording');
      if (error) toast("Voice error: " + error);
      else if (text && voice.where) askAdvisor(text, where);
    }
  });
}
function stopChatVoice() { chatVoice?.dictation?.stop(); }

/* ═══════════════════════════════════════════════════
   VOICE LOG — speak, the AI sorts it, the user confirms
   ═══════════════════════════════════════════════════ */
let voiceLog = null;       // the running dictation
let voiceLogText = '';     // what is being sorted right now
let voiceLogEntries = [];  // { group, label, detail, log() } waiting for a yes

const vlogEl = part => document.getElementById('vlog' + part); // vlogMicBtn, vlogStatus, …

// Which part of the dialog shows: the microphone, the text box or the list to confirm.
function showVoiceStep(step, status) {
  vlogEl('MicArea').style.display = step === 'confirm' ? 'none' : 'flex';
  vlogEl('Transcript').classList.toggle('show', step === 'type');
  vlogEl('ParseBtn').classList.toggle('show', step === 'type');
  vlogEl('ConfirmSection').classList.toggle('show', step === 'confirm');
  if (status) vlogEl('Status').textContent = status;
}

// Tips on "record and forget", for a user's first three days.
const VOICE_TIPS = [
  'You can close this — your log processes in the background',
  'Come back anytime to review before saving',
  'Just speak naturally — we handle the rest'
];
let voiceTipTimer = null;
function startVoiceTips() {
  const isNew = currentUser && Date.now() - new Date(currentUser.metadata.creationTime) < 3 * 24 * 3600 * 1000;
  if (!isNew) return;
  const bar = vlogEl('TipBar');
  let next = 0;
  (function showNext() {
    bar.textContent = VOICE_TIPS[next++ % VOICE_TIPS.length];
    bar.classList.add('show');
    voiceTipTimer = setTimeout(() => {
      bar.classList.remove('show');
      voiceTipTimer = setTimeout(showNext, 1800);
    }, 3500);
  })();
}
function stopVoiceTips() {
  clearTimeout(voiceTipTimer);
  vlogEl('TipBar').classList.remove('show');
}

function openVoiceLogModal() {
  vlogEl('Overlay').classList.remove('hidden');
  vlogEl('Transcript').value = '';
  showVoiceStep('speak', voiceLogText ? 'Still processing your last log…' : 'Tap to speak — tell me everything you want to log');
}
function closeVoiceLogModal() {
  vlogEl('Overlay').classList.add('hidden');
  if (voiceLogText) toast('Processing in background — it opens again when ready');
  if (!voiceLog) return;
  voiceLog.discard = true;
  voiceLog.dictation?.stop();
}

function toggleVoiceLog() {
  if (voiceLog) { voiceLog.dictation?.stop(); return; }
  if (!canDictate()) { toast('Voice not supported in this browser'); return; }
  const button = vlogEl('MicBtn');
  const log = voiceLog = { dictation: null, discard: false };
  log.dictation = startDictation({
    lang: 'en-IN',
    onStart() {
      if (!button.classList.contains('listening')) startVoiceTips();
      button.classList.add('listening');
      if (!vlogEl('Status').textContent.startsWith('"')) vlogEl('Status').textContent = 'Listening...';
    },
    onText(text) { vlogEl('Status').textContent = `"${text.length > 100 ? text.slice(0, 100) + '...' : text}"`; },
    onEnd(text, error) {
      voiceLog = null;
      button.classList.remove('listening');
      stopVoiceTips();
      if (log.discard) return;
      if (error) toast('Voice error: ' + error);
      if (text) sortVoiceLog(text);
      else showVoiceStep('type', 'Nothing heard — type below and tap Process');
    }
  });
}

function parseVoiceLog() {
  const text = vlogEl('Transcript').value.trim();
  if (text) sortVoiceLog(text);
  else toast('Enter or speak something to log');
}

async function sortVoiceLog(text) {
  voiceLogText = text;
  showVoiceStep('speak', 'Processing your log…');
  try {
    voiceLogEntries = voiceEntries(await askForVoiceEntries(text));
    if (voiceLogText !== text || !dayData) return; // a newer log took over, or signed out
    if (!voiceLogEntries.length) throw new Error('Nothing to log from that');
    showVoiceEntries();
    toast('Log ready — review and confirm', 'success');
  } catch (e) {
    if (voiceLogText !== text) return;
    console.error('Voice log failed:', e);
    toast(e.message, 'error');
    // Nothing said is lost: it can be changed and sent again.
    vlogEl('Transcript').value = text;
    showVoiceStep('type', 'That didn\'t work — edit below and tap Process');
  } finally {
    if (voiceLogText === text) voiceLogText = '';
  }
}

function askForVoiceEntries(text) {
  const ids = (list, key) => list.map(x => `${x.id}:${x[key]}`).join(', ');
  const sys = `You are a health logging parser. The user will describe things they want to log in their daily health tracker. Parse their input into structured categories. Return ONLY valid JSON matching this format:
{
  "foods": [{"name":string, "meal":string, ${MACROS_JSON}}],
  "supplements": [string],
  "water_ml": number,
  "steps": number,
  "exercises": [{"text":string, "kcal":number}],
  "body": {"weight":number|null, "bodyFat":number|null, "waist":number|null, "shoulders":number|null},
  "sleep_hours": number|null,
  "skincare": [string],
  "haircare": [string],
  "delights": [string]
}
Rules:
- For foods: estimate realistic Indian-serving macros. Meal should be one of: Breakfast, Mid-Morning, Lunch, Afternoon, Dinner, Snack. Default meal based on IST time.
- For supplements: match to these IDs: ${ids(getUserSupplements(), 'name')}. Return matched IDs only.
- For skincare: match to these IDs: ${ids(getUserSkincare(), 'label')}. Return matched IDs only.
- For haircare: match to these IDs: ${ids(getUserHaircare(dow(selectedDate)), 'label')}. Return matched IDs only.
- For delights: match to these IDs: ${ids(DELIGHTS, 'name')}. Return matched IDs only.
- For exercises: estimate kcal burned for a ~60kg person.
- For body metrics: weight in kg, bodyFat in %, waist/shoulders in cm.
- Omit categories with no data (use empty arrays, null, or 0).
- Current IST hour: ${getISTHour()}`;
  return fetchLLM(`User said: "${text}"`, sys);
}

// The AI's answer as entries to confirm. log() changes dayData; the caller saves.
function voiceEntries(data) {
  const entries = [];
  const add = (group, label, log, detail = '') => entries.push({ group, label, detail, log });
  const addChecks = (group, ids, list, checks, key) => (ids || []).forEach(id => {
    const item = list.find(x => x.id === id);
    if (item) add(group, item[key], () => { dayData[checks] = lwwSet(dayData[checks], id, true); });
  });

  (data.foods || []).forEach(f => {
    const meal = f.meal || inferMealFromTime(), macros = macrosOf(f);
    add('Food', f.name, () => pushFood({ name: f.name, meal, ...macros, micros: {}, desc: 'Logged via voice', estimated: true }),
      `${meal} · ${macros.cal} kcal · P:${Math.round(macros.protein)}g C:${Math.round(macros.carbs)}g F:${Math.round(macros.fat)}g`);
  });
  addChecks('Supplements', data.supplements, getUserSupplements(), 'supplementChecks', 'name');
  const ml = Math.round(num0(data.water_ml));
  if (ml) add('Water', `${ml} ml`, () => addItem('waterLogs', 'w', { ml }));
  const steps = Math.round(num0(data.steps));
  if (steps) add('Steps', `${steps.toLocaleString()} steps`, () => addItem('stepLogs', 'step', { steps }));
  (data.exercises || []).forEach(({ text, kcal }) => {
    const burned = Math.round(num0(kcal));
    add('Exercise', text, () => addItem('customExercises', 'cx', { text, kcal: burned, isNeat: isNeatActivity(text) }), `${burned} kcal`);
  });
  [['weight', 'Weight', ' kg'], ['bodyFat', 'Body Fat', '%'], ['waist', 'Waist', ' cm'], ['shoulders', 'Shoulders', ' cm']].forEach(([key, name, unit]) => {
    const value = round1(num0(data.body?.[key]));
    if (value) add('Body Metrics', `${name}: ${value}${unit}`, () => {
      dayData.body = { ...dayData.body, [key]: value };
      if (key === 'weight') localStorage.setItem('HT_LAST_WEIGHT', value);
    });
  });
  const hours = num0(data.sleep_hours);
  if (hours) add('Sleep', `${hours} hours`, () => { dayData.sleep = { ...dayData.sleep, hours }; });
  addChecks('Skincare', data.skincare, getUserSkincare(), 'skincareChecks', 'label');
  addChecks('Haircare', data.haircare, getUserHaircare(dow(selectedDate)), 'haircareChecks', 'label');
  addChecks('Daily Delight', data.delights, DELIGHTS, 'delightChecks', 'name');
  return entries;
}

function showVoiceEntries() {
  vlogEl('Overlay').classList.remove('hidden'); // it may have been closed meanwhile
  vlogEl('ConfirmList').innerHTML = voiceLogEntries.map((entry, i) => `
    ${entry.group === voiceLogEntries[i - 1]?.group ? '' : `<div class="vlog-cat-label">${entry.group}</div>`}
    <div class="vlog-item">
      <input type="checkbox" checked value="${i}">
      <div class="vlog-item-text">${esc(entry.label)}${entry.detail ? `<div class="vlog-item-detail">${esc(entry.detail)}</div>` : ''}</div>
      <button class="vlog-remove" onclick="this.closest('.vlog-item').remove()">✕</button>
    </div>`).join('');
  showVoiceStep('confirm');
}

function confirmVoiceLog() {
  const chosen = Array.from(vlogEl('ConfirmList').querySelectorAll('input:checked'), box => voiceLogEntries[box.value]);
  chosen.forEach(entry => entry.log());
  closeVoiceLogModal();
  if (chosen.length) commitDay();
  toast(`Logged ${chosen.length} item${chosen.length !== 1 ? 's' : ''}`, 'success');
}

/* ═══════════════════════════════════════════════════
   FOOD AND WATER MENTIONED IN THE CHAT
   ═══════════════════════════════════════════════════ */
// Returns the logged food name if food was added, otherwise null.
async function checkAndLogFoodIntent(userMsg) {
  if (!/\b(ate|had|eaten|consumed|drank|drinking|having|just ate|just had)\b/i.test(userMsg)) return null;
  const mealGuess = inferMealFromTime();
  try {
    const { food } = await fetchLLM(`User message: "${userMsg}"`, `You are a food intake extractor. The user said they ate something. Extract the food and estimate macros for a standard Indian serving size. Reply ONLY with valid JSON: {"food":{"name":string,"meal":"${mealGuess}",${MACROS_JSON}}} or {"food":null} if no specific food is mentioned.`);
    if (!food?.name) return null;
    addFood({ name: food.name, meal: food.meal || mealGuess, ...macrosOf(food), micros: {}, desc: 'Added via chat', estimated: true });
    return food.name;
  } catch (e) { console.warn('Food intent extraction failed:', e.message); return null; }
}

async function checkAndLogWaterIntent(userMsg) {
  if (!/\b(water|drink|drank|drunk|hydrat|glass(?:es)?|bottle|litre|liter|ml)\b/i.test(userMsg)) return null;
  try {
    const { ml } = await fetchLLM(`User message: "${userMsg}"`, `You are a water intake extractor. The user may have mentioned drinking water. Extract the amount in ml. Reply ONLY with valid JSON: {"ml":number} or {"ml":null} if no water amount is mentioned. Conversions: 1 glass = 250ml, 1 bottle = 750ml, 1 litre/liter = 1000ml, 1 cup = 200ml.`);
    if (!num0(ml)) return null;
    addWater(Math.round(ml));
    return Math.round(ml);
  } catch (e) { console.warn('Water intent extraction failed:', e.message); return null; }
}

// Clock hour in India (UTC+5:30), whatever the device's time zone.
function getISTHourFloat() { return (Date.now() / 3600000 + 5.5) % 24; }
function getISTHour() { return Math.floor(getISTHourFloat()); }

function inferMealFromTime() {
  // Evening-shift buckets: late breakfast after the gym, packed lunch eaten
  // late at work, office dinner ~8pm, late-night home snack.
  const h = getISTHour();
  if (h <= 11) return 'Breakfast';
  if (h <= 13) return 'Mid-Morning';
  if (h <= 16) return 'Lunch';
  if (h <= 19) return 'Afternoon';
  if (h <= 22) return 'Dinner';
  return 'Snack';
}

/* ═══════════════════════════════════════════════════
   EVENTS
   ═══════════════════════════════════════════════════ */
let eventPhotos = []; // photos waiting to be read

function saveEvents() { saveUser({ events: eventsData }); }

// Drops events that ended before today. One without a date stays.
function dropPastEvents() {
  const today = todayStr(), before = eventsData.length;
  eventsData = eventsData.filter(e => !(e.endDate || e.startDate) || (e.endDate || e.startDate) >= today);
  if (eventsData.length < before) saveEvents();
}

function openEventsModal() {
  eventPhotos = [];
  openModal('Plan My Weekend', `
    <p style="font-size:.78rem;color:var(--muted);margin-bottom:.7rem">Add photos of event posters and tickets/invites to get a weekend plan with booking reminders</p>
    ${eventsData.length ? `<p style="font-size:.72rem;color:var(--muted);margin:.4rem 0 .6rem">${eventsData.length} event(s) already saved — new photos add to existing list.</p>` : ''}
    <div id="eventPhotoPreviews" style="display:flex;flex-wrap:wrap;gap:.4rem;min-height:48px;margin-bottom:.8rem"></div>
    <input type="file" id="eventPhotoInput" accept="image/*" multiple style="display:none" onchange="addEventPhotos(this)">
    <div style="display:flex;gap:.5rem">
      <button class="btn-secondary" style="flex:1" onclick="document.getElementById('eventPhotoInput').click()">Add images</button>
      <button class="btn-primary" id="analyseEventsBtn" style="flex:2" onclick="analyseEvents()">Plan weekend</button>
    </div>`);
}

async function addEventPhotos(input) {
  const files = [...input.files];
  input.value = '';
  for (const file of files) {
    try { eventPhotos.push(await shrinkPhoto(file, 1600)); } catch (e) { toast(e.message, 'error'); }
  }
  const previews = document.getElementById('eventPhotoPreviews');
  if (previews) previews.innerHTML = eventPhotos.map(src =>
    `<img src="${src}" style="width:64px;height:64px;object-fit:cover;border-radius:6px;border:1px solid var(--border)">`).join('');
}

// The event on a poster or ticket, with its booking details. Null if there is none.
async function readEvent(photo) {
  const event = await fetchVisionLLM('What event is shown in this image? Extract the basic details.',
    `Today is ${todayStr()}. Extract event info from a poster or invite. Reply ONLY with valid JSON:
{"name":string,"date":string,"time":string,"location":string,"duration":string,"description":string,"startDate":"YYYY-MM-DD","endDate":"YYYY-MM-DD"}
- startDate/endDate in YYYY-MM-DD (use current year if not shown; single-day event: endDate=startDate)
- If no event found, return {"name":null}`, photo);
  if (!event?.name) return null;
  let booking = null;
  try {
    booking = await fetchVisionLLM('Look specifically for booking, registration, or ticketing information in this image.',
      `Scan this image for: registration links, booking URLs, QR codes, RSVP instructions, ticket info, entry fees, "limited seats", "register now", "book now". Reply ONLY with valid JSON:
{"bookingRequired":boolean,"bookingInfo":string,"links":string}
- bookingRequired: true if ANY booking/registration step is needed
- bookingInfo: specific instructions or fee amount (empty string if none)
- links: any URL, QR reference, or @handle visible (empty string if none)`, photo);
  } catch (e) { console.warn('Booking check failed for', event.name, e); }
  return {
    ...event, id: genId('evt'), addedAt: new Date().toISOString(),
    bookingRequired: !!booking?.bookingRequired, bookingInfo: booking?.bookingInfo || '', links: booking?.links || ''
  };
}

async function analyseEvents() {
  if (!eventPhotos.length) { toast("Add at least one photo first"); return; }
  const btn = document.getElementById('analyseEventsBtn');
  btn.disabled = true;

  const found = [];
  try {
    for (const [i, photo] of eventPhotos.entries()) {
      btn.textContent = `Reading photo ${i + 1} of ${eventPhotos.length}...`;
      const event = await readEvent(photo);
      if (event) found.push(event);
    }
  } catch (e) {
    console.error('Event photo failed', e);
    toast('Error reading photo: ' + e.message, 'error');
    btn.disabled = false;
    btn.textContent = 'Plan weekend';
    return;
  }

  if (btn.isConnected) closeModal();
  if (found.length) {
    eventsData = [...eventsData, ...found];
    saveEvents();
    const rows = found.map((e, i) => `${i + 1}. ${e.name} | ${e.date || '?'} ${e.time || ''} | ${e.location || '?'}${e.bookingRequired ? ` (book in advance${e.bookingInfo ? ': ' + e.bookingInfo : ''})` : ''}`);
    appendChat('assistant', `Found ${found.length} event(s):\n${rows.join('\n')}`);
  } else {
    appendChat('assistant', 'No events found in the photos. Try clearer images of event posters or invites.');
  }
  if (currentTab !== 'care') openChatPopup();
  if (!found.length) return;

  const say = async (prompt, system, before = '') => {
    try { appendChat('assistant', before + plainText(await fetchLLM(prompt, system, false))); } catch (e) { console.warn('Event advice failed:', e); }
  };
  const list = (events, ...keys) => JSON.stringify(events.map(e => Object.fromEntries(keys.map(k => [k, e[k]]))));
  const today = new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'short' });
  await say(`Today is ${today}. Events: ${list(found, 'name', 'date', 'time', 'location')}. Suggest a brief weekend plan in 2-3 sentences.`,
    'You are HealThee Mate. Plain text only, no markdown, no bullet points. Max 100 words.');
  const toBook = found.filter(e => e.bookingRequired);
  if (toBook.length) {
    await say(`These events need advance booking: ${list(toBook, 'name', 'date', 'bookingInfo', 'links')}. Write a short, urgent reminder for each. Plain text only, max 80 words total.`,
      'You are HealThee Mate. Plain text only, no markdown. Be direct and actionable.', 'Booking reminders: ');
  }
}

/* ═══════════════════════════════════════════════════
   NOTIFICATIONS / REMINDERS ENGINE
   ═══════════════════════════════════════════════════ */

const reminder = r => ({ enabled: true, lastFiredTs: 0, snoozedUntilTs: 0, ...r });
const everyMin = (id, label, icon, intervalMin) => reminder({ id, label, icon, type: 'interval', intervalMin });
const atTime = (id, label, icon, timeHH, timeMM) => reminder({ id, label, icon, type: 'time', timeHH, timeMM });
const NTF_DEFAULTS = [
  everyMin('ntf_water', 'Drink Water', 'droplets', 90),
  atTime('ntf_breakfast', 'Prep Breakfast', 'utensils', 7, 30),
  atTime('ntf_lunch', 'Prep Lunch', 'utensils', 12, 0),
  atTime('ntf_dinner', 'Prep Dinner', 'utensils', 18, 30),
  atTime('ntf_exercise', 'Time to Exercise', 'dumbbell', 17, 30),
  atTime('ntf_sleep', 'Wind Down', 'moon', 22, 0),
  atTime('ntf_guardrail', 'Evening Check-in', 'shield-check', 21, 0)
];

// The saved settings, plus any default reminder added since they were saved.
// Nothing fires until the user turns the master switch on.
function _ntfLoad() {
  const cfg = readStored('HT_notifs') || { enabled: false };
  const saved = Array.isArray(cfg.reminders) ? cfg.reminders : [];
  const missing = NTF_DEFAULTS.filter(d => !saved.some(r => r.id === d.id));
  return { ...cfg, reminders: [...saved, ...missing.map(d => ({ ...d }))] };
}
function _ntfSave(cfg) { writeStored('HT_notifs', cfg); }

// Live data snapshot for nudge bodies. Reminders always describe TODAY;
// dayData may hold a different date, in which case we stay generic.
function _ntfLiveSnapshot() {
  if (!dayData || selectedDate !== todayStr()) return null;
  const t = computeTotals(dayData), target = getCalTargetFor(selectedDate);
  return {
    cal: t.cal, target, remaining: target - t.cal,
    protein: t.protein, proteinTarget: TARGETS.protein,
    fiber: t.fiber, fiberTarget: Math.round(14 * target / 1000),
    water: num0(dayData.water), waterTarget: TARGETS.water,
    week: getWeekBudget(), next: nextPlannedMeal()
  };
}

const NTF_BODY_RESOLVERS = {
  ntf_water: s => s.water >= s.waterTarget ? 'Water target hit — nice.'
    : ((s.waterTarget - s.water) / 1000).toFixed(1) + ' L to go today.',
  ntf_breakfast: s => s.next ? `Plan says: ${s.next.name} (${s.next.cal} kcal).` : null,
  ntf_lunch: s => s.next ? `${s.next.name} · ${s.next.cal} kcal. ${s.remaining - s.next.cal} left after.` : null,
  ntf_dinner: s => `Salad + 300ml water first. ${s.remaining} kcal left`
    + (s.fiber < s.fiberTarget ? ` · fiber ${Math.round(s.fiber)} of ${s.fiberTarget}g.` : '.'),
  ntf_sleep: s => s.protein < s.proteinTarget
    ? `Protein ${Math.round(s.protein)} of ${s.proteinTarget}g — thick curd before bed closes it.` : null,
  ntf_guardrail: s => {
    if (s.remaining > 300) return `${s.remaining} kcal left — a curd bowl or 2 eggs fits.`;
    if (s.remaining >= -100) return `On target: ${s.cal} of ${s.target}. Kitchen's closed.`;
    return `${-s.remaining} over today. Week bank ${s.week.bank >= 0 ? '+' : ''}${s.week.bank} — tomorrow's target is unchanged.`;
  }
};

function _ntfBodyText(r) {
  try {
    const live = _ntfLiveSnapshot();
    if (live && NTF_BODY_RESOLVERS[r.id]) { const s = NTF_BODY_RESOLVERS[r.id](live); if (s) return s; }
  } catch (_) { /* never block a notification on a data error */ }
  return r.type === 'interval' ? `Every ${r.intervalMin} minutes` : `Scheduled at ${hhmm(r)}`;
}
const hhmm = r => `${String(r.timeHH).padStart(2, '0')}:${String(r.timeMM).padStart(2, '0')}`;

function _ntfUpdateBellBadge() {
  const cfg = _ntfLoad();
  const badge = document.getElementById('ntfBadge');
  const btn = document.getElementById('ntfBellBtn');
  if (!badge) return;
  const anyActive = cfg.enabled && cfg.reminders.some(r => r.enabled);
  badge.style.display = anyActive ? 'block' : 'none';
  if (btn) btn.classList.toggle('active', anyActive);
}

function _ntfFire(r) {
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  const title = 'HealThee · ' + r.label;
  const body = _ntfBodyText(r);
  const sw = navigator.serviceWorker && navigator.serviceWorker.controller;
  if (sw) {
    sw.postMessage({ type: 'SHOW_NOTIFICATION', title, body, tag: r.id });
  } else {
    try { new Notification(title, { body, tag: r.id }); } catch (_) { }
  }
}

function _ntfIsDue(r, now) {
  if (!r.enabled || now < r.snoozedUntilTs) return false;
  if (r.type === 'interval') return now - r.lastFiredTs >= r.intervalMin * 60000;
  // Within five minutes of its time, once a day.
  const at = new Date(now), late = at.getHours() * 60 + at.getMinutes() - (r.timeHH * 60 + r.timeMM);
  return late >= 0 && late < 5 && localYmd(new Date(r.lastFiredTs)) !== localYmd(at);
}

function _ntfCheck() {
  const cfg = _ntfLoad();
  if (!currentUser || !cfg.enabled) return;
  const now = Date.now(), due = cfg.reminders.filter(r => _ntfIsDue(r, now));
  if (!due.length) return;
  due.forEach(r => { _ntfFire(r); r.lastFiredTs = now; r.snoozedUntilTs = 0; });
  _ntfSave(cfg);
}
setInterval(_ntfCheck, 60000);

// ── Modal ──────────────────────────────────────────

function openNotifModal() {
  const cfg = _ntfLoad();
  const minutes = (id, value) => `<input class="ntf-input-sm" type="number" id="${id}" min="15" max="480" step="15" value="${value}"><span class="ntf-input-label">&nbsp;min</span>`;
  const row = r => `<div class="ntf-row" id="ntfRow_${r.id}">
      <input type="checkbox" id="ntfEn_${r.id}" ${r.enabled ? 'checked' : ''}>
      <label class="ntf-row-label" for="ntfEn_${r.id}">${licon(r.icon, 13)} ${esc(r.label)}</label>
      ${r.type === 'interval' ? minutes('ntfInterval_' + r.id, r.intervalMin) : `<input class="ntf-input-sm" type="time" id="ntfTime_${r.id}" value="${hhmm(r)}">`}
      ${NTF_DEFAULTS.some(d => d.id === r.id) ? '' : `<button class="ntf-delete-btn" onclick="_ntfRemoveRow('${r.id}')" title="Remove">✕</button>`}
    </div>`;
  openModal(`${licon('bell', 14)} Reminders`, `
    <div class="ntf-master-row">
      <span>Enable Reminders</span>
      <label style="display:flex;align-items:center;gap:.4rem;cursor:pointer"><input type="checkbox" id="ntfMasterToggle" ${cfg.enabled ? 'checked' : ''} style="accent-color:var(--accent);width:16px;height:16px"></label>
    </div>
    <div style="font-size:.7rem;color:var(--muted);margin-bottom:.7rem">Notifications fire even when this tab is in the background.</div>
    <div id="ntfReminderList">${cfg.reminders.map(row).join('')}</div>
    <div style="margin-top:.85rem;padding-top:.75rem;border-top:1px solid var(--border)">
      <div style="font-size:.7rem;font-weight:600;color:var(--muted);text-transform:uppercase;letter-spacing:.05em;margin-bottom:.5rem">${licon('plus', 12)} Add Custom</div>
      <div style="display:flex;gap:.4rem;flex-wrap:wrap;align-items:center">
        <input class="ntf-input-sm wide" id="ntfCustomLabel" placeholder="Label" style="text-align:left">
        <select id="ntfCustomType" class="ntf-input-sm" style="width:auto" onchange="_ntfCustomTypeChange(this.value)">
          <option value="time">At time</option>
          <option value="interval">Every N min</option>
        </select>
        <span id="ntfCustomTimeWrap"><input class="ntf-input-sm" type="time" id="ntfCustomTime" value="08:00"></span>
        <span id="ntfCustomIntervalWrap" style="display:none">${minutes('ntfCustomInterval', 60)}</span>
        <button class="food-btn" style="padding:.3rem .65rem;font-size:.72rem" onclick="_ntfAddCustomRow()">Add</button>
      </div>
    </div>
    <div style="margin-top:1rem"><button class="btn-primary" style="width:100%" onclick="saveNotifSettings()">Save</button></div>`);
}

// Asks for permission if it was never given or refused. Null when reminders can
// be shown, else what stands in the way.
async function _ntfBlocked() {
  if (!('Notification' in window)) return 'Notifications not supported in this browser';
  if (Notification.permission === 'denied') return 'Notifications blocked — enable them in browser settings';
  if (Notification.permission === 'granted' || await Notification.requestPermission() === 'granted') return null;
  return 'Enable notifications in browser settings to use reminders';
}

// The form as it stands, added rows and edits included.
function _ntfReadForm() {
  const cfg = _ntfLoad();
  cfg.enabled = document.getElementById('ntfMasterToggle').checked;
  cfg.reminders.forEach(r => {
    const turnedOn = !r.enabled;
    r.enabled = document.getElementById('ntfEn_' + r.id).checked;
    if (r.type === 'interval') {
      const v = parseInt(document.getElementById('ntfInterval_' + r.id).value);
      if (v >= 15 && v <= 480) r.intervalMin = v;
      if (turnedOn && r.enabled && !r.lastFiredTs) r.lastFiredTs = Date.now(); // not at once
    } else {
      const time = document.getElementById('ntfTime_' + r.id).value;
      if (!time || time === hhmm(r)) return;
      [r.timeHH, r.timeMM] = time.split(':').map(Number);
      r.lastFiredTs = 0; // the new time may still come today
    }
  });
  return cfg;
}

async function saveNotifSettings() {
  const cfg = _ntfReadForm();
  const blocked = cfg.enabled ? await _ntfBlocked() : null;
  if (blocked) cfg.enabled = false;
  _ntfSave(cfg);
  _ntfUpdateBellBadge();
  closeModal();
  if (blocked) toast(blocked, 'warn');
  else if (cfg.enabled) toast('Reminders on', 'success');
  else toast('Reminder settings saved');
}

function _ntfCustomTypeChange(type) {
  document.getElementById('ntfCustomTimeWrap').style.display = type === 'time' ? '' : 'none';
  document.getElementById('ntfCustomIntervalWrap').style.display = type === 'interval' ? '' : 'none';
}

function _ntfAddCustomRow() {
  const field = id => document.getElementById(id).value;
  const label = field('ntfCustomLabel').trim(), id = genId('ntf');
  if (!label) { toast('Enter a reminder label'); return; }
  const [hh, mm] = (field('ntfCustomTime') || '08:00').split(':').map(Number);
  const cfg = _ntfReadForm();
  cfg.enabled = _ntfLoad().enabled; // the master switch waits for Save, which asks for permission
  cfg.reminders.push(field('ntfCustomType') === 'interval'
    ? { ...everyMin(id, label, 'bell', clamp(parseInt(field('ntfCustomInterval')) || 60, 15, 480)), lastFiredTs: Date.now() }
    : atTime(id, label, 'bell', hh, mm));
  const wasOn = document.getElementById('ntfMasterToggle').checked;
  _ntfSave(cfg);
  openNotifModal(); // again, with the new row
  document.getElementById('ntfMasterToggle').checked = wasOn;
}

function _ntfRemoveRow(id) {
  const cfg = _ntfLoad();
  cfg.reminders = cfg.reminders.filter(r => r.id !== id);
  _ntfSave(cfg);
  document.getElementById('ntfRow_' + id).remove();
}

/* ═══════════════════════════════════════════════════
   START
   ═══════════════════════════════════════════════════ */
// The key 'theme' belongs to MyExpenses, on the same origin with other values.
// HealThee used it too, so move a choice made here over once.
const oldTheme = localStorage.getItem('theme');
if (!localStorage.getItem('HT_theme') && ['dark', 'light'].includes(oldTheme)) {
  localStorage.setItem('HT_theme', oldTheme);
  localStorage.removeItem('theme');
}
useTheme({ key: 'HT_theme', dark: 'dark', light: 'light' });

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(() => { });
}
