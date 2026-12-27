/* ═══════════════════════════════════════════════════
   CONFIG SETTINGS
   ═══════════════════════════════════════════════════ */
const firebaseConfig = {
  apiKey: "AIzaSyCoNi8TvF5IvS59Yn_5LIkB74LoOY8RmtM",
  authDomain: "healthee-7e468.firebaseapp.com",
  projectId: "healthee-7e468",
  storageBucket: "healthee-7e468.firebasestorage.app",
  messagingSenderId: "343148263862",
  appId: "1:343148263862:web:7b104ed9f00c5d74296917"
};

const MAX_USERS = 25;
const HEIGHT_CM = 162;
firebase.initializeApp(firebaseConfig);
const auth = firebase.auth();
const db = firebase.firestore();
db.enablePersistence({ synchronizeTabs: true }).catch(() => { });

/* ═══════════════════════════════════════════════════
   STATE
   ═══════════════════════════════════════════════════ */
let currentUser = null;
let currentTab = "fuel";
let selectedDate = null;
let dayData = null;
let chatHistory = [];
let userProfile = null; // Profile settings from Firestore
let eventsData = []; // Persisted across sessions in Firestore

/* ═══════════════════════════════════════════════════
   CONSTANTS: Plan, workouts, supplements, targets
   ═══════════════════════════════════════════════════ */
const TARGETS = {
  calTraining: 2050, calRest: 1850,
  protein: 137, carbs: 220, fat: 62, fiber: 30,
  water: 3500, sleep: 8, steps: 8000, burn: 400
};

const AESTHETIC_GOALS = {
  weight: 57,
  bodyFat: 12,
  waist: 72,
  swRatio: 1.6,
  skeletalMuscle: 28,
  visceralFat: 4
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

const HAIRCARE_SCHEDULE = {
  1: [{ id: "hc_keto", label: "Ketoconazole shampoo" }, { id: "hc_cond", label: "Conditioner (lengths)" }, { id: "hc_serum", label: "Serum/oil on ends" }],
  2: [{ id: "hc_rinse", label: "Water rinse only" }],
  3: [{ id: "hc_rotate", label: "Rotation shampoo" }, { id: "hc_cond", label: "Conditioner" }, { id: "hc_serum", label: "Serum/oil" }],
  4: [{ id: "hc_rinse", label: "Water rinse only" }],
  5: [{ id: "hc_keto", label: "Ketoconazole shampoo" }, { id: "hc_cond", label: "Conditioner" }, { id: "hc_serum", label: "Serum/oil" }],
  6: [{ id: "hc_mask", label: "Repair mask (weekly)" }, { id: "hc_serum", label: "Serum/oil if needed" }],
  0: [{ id: "hc_light", label: "Light day (rinse or none)" }, { id: "hc_serum", label: "Serum/oil if needed" }]
};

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

const FLEXIBILITY_TASKS = [
  { id: "flex_hips", label: "Hip flexor stretch 45s/side" },
  { id: "flex_hams", label: "Hamstring stretch 45s/side" },
  { id: "flex_chest", label: "Doorway pec stretch 45s/side" },
  { id: "flex_thoracic", label: "Thoracic openers 6/side" },
  { id: "flex_breathing", label: "2 min slow nasal breathing" }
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
// NB plans reuse male warmup/cooldown since they're balanced already
const WARMUP_PLAN_NB = WARMUP_PLAN;
const COOLDOWN_PLAN_NB = COOLDOWN_PLAN;

// Helpers to pick the right plan based on gender
function getWorkoutPlan() {
  const g = (userProfile || {}).gender;
  if (g === 'female') return WORKOUT_PLAN_F;
  if (g === 'nonbinary') return WORKOUT_PLAN_NB;
  return WORKOUT_PLAN;
}
function getWarmupPlan() {
  const g = (userProfile || {}).gender;
  if (g === 'female') return WARMUP_PLAN_F;
  if (g === 'nonbinary') return WARMUP_PLAN_NB;
  return WARMUP_PLAN;
}
function getCooldownPlan() {
  const g = (userProfile || {}).gender;
  if (g === 'female') return COOLDOWN_PLAN_F;
  if (g === 'nonbinary') return COOLDOWN_PLAN_NB;
  return COOLDOWN_PLAN;
}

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
  "Shoulder Press 3×8-12": 40, "Cable Fly 2×12-15": 20, "Back Squat/Goblet Squat 4×6-10": 75, "Walking Lunges 3×12/side": 45, "Hip Thrust 3×10-12": 45, "Ab Wheel/Cable Crunch 3×10-15": 25, "Cable Row 3×12-15": 25, "Bodyweight Squats 3×15": 15, "Push-ups 3×10-15": 20, "Trap Bar Deadlift 3×4-8": 70, "Bulgarian Split Squat 3×10-12/side": 50, "Hip Thrust 3×10-12": 45, "Leg Extension 2×12-15": 25, "Farmer's Carries 3×30-45s": 20, "Pigeon pose 60s/side": 5, "Full body foam roll 3 min": 6, "Shoulder wall slides 10 reps": 3, "Standing Calf Raises 3×12-15": 20,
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
function exDoneLabel(std) {
  return exSlotLabels(std).find(l => lwwGet(dayData.exerciseChecks, l)) || null;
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
// Lucide icon helper: returns an inline <i> element string for the given icon name
function lucide_icon(name, size = 16, extra = '') {
  return `<i data-lucide="${name}" style="width:${size}px;height:${size}px;display:inline-flex" ${extra}></i>`;
}
// Short alias
window.licon = lucide_icon;
// Re-create Lucide icons after DOM updates
function refreshIcons() {
  if (typeof lucide !== 'undefined' && lucide.createIcons) {
    setTimeout(() => lucide.createIcons(), 10);
  }
}

function localDateStr(date = new Date()) {
  const d = new Date(date.getTime() - (date.getTimezoneOffset() * 60000));
  return d.toISOString().split("T")[0];
}
function todayStr() { return localDateStr(); }
function dow(d) { return new Date(d + "T12:00:00").getDay(); }
function fmtDate(d) { return new Date(d + "T12:00:00").toLocaleDateString("en-IN", { weekday: "short", month: "short", day: "numeric" }); }
// Regex escape (no DOM node per call); also escapes quotes so values are safe inside HTML attributes
const _escRe = /[&<>"']/g, _escMap = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
function esc(s) { return s == null ? "" : String(s).replace(_escRe, c => _escMap[c]); }
function num0(x) { const n = +x; return (isFinite(n) && n >= 0) ? n : 0; }
function genId(p = "id") { return `${p}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`; }
function clamp(n, lo, hi) { return Math.max(lo, Math.min(hi, n)); }
function calcBMI(kg) { return kg > 0 ? kg / ((HEIGHT_CM / 100) ** 2) : 0; }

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
  const el = Math.floor((new Date(dateKey + "T12:00:00") - new Date(r.start + "T12:00:00")) / 86400000);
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

function weekStartOf(dateKey) {
  const d = new Date(dateKey + "T12:00:00");
  d.setDate(d.getDate() + (d.getDay() === 0 ? -6 : 1 - d.getDay()));
  return localDateStr(d);
}
function weekDatesOf(dateKey) {
  const s = new Date(weekStartOf(dateKey) + "T12:00:00");
  return Array.from({ length: 7 }, (_, i) => { const d = new Date(s); d.setDate(s.getDate() + i); return localDateStr(d); });
}

function _wkLoad() {
  if (_wkCache) return _wkCache;
  try { _wkCache = JSON.parse(localStorage.getItem(HT_WK_KEY) || 'null'); } catch (_) { _wkCache = null; }
  return _wkCache;
}
function _wkSave() { try { localStorage.setItem(HT_WK_KEY, JSON.stringify(_wkCache)); } catch (_) { } }

// Sync, no network — called from saveDay/loadDay so the cache tracks edits.
function _wkPut(dateKey, cal) {
  try {
    const ws = weekStartOf(dateKey), uid = (typeof currentUser !== 'undefined' && currentUser) ? currentUser.uid : null;
    const c = _wkLoad();
    if (!c || c.weekStart !== ws || c.uid !== uid) _wkCache = { uid, weekStart: ws, builtAt: 0, days: {} };
    _wkCache.days[dateKey] = cal;
    _wkSave();
  } catch (_) { }
}

function getWeekBudget(dateKey) {
  const dk = dateKey || selectedDate || todayStr(), today = todayStr();
  const dates = weekDatesOf(dk), c = _wkLoad();
  const uid = (typeof currentUser !== 'undefined' && currentUser) ? currentUser.uid : null;
  const have = !!(c && c.weekStart === weekStartOf(dk) && c.uid === uid);
  const liveCal = (typeof dayData !== 'undefined' && dayData) ? computeTotals(dayData).cal : 0;

  const cells = dates.map(d => {
    const target = getCalTargetFor(d);
    let cal = null;
    if (d === selectedDate) cal = liveCal;
    else if (have && typeof c.days[d] === 'number') cal = c.days[d];
    return { date: d, target, cal, isToday: d === today, isFuture: d > today };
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
    ok: have || completed > 0, partial: !have,
    cells, weekTarget: cells.reduce((s, x) => s + x.target, 0),
    consumed, bank: Math.round(bank), completed, daysLeft,
    adj, todayTarget, adjustedToday: todayTarget + adj,
    carry: Math.round(bank - adj * daysLeft) // unrepayable at ±200/day — forgiven, informational only
  };
}

async function refreshWeekCache(force) {
  if (typeof currentUser === 'undefined' || !currentUser || typeof db === 'undefined') return;
  const ws = weekStartOf(todayStr()), c = _wkLoad();
  if (!force && c && c.weekStart === ws && c.uid === currentUser.uid && Date.now() - (c.builtAt || 0) < 600000) return;
  try {
    const dates = weekDatesOf(todayStr()), days = {};
    const snap = await db.collection("users").doc(currentUser.uid).collection("days")
      .where(firebase.firestore.FieldPath.documentId(), ">=", dates[0])
      .where(firebase.firestore.FieldPath.documentId(), "<=", dates[6]).get();
    snap.docs.forEach(doc => { days[doc.id] = computeTotals({ ...emptyDay(), ...doc.data() }).cal; });
    _wkCache = { uid: currentUser.uid, weekStart: ws, builtAt: Date.now(), days };
    _wkSave();
    if (typeof currentTab !== 'undefined' && currentTab === 'fuel') render();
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

function recompute() {
  dayData.water = activeItems(dayData.waterLogs).reduce((s, l) => s + num0(l.ml), 0);
  dayData.steps = activeItems(dayData.stepLogs).reduce((s, l) => s + Math.round(num0(l.steps)), 0);
  const w = num0(dayData.body?.weight);
  const walk = dayData.steps > 0 ? estimateWalkCal(dayData.steps, w || 70) : 0;
  const customItems = activeItems(dayData.customExercises);
  const customNeat = customItems.filter(x => x.isNeat).reduce((s, x) => s + num0(x.kcal), 0);
  const customEx = customItems.filter(x => !x.isNeat).reduce((s, x) => s + num0(x.kcal), 0);
  // Exercise kcal from checked workout items — at most one variant per slot
  // counts, using that variant's own kcal, so equipment-mode switches reconcile
  let exKcal = 0;
  const d = dow(selectedDate);
  const wo = getWorkoutPlan()[d];
  if (wo) wo.exercises.forEach(std => { const dl = exDoneLabel(std); if (dl) exKcal += exKcalOf(dl, std); });
  (getWarmupPlan()[d] || []).forEach(ex => { if (lwwGet(dayData.warmupChecks, ex.id)) exKcal += num0(ex.kcal); });
  (getCooldownPlan()[d] || []).forEach(ex => { if (lwwGet(dayData.cooldownChecks, ex.id)) exKcal += num0(ex.kcal); });
  PELVIC_EXERCISES.forEach(ex => { if (lwwGet(dayData.pelvicChecks, ex.id)) exKcal += num0(ex.kcal); });
  dayData.neatCal = Math.round(walk + customNeat);
  dayData.exerciseCal = Math.round(exKcal + customEx);
  dayData.calBurned = Math.round(dayData.neatCal + dayData.exerciseCal);
}

function estimateWalkCal(steps, kg) {
  const dist = (steps * 0.762) / 1000; const mins = (dist / 5) * 60; return (3.3 * 3.5 * kg / 200) * mins;
}

function touch() { dayData.rev = (dayData.rev || 0) + 1; dayData.updatedAt = new Date().toISOString(); }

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
let obStep = 1;
let obData = { height: '', weight: '', gender: '', goalText: '', weightGoal: 'lose', weightGoalRate: 0.5, gainRate: 0.3, recomposeMusclePct: 30, exerciseGoal: 5, tracks: { trackNutrition: true, trackExercise: true, trackWellness: true, trackSkincare: true, trackHaircare: true, trackTrends: true }, aestheticTargets: {} };

function startOnboarding() {
  obStep = 1;
  obData = { height: '', weight: '', gender: '', goalText: '', weightGoal: 'lose', weightGoalRate: 0.5, gainRate: 0.3, recomposeMusclePct: 30, exerciseGoal: 5, tracks: { trackNutrition: true, trackExercise: true, trackWellness: true, trackSkincare: true, trackHaircare: true, trackTrends: true }, aestheticTargets: {} };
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
        <input type="number" id="obHeight" class="form-field" value="${obData.height}" placeholder="e.g. 170" style="width:100%;box-sizing:border-box;height:2.4rem;font-family:var(--font);font-size:.82rem;padding:.45rem .6rem;border-radius:6px;border:1px solid var(--input-border);background:var(--input-bg);color:var(--text);outline:none">
      </div>
      <div class="onboard-section">
        <div class="onboard-section-title">Weight (kg)</div>
        <input type="number" id="obWeight" class="form-field" value="${obData.weight}" placeholder="e.g. 65" style="width:100%;box-sizing:border-box;height:2.4rem;font-family:var(--font);font-size:.82rem;padding:.45rem .6rem;border-radius:6px;border:1px solid var(--input-border);background:var(--input-bg);color:var(--text);outline:none">
      </div>
      <div class="onboard-section">
        <div class="onboard-section-title">Gender</div>
        <div class="ob-gender-wrap">
          <button class="ob-gender-btn ${obData.gender === 'male' ? 'selected' : ''}" onclick="obSelectGender('male')">Male</button>
          <button class="ob-gender-btn ${obData.gender === 'female' ? 'selected' : ''}" onclick="obSelectGender('female')">Female</button>
          <button class="ob-gender-btn ${obData.gender === 'nonbinary' ? 'selected' : ''}" onclick="obSelectGender('nonbinary')">Non-binary / Queer</button>
        </div>
      </div>
      <div class="ob-nav">
        <button class="btn-primary" onclick="obNext(1)">Next</button>
      </div>
    </div>`;
  } else if (obStep === 2) {
    const showGoalResult = obData._goalSet;
    const wg = obData.weightGoal;
    const rateField = wg === 'lose' ? `<div style="margin-top:.3rem;display:flex;align-items:center;gap:.3rem"><input type="number" id="obWeightRate" value="${obData.weightGoalRate}" step="0.1" style="width:70px;height:2rem;font-family:var(--font);font-size:.8rem;padding:.3rem .5rem;border-radius:5px;border:1px solid var(--input-border);background:var(--input-bg);color:var(--text);outline:none" onchange="obData.weightGoalRate=parseFloat(this.value)||0.5"><span style="font-size:.68rem;color:var(--muted)">kg / week</span></div>` :
      wg === 'gain' ? `<div style="margin-top:.3rem;display:flex;align-items:center;gap:.3rem"><input type="number" id="obGainRate" value="${obData.gainRate}" step="0.1" style="width:70px;height:2rem;font-family:var(--font);font-size:.8rem;padding:.3rem .5rem;border-radius:5px;border:1px solid var(--input-border);background:var(--input-bg);color:var(--text);outline:none" onchange="obData.gainRate=parseFloat(this.value)||0.3"><span style="font-size:.68rem;color:var(--muted)">kg / week</span></div>` :
        wg === 'recompose' ? `<div style="margin-top:.3rem;display:flex;align-items:center;gap:.3rem"><input type="number" id="obMusclePct" value="${obData.recomposeMusclePct}" step="1" style="width:70px;height:2rem;font-family:var(--font);font-size:.8rem;padding:.3rem .5rem;border-radius:5px;border:1px solid var(--input-border);background:var(--input-bg);color:var(--text);outline:none" onchange="obData.recomposeMusclePct=parseFloat(this.value)||30"><span style="font-size:.68rem;color:var(--muted)">% muscle mass target</span></div>` : '';

    el.innerHTML = `<div class="onboard-card">
      <div class="onboard-step-dots">${dots}</div>
      <div class="onboard-title">Your Goals</div>
      <div class="onboard-subtitle">Tell us what you'd like to achieve, and we'll set up personalised goals for you.</div>
      <div class="onboard-section">
        <div class="onboard-section-title">What are you looking to achieve?</div>
        <textarea class="ob-textarea" id="obGoalText" placeholder="e.g. I want to lose some belly fat and build lean muscle, while staying active 4-5 days a week">${obData.goalText || ''}</textarea>
        <button class="ob-ai-btn" id="obAiBtn" onclick="obAskAI()">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 2a2 2 0 0 1 2 2c0 .74-.4 1.39-1 1.73V7h1a7 7 0 0 1 7 7h1a1 1 0 0 1 1 1v3a1 1 0 0 1-1 1h-1.27A7 7 0 0 1 8 18H7a1 1 0 0 1-1-1v-3a1 1 0 0 1 1-1h1a5 5 0 0 1 5-5V5.73c-.6-.34-1-.99-1-1.73a2 2 0 0 1 2-2z"/></svg>
          Set goals with AI
        </button>
      </div>
      <div id="obGoalLoading" style="display:none;text-align:center;padding:1rem;color:var(--muted);font-size:.78rem">Thinking...</div>
      <div class="ob-goal-result ${showGoalResult ? 'visible' : ''}" id="obGoalResult">
        <div class="onboard-section">
          <div class="onboard-section-title">Weight Goal</div>
          <label class="profile-option ${wg === 'lose' ? 'selected' : ''}" onclick="obSetWeightGoal('lose')">
            <input type="radio" name="obWG" value="lose" ${wg === 'lose' ? 'checked' : ''}> Lose weight
          </label>
          ${wg === 'lose' ? rateField : ''}
          <label class="profile-option ${wg === 'gain' ? 'selected' : ''}" onclick="obSetWeightGoal('gain')">
            <input type="radio" name="obWG" value="gain" ${wg === 'gain' ? 'checked' : ''}> Gain weight
          </label>
          ${wg === 'gain' ? rateField : ''}
          <label class="profile-option ${wg === 'maintain' ? 'selected' : ''}" onclick="obSetWeightGoal('maintain')">
            <input type="radio" name="obWG" value="maintain" ${wg === 'maintain' ? 'checked' : ''}> Maintain
          </label>
          <label class="profile-option ${wg === 'recompose' ? 'selected' : ''}" onclick="obSetWeightGoal('recompose')">
            <input type="radio" name="obWG" value="recompose" ${wg === 'recompose' ? 'checked' : ''}> Recompose
          </label>
          ${wg === 'recompose' ? rateField : ''}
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
    const chipHtml = (key, icon, label) => `<label class="profile-chip ${t[key] ? 'active' : ''}" onclick="this.classList.toggle('active');obData.tracks.${key}=this.classList.contains('active');if('${key}'==='trackTrends')setTimeout(renderOnboardStep,10)"><input type="checkbox" ${t[key] ? 'checked' : ''} style="display:none"> ${licon(icon)} ${label}</label>`;

    // Aesthetic targets sub-section (only if Trends is checked)
    let aesHtml = '';
    if (t.trackTrends) {
      const g = obData.gender;
      const defs = obGetDefaultAesthetic();
      const at = obData.aestheticTargets;
      if (g === 'male' || g === 'nonbinary') {
        aesHtml += `<div class="onboard-section" style="margin-top:.6rem">
          <div class="onboard-section-title">Target Shoulder-to-Waist Ratio</div>
          <div style="display:flex;align-items:center;gap:.4rem">
            <input type="number" id="obAesSW" value="${at.swRatio || defs.swRatio}" step="0.05" style="width:80px;height:2rem;font-family:var(--font);font-size:.82rem;padding:.3rem .5rem;border-radius:5px;border:1px solid var(--input-border);background:var(--input-bg);color:var(--text);outline:none">
            <span style="font-size:.68rem;color:var(--muted)">(1.4 = good, 1.6 = excellent)</span>
          </div>
        </div>`;
      }
      if (g === 'female' || g === 'nonbinary') {
        aesHtml += `<div class="onboard-section" style="margin-top:.6rem">
          <div class="onboard-section-title">Target Waist-to-Hip Ratio</div>
          <div style="display:flex;align-items:center;gap:.4rem">
            <input type="number" id="obAesWH" value="${at.whRatio || defs.whRatio}" step="0.01" style="width:80px;height:2rem;font-family:var(--font);font-size:.82rem;padding:.3rem .5rem;border-radius:5px;border:1px solid var(--input-border);background:var(--input-bg);color:var(--text);outline:none">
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
    refreshIcons();
  } else if (obStep === 4) {
    // FTUE - show app with overlay
    el.style.display = 'none';
    document.getElementById('mainApp').style.display = 'block';
    document.getElementById('bottomNav').style.display = 'block';
    document.getElementById('floatCta').style.display = '';
    document.getElementById('ntfBellBtn').style.display = 'flex';
    initApp();
    showFTUE();
  }
  if (obStep <= 3) refreshIcons();
}

function obSelectGender(g) {
  obData.gender = g;
  document.querySelectorAll('.ob-gender-btn').forEach(b => b.classList.remove('selected'));
  event.target.classList.add('selected');
}

function obSetWeightGoal(goal) {
  // Save current rate values before re-render
  const rateEl = document.getElementById('obWeightRate');
  const gainEl = document.getElementById('obGainRate');
  const muscleEl = document.getElementById('obMusclePct');
  if (rateEl) obData.weightGoalRate = parseFloat(rateEl.value) || 0.5;
  if (gainEl) obData.gainRate = parseFloat(gainEl.value) || 0.3;
  if (muscleEl) obData.recomposeMusclePct = parseFloat(muscleEl.value) || 30;
  obData.weightGoal = goal;
  renderOnboardStep();
}

function obGetDefaultAesthetic() {
  const g = obData.gender;
  if (g === 'female') return { whRatio: 0.70, weight: 55, bodyFat: 20, waist: 68, skeletalMuscle: 22, visceralFat: 4 };
  if (g === 'nonbinary') return { swRatio: 1.5, whRatio: 0.75, weight: 60, bodyFat: 16, waist: 72, skeletalMuscle: 25, visceralFat: 4 };
  return { swRatio: 1.6, weight: 57, bodyFat: 12, waist: 72, skeletalMuscle: 28, visceralFat: 4 }; // male default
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

    const result = await fetchLLM(prompt, 'You are a concise health advisor. Return only the JSON object requested, no explanation.', 'groq', 'llama-3.3-70b-versatile', true);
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
    obData.exerciseGoal = parseInt(document.getElementById('obExGoal')?.value) || 5;
  } else if (obStep === 3) {
    const swEl = document.getElementById('obAesSW');
    const whEl = document.getElementById('obAesWH');
    if (swEl) obData.aestheticTargets.swRatio = parseFloat(swEl.value) || 1.6;
    if (whEl) obData.aestheticTargets.whRatio = parseFloat(whEl.value) || 0.70;
  }
}

async function obNext(fromStep) {
  obSaveCurrentStep();
  if (fromStep === 1) {
    if (!obData.height || !obData.weight) { toast('Please enter your height and weight', 'warn'); return; }
    if (!obData.gender) { toast('Please select your gender', 'warn'); return; }
    // Pre-populate aesthetic defaults based on gender
    obData.aestheticTargets = obGetDefaultAesthetic();
    obStep = 2;
    renderOnboardStep();
  } else if (fromStep === 2) {
    if (!obData._goalSet) {
      // If user didn't use AI, just show the goal options
      obData._goalSet = true;
      renderOnboardStep();
      return;
    }
    obStep = 3;
    renderOnboardStep();
  } else if (fromStep === 3) {
    // Save everything to profile and Firestore
    await obFinish();
  }
}

async function obFinish() {
  const p = getDefaultProfile();
  p.height = parseFloat(obData.height) || 162;
  p.weight = parseFloat(obData.weight) || 0;
  p.gender = obData.gender || 'male';
  p.weightGoal = obData.weightGoal;
  p.weightGoalRate = obData.weightGoalRate;
  p.gainRate = obData.gainRate;
  p.recomposeMusclePct = obData.recomposeMusclePct;
  p.exerciseGoal = obData.exerciseGoal;
  Object.assign(p, obData.tracks);
  p.aestheticTargets = obData.aestheticTargets;
  p.customSkincare = [];
  p.customHaircare = [];
  p.customSupplements = [];
  p.onboardingComplete = true;

  try {
    userProfile = p;
    await db.collection("users").doc(currentUser.uid).set({ profile: p }, { merge: true });
    HEIGHT_CM_DYNAMIC = p.height || 162;
    _htWriteCache(currentUser.uid, selectedDate || todayStr(), null, userProfile);

    // Also save initial weight to today's body data
    if (p.weight > 0) {
      const dateKey = todayStr();
      const dayRef = db.collection("users").doc(currentUser.uid).collection("days").doc(dateKey);
      const daySnap = await dayRef.get();
      const existing = daySnap.exists ? daySnap.data() : {};
      const body = existing.body || {};
      if (!body.weight) {
        body.weight = p.weight;
        await dayRef.set({ body }, { merge: true });
        localStorage.setItem("HT_LAST_WEIGHT", p.weight);
      }
    }

    obStep = 4;
    renderOnboardStep();
  } catch (e) {
    toast('Setup failed: ' + e.message, 'error');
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
/* Detect environments where popups won't work */
function shouldUseRedirect() {
  const isStandalone = window.matchMedia('(display-mode: standalone)').matches
    || window.navigator.standalone === true;
  const ua = navigator.userAgent || '';
  const isInApp = /FBAN|FBAV|Instagram|Line\/|Twitter|MicroMessenger/i.test(ua);
  return isStandalone || isInApp;
}

/* 5-second fallback: if Firebase auth doesn't resolve, show login screen */
let authResolved = false;
const authFallbackTimer = setTimeout(() => {
  if (!authResolved) {
    console.warn('[Auth] Timeout — showing login screen as fallback');
    document.getElementById('authLoading').style.display = 'none';
    document.getElementById('loginScreen').style.display = 'flex';
  }
}, 5000);

auth.onAuthStateChanged(async user => {
  authResolved = true;
  clearTimeout(authFallbackTimer);
  document.getElementById("authLoading").style.display = "none";
  if (user) {
    currentUser = user;
    document.getElementById("loginScreen").style.display = "none";
    document.getElementById("userMenu").style.display = "flex";
    document.getElementById("userAvatar").src = user.photoURL || "";
    try {
      const doc = await db.collection("users").doc(user.uid).get();
      if (doc.exists) {
        // Check if onboarding was completed (or user predates onboarding — has profile data)
        const profile = doc.data().profile;
        const hasLegacyProfile = profile && (profile.height || profile.weightGoal);
        if ((profile && profile.onboardingComplete) || hasLegacyProfile) {
          // Backfill onboardingComplete + gender for legacy users
          if (hasLegacyProfile && !profile.onboardingComplete) {
            profile.onboardingComplete = true;
            if (!profile.gender) profile.gender = 'male';
            db.collection("users").doc(user.uid).set({ profile }, { merge: true });
          }
          document.getElementById("mainApp").style.display = "block";
          document.getElementById("bottomNav").style.display = "block";
          document.getElementById("floatCta").style.display = "";
          document.getElementById("ntfBellBtn").style.display = "flex";
          initApp();
        } else {
          // Truly new user with no profile data — start onboarding
          startOnboarding();
        }
      } else {
        const statsDoc = await db.collection("metadata").doc("stats").get();
        const cnt = statsDoc.exists ? (statsDoc.data().userCount || 0) : 0;
        if (cnt >= MAX_USERS) { document.getElementById("capScreen").style.display = "flex"; return; }
        await db.runTransaction(async tx => {
          const s = await tx.get(db.collection("metadata").doc("stats"));
          const c = s.exists ? (s.data().userCount || 0) : 0;
          if (c >= MAX_USERS) throw new Error("CAP");
          tx.set(db.collection("users").doc(user.uid), {
            displayName: user.displayName || "", email: user.email || "", photoURL: user.photoURL || "",
            createdAt: firebase.firestore.FieldValue.serverTimestamp()
          });
          tx.set(db.collection("metadata").doc("stats"), { userCount: c + 1 }, { merge: true });
        });
        // New user — start onboarding wizard
        startOnboarding();
      }
    } catch (err) {
      if (err.message === "CAP") { document.getElementById("capScreen").style.display = "flex"; return; }
      toast("Error: " + err.message, "error");
    }
    return;
  }
  currentUser = null;
  _htClearCache();
  document.getElementById("loginScreen").style.display = "flex";
  document.getElementById("mainApp").style.display = "none";
  document.getElementById("bottomNav").style.display = "none";
  document.getElementById("capScreen").style.display = "none";
  document.getElementById("onboardScreen").style.display = "none";
  document.getElementById("userMenu").style.display = "none";
  document.getElementById("ntfBellBtn").style.display = "none";
});

function signInWithGoogle() {
  const provider = new firebase.auth.GoogleAuthProvider();
  const loginBtn = document.querySelector('.login-btn');
  if (loginBtn) { loginBtn.disabled = true; loginBtn.style.opacity = '0.6'; }

  if (shouldUseRedirect()) {
    document.getElementById('loginScreen').style.display = 'none';
    document.getElementById('authLoading').style.display = 'flex';
    auth.signInWithRedirect(provider);
    return;
  }

  auth.signInWithPopup(provider).catch(e => {
    const code = e.code || '';

    // Popup blocked or unsupported → fall back to redirect
    if (code === 'auth/popup-blocked' ||
      code === 'auth/operation-not-supported-in-this-environment' ||
      code === 'auth/internal-error') {
      console.log('[Auth] Popup failed (' + code + '), falling back to redirect');
      document.getElementById('loginScreen').style.display = 'none';
      document.getElementById('authLoading').style.display = 'flex';
      auth.signInWithRedirect(provider);
      return;
    }

    // User closed popup — just re-enable button
    if (code === 'auth/popup-closed-by-user' || code === 'auth/popup-closed-by-browser' ||
      code === 'auth/cancelled-popup-request') {
      if (loginBtn) { loginBtn.disabled = false; loginBtn.style.opacity = '1'; }
      return;
    }

    if (code === 'auth/network-request-failed') {
      toast('Network error — check your connection', 'error');
    } else {
      toast('Sign-in failed: ' + e.message, 'error');
    }
    if (loginBtn) { loginBtn.disabled = false; loginBtn.style.opacity = '1'; }
  });
}
function signOut() { _htClearCache(); auth.signOut(); }
// Document click listener moved or removed since dropdown is gone

/* ── localStorage instant-render cache ───────────────────────────── */
const HT_C = 'HT_C_';
function _htWriteCache(uid, date, day, profile) {
  try {
    localStorage.setItem(HT_C + 'uid', uid);
    localStorage.setItem(HT_C + 'date', date);
    if (day) localStorage.setItem(HT_C + 'day', JSON.stringify(day));
    if (profile) localStorage.setItem(HT_C + 'profile', JSON.stringify(profile));
  } catch (_) { }
}
function _htReadCache() {
  try {
    const uid = localStorage.getItem(HT_C + 'uid');
    const date = localStorage.getItem(HT_C + 'date');
    const day = JSON.parse(localStorage.getItem(HT_C + 'day') || 'null');
    const prof = JSON.parse(localStorage.getItem(HT_C + 'profile') || 'null');
    return uid && date ? { uid, date, day, profile: prof } : null;
  } catch (_) { return null; }
}
function _htClearCache() {
  try { [HT_C + 'uid', HT_C + 'date', HT_C + 'day', HT_C + 'profile'].forEach(k => localStorage.removeItem(k)); } catch (_) { }
}

/* ═══════════════════════════════════════════════════
   FIRESTORE CRUD
   ═══════════════════════════════════════════════════ */
function dayRef(dateKey) { return db.collection("users").doc(currentUser.uid).collection("days").doc(dateKey); }

async function loadDay(silent = false) {
  try {
    const doc = await dayRef(selectedDate).get();
    const fresh = doc.exists ? { ...emptyDay(), ...doc.data() } : emptyDay();
    const changed = silent ? JSON.stringify(fresh) !== JSON.stringify(dayData) : true;
    dayData = fresh;
    if (currentUser) _htWriteCache(currentUser.uid, selectedDate, dayData, null);
    _wkPut(selectedDate, computeTotals(dayData).cal);
    if (!silent || changed) { recompute(); render(); }
  } catch (e) { console.error(e); if (!silent) { dayData = emptyDay(); render(); } }
}

let saveTimer = null;
function saveDay() {
  touch(); recompute();
  // Optimistic cache write — immediately available on next app open
  if (currentUser) _htWriteCache(currentUser.uid, selectedDate, dayData, null);
  _wkPut(selectedDate, computeTotals(dayData).cal);
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(async () => {
    try { await dayRef(selectedDate).set(dayData, { merge: true }); }
    catch (e) { console.error("Save failed", e); }
  }, 600);
  // Gamification hook — no-op when disabled or module not ready
  try { window.HTGam && window.HTGam.onDaySaved(dayData, selectedDate, htGamContext()); } catch (e) { /* never block save */ }
}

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
async function initApp() {
  selectedDate = todayStr();
  await loadProfile();
  loadDay();
  refreshWeekCache(); // fire-and-forget: fills the weekly-budget cache
  ensureEventsLoaded(); // pre-warm in background so modal opens instantly
  setupPullToRefresh();
  initNotifications();
  initGamification();
}

async function initGamification() {
  if (!window.HTGam || !currentUser) return;
  try {
    await window.HTGam.init({
      firebaseDb: db,
      uid: currentUser.uid,
      enabled: (userProfile && userProfile.mode === 'gamified'),
    });
    renderGamificationMounts();
  } catch (e) { console.warn('Gamification init failed (non-fatal):', e); }
}

async function setGameMode(mode) {
  if (!userProfile) return;
  const wasMode = userProfile.mode;
  userProfile.mode = mode === 'gamified' ? 'gamified' : 'vanilla';
  if (wasMode === userProfile.mode) return; // no change
  try { await db.collection('users').doc(currentUser.uid).set({ profile: userProfile }, { merge: true }); }
  catch (e) { console.warn('Mode save failed:', e); }
  if (window.HTGam) {
    window.HTGam.setEnabled(userProfile.mode === 'gamified');
    if (userProfile.mode === 'gamified' && !window.HTGam.isReady()) {
      await window.HTGam.init({ firebaseDb: db, uid: currentUser.uid, enabled: true });
    }
  }
  toast(userProfile.mode === 'gamified' ? '🎮 Gamified mode on' : 'Vanilla mode on');
  // If the Profile modal is open, re-render it so the gamification sections appear/disappear.
  const modalOpen = document.querySelector('#profileModalContainer .modal-overlay');
  if (modalOpen) {
    openProfileModal();
  } else {
    renderGamificationMounts();
  }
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
async function loadProfile(silent = false) {
  try {
    const doc = await db.collection("users").doc(currentUser.uid).get();
    const fresh = doc.exists && doc.data().profile ? doc.data().profile : getDefaultProfile();
    userProfile = fresh;
    HEIGHT_CM_DYNAMIC = userProfile.height || HEIGHT_CM;
    _htWriteCache(currentUser.uid, selectedDate, null, userProfile);
  } catch (e) { if (!silent) { console.error("Profile load failed:", e); userProfile = getDefaultProfile(); } }
}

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

async function saveProfile() {
  try {
    const p = collectProfileForm();
    userProfile = p;
    await db.collection("users").doc(currentUser.uid).set({ profile: p }, { merge: true });
    _htWriteCache(currentUser.uid, selectedDate, null, userProfile);
    HEIGHT_CM_DYNAMIC = p.height || 162;
    toast("Profile saved", "success");
    closeProfileModal();
    render();
  } catch (e) { toast("Save failed: " + e.message, "error"); }
}

// ── Customisable skincare / haircare / supplement helpers ──
function getUserSkincare() {
  const p = userProfile || {};
  if (Array.isArray(p.customSkincare)) return p.customSkincare;
  return SKINCARE_TASKS; // legacy fallback
}
function getUserHaircare(dayNum) {
  const p = userProfile || {};
  if (Array.isArray(p.customHaircare)) {
    return p.customHaircare.filter(t => !t.days || t.days.length === 0 || t.days.includes(dayNum));
  }
  return HAIRCARE_SCHEDULE[dayNum] || []; // legacy fallback
}
function getUserSupplements() {
  const p = userProfile || {};
  if (Array.isArray(p.customSupplements)) return p.customSupplements;
  return SUPPLEMENTS; // legacy fallback
}

// Is a supplement scheduled for this date? Daily by default; `everyDays:N` uses a
// stable epoch-day cadence (so alternate-day items land on a fixed rhythm), and
// `monthlyDay:D` fires on that calendar date. Drives the day's supplement checklist.
function isSupplementDue(s, dateKey) {
  if (!s) return true;
  const d = new Date((dateKey || todayStr()) + "T12:00:00");
  if (num0(s.monthlyDay) > 0) return d.getDate() === s.monthlyDay;
  if (num0(s.everyDays) > 1) return Math.floor(d.getTime() / 86400000) % s.everyDays === 0;
  return true; // daily
}
function getSupplementsForDay(dateKey) {
  return getUserSupplements().filter(s => isSupplementDue(s, dateKey || selectedDate));
}

// Save a profile field and sync
async function _saveProfileField(field, value) {
  userProfile[field] = value;
  await db.collection("users").doc(currentUser.uid).set({ profile: userProfile }, { merge: true });
  _htWriteCache(currentUser.uid, selectedDate, null, userProfile);
}

// Ease-in ramp control (profile modal). days=0 turns it off.
async function startCalRamp(days, startPct) {
  if (!userProfile) return;
  const val = days ? { start: todayStr(), days, startPct: startPct || 1.18 } : null;
  try { await _saveProfileField('calRamp', val); } catch (e) { console.warn('ramp save failed', e); userProfile.calRamp = val; }
  toast(val ? `Ease-in ramp on: ${days} days, starting ${getCalTargetFor(todayStr())} kcal today` : 'Ramp off — back to real targets');
  openProfileModal(); render();
}

// ── Skincare CRUD ──
async function addSkincareTask() {
  const label = document.getElementById('scNewLabel')?.value?.trim();
  if (!label) { toast('Enter a step name', 'warn'); return; }
  const amPm = document.getElementById('scNewAmPm')?.value || 'am';
  const freq = document.getElementById('scNewFreq')?.value || 'daily';
  const list = Array.isArray(userProfile.customSkincare) ? [...userProfile.customSkincare] : [];
  list.push({ id: 'sc_' + Date.now(), label: (amPm === 'am' ? 'AM' : 'PM') + ': ' + label, amPm, freq, req: true });
  await _saveProfileField('customSkincare', list);
  render(); toast('Step added');
}
async function removeSkincareTask(id) {
  const list = (userProfile.customSkincare || []).filter(t => t.id !== id);
  await _saveProfileField('customSkincare', list);
  render();
}

// ── Haircare CRUD ──
async function addHaircareTask() {
  const label = document.getElementById('hcNewLabel')?.value?.trim();
  if (!label) { toast('Enter a step name', 'warn'); return; }
  const daysStr = document.getElementById('hcNewDays')?.value || '';
  const days = daysStr ? daysStr.split(',').map(Number).filter(n => n >= 0 && n <= 6) : [];
  const list = Array.isArray(userProfile.customHaircare) ? [...userProfile.customHaircare] : [];
  list.push({ id: 'hc_' + Date.now(), label, days });
  await _saveProfileField('customHaircare', list);
  render(); toast('Step added');
}
async function removeHaircareTask(id) {
  const list = (userProfile.customHaircare || []).filter(t => t.id !== id);
  await _saveProfileField('customHaircare', list);
  render();
}

// ── Supplement CRUD ──
async function addSupplement() {
  const name = document.getElementById('suppNewName')?.value?.trim();
  if (!name) { toast('Enter supplement name', 'warn'); return; }
  const list = Array.isArray(userProfile.customSupplements) ? [...userProfile.customSupplements] : [];
  list.push({ id: 'supp_' + Date.now(), name, freq: 'daily', icon: 'pill', micros: {} });
  await _saveProfileField('customSupplements', list);
  render(); toast('Supplement added');
}
async function removeSupplement(id, fromProfile) {
  const base = Array.isArray(userProfile.customSupplements) ? userProfile.customSupplements : SUPPLEMENTS;
  const list = base.filter(s => s.id !== id);
  await _saveProfileField('customSupplements', list);
  render();
  if (fromProfile) openProfileModal();
}
async function addSupplementFromProfile() {
  const input = document.getElementById('profSuppName');
  const name = input?.value?.trim();
  if (!name) { toast('Enter supplement name', 'warn'); return; }
  const list = Array.isArray(userProfile.customSupplements) ? [...userProfile.customSupplements] : [];
  list.push({ id: 'supp_' + Date.now(), name, freq: 'daily', icon: 'pill', micros: {} });
  await _saveProfileField('customSupplements', list);
  render(); toast('Supplement added');
  openProfileModal();
}

let HEIGHT_CM_DYNAMIC = HEIGHT_CM;
// Override calcBMI to use dynamic height
function calcBMI(kg) { return kg > 0 ? kg / ((HEIGHT_CM_DYNAMIC / 100) ** 2) : 0; }

// ── Pull-to-refresh ──
function setupPullToRefresh() {
  let startY = 0, pulling = false;
  const ptr = document.getElementById("ptrIndicator");
  const mainApp = document.getElementById("mainApp");

  document.addEventListener("touchstart", e => {
    if (window.scrollY === 0 && e.touches.length === 1) {
      startY = e.touches[0].clientY;
      pulling = true;
    }
  }, { passive: true });

  document.addEventListener("touchmove", e => {
    if (!pulling) return;
    const dy = e.touches[0].clientY - startY;
    if (dy > 10 && dy < 150) {
      ptr.style.transform = `translateX(-50%) translateY(${Math.min(dy - 20, 40)}px)`;
      ptr.classList.add("visible");
    }
  }, { passive: true });

  document.addEventListener("touchend", e => {
    if (!pulling) return;
    pulling = false;
    const dy = (e.changedTouches[0]?.clientY || 0) - startY;
    if (dy > 80) {
      ptr.classList.add("refreshing");
      ptr.style.transform = `translateX(-50%) translateY(30px)`;
      loadDay();
      setTimeout(() => {
        ptr.classList.remove("visible", "refreshing");
        ptr.style.transform = `translateX(-50%) translateY(-100%)`;
        toast("Refreshed", "success");
      }, 600);
    } else {
      ptr.classList.remove("visible");
      ptr.style.transform = `translateX(-50%) translateY(-100%)`;
    }
  }, { passive: true });
}

function shiftDate(dir) {
  const d = new Date(selectedDate + "T12:00:00"); d.setDate(d.getDate() + dir);
  selectedDate = localDateStr(d); loadDay();
}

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
function addFood(food) {
  dayData.foods.push({ ...food, id: genId("food"), addedAt: new Date().toISOString(), deletedAt: "" });
  touch(); saveDay(); render(); toast("✓ " + food.name);
}
function removeFood(id) {
  if (!confirm("Remove this food?")) return;
  dayData.foods = (dayData.foods || []).map(f => f.id === id ? { ...f, deletedAt: new Date().toISOString() } : f);
  touch(); saveDay(); render(); toast("Removed");
}
function addWater(ml) {
  dayData.waterLogs = [...(dayData.waterLogs || []), { id: genId("w"), ml: num0(ml), ts: Date.now(), deletedAt: "" }];
  touch(); saveDay(); render(); toast("+" + ml + "ml water");
}
function removeWaterLog(id) {
  dayData.waterLogs = (dayData.waterLogs || []).map(x => x.id === id ? { ...x, deletedAt: new Date().toISOString() } : x);
  touch(); saveDay(); render();
}
async function toggleSupp(id) {
  dayData.supplementChecks = lwwToggle(dayData.supplementChecks, id);

  // Remove any legacy logged foods for this supplement to avoid double counting
  dayData.foods = (dayData.foods || []).map(f => f.suppId === id ? { ...f, deletedAt: new Date().toISOString() } : f);

  touch(); saveDay(); render();
}
function toggleExercise(label) {
  dayData.exerciseChecks = lwwToggle(dayData.exerciseChecks, label);
  touch(); saveDay(); render();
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
  touch(); saveDay(); render();
}
// Offline form-cue popup for a workout slot (ⓘ icon)
function showExTip(i) {
  const e = (window._moveEx || [])[i];
  if (!e) return;
  const t = exTip(e.display) || exTip(e.std);
  if (!t) return;
  const body = t.tip.map(line => {
    const warn = /^avoid/i.test(line);
    return `<div style="display:flex;gap:.45rem;font-size:.76rem;line-height:1.5;margin-bottom:.45rem;${warn ? 'color:var(--warn)' : ''}">
      <span style="flex-shrink:0;margin-top:1px">${warn ? licon('alert-triangle', 13) : licon('check', 13)}</span><span>${esc(line)}</span></div>`;
  }).join("");
  const c = document.getElementById("modalContainer");
  c.innerHTML = `<div class="modal-overlay"><div class="modal">
    <div class="modal-head"><div class="modal-title">${esc(t.name)}</div><button class="modal-close" onclick="closeModal()">✕</button></div>
    <div class="modal-body"><div style="font-size:.66rem;color:var(--muted);margin-bottom:.6rem">${esc(e.display)} · form guide (works offline)</div>${body}</div></div></div>`;
  c.querySelector(".modal-overlay")?.addEventListener("click", ev => { if (ev.target.classList.contains("modal-overlay")) closeModal(); });
  refreshIcons();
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
  const c = document.getElementById("modalContainer");
  c.innerHTML = `<div class="modal-overlay"><div class="modal">
    <div class="modal-head"><div class="modal-title">This Week</div><button class="modal-close" onclick="closeModal()">✕</button></div>
    <div class="modal-body">
      <div class="prog"><div class="prog-header"><span class="prog-label">Week used</span><span class="prog-val">${wb.consumed} / ${wb.weekTarget}</span></div>
        <div class="prog-track"><div class="prog-fill" style="width:${usedPct}%;background:${over ? "var(--danger)" : "var(--success)"}"></div></div></div>
      <div class="stats-row" style="margin:.6rem 0">
        <div class="stat-box"><div class="stat-val" style="color:${wb.bank >= 0 ? "var(--success)" : "var(--danger)"}">${wb.bank >= 0 ? "+" : ""}${wb.bank}</div><div class="stat-label">bank</div></div>
        <div class="stat-box"><div class="stat-val">${wb.adjustedToday}</div><div class="stat-label">practical today</div></div>
        <div class="stat-box"><div class="stat-val">${wb.daysLeft}</div><div class="stat-label">days left</div></div>
      </div>
      <div style="display:flex;gap:.3rem;margin-bottom:.7rem">${cellsHtml}</div>
      <div style="font-size:.72rem;line-height:1.55;color:var(--text)">${copy}</div>
    </div></div></div>`;
  c.querySelector(".modal-overlay")?.addEventListener("click", ev => { if (ev.target.classList.contains("modal-overlay")) closeModal(); });
  refreshIcons();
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

let _hungerLastId = null;
function logHunger(level) {
  if (selectedDate !== todayStr()) { toast('Only for today'); return; }
  const e = { id: genId('hg'), level: num0(level) || 2, ts: Date.now(), resolvedWith: '', deletedAt: '' };
  dayData.hungerLogs = [...(dayData.hungerLogs || []), e];
  _hungerLastId = e.id;
  touch(); saveDay();
  openHungerModal();
}
function setHungerLevel(lvl) {
  const l = (dayData.hungerLogs || []).find(x => x.id === _hungerLastId);
  if (l) { l.level = lvl; touch(); saveDay(); openHungerModal(); }
}
function removeHungerLog(id) {
  dayData.hungerLogs = (dayData.hungerLogs || []).map(x => x.id === id ? { ...x, deletedAt: new Date().toISOString() } : x);
  if (id === _hungerLastId) _hungerLastId = null;
  touch(); saveDay(); render();
  if (document.querySelector('#modalContainer .modal')) openHungerModal();
}
function addRescueFood(id) {
  const f = RESCUE_FOODS.find(x => x.id === id); if (!f) return;
  const { tier, icon, id: _drop, ...food } = f;
  addFood({ ...food, meal: inferMealFromTime(), micros: {}, fromRescue: true });
  const l = (dayData.hungerLogs || []).find(x => x.id === _hungerLastId);
  if (l && !l.resolvedWith) { l.resolvedWith = f.name; saveDay(); }
  closeModal();
}
function addPlannedNow() {
  const m = nextPlannedMeal(); if (!m) return;
  addFood({ ...m, fromPlan: true, micros: {} }); // keeps m.fiber
  const l = (dayData.hungerLogs || []).find(x => x.id === _hungerLastId);
  if (l && !l.resolvedWith) { l.resolvedWith = m.name; saveDay(); }
  closeModal();
}
function startHungerWait() {
  let s = 15 * 60;
  if (window._hgTimer) clearInterval(window._hgTimer);
  const tick = () => {
    const el = document.getElementById('hgWaitSpan');
    if (!el) { clearInterval(window._hgTimer); window._hgTimer = null; return; }
    if (s <= 0) {
      el.textContent = '15 min done — still hungry? Pick from the list above.';
      clearInterval(window._hgTimer); window._hgTimer = null; return;
    }
    el.textContent = Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0') + ' — a craving usually fades before this hits zero';
    s--;
  };
  tick(); window._hgTimer = setInterval(tick, 1000);
}

function openHungerModal() {
  const t = computeTotals(dayData);
  const target = getCalTarget();
  const remaining = target - t.cal;
  const tier = hungerTier(remaining);
  const last = (dayData.hungerLogs || []).find(x => x.id === _hungerLastId);
  const lvl = last ? last.level : 2;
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
    ${todayLogs.map(l => `<div class="log-item"><span style="color:var(--muted)">${new Date(l.ts).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}</span>
      <span>${['', 'Peckish', 'Hungry', 'Ravenous'][l.level] || 'Hungry'}${l.resolvedWith ? ` <span style="color:var(--muted)">→ ${esc(l.resolvedWith)}</span>` : ''}</span>
      <button class="log-del" onclick="removeHungerLog('${l.id}')">✕</button></div>`).join('')}</div>` : '';

  const c = document.getElementById("modalContainer");
  c.innerHTML = `<div class="modal-overlay"><div class="modal">
    <div class="modal-head"><div class="modal-title">Hungry right now</div><button class="modal-close" onclick="closeModal()">✕</button></div>
    <div class="modal-body">
      <div style="font-size:.76rem;margin-bottom:.6rem">${head}</div>
      ${levelSeg}${body}${logHtml}
    </div></div></div>`;
  c.querySelector(".modal-overlay")?.addEventListener("click", ev => { if (ev.target.classList.contains("modal-overlay")) closeModal(); });
  refreshIcons();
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
  touch(); saveDay(); render();
}
function toggleDelight(id) {
  dayData.delightChecks = lwwToggle(dayData.delightChecks, id);
  // If wildcard is unchecked, revert the name to empty (displays as WILDCARD)
  if (id === 'wildcard' && !lwwGet(dayData.delightChecks, 'wildcard')) {
    dayData.wildcardName = '';
  }
  touch(); saveDay(); render();
}

function saveSleep() {
  const hrs = parseFloat(document.getElementById("sleepHours")?.value) || 0;
  const bt = document.getElementById("sleepBed")?.value || "23:00";
  const wu = document.getElementById("sleepWake")?.value || "07:00";
  let h = hrs;
  if (!h) { const [bh, bm] = bt.split(":").map(Number); const [wh, wm] = wu.split(":").map(Number); let m = (wh * 60 + wm) - (bh * 60 + bm); if (m <= 0) m += 1440; h = Math.round(m / 60 * 10) / 10; }
  dayData.sleep = { bedtime: bt, wakeup: wu, hours: h };
  touch(); saveDay(); render(); toast("Sleep saved");
}

function saveBody() {
  const g = id => document.getElementById(id)?.value;
  const f = id => { const v = parseFloat(g(id)); return isFinite(v) && v > 0 ? Math.round(v * 10) / 10 : null; };
  dayData.body = { weight: f("bWeight"), bodyFat: f("bBodyFat"), waist: f("bWaist"), shoulders: f("bShoulders"), hips: f("bHips"), skeletalMuscle: f("bSMM"), visceralFat: f("bVisceral") };
  if (dayData.body.weight) localStorage.setItem("HT_LAST_WEIGHT", dayData.body.weight);
  touch(); saveDay(); render(); toast("Body metrics saved");
}

function addStepEntry() {
  const v = Math.round(num0(document.getElementById("stepsInput")?.value));
  if (v <= 0) { toast("Enter steps"); return; }
  dayData.stepLogs = [...(dayData.stepLogs || []), { id: genId("step"), steps: v, ts: Date.now(), deletedAt: "" }];
  document.getElementById("stepsInput").value = "";
  touch(); saveDay(); render(); toast("Steps added");
}

async function addCustomExercise() {
  const t = document.getElementById("cxText")?.value?.trim();
  let k = Math.round(num0(document.getElementById("cxKcal")?.value));
  if (!t) { toast("Enter exercise"); return; }

  if (!k) {
    try {
      toast("Estimating kcal...");
      const sys = `You estimate calories burned for exercises. The user weighs ${dayData.body?.weight || 70}kg. Provide a realistic, conservative estimate without exaggerating (e.g. walking is only ~3-4 kcal/min). Reply ONLY with a JSON object containing a single key "kcal". Example: {"kcal": 150}`;
      const prompt = `Exercise: ${t}`;
      const est = await fetchLLM(prompt, sys, 'groq', 'llama-3.3-70b-versatile');
      k = est.kcal || 0;
      toast("Estimated " + k + " kcal", "success");
    } catch (e) {
      console.error("Exercise estimation failed", e);
      toast("Estimation failed", "error");
      k = 0;
    }
  }

  const isNeat = /walk|step|clean|chore|vacuum|garden|sweep|mop/i.test(t);
  dayData.customExercises = [...(dayData.customExercises || []), { id: genId("cx"), text: t, kcal: k || 0, isNeat, ts: Date.now(), deletedAt: "" }];
  document.getElementById("cxText").value = ""; document.getElementById("cxKcal").value = "";
  touch(); saveDay(); render(); toast("Exercise added");
}
function removeCustomExercise(id) {
  dayData.customExercises = (dayData.customExercises || []).map(x => x.id === id ? { ...x, deletedAt: new Date().toISOString() } : x);
  touch(); saveDay(); render();
}
function removeStepLog(id) {
  dayData.stepLogs = (dayData.stepLogs || []).map(x => x.id === id ? { ...x, deletedAt: new Date().toISOString() } : x);
  touch(); saveDay(); render();
}

function saveWildcard() {
  const val = document.getElementById("wildcardInput")?.value?.trim() || "";
  dayData.wildcardName = val;
  // Auto-tick wildcard if a name is set
  if (val) {
    dayData.delightChecks = lwwSet(dayData.delightChecks, 'wildcard', true);
  }
  touch(); saveDay(); render(); toast("Wildcard saved");
}

/* ═══════════════════════════════════════════════════
   MODALS
   ═══════════════════════════════════════════════════ */
function showModal(type) {
  const c = document.getElementById("modalContainer");
  if (type === "plan") c.innerHTML = renderPlanModal();
  else if (type === "custom") {
    if (!_editingFood) _editingFood = null; // ensure clean state for new adds
    c.innerHTML = renderCustomFoodModal();
    if (!_editingFood) loadRecentFoodsUI(); // load recent dishes for new adds
  }
  else if (type === "water") c.innerHTML = renderWaterModal();
  c.querySelector(".modal-overlay")?.addEventListener("click", e => { if (e.target.classList.contains("modal-overlay")) { _editingFood = null; closeModal(); } });
  refreshIcons();
}
function closeModal() { document.getElementById("modalContainer").innerHTML = ""; }

function renderPlanModal() {
  const plan = MEAL_PLAN[dow(selectedDate)];
  if (!plan) return "<div class='modal-overlay'><div class='modal'><div class='modal-head'><div class='modal-title'>No plan</div><button class='modal-close' onclick='closeModal()'>✕</button></div><div class='modal-body'><p>No meal plan for this day.</p></div></div></div>";
  const items = plan.meals.map(m => {
    const added = activeItems(dayData.foods).some(f => f.name === m.name && f.meal === m.meal);
    return `<div class="plan-item ${added ? "added" : ""}" onclick="${added ? "" : "addFromPlan(this)"}">
    <div><span class="plan-meal-tag">${m.meal}</span>${added ? '<span style="float:right;color:var(--success);font-size:.6rem;font-weight:600">✓ added</span>' : ''}</div>
    <div class="plan-meal-name">${m.name}</div>
    <div class="plan-meal-desc">${m.desc}</div>
    <div class="plan-meal-macros"><span>${m.cal} kcal</span><span>P:${m.protein}g</span><span>C:${m.carbs}g</span><span>F:${m.fat}g</span></div>
    <div style="display:none" data-food='${esc(JSON.stringify(m))}'></div>
  </div>`;
  }).join("");
  const prepHtml = PREP_GUIDE.map(s => `
    <div style="margin-bottom:.5rem"><div style="font-size:.68rem;font-weight:600;color:var(--accent);margin-bottom:.2rem">${s.title}</div>
    ${s.items.map(i => `<div style="font-size:.66rem;color:var(--muted);line-height:1.5;padding-left:.7rem;position:relative"><span style="position:absolute;left:0">·</span>${i}</div>`).join("")}</div>`).join("");
  return `<div class="modal-overlay"><div class="modal">
  <div class="modal-head"><div class="modal-title">${plan.label} · ${plan.tag}</div><button class="modal-close" onclick="closeModal()">✕</button></div>
  <div class="modal-body">
  <details style="margin-bottom:.6rem;border:1px solid var(--border);border-radius:6px;padding:.5rem .7rem">
    <summary style="font-size:.7rem;font-weight:600;cursor:pointer;color:var(--text)">🍳 Weekly batch-prep guide <span style="color:var(--muted);font-weight:400">(cook 2×, eat all week)</span></summary>
    <div style="margin-top:.5rem">${prepHtml}</div>
  </details>
  ${items}<button class="btn-primary" style="width:100%;margin-top:.5rem" onclick="addAllPlan()">Add all remaining</button></div></div></div>`;
}
async function addFromPlan(el) {
  const data = JSON.parse(el.querySelector("[data-food]").dataset.food);
  closeModal();
  let finalData = { ...data, fromPlan: true, fiber: num0(data.fiber), micros: {} };
  const btn = el;
  const oldContent = btn.innerHTML;
  btn.innerHTML = `<div style="text-align:center;font-size:.8rem;color:var(--muted)">Estimating micros...</div>`;
  btn.style.pointerEvents = 'none';

  try {
    // Estimate fiber and micros
    const sys = `You are a nutrition estimator. Estimate fiber (g) and micronutrients for the given food and macros. Currency INR. Reply ONLY with a valid JSON object matching this structure EXACTLY:
{"fiber": number, "micros": { "vitamin_a_ug": number, "vitamin_d_ug": number, "vitamin_k": number, "vitamin_b6": number, "vitamin_b12": number, "vitamin_c_mg": number, "calcium_mg": number, "iron_mg": number, "magnesium_mg": number, "sodium_mg": number, "potassium_mg": number, "zinc_mg": number }}`;
    const prompt = `Food: ${data.name} ${data.desc}. Macros: ${data.cal}kcal, ${data.protein}g protein, ${data.carbs}g carbs, ${data.fat}g fat.`;
    const est = await fetchLLM(prompt, sys, 'groq', 'llama-3.3-70b-versatile');
    finalData.fiber = num0(est.fiber) || num0(data.fiber) || 0;
    finalData.micros = est.micros || {};
    toast("Added with estimated micros", "success");
  } catch (e) {
    console.warn("Micro estimation failed", e);
    toast("Added without micros (No API Key or Error)", "warn");
  }

  addFood(finalData);
  btn.innerHTML = oldContent;
  btn.style.pointerEvents = 'auto';
}

function addAllPlan() {
  const plan = MEAL_PLAN[dow(selectedDate)];
  if (!plan) return;
  plan.meals.forEach(m => { if (!activeItems(dayData.foods).some(f => f.name === m.name && f.meal === m.meal)) addFood({ ...m, fromPlan: true }); });
  closeModal();
}

function renderCustomFoodModal() {
  const isEdit = !!_editingFood;
  const ef = _editingFood || {};
  return `<div class="modal-overlay"><div class="modal">
  <div class="modal-head"><div class="modal-title">${isEdit ? 'Edit Food' : 'Add Custom Food'}</div><button class="modal-close" onclick="_editingFood=null;closeModal()">✕</button></div>
  <div class="modal-body">
    <div id="cfRecentDishes" style="display:none;margin-bottom:.8rem;padding-bottom:.6rem;border-bottom:1px solid var(--border)"></div>
    <div class="custom-grid">
      <input class="custom-full" id="cfName" placeholder="Name (e.g. Chicken biryani)*" style="font-family:var(--font);font-size:.8rem;padding:.45rem .6rem;border-radius:5px;border:1px solid var(--input-border);background:var(--input-bg);color:var(--text)">
      
      <label class="check-item custom-full" style="padding:0;margin:0;"><input type="checkbox" id="cfIsRecipe" onchange="toggleRecipeMode(this)"><span>Ingredients list / Recipe</span></label>
      <textarea class="custom-full" id="cfDesc" placeholder="Description / portion" rows="2" style="font-family:var(--font);font-size:.8rem;padding:.45rem .6rem;border-radius:5px;border:1px solid var(--input-border);background:var(--input-bg);color:var(--text);resize:vertical;"></textarea>
      
      <select class="custom-full" id="cfMeal" style="font-family:var(--font);font-size:.8rem;padding:.45rem .6rem;border-radius:5px;border:1px solid var(--input-border);background:var(--input-bg);color:var(--text)">
        ${['Breakfast', 'Mid-Morning', 'Lunch', 'Afternoon', 'Dinner', 'Snack'].map(m => `<option${m === (_editingFood ? _editingFood.meal : inferMealFromTime()) ? ' selected' : ''}>${m}</option>`).join('')}
      </select>
    </div>
    
    <div style="display:flex;gap:.5rem;margin: .5rem 0;" id="cfMacroInputs">
      <input id="cfCal" type="number" placeholder="kcal" style="flex:1;min-width:0;font-family:var(--font);font-size:.8rem;padding:.45rem .6rem;border-radius:5px;border:1px solid var(--input-border);background:var(--input-bg);color:var(--text)">
      <input id="cfPro" type="number" placeholder="Pro" style="flex:1;min-width:0;font-family:var(--font);font-size:.8rem;padding:.45rem .6rem;border-radius:5px;border:1px solid var(--input-border);background:var(--input-bg);color:var(--text)">
      <input id="cfCarb" type="number" placeholder="Carb" style="flex:1;min-width:0;font-family:var(--font);font-size:.8rem;padding:.45rem .6rem;border-radius:5px;border:1px solid var(--input-border);background:var(--input-bg);color:var(--text)">
      <input id="cfFat" type="number" placeholder="Fat" style="flex:1;min-width:0;font-family:var(--font);font-size:.8rem;padding:.45rem .6rem;border-radius:5px;border:1px solid var(--input-border);background:var(--input-bg);color:var(--text)">
      <input id="cfFib" type="number" placeholder="Fib" style="flex:1;min-width:0;font-family:var(--font);font-size:.8rem;padding:.45rem .6rem;border-radius:5px;border:1px solid var(--input-border);background:var(--input-bg);color:var(--text)">
    </div>
    
    <div style="font-size:.68rem;color:var(--muted);margin-bottom:.6rem;line-height:1.4">Leave macros blank to let AI estimate everything from name/portion.</div>
    
    <div style="display:flex;gap:.5rem;margin-bottom:.5rem">
      <button id="cfModeMeal" class="filter-btn active" onclick="triggerFoodPhoto('meal')" style="flex:1;font-size:.78rem;padding:.5rem .6rem">🍽 Meal</button>
      <button id="cfModeLabel" class="filter-btn" onclick="triggerFoodPhoto('label')" style="flex:1;font-size:.78rem;padding:.5rem .6rem">🏷 Label</button>
      <input type="file" id="cfPhotoUpload" accept="image/*" style="display:none" onchange="handleFoodPhoto(this)">
    </div>
    <div id="cfPortionRow" style="display:none;margin-bottom:.5rem">
      <input id="cfPortion" placeholder="Portion (e.g. 250ml, 40g, 2 scoops)" style="width:100%;font-family:var(--font);font-size:.8rem;padding:.45rem .6rem;border-radius:5px;border:1px solid var(--input-border);background:var(--input-bg);color:var(--text)">
      <div style="font-size:.65rem;color:var(--muted);margin-top:.25rem">For labels: enter your actual portion to scale the extracted values.</div>
    </div>
    <div id="cfPhotoPreview" style="display:none;margin-bottom:.5rem;border-radius:8px;overflow:hidden;border:1px solid var(--border);position:relative">
      <img id="cfPhotoImg" style="width:100%;display:block;max-height:150px;object-fit:cover;">
      <button onclick="clearFoodPhoto()" style="position:absolute;top:5px;right:5px;background:rgba(0,0,0,.5);color:#fff;border:none;border-radius:50%;width:24px;height:24px;cursor:pointer">✕</button>
    </div>

    <button class="btn-primary" id="cfBtn" style="width:100%" onclick="addCustomFood()">${isEdit ? 'Save Changes' : 'Add Food'}</button>
  </div></div></div>`;
}

let _editingFood = null; // When editing, holds the food object being edited

function editFood(id) {
  const food = activeItems(dayData.foods).find(f => f.id === id);
  if (!food) return;
  _editingFood = { ...food };
  showModal('custom');
  // Pre-fill form fields after modal renders
  setTimeout(() => {
    const el = (id) => document.getElementById(id);
    if (el('cfName')) el('cfName').value = food.name || '';
    if (el('cfDesc')) el('cfDesc').value = food.desc || '';
    if (el('cfCal')) el('cfCal').value = food.cal || '';
    if (el('cfPro')) el('cfPro').value = food.protein || '';
    if (el('cfCarb')) el('cfCarb').value = food.carbs || '';
    if (el('cfFat')) el('cfFat').value = food.fat || '';
    if (el('cfFib')) el('cfFib').value = food.fiber || '';
  }, 50);
}

let _recentFoodsCache = [];

function readdRecentFood(idx) {
  const food = _recentFoodsCache[idx];
  if (!food) return;
  const f = { name: food.name, desc: food.desc || '', meal: food.meal, cal: food.cal, protein: food.protein, carbs: food.carbs, fat: food.fat, fiber: food.fiber, micros: food.micros || {}, estimated: food.estimated || false };
  addFood(f);
  closeModal();
}

async function loadRecentFoodsUI() {
  const container = document.getElementById('cfRecentDishes');
  if (!container) return;
  try {
    const dates = [];
    for (let i = 1; i <= 2; i++) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      dates.push(localDateStr(d));
    }
    const todayNames = new Set(activeItems(dayData?.foods || []).map(f => f.name.toLowerCase().trim()));
    const recentFoods = [];
    for (const date of dates) {
      try {
        const doc = await dayRef(date).get();
        if (doc.exists) {
          activeItems(doc.data().foods || []).forEach(f => {
            if (!todayNames.has(f.name.toLowerCase().trim()) && !recentFoods.some(r => r.name.toLowerCase().trim() === f.name.toLowerCase().trim())) {
              recentFoods.push({ ...f, _date: date });
            }
          });
        }
      } catch (_) { }
    }
    if (recentFoods.length === 0) { container.style.display = 'none'; return; }
    _recentFoodsCache = recentFoods.slice(0, 10);
    container.innerHTML = `<details open><summary style="font-size:.68rem;color:var(--muted);text-transform:uppercase;letter-spacing:.05em;margin-bottom:.4rem;font-weight:600;cursor:pointer;list-style:none;display:flex;align-items:center;gap:.3rem"><span>Recent</span><span style="margin-left:auto;font-size:.6rem;opacity:.6">${_recentFoodsCache.length}</span></summary><div style="max-height:200px;overflow-y:auto">` +
      _recentFoodsCache.map((f, idx) => {
        return `<div class="food-item" style="cursor:pointer;margin-bottom:.25rem" onclick="readdRecentFood(${idx})">
          <div class="food-icon">${licon(MEAL_ICONS[f.meal] || 'utensils', 13)}</div>
          <div class="food-info"><div class="food-name" style="font-size:.75rem">${esc(f.name)}</div>
            <div class="food-meta">${esc(f.meal)} · ${Math.round(num0(f.cal))} kcal · P:${Math.round(num0(f.protein))}g</div></div>
          <div style="font-size:.65rem;color:var(--accent);font-weight:600">+ add</div>
        </div>`;
      }).join('') + `</div></details>`;
    container.style.display = 'block';
    refreshIcons();
  } catch (_) { container.style.display = 'none'; }
}

let currentFoodPhotoBase64 = null;
function toggleRecipeMode(el) {
  const desc = document.getElementById('cfDesc');
  const macros = document.getElementById('cfMacroInputs');
  if (el.checked) {
    desc.placeholder = "e.g.\n200g chicken breast\n1 tbsp olive oil\n100g white rice\n1 tsp ghee";
    desc.style.resize = 'none';
    desc.style.overflow = 'hidden';
    desc.style.minHeight = '80px';
    macros.style.display = 'none';
    // enable auto-expand
    desc.oninput = function () {
      this.style.height = 'auto';
      this.style.height = Math.min(this.scrollHeight, 280) + 'px';
    };
  } else {
    desc.placeholder = "Description / portion";
    desc.style.resize = 'vertical';
    desc.style.overflow = '';
    desc.style.height = '';
    desc.style.minHeight = '';
    desc.oninput = null;
    macros.style.display = 'flex';
  }
}

let currentPhotoMode = 'meal'; // 'meal' or 'label'

function setPhotoMode(mode) {
  currentPhotoMode = mode;
  document.getElementById('cfModeMeal').classList.toggle('active', mode === 'meal');
  document.getElementById('cfModeLabel').classList.toggle('active', mode === 'label');
  document.getElementById('cfPortionRow').style.display = mode === 'label' ? 'block' : 'none';
}

function triggerFoodPhoto(mode) {
  setPhotoMode(mode);
  document.getElementById('cfPhotoUpload').click();
}

function handleFoodPhoto(el) {
  if (!el.files || !el.files[0]) return;
  const reader = new FileReader();
  reader.onload = function (e) {
    currentFoodPhotoBase64 = e.target.result;
    document.getElementById('cfPhotoImg').src = currentFoodPhotoBase64;
    document.getElementById('cfPhotoPreview').style.display = 'block';
  };
  reader.readAsDataURL(el.files[0]);
}

function clearFoodPhoto() {
  currentFoodPhotoBase64 = null;
  document.getElementById('cfPhotoUpload').value = '';
  document.getElementById('cfPhotoPreview').style.display = 'none';
  setPhotoMode('meal');
}

async function addCustomFood() {
  const n = document.getElementById("cfName").value.trim();
  const meal = document.getElementById("cfMeal").value;
  const desc = document.getElementById("cfDesc").value.trim();
  const isRecipe = document.getElementById('cfIsRecipe').checked;

  let c = 0, p = 0, cb = 0, f = 0, fb = 0, hasMacros = false;
  if (!isRecipe && !currentFoodPhotoBase64) {
    if (!n) { toast("Enter a name"); return; }
    c = parseFloat(document.getElementById("cfCal").value) || 0;
    p = parseFloat(document.getElementById("cfPro").value) || 0;
    cb = parseFloat(document.getElementById("cfCarb").value) || 0;
    f = parseFloat(document.getElementById("cfFat").value) || 0;
    fb = parseFloat(document.getElementById("cfFib").value) || 0;
    hasMacros = c > 0 || p > 0 || cb > 0 || f > 0;
  }

  const btn = document.getElementById("cfBtn");
  btn.textContent = "Estimating AI...";
  btn.disabled = true;

  let finalData = { name: n || (currentFoodPhotoBase64 ? 'Image Analysis' : 'Recipe'), desc, meal, cal: 0, protein: 0, carbs: 0, fat: 0, fiber: 0, micros: {}, estimated: false };

  const sysBase = `{"fiber": number, "micros": { "vitamin_a_ug": number, "vitamin_d_ug": number, "vitamin_k": number, "vitamin_b6": number, "vitamin_b12": number, "vitamin_c_mg": number, "calcium_mg": number, "iron_mg": number, "magnesium_mg": number, "sodium_mg": number, "potassium_mg": number, "zinc_mg": number }}`;
  const sysFull = `{"name": string, "cal": number, "protein": number, "carbs": number, "fat": number, ` + sysBase.slice(1);

  // Helper: check if estimation returned all-zero macros
  const isAllZero = (est) => !est || (num0(est.cal) === 0 && num0(est.protein) === 0 && num0(est.carbs) === 0 && num0(est.fat) === 0);

  try {
    if (currentFoodPhotoBase64) {
      const userPortion = (document.getElementById('cfPortion')?.value || '').trim();
      let visionOk = false;

      if (currentPhotoMode === 'label') {
        // ── Pipeline 1: Label OCR + Portion Scaling ──────────────────
        try {
          btn.textContent = "Reading label...";
          const labelSys = `You are a nutrition label OCR expert. Extract the exact macro values from the nutrition label in this image. Also extract the serving size shown on the label. Reply ONLY with this JSON: {"name":string,"servingSize":string,"servingSizeG":number,"cal":number,"protein":number,"carbs":number,"fat":number,"fiber":number,"micros":{"vitamin_a_ug":number,"vitamin_d_ug":number,"vitamin_k":number,"vitamin_b6":number,"vitamin_b12":number,"vitamin_c_mg":number,"calcium_mg":number,"iron_mg":number,"magnesium_mg":number,"sodium_mg":number,"potassium_mg":number,"zinc_mg":number}}`;
          const labelPmt = `Extract ALL nutrition values exactly as shown on this label. Include the serving size. Do not estimate — read the exact printed values.`;
          const raw = await fetchVisionLLM(labelPmt, labelSys, currentFoodPhotoBase64, 'groq', 'meta-llama/llama-4-scout-17b-16e-instruct');
          // Portion scaling
          let scaleFactor = 1;
          if (userPortion && raw.servingSizeG > 0) {
            const portionG = parsePortionToG(userPortion, raw.servingSizeG);
            if (portionG > 0) scaleFactor = portionG / raw.servingSizeG;
          }
          const scaled = {
            name: n || raw.name || 'Label food',
            cal: Math.round((raw.cal || 0) * scaleFactor),
            protein: Math.round((raw.protein || 0) * scaleFactor * 10) / 10,
            carbs: Math.round((raw.carbs || 0) * scaleFactor * 10) / 10,
            fat: Math.round((raw.fat || 0) * scaleFactor * 10) / 10,
            fiber: Math.round((raw.fiber || 0) * scaleFactor * 10) / 10,
            micros: Object.fromEntries(Object.entries(raw.micros || {}).map(([k, v]) => [k, Math.round((v || 0) * scaleFactor * 10) / 10])),
          };
          finalData = { ...finalData, ...scaled, meal, desc: desc || `Label (${raw.servingSize || ''}${userPortion ? ' → ' + userPortion : ''})`, estimated: false };
          toast(scaleFactor !== 1 ? `Label scanned · scaled to ${userPortion}` : "Label scanned", "success");
          visionOk = true;
        } catch (labelErr) {
          console.warn("Label OCR failed:", labelErr.message);
        }

      } else {
        // ── Pipeline 2: Meal Photo — 90B + two-call approach ─────────
        try {
          btn.textContent = "Identifying foods...";
          // Call 1: identify items + weights
          const itemsSys = `You are a food recognition expert. Identify every distinct food item visible in this image and estimate its weight in grams. Reply ONLY with JSON: {"items":[{"name":string,"weightG":number}]}`;
          const itemsPmt = `List every food item you can see in this image with an estimated weight in grams.`;
          const itemsRes = await fetchVisionLLM(itemsPmt, itemsSys, currentFoodPhotoBase64, 'groq', 'meta-llama/llama-4-scout-17b-16e-instruct');
          const items = itemsRes?.items || [];

          let totalMacros = { cal: 0, protein: 0, carbs: 0, fat: 0, fiber: 0, micros: {} };
          if (items.length > 0) {
            btn.textContent = "Estimating macros...";
            // Call 2: macros per 100g for each item
            const macroSys = `You are a nutrition database. For each food item in the list, provide macros per 100g. Reply ONLY with JSON: {"items":[{"name":string,"cal":number,"protein":number,"carbs":number,"fat":number,"fiber":number}]}`;
            const macroPmt = `Provide macros per 100g for each of these foods: ${items.map(it => it.name).join(', ')}`;
            const macroRes = await fetchLLM(macroPmt, macroSys, 'groq', 'llama-3.3-70b-versatile');
            const macroItems = macroRes?.items || [];
            // Sum up totals: macros × (weight / 100)
            items.forEach(it => {
              const m = macroItems.find(x => x.name?.toLowerCase() === it.name?.toLowerCase()) || macroItems[0];
              if (!m) return;
              const f = (it.weightG || 100) / 100;
              totalMacros.cal += Math.round((m.cal || 0) * f);
              totalMacros.protein += (m.protein || 0) * f;
              totalMacros.carbs += (m.carbs || 0) * f;
              totalMacros.fat += (m.fat || 0) * f;
              totalMacros.fiber += (m.fiber || 0) * f;
            });
            totalMacros.protein = Math.round(totalMacros.protein * 10) / 10;
            totalMacros.carbs = Math.round(totalMacros.carbs * 10) / 10;
            totalMacros.fat = Math.round(totalMacros.fat * 10) / 10;
            totalMacros.fiber = Math.round(totalMacros.fiber * 10) / 10;
            // Micros via a single extra LLM call
            try {
              const microRes = await fetchLLM(`Meal: ${n || items.map(it => `${it.name} ${it.weightG}g`).join(', ')}. Macros: ${totalMacros.cal}kcal P:${totalMacros.protein}g`, `Estimate micronutrients for this meal. Reply ONLY with JSON: {"micros":{"vitamin_a_ug":number,"vitamin_d_ug":number,"vitamin_k":number,"vitamin_b6":number,"vitamin_b12":number,"vitamin_c_mg":number,"calcium_mg":number,"iron_mg":number,"magnesium_mg":number,"sodium_mg":number,"potassium_mg":number,"zinc_mg":number}}`, 'groq', 'llama-3.3-70b-versatile');
              totalMacros.micros = microRes?.micros || {};
            } catch (_) { }
          }

          if (totalMacros.cal > 0) {
            finalData = { ...finalData, ...totalMacros, name: n || items.map(i => i.name).join(' + ') || 'Meal', meal, desc: desc || items.map(it => `${it.name} ~${it.weightG}g`).join(', '), estimated: true };
            toast("Meal analysed", "success");
            visionOk = true;
          }
        } catch (mealErr) {
          console.warn("Meal vision failed:", mealErr.message);
        }
      }

      if (!visionOk) {
        if (!n && !desc) throw new Error("Image analysis unavailable. Please add a food name.");
        btn.textContent = "Estimating (text)...";
        const fbPrompt = `Food: ${n || 'Food from photo'} ${desc}. Assume 1 standard Indian serving.`;
        const est = await fetchLLM(fbPrompt, `You are a nutrition estimator for Indian foods. Estimate ALL macros and micros. Reply ONLY with JSON: ${sysFull}`, 'groq', 'llama-3.3-70b-versatile');
        finalData = { ...finalData, ...est, name: n || 'Food from photo', desc: desc || 'From photo', meal, estimated: true };
        toast("Added (text estimate – image analysis unavailable)", "warn");
      }
    } else if (isRecipe) {
      // Recipe/Ingredients processing via DB + LLM
      if (!desc) { toast("Enter ingredients", "warn"); btn.textContent = "Add Food"; btn.disabled = false; return; }
      const lines = desc.split('\n').map(l => l.trim()).filter(l => l.length > 0);
      btn.textContent = "Looking up ingredients...";
      let est;
      if (lines.length > 0 && /\d/.test(desc)) {
        // Structured ingredient list — use DB + LLM
        est = await estimateFromIngredients(lines, n);
        const src = est._dbHits > 0 ? `${est._dbHits} from DB${est._llmItems > 0 ? ` + ${est._llmItems} via AI` : ''}` : 'AI estimated';
        if (n) est.name = n;
        toast(`Added Recipe (${src})`, "success");
      } else {
        // Free-form description — fall back to LLM as before
        const sysMix = `You are a recipe/food nutrition analyzer for Indian foods. Given ingredients or a dish description, estimate the TOTAL macros and micronutrients for the entire prepared dish (1 standard Indian serving). All values must be realistic and non-zero where applicable. Reply ONLY with JSON: ${sysFull}`;
        est = await fetchLLM(`Recipe/Ingredients:\n${desc}${n ? '\nDish name: ' + n : ''}`, sysMix, 'groq', 'llama-3.3-70b-versatile');
        if (isAllZero(est)) {
          est = await fetchLLM(`Estimate nutrition for: ${n || 'Recipe'} (${desc}).`, `You are a nutrition estimator for Indian foods. You MUST provide realistic non-zero values. Reply ONLY with JSON: ${sysFull}`, 'groq', 'llama-3.3-70b-versatile');
        }
        if (n) est.name = n;
        toast("Added Recipe", "success");
      }
      finalData = { ...finalData, ...est, meal, estimated: true };
      if (n) finalData.name = n;
      finalData.desc = desc;

    } else if (hasMacros) {
      finalData.cal = c > 0 ? c : Math.round(p * 4 + cb * 4 + f * 9);
      finalData.protein = p; finalData.carbs = cb; finalData.fat = f; finalData.fiber = fb;
      const prompt = `Food: ${n} ${desc}. Macros: ${finalData.cal}kcal, P:${p}g, C:${cb}g, F:${f}g, Fib:${fb}g.`;
      const sysMicros = `You are a nutrition estimator for Indian foods. You MUST estimate realistic non-zero micronutrients based on the food name and macros. Reply ONLY with JSON: ${sysBase}`;
      let est = await fetchLLM(prompt, sysMicros, 'groq', 'llama-3.3-70b-versatile');

      const isMicrosZero = Object.values(est?.micros || {}).every(v => num0(v) === 0);
      if (isMicrosZero) {
        console.warn('Micros estimation returned all zeros, retrying...');
        est = await fetchLLM(`Estimate ONLY detailed micronutrients for: ${n} (${desc}). You MUST provide realistic non-zero values.`, sysMicros, 'groq', 'llama-3.3-70b-versatile');
        console.log('Micros retry:', JSON.stringify(est));
      }

      if (!fb) finalData.fiber = est.fiber || 0;
      finalData.micros = est.micros || {};
      toast("Added with estimated micros", "success");

    } else {
      // ── Pipeline 3: Two-stage LLM validation ─────────────────────
      const prompt = `Food: ${n} ${desc}. Assume 1 standard Indian serving size. Include all macros (protein, carbs, fat) — carbs should account for any sauce, gravy, onions, spices, or starchy components.`;
      let est = await fetchLLM(prompt, `You are a nutrition estimator for Indian foods. Estimate ALL macros (cal, protein, carbs, fat), fiber, and micronutrients for a standard serving. Carbs must include starchy components, sauces, and gravies. All values must be realistic and non-zero where applicable. Reply ONLY with JSON: ${sysFull}`, 'groq', 'llama-3.3-70b-versatile');
      console.log('Food LLM Stage 1:', JSON.stringify(est));
      // Stage 2: validation pass
      if (!isAllZero(est)) {
        try {
          btn.textContent = "Validating...";
          const valPrompt = `I estimated nutrition for "${n || desc}": ${est.cal}kcal, protein:${est.protein}g, carbs:${est.carbs}g, fat:${est.fat}g, fiber:${est.fiber}g. Does this look accurate for a typical Indian serving? If any value is clearly wrong (e.g. zero carbs for a rice dish, unrealistically high protein), correct it. Otherwise return the same values unchanged.`;
          const validated = await fetchLLM(valPrompt, `You are a nutrition fact-checker for Indian foods. Validate or correct the given estimate. Reply ONLY with JSON: ${sysFull}`, 'groq', 'llama-3.3-70b-versatile');
          console.log('Food LLM Stage 2 (validated):', JSON.stringify(validated));
          if (!isAllZero(validated)) est = validated;
        } catch (valErr) {
          console.warn('Validation pass failed, using stage-1 estimate:', valErr.message);
        }
      } else {
        console.warn('Food estimation returned all zeros, retrying...');
        est = await fetchLLM(`Estimate detailed nutrition for 1 serving of ${n}. Must include realistic cal, protein, carbs, and fat values.`, `You are a nutrition database. Provide realistic non-zero nutrition values. Reply ONLY with JSON: ${sysFull}`, 'groq', 'llama-3.3-70b-versatile');
      }
      finalData = { ...finalData, ...est, name: n, desc: desc, meal: meal, estimated: true };
      toast("Added (AI estimated + validated)", "success");
    }

    if (_editingFood) {
      // Update existing food in-place
      dayData.foods = (dayData.foods || []).map(f => f.id === _editingFood.id ? { ...f, ...finalData, id: f.id, addedAt: f.addedAt, deletedAt: '' } : f);
      touch(); saveDay(); render();
      toast("Updated: " + finalData.name, "success");
      _editingFood = null;
    } else {
      addFood(finalData);
    }
    currentFoodPhotoBase64 = null;
    closeModal();
  } catch (e) {
    console.error("Estimation failed", e);
    if (hasMacros && !isRecipe && !currentFoodPhotoBase64) {
      if (_editingFood) {
        dayData.foods = (dayData.foods || []).map(f => f.id === _editingFood.id ? { ...f, ...finalData, id: f.id, addedAt: f.addedAt, deletedAt: '' } : f);
        touch(); saveDay(); render();
        toast("Updated without micros", "warn");
        _editingFood = null;
      } else {
        addFood(finalData);
      }
      closeModal();
      toast("Added without micros (No API Key or Error)", "warn");
    } else {
      toast("AI failed. Set API key or enter manually.", "error");
      btn.textContent = _editingFood ? "Save Changes" : "Add Food";
      btn.disabled = false;
    }
  }
}

function renderWaterModal() {
  return `<div class="modal-overlay"><div class="modal">
  <div class="modal-head"><div class="modal-title">Add Water</div><button class="modal-close" onclick="closeModal()">✕</button></div>
  <div class="modal-body">
    <div class="form-row"><div class="form-field"><label>Amount (mL)</label><input type="number" id="waterCustom" value="250" min="0" step="10"></div></div>
    <button class="btn-primary" style="width:100%" onclick="addWater(parseInt(document.getElementById('waterCustom').value)||250);closeModal();">Add</button>
  </div></div></div>`;
}

/* ═══════════════════════════════════════════════════
   DELETE ACCOUNT
   ═══════════════════════════════════════════════════ */
function openDeleteModal() { document.getElementById("deleteConfirmInput").value = ""; document.getElementById("deleteConfirmBtn").disabled = true; document.getElementById("deleteModal").classList.add("show"); document.getElementById("deleteConfirmInput").oninput = function () { document.getElementById("deleteConfirmBtn").disabled = this.value.trim() !== "DELETE"; }; }
function closeDeleteModal() { document.getElementById("deleteModal").classList.remove("show"); }
async function confirmDeleteAccount() {
  if (document.getElementById("deleteConfirmInput").value.trim() !== "DELETE") return;
  try {
    const snap = await db.collection("users").doc(currentUser.uid).collection("days").get();
    const batch = db.batch(); snap.docs.forEach(d => batch.delete(d.ref));
    batch.delete(db.collection("users").doc(currentUser.uid)); await batch.commit();
    await db.runTransaction(async tx => { const s = await tx.get(db.collection("metadata").doc("stats")); const c = s.exists ? (s.data().userCount || 0) : 0; tx.set(db.collection("metadata").doc("stats"), { userCount: Math.max(0, c - 1) }, { merge: true }); });
    closeDeleteModal(); toast("Account deleted", "success"); await auth.signOut();
  } catch (e) { toast("Delete failed: " + e.message, "error"); }
}
document.getElementById("deleteModal").addEventListener("click", e => { if (e.target === document.getElementById("deleteModal")) closeDeleteModal(); });

/* ═══════════════════════════════════════════════════
   PROFILE MODAL
   ═══════════════════════════════════════════════════ */
function openProfileModal() {
  const c = document.getElementById("profileModalContainer");
  c.innerHTML = renderProfileModal();
  c.querySelector(".modal-overlay")?.addEventListener("click", e => { if (e.target.classList.contains("modal-overlay")) closeProfileModal(); });
  refreshIcons();
  if (typeof renderGamificationMounts === 'function') renderGamificationMounts();
}

function closeProfileModal() {
  document.getElementById("profileModalContainer").innerHTML = "";
}

function collectProfileForm() {
  const prev = userProfile || getDefaultProfile();
  const p = getDefaultProfile();
  p.height = parseFloat(document.getElementById("profHeight").value) || 162;
  p.weight = prev.weight || 0;
  p.gender = document.querySelector('input[name="profGender"]:checked')?.value || prev.gender || 'male';
  p.weightGoal = document.querySelector('input[name="profWeightGoal"]:checked')?.value || 'lose';
  p.weightGoalRate = parseFloat(document.getElementById("profWeightRate")?.value) || 0.5;
  p.gainRate = parseFloat(document.getElementById("profGainRate")?.value) || 0.3;
  p.recomposeMusclePct = parseFloat(document.getElementById("profMusclePct")?.value) || 30;
  p.exerciseGoal = parseInt(document.getElementById("profExGoal")?.value) || 5;
  p.trackNutrition = document.getElementById("profTrackNut").checked;
  p.trackExercise = document.getElementById("profTrackEx").checked;
  p.trackWellness = document.getElementById("profTrackWell").checked;
  p.trackSkincare = document.getElementById("profTrackSkin").checked;
  p.trackHaircare = document.getElementById("profTrackHair").checked;
  p.trackTrends = document.getElementById("profTrackTrends").checked;
  // Collect aesthetic targets
  const at = prev.aestheticTargets || {};
  const swEl = document.getElementById("profAesSW");
  const whEl = document.getElementById("profAesWH");
  if (swEl) at.swRatio = parseFloat(swEl.value) || 1.6;
  if (whEl) at.whRatio = parseFloat(whEl.value) || 0.70;
  p.aestheticTargets = at;
  p.customSkincare = prev.customSkincare;
  p.customHaircare = prev.customHaircare;
  p.customSupplements = prev.customSupplements;
  p.calRamp = prev.calRamp || null; // set via the ramp seg control, not the form — must survive Save
  p.onboardingComplete = prev.onboardingComplete || true;
  p.mode = document.getElementById('modeToggle')?.dataset.mode || 'vanilla';
  return p;
}

function renderProfileModal() {
  const p = userProfile || getDefaultProfile();
  const g = p.gender || 'male';
  const at = p.aestheticTargets || {};
  const selOpt = "document.querySelectorAll('input[name=profWeightGoal]').forEach(i=>i.closest('.profile-option').classList.remove('selected'));this.classList.add('selected')";

  // Build aesthetic targets section based on gender
  let aesHtml = '';
  if (g === 'male' || g === 'nonbinary') {
    aesHtml += `<div class="form-row" style="margin-top:.4rem"><div class="form-field"><label>Target S:W Ratio</label><input type="number" id="profAesSW" value="${at.swRatio || 1.6}" step="0.05" class="profile-inline-input" style="width:100%"></div></div>`;
  }
  if (g === 'female' || g === 'nonbinary') {
    aesHtml += `<div class="form-row" style="margin-top:.4rem"><div class="form-field"><label>Target W:H Ratio</label><input type="number" id="profAesWH" value="${at.whRatio || 0.70}" step="0.01" class="profile-inline-input" style="width:100%"></div></div>`;
  }

  return `<div class="modal-overlay profile-modal"><div class="modal" style="max-height:90vh">
    <div class="modal-head"><div class="modal-title">My Profile</div><button class="modal-close" onclick="closeProfileModal()">✕</button></div>
    <div class="modal-body">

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
          <label class="profile-option ${g === 'male' ? 'selected' : ''}" style="flex:1;min-width:70px;justify-content:center" onclick="${selOpt.replace(/profWeightGoal/g, 'profGender')}">
            <input type="radio" name="profGender" value="male" ${g === 'male' ? 'checked' : ''}> Male
          </label>
          <label class="profile-option ${g === 'female' ? 'selected' : ''}" style="flex:1;min-width:70px;justify-content:center" onclick="${selOpt.replace(/profWeightGoal/g, 'profGender')}">
            <input type="radio" name="profGender" value="female" ${g === 'female' ? 'checked' : ''}> Female
          </label>
          <label class="profile-option ${g === 'nonbinary' ? 'selected' : ''}" style="flex:1;min-width:70px;justify-content:center" onclick="${selOpt.replace(/profWeightGoal/g, 'profGender')}">
            <input type="radio" name="profGender" value="nonbinary" ${g === 'nonbinary' ? 'checked' : ''}> Non-binary
          </label>
        </div>
      </div>

      <div class="profile-section">
        <div class="profile-section-title">${licon('target')} Weight Goal</div>
        <label class="profile-option ${p.weightGoal === 'lose' ? 'selected' : ''}" onclick="${selOpt}">
          <input type="radio" name="profWeightGoal" value="lose" ${p.weightGoal === 'lose' ? 'checked' : ''}> Lose
          <div style="margin-left:auto;display:flex;align-items:center;gap:.3rem">
            <input type="number" id="profWeightRate" value="${p.weightGoalRate}" step="0.1" class="profile-inline-input" onclick="event.stopPropagation()"> <span style="font-size:.68rem;color:var(--muted)">kg / wk</span>
          </div>
        </label>
        <label class="profile-option ${p.weightGoal === 'maintain' ? 'selected' : ''}" onclick="${selOpt}">
          <input type="radio" name="profWeightGoal" value="maintain" ${p.weightGoal === 'maintain' ? 'checked' : ''}> Maintain
        </label>
        <label class="profile-option ${p.weightGoal === 'gain' ? 'selected' : ''}" onclick="${selOpt}">
          <input type="radio" name="profWeightGoal" value="gain" ${p.weightGoal === 'gain' ? 'checked' : ''}> Gain
          <div style="margin-left:auto;display:flex;align-items:center;gap:.3rem">
            <input type="number" id="profGainRate" value="${p.gainRate || 0.3}" step="0.1" class="profile-inline-input" onclick="event.stopPropagation()"> <span style="font-size:.68rem;color:var(--muted)">kg / wk</span>
          </div>
        </label>
        <label class="profile-option ${p.weightGoal === 'recompose' ? 'selected' : ''}" onclick="${selOpt}">
          <input type="radio" name="profWeightGoal" value="recompose" ${p.weightGoal === 'recompose' ? 'checked' : ''}> Recompose
          <div style="margin-left:auto;display:flex;align-items:center;gap:.3rem">
            <input type="number" id="profMusclePct" value="${p.recomposeMusclePct || 30}" step="1" class="profile-inline-input" onclick="event.stopPropagation()"> <span style="font-size:.68rem;color:var(--muted)">% muscle</span>
          </div>
        </label>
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
          <label class="profile-chip ${p.trackNutrition ? 'active' : ''}" onclick="this.classList.toggle('active')"><input type="checkbox" id="profTrackNut" ${p.trackNutrition ? 'checked' : ''} style="display:none"> ${licon('apple')} Nutrition</label>
          <label class="profile-chip ${p.trackExercise ? 'active' : ''}" onclick="this.classList.toggle('active')"><input type="checkbox" id="profTrackEx" ${p.trackExercise ? 'checked' : ''} style="display:none"> ${licon('dumbbell')} Exercise</label>
          <label class="profile-chip ${p.trackWellness ? 'active' : ''}" onclick="this.classList.toggle('active')"><input type="checkbox" id="profTrackWell" ${p.trackWellness ? 'checked' : ''} style="display:none"> ${licon('heart-pulse')} Wellness</label>
          <label class="profile-chip ${p.trackSkincare ? 'active' : ''}" onclick="this.classList.toggle('active')"><input type="checkbox" id="profTrackSkin" ${p.trackSkincare ? 'checked' : ''} style="display:none"> ${licon('sparkles')} Skincare</label>
          <label class="profile-chip ${p.trackHaircare ? 'active' : ''}" onclick="this.classList.toggle('active')"><input type="checkbox" id="profTrackHair" ${p.trackHaircare ? 'checked' : ''} style="display:none"> ${licon('wind')} Haircare</label>
          <label class="profile-chip ${p.trackTrends ? 'active' : ''}" onclick="this.classList.toggle('active')"><input type="checkbox" id="profTrackTrends" ${p.trackTrends ? 'checked' : ''} style="display:none"> ${licon('trending-up')} Trends</label>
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
          const wk = Math.floor((new Date(todayStr() + "T12:00:00") - new Date(p.calRamp.start + "T12:00:00")) / 604800000) + 1;
          const end = new Date(p.calRamp.start + "T12:00:00"); end.setDate(end.getDate() + (p.calRamp.days || 14));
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
            if(typeof setGameMode==='function'){setGameMode(m);}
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
            <button class="log-del" onclick="removeSupplement('${s.id}', true)">✕</button>
          </div>`).join('');
        })()}
        <div class="form-row form-row-btn" style="margin-top:.5rem">
          <div class="form-field"><input type="text" id="profSuppName" placeholder="New supplement name" style="width:100%"></div>
          <button class="btn-primary" style="height:2.4rem;white-space:nowrap" onclick="addSupplementFromProfile()">Add</button>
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
  try {
    const o = JSON.parse(localStorage.getItem(NUDGE_DISMISS_KEY) || '{}');
    return (o.date === todayStr() && Array.isArray(o.ids)) ? o.ids : [];
  } catch (_) { return []; }
}
function dismissNudge(id) {
  const ids = _nudgeDismissed();
  if (!ids.includes(id)) ids.push(id);
  try { localStorage.setItem(NUDGE_DISMISS_KEY, JSON.stringify({ date: todayStr(), ids })); } catch (_) { }
  renderNudgeBar();
}

function evalNudges() {
  if (typeof dayData === 'undefined' || !dayData || selectedDate !== todayStr()) return [];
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

  let foodList = foods.length === 0 ? `<div class="empty-state"><div class="empty-icon">${licon('utensils', 24)}</div>No foods logged yet</div>` :
    foods.map(f => `<div class="food-item" style="cursor:pointer" onclick="editFood('${f.id}')">
    <div class="food-icon">${licon(MEAL_ICONS[f.meal] || 'utensils', 13)}</div>
    <div class="food-info"><div class="food-name">${esc(f.name)}${f.estimated ? ' <span style="color:var(--muted);font-size:.58rem">AI</span>' : ""}</div>
      <div class="food-meta">${esc(f.meal)} · P:${Math.round(num0(f.protein))}g C:${Math.round(num0(f.carbs))}g F:${Math.round(num0(f.fat))}g</div></div>
    <div class="food-cal">${Math.round(num0(f.cal))}</div>
    <button class="food-remove" onclick="event.stopPropagation();removeFood('${f.id}')">✕</button>
  </div>`).join("");

  const allSupps = getUserSupplements();
  const suppItems = getSupplementsForDay(selectedDate); // only what's due today
  const isCustomSupp = Array.isArray((userProfile || {}).customSupplements);
  let suppList = suppItems.map(s => {
    const taken = lwwGet(dayData.supplementChecks, s.id);
    return `<div class="supp-item ${taken ? "taken" : ""}" onclick="toggleSupp('${s.id}')">
    <span class="supp-icon">${licon(s.icon || 'pill')}</span><span class="supp-name">${esc(s.name)}</span>
    <span class="supp-freq">${esc(s.freq)}</span><span class="supp-check">${taken ? "✓" : ""}</span>${isCustomSupp ? `<button class="log-del" onclick="event.stopPropagation();removeSupplement('${s.id}')">✕</button>` : ''}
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
  const rampWk = rampOn ? Math.floor((new Date(selectedDate + "T12:00:00") - new Date(userProfile.calRamp.start + "T12:00:00")) / 604800000) + 1 : 0;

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
      <button class="food-btn food-btn-primary" onclick="showModal('plan')">+ from plan</button>
      <button class="food-btn" onclick="showModal('custom')">+ custom</button>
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
    `<div class="log-item"><span style="color:var(--muted)">${new Date(l.ts).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}</span><span style="font-weight:600;color:var(--accent)">+${l.ml}ml</span><button class="log-del" onclick="removeWaterLog('${l.id}')">✕</button></div>`
  ).join("")}</div>` : ""}
  </div>
  <div class="card">
    <div class="card-title">${licon('pill')} Supplements</div>
    ${suppList}
    <details style="margin-top:.5rem">
      <summary style="font-size:.72rem;color:var(--accent);cursor:pointer;font-weight:600">+ Add supplement</summary>
      <div class="form-row form-row-btn" style="margin-top:.4rem">
        <div class="form-field"><label>Name</label><input type="text" id="suppNewName" placeholder="e.g. Magnesium 400mg"></div>
        <button class="btn-primary" style="height:2.4rem" onclick="addSupplement()">Add</button>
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
  const burned = dayData.calBurned || 0;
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
  window._moveEx = [];
  const equipSeg = hasVariants ? `<div class="equip-seg">${EQUIP_MODES.map(([k, lbl]) =>
    `<button class="${equipMode === k ? 'on' : ''}" onclick="setEquipMode('${k}')">${lbl}</button>`).join("")}</div>` : "";
  const workoutHtml = workout ? workout.exercises.map((std, i) => {
    const doneLabel = exDoneLabel(std);
    const display = doneLabel || exVariant(std, equipMode).label;
    const done = !!doneLabel;
    const tip = exTip(display) || exTip(std);
    window._moveEx[i] = { std, display };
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
    ${stepLogs.map(l => `<div class="log-item"><span>+${l.steps} steps</span><span style="color:var(--muted);font-size:.65rem">${new Date(l.ts).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}</span><button class="log-del" onclick="removeStepLog('${l.id}')">✕</button></div>`).join("")}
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
    ${customs.map(x => `<div class="log-item"><span>${esc(x.text)} <span style="color:var(--muted)">(${x.kcal || 0} kcal)</span></span><button class="log-del" onclick="removeCustomExercise('${x.id}')">✕</button></div>`).join("")}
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
  const isCustomSc = Array.isArray((userProfile || {}).customSkincare);
  const isCustomHc = Array.isArray((userProfile || {}).customHaircare);
  const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

  return `
  <div class="card">
    <div class="card-title">${licon('droplets')} Skincare <span class="card-title-status" style="color:var(--success)">${scDone ? licon('check-circle', 14) : ""}</span></div>
    ${scTasks.length ? scTasks.map(t => {
    const on = lwwGet(dayData.skincareChecks, t.id);
    return `<label class="check-item" style="position:relative"><input type="checkbox" ${on ? "checked" : ""} onchange="toggleCheck('skincareChecks','${t.id}')"><span>${esc(t.label)}${t.req === false ? ' <span class="opt-tag">(optional)</span>' : ""}${t.freq && t.freq !== 'daily' ? ` <span class="opt-tag">(${esc(t.freq)})</span>` : ""}</span>${isCustomSc ? `<button class="log-del" style="position:absolute;right:0;top:50%;transform:translateY(-50%)" onclick="event.preventDefault();event.stopPropagation();removeSkincareTask('${t.id}')">✕</button>` : ''}</label>`;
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
    return `<label class="check-item" style="position:relative"><input type="checkbox" ${on ? "checked" : ""} onchange="toggleCheck('haircareChecks','${t.id}')"><span>${esc(t.label)}${t.days && t.days.length && t.days.length < 7 ? ` <span class="opt-tag">(${t.days.map(d => dayNames[d]).join(', ')})</span>` : ''}</span>${isCustomHc ? `<button class="log-del" style="position:absolute;right:0;top:50%;transform:translateY(-50%)" onclick="event.preventDefault();event.stopPropagation();removeHaircareTask('${t.id}')">✕</button>` : ''}</label>`;
  }).join("") : `<div class="empty-state"><div class="empty-icon">${licon('wind', 24)}</div>${isCustomHc ? 'No haircare steps for today — add yours below' : 'No haircare tasks for today'}</div>`}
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
          <button class="btn-primary" style="height:2.4rem;align-self:flex-end" onclick="document.getElementById('hcNewDays').value=[...document.querySelectorAll('.hcDayCb:checked')].map(c=>c.value).join(',');addHaircareTask()">Add</button>
        </div>
        <input type="hidden" id="hcNewDays" value="">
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
      ${(dayData.chatHistory || []).map(msg => { const stripped = (msg.text || '').replace(/\*\*(.*?)\*\*/gs, '$1').replace(/\*(.*?)\*/gs, '$1').replace(/_(.*?)_/gs, '$1').replace(/^#{1,6}\s+/gm, '').replace(/^[-*]\s+/gm, ''); return `<div class="chat-msg ${msg.role}">${esc(stripped)}</div>`; }).join("")}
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

// ── Portion parsing helper ────────────────────────────────────────
function parsePortionToG(portionStr, fallbackG) {
  const s = portionStr.toLowerCase().trim();
  const unitMap = { g: 1, gram: 1, grams: 1, kg: 1000, ml: 1, milliliter: 1, millilitre: 1, l: 1000, liter: 1, litre: 1, tsp: 5, teaspoon: 5, tbsp: 15, tablespoon: 15, cup: 240, cups: 240, oz: 28.3, lb: 453.6, scoop: 30, scoops: 30 };
  const m = s.match(/^([\d.\/]+)\s*([a-z]+)?/);
  if (!m) return fallbackG || 0;
  const num = m[1].includes('/') ? parseFloat(m[1].split('/')[0]) / parseFloat(m[1].split('/')[1]) : parseFloat(m[1]);
  const unit = (m[2] || 'g').toLowerCase();
  return num * (unitMap[unit] || 1);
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

// Parse a single ingredient line: "200g chicken breast" → {name, amountG}
function parseIngredientLine(line) {
  const unitMap = { g: 1, gram: 1, grams: 1, kg: 1000, ml: 1, milliliter: 1, millilitre: 1, l: 1000, liter: 1, litre: 1, tsp: 5, teaspoon: 5, tbsp: 15, tablespoon: 15, cup: 240, cups: 240, oz: 28.3, lb: 453.6, scoop: 30, scoops: 30 };
  const m = line.trim().match(/^([\d.\/]+)\s*([a-zA-Z]+)?\s+(.+)/);
  if (!m) return { name: line.trim().toLowerCase(), amountG: 100 };
  const num = m[1].includes('/') ? parseFloat(m[1].split('/')[0]) / parseFloat(m[1].split('/')[1]) : parseFloat(m[1]);
  const unit = (m[2] || 'g').toLowerCase();
  const name = m[3].trim().toLowerCase();
  const toG = unitMap[unit];
  if (toG === undefined) {
    // Piece/unit — use serveG from DB or default 100
    const db = lookupIngredientDB(name);
    return { name, amountG: num * (db?.serveG || 100) };
  }
  return { name, amountG: num * toG };
}

// Estimate nutrition for ingredient list using DB + LLM fallback
async function estimateFromIngredients(lines, dishName) {
  const sysBase = `{"fiber": number, "micros": { "vitamin_a_ug": number, "vitamin_d_ug": number, "vitamin_k": number, "vitamin_b6": number, "vitamin_b12": number, "vitamin_c_mg": number, "calcium_mg": number, "iron_mg": number, "magnesium_mg": number, "sodium_mg": number, "potassium_mg": number, "zinc_mg": number }}`;
  const sysFull = `{"name": string, "cal": number, "protein": number, "carbs": number, "fat": number, ` + sysBase.slice(1);
  const parsed = lines.map(parseIngredientLine);
  const found = [], unknown = [];
  parsed.forEach(p => {
    const db = lookupIngredientDB(p.name);
    if (db) found.push({ ...p, db });
    else unknown.push(p);
  });

  // Totals from DB
  let tot = { cal: 0, protein: 0, carbs: 0, fat: 0, fiber: 0 };
  found.forEach(({ db, amountG }) => {
    const f = amountG / 100;
    tot.cal += (db.cal || 0) * f;
    tot.protein += (db.protein || 0) * f;
    tot.carbs += (db.carbs || 0) * f;
    tot.fat += (db.fat || 0) * f;
    tot.fiber += (db.fiber || 0) * f;
  });

  // LLM for unknowns (batch call)
  let llmMacros = { cal: 0, protein: 0, carbs: 0, fat: 0, fiber: 0 };
  if (unknown.length > 0) {
    const unknownList = unknown.map(u => `${u.amountG}g ${u.name}`).join(', ');
    try {
      const llmRes = await fetchLLM(
        `Estimate the combined total nutrition for these ingredients: ${unknownList}`,
        `You are a nutrition estimator. Reply ONLY with JSON: {"cal":number,"protein":number,"carbs":number,"fat":number,"fiber":number}`,
        'groq', 'llama-3.3-70b-versatile'
      );
      llmMacros = llmRes || llmMacros;
    } catch (_) { }
  }

  tot.cal = Math.round(tot.cal + (llmMacros.cal || 0));
  tot.protein = Math.round((tot.protein + (llmMacros.protein || 0)) * 10) / 10;
  tot.carbs = Math.round((tot.carbs + (llmMacros.carbs || 0)) * 10) / 10;
  tot.fat = Math.round((tot.fat + (llmMacros.fat || 0)) * 10) / 10;
  tot.fiber = Math.round((tot.fiber + (llmMacros.fiber || 0)) * 10) / 10;

  // Micros via LLM
  let micros = {};
  try {
    const mRes = await fetchLLM(
      `Dish: ${dishName || 'Recipe'}, ingredients: ${lines.join(', ')}. Total: ${tot.cal}kcal P:${tot.protein}g`,
      `Estimate micronutrients. Reply ONLY with JSON: ${sysBase}`,
      'groq', 'llama-3.3-70b-versatile'
    );
    micros = mRes?.micros || {};
  } catch (_) { }

  return { ...tot, micros, _dbHits: found.length, _llmItems: unknown.length };
}

// LLM Fetch Utility using Numo Cloud Function Proxy
async function fetchLLM(prompt, system, provider = 'groq', model = 'llama-3.3-70b-versatile', isJson = true, retry = true) {
  const url = 'https://us-central1-numo-3984a.cloudfunctions.net/healtheeLLM';

  const body = { prompt, system, provider, model, isJson };

  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });

    if (!res.ok) {
      const err = await res.text();
      throw new Error(`API Error: ${res.status} - ${err}`);
    }

    const data = await res.json();
    const content = data.content;

    if (isJson) {
      try {
        return JSON.parse(content);
      } catch (e) {
        console.error('Failed to parse LLM JSON:', content);
        throw new Error('LLM did not return valid JSON');
      }
    }
    return content;
  } catch (e) {
    // Fall back to a smaller Groq model on availability errors (model not found, 503, 429, etc.)
    const msg = e.message || '';
    const isAvailabilityError = retry && provider === 'groq' && model !== 'llama-3.1-8b-instant' && (
      msg.includes('model_not_found') || msg.includes('does not exist') ||
      msg.includes('503') || msg.includes('502') || msg.includes('429') || msg.includes('404') ||
      msg.includes('not_found_error') || msg.includes('overloaded') ||
      msg.includes('unavailable') || msg.includes('capacity')
    );
    if (isAvailabilityError) {
      console.warn('Primary Groq model unavailable, falling back to llama-3.1-8b-instant:', msg);
      return await fetchLLM(prompt, system, 'groq', 'llama-3.1-8b-instant', isJson, false);
    }
    throw e;
  }
}

// LLM Vision Fetch Utility — all providers routed through cloud function (keys stored as secrets)
async function fetchVisionLLM(prompt, system, base64Image, provider = 'groq', model = 'meta-llama/llama-4-scout-17b-16e-instruct', isJson = true) {
  const res = await fetch('https://us-central1-numo-3984a.cloudfunctions.net/healtheeLLM', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ prompt, system, base64Image, provider, model, isJson })
  });
  if (!res.ok) { const err = await res.text(); throw new Error(`API Error: ${res.status} - ${err}`); }
  const content = (await res.json()).content;

  if (isJson) {
    try {
      const fenceMatch = content.match(/```(?:json)?\s*([\s\S]*?)```/i);
      const candidate = fenceMatch ? fenceMatch[1].trim() : content.trim();
      const objMatch = candidate.match(/\{[\s\S]*\}/);
      return JSON.parse(objMatch ? objMatch[0] : candidate);
    } catch (e) {
      console.error('Failed to parse Vision LLM JSON:', content);
      throw new Error('LLM did not return valid JSON: ' + content.slice(0, 120));
    }
  }
  return content;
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

function getWeekRange(which) {
  const now = new Date();
  const dayOfWeek = now.getDay(); // 0=Sun
  const mondayOffset = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
  const monday = new Date(now); monday.setDate(now.getDate() + mondayOffset);
  if (which === 'last') monday.setDate(monday.getDate() - 7);
  const sunday = new Date(monday); sunday.setDate(monday.getDate() + 6);
  const dates = [];
  for (let d = new Date(monday); d <= sunday && d <= now; d.setDate(d.getDate() + 1)) {
    dates.push(localDateStr(d));
  }
  return dates;
}

async function loadStats() {
  const content = document.getElementById("tabContent");
  content.innerHTML = `<div class="empty-state"><div class="dot-pulse"><span></span><span></span><span></span></div><p style="margin-top:.5rem">Loading trends...</p></div>`;
  try {
    // Fetch up to 90 days of data
    const end = new Date(); const start = new Date(); start.setDate(start.getDate() - 90);
    const startKey = localDateStr(start); const endKey = localDateStr(end);
    const snap = await db.collection("users").doc(currentUser.uid).collection("days")
      .where(firebase.firestore.FieldPath.documentId(), ">=", startKey)
      .where(firebase.firestore.FieldPath.documentId(), "<=", endKey).get();
    const allDaysMap = {};
    snap.docs.forEach(doc => { allDaysMap[doc.id] = { ...emptyDay(), ...doc.data() }; });

    // Opportunistically fill the weekly-budget cache — the data is already here
    try { weekDatesOf(todayStr()).forEach(dk => { if (allDaysMap[dk] && dk !== selectedDate) _wkPut(dk, computeTotals(allDaysMap[dk]).cal); }); } catch (_) { }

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
        date: dk, day: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][new Date(dk + "T12:00:00").getDay()],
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
    const weekDates = getWeekRange(statsWeek);
    const weekDays = weekDates.map(getDayData);
    const wLen = weekDays.length || 1;
    const wWeights = weekDays.filter(d => d.weight);
    const avgW = wWeights.length ? Math.round(wWeights.reduce((s, d) => s + d.weight, 0) / wWeights.length * 10) / 10 : null;
    const avgBMI = avgW ? calcBMI(avgW) : null;
    const wBf = weekDays.filter(d => d.bodyFat);
    const avgBf = wBf.length ? Math.round(wBf.reduce((s, d) => s + d.bodyFat, 0) / wBf.length * 10) / 10 : null;
    const wWaist = weekDays.filter(d => d.waist);
    const avgWaist = wWaist.length ? Math.round(wWaist.reduce((s, d) => s + d.waist, 0) / wWaist.length * 10) / 10 : null;
    const statsGender = (userProfile || {}).gender || 'male';
    const wSW = weekDays.filter(d => d.shoulders && d.waist);
    const avgSW = wSW.length ? Math.round(wSW.reduce((s, d) => s + d.shoulders / d.waist, 0) / wSW.length * 100) / 100 : null;
    const wWH = weekDays.filter(d => d.waist && d.hips);
    const avgWH = wWH.length ? Math.round(wWH.reduce((s, d) => s + d.waist / d.hips, 0) / wWH.length * 100) / 100 : null;
    const wSMM = weekDays.filter(d => d.skeletalMuscle);
    const avgSMM = wSMM.length ? Math.round(wSMM.reduce((s, d) => s + d.skeletalMuscle, 0) / wSMM.length * 10) / 10 : null;
    const wVF = weekDays.filter(d => d.visceralFat);
    const avgVF = wVF.length ? Math.round(wVF.reduce((s, d) => s + d.visceralFat, 0) / wVF.length * 10) / 10 : null;
    const wWater = weekDays.filter(d => d.water > 0);
    const avgWater = wWater.length ? Math.round(wWater.reduce((s, d) => s + d.water, 0) / wWater.length) : 0;
    const daysActive = weekDays.filter(d => d.exCal > 0).length;
    const daysDelight = weekDays.filter(d => d.delightCount >= 3).length;
    const so = (k) => localStorage.getItem('HT_stats_' + k) === '1';
    const sToggle = "localStorage.setItem('HT_stats_'+this.dataset.key,this.open?'1':'0')";

    const weekLabel = statsWeek === 'this' ? 'This Week' : 'Last Week';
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
    const pDays = [];
    for (let i = statsPeriod - 1; i >= 0; i--) {
      const d = new Date(); d.setDate(d.getDate() - i);
      pDays.push(getDayData(localDateStr(d)));
    }

    // Net cal = intake - BMR - exercise (including NEAT)
    let currentBmr = 1323;
    let lastW = pDays.slice().reverse().find(d => d.weight);
    let lastBf = pDays.slice().reverse().find(d => d.bodyFat);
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
    for (let i = pDays.length - 1; i >= 0; i--) { if (pDays[i].inBand) bandStreak++; else if (pDays[i].cal > 0) break; else break; }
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
      const defAt = profGender === 'female' ? { weight: 55, bodyFat: 20, waist: 68, skeletalMuscle: 22, visceralFat: 4, whRatio: 0.70 } :
        profGender === 'nonbinary' ? { weight: 60, bodyFat: 16, waist: 72, skeletalMuscle: 25, visceralFat: 4, swRatio: 1.5, whRatio: 0.75 } :
          { weight: 57, bodyFat: 12, waist: 72, skeletalMuscle: 28, visceralFat: 4, swRatio: 1.6 };
      const aesMetrics = [
        { key: 'weight', label: 'Weight', unit: 'kg', ref: at.weight || defAt.weight, color: 'var(--accent)' },
        { key: 'bodyFat', label: 'Body Fat %', unit: '%', ref: at.bodyFat || defAt.bodyFat, color: 'var(--orange)' },
        { key: 'waist', label: 'Waist', unit: 'cm', ref: at.waist || defAt.waist, color: 'var(--warn)' },
        { key: 'skeletalMuscle', label: 'Skeletal Muscle', unit: 'kg', ref: at.skeletalMuscle || defAt.skeletalMuscle, color: 'var(--success)' },
        { key: 'visceralFat', label: 'Visceral Fat', unit: '', ref: at.visceralFat || defAt.visceralFat, color: 'var(--danger)' }
      ];
      let aesInner = aesMetrics.map(m => {
        const pts = pDays.filter(d => d[m.key] !== null);
        return pts.length >= 2 ? `<div style="margin-bottom:.5rem"><div class="chart-title">${m.label} (ref: ${m.ref}${m.unit})</div>${trendLineRef(pts, m.key, m.color, m.unit, m.ref)}</div>` : '';
      }).join('');
      // S:W ratio for men / non-binary
      if (profGender === 'male' || profGender === 'nonbinary') {
        const swDays = pDays.filter(d => d.shoulders && d.waist);
        const swData = swDays.map(d => ({ ...d, swRatio: Math.round(d.shoulders / d.waist * 100) / 100 }));
        const swRef = at.swRatio || defAt.swRatio || 1.6;
        if (swData.length >= 2) {
          aesInner += `<div style="margin-bottom:.5rem"><div class="chart-title">S:W Ratio (ref: ${swRef})</div>${trendLineRef(swData, 'swRatio', 'var(--purple)', '', swRef)}</div>`;
        }
      }
      // W:H ratio for women / non-binary
      if (profGender === 'female' || profGender === 'nonbinary') {
        const whDays = pDays.filter(d => d.waist && d.hips);
        const whData = whDays.map(d => ({ ...d, whRatio: Math.round(d.waist / d.hips * 100) / 100 }));
        const whRef = at.whRatio || defAt.whRatio || 0.70;
        if (whData.length >= 2) {
          aesInner += `<div style="margin-bottom:.5rem"><div class="chart-title">W:H Ratio (ref: ${whRef})</div>${trendLineRef(whData, 'whRatio', 'var(--purple)', '', whRef)}</div>`;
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

function trendLineRef(days, key, color, unit, refVal) {
  return lineChart(days, key, color, unit, refVal);
}

/* ═══════════════════════════════════════════════════
   AI ADVISOR
   ═══════════════════════════════════════════════════ */
let chatImageBase64 = null;
function handleChatPhoto(el, ctx) {
  if (!el.files[0]) return;
  const reader = new FileReader();
  reader.onload = e => {
    chatImageBase64 = e.target.result;
    const suffix = ctx === 'popup' ? 'Popup' : '';
    const img = document.getElementById('chatPhotoPreview' + suffix);
    if (img) img.src = chatImageBase64;
    const ctr = document.getElementById('chatPhotoPreviewContainer' + suffix);
    if (ctr) ctr.style.display = 'block';
  };
  reader.readAsDataURL(el.files[0]);
}
function clearChatPhoto() {
  chatImageBase64 = null;
  ['chatPhotoPreviewContainer', 'chatPhotoPreviewContainerPopup'].forEach(id => {
    const el = document.getElementById(id); if (el) el.style.display = 'none';
  });
  ['chatPhotoInput', 'popupChatPhotoInput'].forEach(id => {
    const el = document.getElementById(id); if (el) el.value = '';
  });
}

async function askAdvisor(quick, context) {
  const ctx = context || 'care';
  const inputId = ctx === 'popup' ? 'popupChatInput' : 'chatInput';
  const sendBtnId = ctx === 'popup' ? 'popupChatSendBtn' : 'chatSendBtn';
  const input = document.getElementById(inputId);
  const query = quick || input?.value?.trim();
  const hasImage = !!chatImageBase64;
  if (!query && !hasImage) return;

  let userMsg = query || (hasImage ? "Analyze this image." : "");
  appendChat("user", userMsg);

  if (input) input.value = "";
  const imageToSend = chatImageBase64;
  clearChatPhoto();

  const btn = document.getElementById(sendBtnId); if (btn) { btn.disabled = true; btn.textContent = "..."; }

  await ensureEventsLoaded(); // no-op after first call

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
    const reply = await (hasImage
      ? fetchVisionLLM(prompt, sys, imageToSend, 'groq', 'meta-llama/llama-4-scout-17b-16e-instruct', false)
      : fetchLLM(prompt, sys, 'groq', 'llama-3.3-70b-versatile', false));
    const cleanReply = reply.trim()
      .replace(/\*\*(.*?)\*\*/gs, '$1').replace(/\*(.*?)\*/gs, '$1').replace(/_(.*?)_/gs, '$1')
      .replace(/^#{1,6}\s+/gm, '').replace(/^[-*]\s+/gm, '');
    appendChat("assistant", cleanReply);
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
  dayData.chatHistory = dayData.chatHistory || [];
  dayData.chatHistory.push({ role, text });
  touch(); saveDay();
  function makeMsg() {
    const el = document.createElement("div");
    el.className = `chat-msg ${role}`; el.textContent = text; return el;
  }
  const c = document.getElementById("chatMessages");
  if (c) { c.appendChild(makeMsg()); c.scrollTop = c.scrollHeight; }
  const p = document.getElementById("popupChatMessages");
  if (p) { p.appendChild(makeMsg()); p.scrollTop = p.scrollHeight; }
}

/* ═══════════════════════════════════════════════════
   THEME
   ═══════════════════════════════════════════════════ */
function toggleTheme() {
  if (document.body.getAttribute("data-theme") === "dark") { document.body.removeAttribute("data-theme"); localStorage.setItem("theme", "light"); }
  else { document.body.setAttribute("data-theme", "dark"); localStorage.setItem("theme", "dark"); }
}
function applyTheme() {
  const s = localStorage.getItem("theme");
  if (s === "dark") document.body.setAttribute("data-theme", "dark");
  else if (!s && window.matchMedia("(prefers-color-scheme:dark)").matches) document.body.setAttribute("data-theme", "dark");
}
applyTheme();

/* ═══════════════════════════════════════════════════
   TOAST
   ═══════════════════════════════════════════════════ */
function toast(msg, type = "") {
  const el = document.getElementById("toast"); el.textContent = msg;
  el.className = "toast" + (type ? " " + type : "");
  requestAnimationFrame(() => el.classList.add("show"));
  setTimeout(() => el.classList.remove("show"), 2500);
}
/* ═══════════════════════════════════════════════════
   CHAT POPUP
   ═══════════════════════════════════════════════════ */
function openChatPopup() {
  if (!dayData) return;
  const overlay = document.getElementById('chatPopupOverlay');
  const container = document.getElementById('popupChatMessages');
  container.innerHTML = (dayData.chatHistory || []).map(msg => {
    const stripped = (msg.text || '').replace(/\*\*(.*?)\*\*/gs, '$1').replace(/\*(.*?)\*/gs, '$1')
      .replace(/_(.*?)_/gs, '$1').replace(/^#{1,6}\s+/gm, '').replace(/^[-*]\s+/gm, '');
    return `<div class="chat-msg ${msg.role}">${esc(stripped)}</div>`;
  }).join('');
  overlay.classList.remove('hidden');
  container.scrollTop = container.scrollHeight;
  setTimeout(() => document.getElementById('popupChatInput')?.focus(), 150);
}
function closeChatPopup() {
  document.getElementById('chatPopupOverlay').classList.add('hidden');
  stopVoice();
}
function handlePopupOverlayClick(e) {
  if (e.target === document.getElementById('chatPopupOverlay')) closeChatPopup();
}

/* ═══════════════════════════════════════════════════
   VOICE RECOGNITION
   ═══════════════════════════════════════════════════ */
let _voiceRecog = null, _voiceActive = false;

function toggleVoice(ctx) { _voiceActive ? stopVoice() : startVoice(ctx); }

function startVoice(ctx) {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) { toast("Voice input not supported on this browser"); return; }
  _voiceRecog = new SR();
  _voiceRecog.lang = 'en-IN';
  _voiceRecog.continuous = false;
  _voiceRecog.interimResults = false;
  _voiceRecog.onstart = () => {
    _voiceActive = true;
    const id = ctx === 'popup' ? 'popupMicBtn' : 'careMicBtn';
    document.getElementById(id)?.classList.add('recording');
    toast("Listening...");
  };
  _voiceRecog.onresult = e => {
    const transcript = e.results[0][0].transcript;
    stopVoice();
    askAdvisor(transcript, ctx);
  };
  _voiceRecog.onerror = e => { toast("Voice error: " + e.error); stopVoice(); };
  _voiceRecog.onend = () => stopVoice();
  _voiceRecog.start();
}
function stopVoice() {
  if (_voiceRecog) { try { _voiceRecog.stop(); } catch (_) { } _voiceRecog = null; }
  _voiceActive = false;
  document.getElementById('popupMicBtn')?.classList.remove('recording');
  document.getElementById('careMicBtn')?.classList.remove('recording');
}

/* ═══════════════════════════════════════════════════
   VOICE LOG MODAL
   ═══════════════════════════════════════════════════ */
let _vlogRecog = null, _vlogActive = false, _vlogTranscript = '', _vlogAccum = '', _vlogUserStopped = false;
let _vlogParsedData = null, _vlogBgProcessing = false;

// Rollout date for the "record & forget" onboarding tips (tips shown for 3 days
// after this date OR the user's signup date, whichever is later).
const VLOG_ROLLOUT_TS = new Date('2026-04-25T00:00:00Z').getTime();
let _voiceTipTimer = null, _voiceTipIdx = 0;
const VOICE_TIPS = [
  'You can close this — your log processes in the background',
  'Come back anytime to review before saving',
  'Just speak naturally — we handle the rest'
];

function shouldShowVoiceTip() {
  if (!currentUser) return false;
  const signupTs = new Date(currentUser.metadata.creationTime).getTime();
  const windowStart = Math.max(signupTs, VLOG_ROLLOUT_TS);
  return Date.now() < windowStart + 3 * 24 * 3600 * 1000;
}

function startVoiceTips() {
  if (!shouldShowVoiceTip()) return;
  const el = document.getElementById('vlogTipBar');
  if (!el) return;
  _voiceTipIdx = 0;
  function showNext() {
    el.textContent = VOICE_TIPS[_voiceTipIdx % VOICE_TIPS.length];
    el.classList.add('show');
    _voiceTipIdx++;
    _voiceTipTimer = setTimeout(() => {
      el.classList.remove('show');
      _voiceTipTimer = setTimeout(showNext, 1800);
    }, 3500);
  }
  showNext();
}

function stopVoiceTips() {
  clearTimeout(_voiceTipTimer);
  _voiceTipTimer = null;
  const el = document.getElementById('vlogTipBar');
  if (el) el.classList.remove('show');
}

function openVoiceLogModal() {
  const overlay = document.getElementById('vlogOverlay');
  overlay.classList.remove('hidden');
  _vlogParsedData = null;
  _vlogBgProcessing = false;
  document.getElementById('vlogMicArea').style.display = 'flex';
  document.getElementById('vlogTranscript').value = '';
  document.getElementById('vlogTranscript').classList.remove('show');
  document.getElementById('vlogParseBtn').classList.remove('show');
  document.getElementById('vlogConfirmSection').classList.remove('show');
  document.getElementById('vlogStatus').textContent = 'Tap to speak — tell me everything you want to log';
  document.getElementById('vlogMicBtn').classList.remove('listening');
  stopVoiceTips();
}

function closeVoiceLogModal() {
  if (_vlogBgProcessing) {
    toast('Processing in background — tap mic again to see results when ready');
  }
  document.getElementById('vlogOverlay').classList.add('hidden');
  stopVoiceLog();
  stopVoiceTips();
}

function toggleVoiceLog() {
  _vlogActive ? stopVoiceLogAndProcess() : startVoiceLog();
}

function startVoiceLog() {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) { toast('Voice not supported in this browser'); return; }
  if (_vlogRecog) return;
  _vlogTranscript = '';
  _vlogAccum = '';
  _vlogUserStopped = false;
  _vlogRecog = new SR();
  _vlogRecog.lang = 'en-IN';
  _vlogRecog.interimResults = true;
  _vlogRecog.continuous = true;
  _vlogRecog.maxAlternatives = 1;
  setupVlogHandlers(_vlogRecog);
  try { _vlogRecog.start(); }
  catch (e) {
    _vlogRecog = null; _vlogActive = false;
    toast('Voice error: ' + (e.message || e));
  }
}

function setupVlogHandlers(rec) {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  rec.onstart = () => {
    _vlogActive = true;
    document.getElementById('vlogMicBtn').classList.add('listening');
    document.getElementById('vlogStatus').textContent = 'Listening...';
    startVoiceTips();
  };
  rec.onresult = e => {
    const finals = Array.from(e.results).filter(r => r.isFinal).map(r => r[0].transcript);
    const interims = Array.from(e.results).filter(r => !r.isFinal).map(r => r[0].transcript);
    const session = [...finals, ...interims].join(' ').trim();
    const combined = (_vlogAccum + ' ' + session).trim();
    if (combined) _vlogTranscript = combined;
    if (_vlogTranscript) {
      const short = _vlogTranscript.length > 100 ? _vlogTranscript.substring(0, 100) + '...' : _vlogTranscript;
      document.getElementById('vlogStatus').textContent = '"' + short + '"';
    }
  };
  rec.onerror = e => {
    if (e.error === 'no-speech' || e.error === 'audio-capture' || e.error === 'aborted') return;
    _vlogUserStopped = true;
    toast('Voice error: ' + e.error);
  };
  rec.onend = () => {
    if (_vlogActive && !_vlogUserStopped) {
      _vlogAccum = _vlogTranscript;
      try {
        _vlogRecog = new SR();
        _vlogRecog.lang = 'en-IN';
        _vlogRecog.interimResults = true;
        _vlogRecog.continuous = true;
        _vlogRecog.maxAlternatives = 1;
        setupVlogHandlers(_vlogRecog);
        _vlogRecog.start();
        return;
      } catch (_) { }
    }
    finalizeVlog();
  };
}

function stopVoiceLog() {
  _vlogUserStopped = true;
  if (_vlogRecog) { try { _vlogRecog.stop(); } catch (_) { } _vlogRecog = null; }
  _vlogActive = false;
  document.getElementById('vlogMicBtn')?.classList.remove('listening');
  stopVoiceTips();
}

function stopVoiceLogAndProcess() {
  _vlogUserStopped = true;
  document.getElementById('vlogMicBtn').classList.remove('listening');
  if (_vlogRecog) { try { _vlogRecog.stop(); } catch (_) { } }
  else finalizeVlog();
}

function finalizeVlog() {
  _vlogActive = false;
  _vlogRecog = null;
  stopVoiceTips();
  document.getElementById('vlogMicBtn').classList.remove('listening');
  const t = (_vlogTranscript || '').trim();
  if (!t) {
    document.getElementById('vlogTranscript').value = '';
    document.getElementById('vlogTranscript').classList.add('show');
    document.getElementById('vlogParseBtn').classList.add('show');
    document.getElementById('vlogStatus').textContent = 'Nothing heard — type below and tap Process';
    return;
  }
  // Auto-parse immediately — no extra click needed
  document.getElementById('vlogStatus').textContent = 'Processing your log…';
  autoParseVlog(t);
}

async function _runVlogLLM(text) {
  const suppList = getUserSupplements().map(s => s.id + ':' + s.name).join(', ');
  const skinList = getUserSkincare().map(s => s.id + ':' + s.label).join(', ');
  const hairList = (getUserHaircare(dow(selectedDate)) || []).map(s => s.id + ':' + s.label).join(', ');
  const delightList = DELIGHTS.map(d => d.id + ':' + d.name).join(', ');
  const sys = `You are a health logging parser. The user will describe things they want to log in their daily health tracker. Parse their input into structured categories. Return ONLY valid JSON matching this format:
{
  "foods": [{"name":string, "meal":string, "cal":number, "protein":number, "carbs":number, "fat":number, "fiber":number}],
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
- For supplements: match to these IDs: ${suppList}. Return matched IDs only.
- For skincare: match to these IDs: ${skinList}. Return matched IDs only.
- For haircare: match to these IDs: ${hairList}. Return matched IDs only.
- For delights: match to these IDs: ${delightList}. Return matched IDs only.
- For exercises: estimate kcal burned for a ~60kg person.
- For body metrics: weight in kg, bodyFat in %, waist/shoulders in cm.
- Omit categories with no data (use empty arrays, null, or 0).
- Current IST hour: ${getISTHour()}`;
  return fetchLLM(`User said: "${text}"`, sys, 'groq', 'llama-3.3-70b-versatile', true);
}

async function autoParseVlog(text) {
  _vlogBgProcessing = true;
  try {
    const parsed = await _runVlogLLM(text);
    _vlogParsedData = parsed;
    _vlogBgProcessing = false;
    const overlay = document.getElementById('vlogOverlay');
    if (overlay.classList.contains('hidden')) {
      // Modal was dismissed — reopen with confirmation
      overlay.classList.remove('hidden');
      document.getElementById('vlogMicArea').style.display = 'none';
      document.getElementById('vlogTranscript').classList.remove('show');
      document.getElementById('vlogParseBtn').classList.remove('show');
    }
    renderVlogConfirmation(parsed);
    toast('Log ready — review and confirm', 'success');
  } catch (e) {
    _vlogBgProcessing = false;
    console.error('Voice log parse failed:', e);
    toast('Parse failed: ' + e.message, 'error');
  }
}

async function parseVoiceLog() {
  const text = document.getElementById('vlogTranscript').value.trim();
  if (!text) { toast('Enter or speak something to log'); return; }
  const btn = document.getElementById('vlogParseBtn');
  btn.disabled = true;
  btn.textContent = 'Processing…';
  try {
    const parsed = await _runVlogLLM(text);
    _vlogParsedData = parsed;
    renderVlogConfirmation(parsed);
    btn.textContent = 'Process';
    btn.disabled = false;
  } catch (e) {
    console.error('Voice log parse failed:', e);
    toast('Parse failed: ' + e.message, 'error');
    btn.textContent = 'Process';
    btn.disabled = false;
  }
}

function renderVlogConfirmation(data) {
  let html = '';
  // Foods
  if (data.foods?.length) {
    html += `<div class="vlog-cat-label">Food</div>`;
    data.foods.forEach((f, i) => {
      html += `<div class="vlog-item">
        <input type="checkbox" checked data-vlog="food" data-idx="${i}">
        <div class="vlog-item-text">${esc(f.name)}<div class="vlog-item-detail">${esc(f.meal)} · ${f.cal || 0} kcal · P:${Math.round(f.protein || 0)}g C:${Math.round(f.carbs || 0)}g F:${Math.round(f.fat || 0)}g</div></div>
        <button class="vlog-remove" onclick="this.closest('.vlog-item').remove()">✕</button>
      </div>`;
    });
  }
  // Supplements
  if (data.supplements?.length) {
    const supps = getUserSupplements();
    html += `<div class="vlog-cat-label">Supplements</div>`;
    data.supplements.forEach((sid, i) => {
      const s = supps.find(x => x.id === sid);
      if (!s) return;
      html += `<div class="vlog-item">
        <input type="checkbox" checked data-vlog="supp" data-id="${sid}">
        <div class="vlog-item-text">${esc(s.name)}</div>
        <button class="vlog-remove" onclick="this.closest('.vlog-item').remove()">✕</button>
      </div>`;
    });
  }
  // Water
  if (data.water_ml > 0) {
    html += `<div class="vlog-cat-label">Water</div>`;
    html += `<div class="vlog-item">
      <input type="checkbox" checked data-vlog="water" data-ml="${data.water_ml}">
      <div class="vlog-item-text">${data.water_ml} ml</div>
      <button class="vlog-remove" onclick="this.closest('.vlog-item').remove()">✕</button>
    </div>`;
  }
  // Steps
  if (data.steps > 0) {
    html += `<div class="vlog-cat-label">Steps</div>`;
    html += `<div class="vlog-item">
      <input type="checkbox" checked data-vlog="steps" data-val="${data.steps}">
      <div class="vlog-item-text">${data.steps.toLocaleString()} steps</div>
      <button class="vlog-remove" onclick="this.closest('.vlog-item').remove()">✕</button>
    </div>`;
  }
  // Exercises
  if (data.exercises?.length) {
    html += `<div class="vlog-cat-label">Exercise</div>`;
    data.exercises.forEach((ex, i) => {
      html += `<div class="vlog-item">
        <input type="checkbox" checked data-vlog="exercise" data-idx="${i}">
        <div class="vlog-item-text">${esc(ex.text)}<div class="vlog-item-detail">${ex.kcal || 0} kcal</div></div>
        <button class="vlog-remove" onclick="this.closest('.vlog-item').remove()">✕</button>
      </div>`;
    });
  }
  // Body metrics
  const body = data.body || {};
  const bodyItems = [];
  if (body.weight) bodyItems.push({ key: 'weight', label: `Weight: ${body.weight} kg` });
  if (body.bodyFat) bodyItems.push({ key: 'bodyFat', label: `Body Fat: ${body.bodyFat}%` });
  if (body.waist) bodyItems.push({ key: 'waist', label: `Waist: ${body.waist} cm` });
  if (body.shoulders) bodyItems.push({ key: 'shoulders', label: `Shoulders: ${body.shoulders} cm` });
  if (bodyItems.length) {
    html += `<div class="vlog-cat-label">Body Metrics</div>`;
    bodyItems.forEach(b => {
      html += `<div class="vlog-item">
        <input type="checkbox" checked data-vlog="body" data-key="${b.key}" data-val="${body[b.key]}">
        <div class="vlog-item-text">${b.label}</div>
        <button class="vlog-remove" onclick="this.closest('.vlog-item').remove()">✕</button>
      </div>`;
    });
  }
  // Sleep
  if (data.sleep_hours > 0) {
    html += `<div class="vlog-cat-label">Sleep</div>`;
    html += `<div class="vlog-item">
      <input type="checkbox" checked data-vlog="sleep" data-val="${data.sleep_hours}">
      <div class="vlog-item-text">${data.sleep_hours} hours</div>
      <button class="vlog-remove" onclick="this.closest('.vlog-item').remove()">✕</button>
    </div>`;
  }
  // Skincare
  if (data.skincare?.length) {
    const tasks = getUserSkincare();
    html += `<div class="vlog-cat-label">Skincare</div>`;
    data.skincare.forEach(sid => {
      const t = tasks.find(x => x.id === sid);
      if (!t) return;
      html += `<div class="vlog-item">
        <input type="checkbox" checked data-vlog="skincare" data-id="${sid}">
        <div class="vlog-item-text">${esc(t.label)}</div>
        <button class="vlog-remove" onclick="this.closest('.vlog-item').remove()">✕</button>
      </div>`;
    });
  }
  // Haircare
  if (data.haircare?.length) {
    const tasks = getUserHaircare(dow(selectedDate)) || [];
    html += `<div class="vlog-cat-label">Haircare</div>`;
    data.haircare.forEach(sid => {
      const t = tasks.find(x => x.id === sid);
      if (!t) return;
      html += `<div class="vlog-item">
        <input type="checkbox" checked data-vlog="haircare" data-id="${sid}">
        <div class="vlog-item-text">${esc(t.label)}</div>
        <button class="vlog-remove" onclick="this.closest('.vlog-item').remove()">✕</button>
      </div>`;
    });
  }
  // Delights
  if (data.delights?.length) {
    html += `<div class="vlog-cat-label">Daily Delight</div>`;
    data.delights.forEach(did => {
      const d = DELIGHTS.find(x => x.id === did);
      if (!d) return;
      html += `<div class="vlog-item">
        <input type="checkbox" checked data-vlog="delight" data-id="${did}">
        <div class="vlog-item-text">${esc(d.name)}</div>
        <button class="vlog-remove" onclick="this.closest('.vlog-item').remove()">✕</button>
      </div>`;
    });
  }

  if (!html) { toast('Nothing to log from that input'); return; }

  document.getElementById('vlogConfirmList').innerHTML = html;
  document.getElementById('vlogConfirmSection').classList.add('show');
  document.getElementById('vlogMicArea').style.display = 'none';
  document.getElementById('vlogTranscript').classList.remove('show');
  document.getElementById('vlogParseBtn').classList.remove('show');
}

function confirmVoiceLog() {
  if (!_vlogParsedData) return;
  const data = _vlogParsedData;
  const container = document.getElementById('vlogConfirmList');
  let loggedCount = 0;

  // Foods
  container.querySelectorAll('input[data-vlog="food"]:checked').forEach(cb => {
    const idx = parseInt(cb.dataset.idx);
    const f = data.foods[idx];
    if (f) {
      addFood({ name: f.name, meal: f.meal || inferMealFromTime(), cal: Math.round(f.cal || 0), protein: Math.round((f.protein || 0) * 10) / 10, carbs: Math.round((f.carbs || 0) * 10) / 10, fat: Math.round((f.fat || 0) * 10) / 10, fiber: Math.round((f.fiber || 0) * 10) / 10, micros: {}, desc: 'Logged via voice', estimated: true });
      loggedCount++;
    }
  });
  // Supplements
  container.querySelectorAll('input[data-vlog="supp"]:checked').forEach(cb => {
    const sid = cb.dataset.id;
    if (!lwwGet(dayData.supplementChecks, sid)) {
      dayData.supplementChecks = lwwSet(dayData.supplementChecks, sid, true);
      loggedCount++;
    }
  });
  // Water
  container.querySelectorAll('input[data-vlog="water"]:checked').forEach(cb => {
    const ml = parseInt(cb.dataset.ml) || 0;
    if (ml > 0) { addWater(ml); loggedCount++; }
  });
  // Steps
  container.querySelectorAll('input[data-vlog="steps"]:checked').forEach(cb => {
    const steps = parseInt(cb.dataset.val) || 0;
    if (steps > 0) {
      dayData.stepLogs = [...(dayData.stepLogs || []), { id: genId('step'), steps, ts: Date.now(), deletedAt: '' }];
      loggedCount++;
    }
  });
  // Exercises
  container.querySelectorAll('input[data-vlog="exercise"]:checked').forEach(cb => {
    const idx = parseInt(cb.dataset.idx);
    const ex = data.exercises[idx];
    if (ex) {
      const isNeat = /walk|step|clean|chore/i.test(ex.text);
      dayData.customExercises = [...(dayData.customExercises || []), { id: genId('cx'), text: ex.text, kcal: ex.kcal || 0, isNeat, ts: Date.now(), deletedAt: '' }];
      loggedCount++;
    }
  });
  // Body metrics
  container.querySelectorAll('input[data-vlog="body"]:checked').forEach(cb => {
    const key = cb.dataset.key;
    const val = parseFloat(cb.dataset.val);
    if (key && isFinite(val) && val > 0) {
      dayData.body = dayData.body || {};
      dayData.body[key] = Math.round(val * 10) / 10;
      if (key === 'weight') localStorage.setItem('HT_LAST_WEIGHT', val);
      loggedCount++;
    }
  });
  // Sleep
  container.querySelectorAll('input[data-vlog="sleep"]:checked').forEach(cb => {
    const hrs = parseFloat(cb.dataset.val);
    if (hrs > 0) {
      dayData.sleep = dayData.sleep || {};
      dayData.sleep.hours = hrs;
      loggedCount++;
    }
  });
  // Skincare
  container.querySelectorAll('input[data-vlog="skincare"]:checked').forEach(cb => {
    const sid = cb.dataset.id;
    if (!lwwGet(dayData.skincareChecks, sid)) {
      dayData.skincareChecks = lwwSet(dayData.skincareChecks, sid, true);
      loggedCount++;
    }
  });
  // Haircare
  container.querySelectorAll('input[data-vlog="haircare"]:checked').forEach(cb => {
    const sid = cb.dataset.id;
    if (!lwwGet(dayData.haircareChecks, sid)) {
      dayData.haircareChecks = lwwSet(dayData.haircareChecks, sid, true);
      loggedCount++;
    }
  });
  // Delights
  container.querySelectorAll('input[data-vlog="delight"]:checked').forEach(cb => {
    const did = cb.dataset.id;
    if (!lwwGet(dayData.delightChecks, did)) {
      dayData.delightChecks = lwwSet(dayData.delightChecks, did, true);
      loggedCount++;
    }
  });

  touch(); saveDay(); render();
  closeVoiceLogModal();
  toast(`Logged ${loggedCount} item${loggedCount !== 1 ? 's' : ''}`, 'success');
  _vlogParsedData = null;
}

/* ═══════════════════════════════════════════════════
   FOOD INTENT DETECTION
   ═══════════════════════════════════════════════════ */
// Returns the logged food name if food was added, otherwise null.
async function checkAndLogFoodIntent(userMsg) {
  if (!/\b(ate|had|eaten|consumed|drank|drinking|having|just ate|just had)\b/i.test(userMsg)) return null;
  const mealGuess = inferMealFromTime();
  const extractSys = `You are a food intake extractor. The user said they ate something. Extract the food and estimate macros for a standard Indian serving size. Reply ONLY with valid JSON: {"food":{"name":string,"meal":"${mealGuess}","cal":number,"protein":number,"carbs":number,"fat":number,"fiber":number}} or {"food":null} if no specific food is mentioned.`;
  try {
    const raw = await fetchLLM(`User message: "${userMsg}"`, extractSys, 'groq', 'llama-3.3-70b-versatile', true);
    if (!raw?.food?.name) return null;
    const f = raw.food;
    addFood({
      name: f.name, meal: f.meal || mealGuess,
      cal: Math.round(f.cal || 0),
      protein: Math.round((f.protein || 0) * 10) / 10,
      carbs: Math.round((f.carbs || 0) * 10) / 10,
      fat: Math.round((f.fat || 0) * 10) / 10,
      fiber: Math.round((f.fiber || 0) * 10) / 10,
      micros: {}, desc: 'Added via chat', estimated: true
    });
    return f.name; // tell the advisor what was logged
  } catch (e) { console.warn('Food intent extraction failed:', e.message); return null; }
}

async function checkAndLogWaterIntent(userMsg) {
  if (!/\b(water|drink|drank|drunk|hydrat|glass(?:es)?|bottle|litre|liter|ml)\b/i.test(userMsg)) return null;
  const extractSys = `You are a water intake extractor. The user may have mentioned drinking water. Extract the amount in ml. Reply ONLY with valid JSON: {"ml":number} or {"ml":null} if no water amount is mentioned. Conversions: 1 glass = 250ml, 1 bottle = 750ml, 1 litre/liter = 1000ml, 1 cup = 200ml.`;
  try {
    const raw = await fetchLLM(`User message: "${userMsg}"`, extractSys, 'groq', 'llama-3.3-70b-versatile', true);
    if (!raw?.ml) return null;
    addWater(Math.round(raw.ml));
    return Math.round(raw.ml);
  } catch (e) { console.warn('Water intent extraction failed:', e.message); return null; }
}

function getISTHourFloat() {
  const now = new Date();
  const istMs = now.getTime() + (now.getTimezoneOffset() * 60000) + (5.5 * 3600000);
  const ist = new Date(istMs);
  return ist.getHours() + ist.getMinutes() / 60;
}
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
   FLOAT PILL — buttons use inline onclick handlers
   ═══════════════════════════════════════════════════ */

/* ═══════════════════════════════════════════════════
   EVENTS
   ═══════════════════════════════════════════════════ */
let eventImages = []; // base64 strings staged for analysis

async function loadEvents() {
  try {
    const doc = await db.collection("users").doc(currentUser.uid).get();
    eventsData = doc.exists && Array.isArray(doc.data().events) ? doc.data().events : [];
    if (scrubExpiredEvents()) await saveEvents(); // persist scrubbed list immediately
  } catch (e) { eventsData = []; }
}
async function saveEvents() {
  try { await db.collection("users").doc(currentUser.uid).set({ events: eventsData }, { merge: true }); }
  catch (e) { console.error('Events save failed', e); }
}
// Remove events whose end date (or start date for single-day events) is before today.
// Returns true if any events were removed.
function scrubExpiredEvents() {
  const today = todayStr(); // YYYY-MM-DD
  const before = eventsData.length;
  eventsData = eventsData.filter(e => {
    const check = e.endDate || e.startDate;
    if (!check) return true; // no parseable date → keep to avoid accidental deletion
    return check >= today;
  });
  return eventsData.length < before;
}

let eventsLoaded = false;
async function ensureEventsLoaded() {
  if (!eventsLoaded) {
    try { await loadEvents(); eventsLoaded = true; } catch (_) { }
  }
}
function openEventsModal() {
  eventImages = [];
  const savedNote = eventsData.length > 0
    ? `<p style="font-size:.72rem;color:var(--muted);margin:.4rem 0 .6rem">${eventsData.length} event(s) already saved — new photos add to existing list.</p>`
    : '';
  document.getElementById('modalContainer').innerHTML = `
    <div class="modal-overlay" id="eventsModal" onclick="if(event.target===this)closeEventsModal()">
      <div class="modal">
        <div class="modal-head">
          <div class="modal-title">Plan My Weekend</div>
          <button class="modal-close" onclick="closeEventsModal()">✕</button>
        </div>
        <div class="modal-body">
          <p style="font-size:.78rem;color:var(--muted);margin-bottom:.7rem">Add photos of event posters and tickets/invites to get a weekend plan with booking reminders</p>
          ${savedNote}
          <div id="eventPhotoPreviews" style="display:flex;flex-wrap:wrap;gap:.4rem;min-height:48px;margin-bottom:.8rem"></div>
          <input type="file" id="eventPhotoInput" accept="image/*" multiple style="display:none" onchange="addEventPhotos(this)">
          <div style="display:flex;gap:.5rem">
            <button class="btn-secondary" style="flex:1" onclick="document.getElementById('eventPhotoInput').click()">Add images</button>
            <button class="btn-primary" id="analyseEventsBtn" style="flex:2" onclick="analyseEvents()">Plan weekend</button>
          </div>
        </div>
      </div>
    </div>`;
}
function closeEventsModal() {
  document.getElementById('modalContainer').innerHTML = '';
}
function addEventPhotos(el) {
  Array.from(el.files).forEach(file => {
    const reader = new FileReader();
    reader.onload = e => {
      eventImages.push(e.target.result);
      const prev = document.getElementById('eventPhotoPreviews');
      if (prev) {
        const img = document.createElement('img');
        img.src = e.target.result;
        img.style.cssText = 'width:64px;height:64px;object-fit:cover;border-radius:6px;border:1px solid var(--border)';
        prev.appendChild(img);
      }
    };
    reader.readAsDataURL(file);
  });
  el.value = '';
}
async function analyseEvents() {
  if (eventImages.length === 0) { toast("Add at least one photo first"); return; }
  const btn = document.getElementById('analyseEventsBtn');
  const setStatus = t => { if (btn) btn.textContent = t; };
  if (btn) btn.disabled = true;
  const strip = s => (s || '').replace(/\*\*(.*?)\*\*/gs, '$1').replace(/\*(.*?)\*/gs, '$1').replace(/_(.*?)_/gs, '$1').replace(/^[-*]\s+/gm, '').trim();

  // Step 1: Extract basic event info from each photo
  const found = []; // [{event, img}]
  for (let i = 0; i < eventImages.length; i++) {
    setStatus(`Reading photo ${i + 1} of ${eventImages.length}...`);
    try {
      const basic = await fetchVisionLLM(
        'What event is shown in this image? Extract the basic details.',
        `Today is ${todayStr()}. Extract event info from a poster or invite. Reply ONLY with valid JSON:
{"name":string,"date":string,"time":string,"location":string,"duration":string,"description":string,"startDate":"YYYY-MM-DD","endDate":"YYYY-MM-DD"}
- startDate/endDate in YYYY-MM-DD (use current year if not shown; single-day event: endDate=startDate)
- If no event found, return {"name":null}`,
        eventImages[i], 'groq', 'meta-llama/llama-4-scout-17b-16e-instruct', true
      );
      if (basic?.name) {
        found.push({ event: { ...basic, bookingRequired: false, bookingInfo: '', links: '', id: genId('evt'), addedAt: new Date().toISOString() }, img: eventImages[i] });
      }
    } catch (e) {
      console.error('Step 1 failed for photo', i + 1, e);
      if (btn) { btn.disabled = false; btn.textContent = 'Plan Weekend'; }
      toast('Error reading photo ' + (i + 1) + ': ' + (e.message || 'unknown'));
      return;
    }
  }

  if (found.length === 0) {
    if (btn) { btn.disabled = false; btn.textContent = 'Plan Weekend'; }
    appendChat('assistant', 'No events found in the photos. Try clearer images of event posters or invites.');
    closeEventsModal();
    if (currentTab !== 'care') openChatPopup();
    return;
  }

  // Step 2: Check booking requirements for each event photo
  for (let i = 0; i < found.length; i++) {
    setStatus(`Checking booking info ${i + 1} of ${found.length}...`);
    try {
      const booking = await fetchVisionLLM(
        'Look specifically for booking, registration, or ticketing information in this image.',
        `Scan this image for: registration links, booking URLs, QR codes, RSVP instructions, ticket info, entry fees, "limited seats", "register now", "book now". Reply ONLY with valid JSON:
{"bookingRequired":boolean,"bookingInfo":string,"links":string}
- bookingRequired: true if ANY booking/registration step is needed
- bookingInfo: specific instructions or fee amount (empty string if none)
- links: any URL, QR reference, or @handle visible (empty string if none)`,
        found[i].img, 'groq', 'meta-llama/llama-4-scout-17b-16e-instruct', true
      );
      if (booking) {
        found[i].event.bookingRequired = booking.bookingRequired || false;
        found[i].event.bookingInfo = booking.bookingInfo || '';
        found[i].event.links = booking.links || '';
      }
    } catch (e) { console.warn('Booking check failed for event', i + 1, e); }
  }

  // Save to Firestore
  setStatus('Saving events...');
  const newEvents = found.map(f => f.event);
  eventsData = [...eventsData, ...newEvents];
  await saveEvents();
  closeEventsModal();

  // Show event table in chat
  const rows = newEvents.map((e, i) => {
    const bk = e.bookingRequired ? ` (book in advance${e.bookingInfo ? ': ' + e.bookingInfo : ''})` : '';
    return `${i + 1}. ${e.name} | ${e.date || '?'} ${e.time || ''} | ${e.location || '?'}${bk}`;
  }).join('\n');
  appendChat('assistant', `Found ${newEvents.length} event(s):\n${rows}`);

  // Step 3: Weekend plan
  setStatus('Planning weekend...');
  try {
    const today = new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'short' });
    const planReply = await fetchLLM(
      `Today is ${today}. Events: ${JSON.stringify(newEvents.map(e => ({ name: e.name, date: e.date, time: e.time, location: e.location })))}. Suggest a brief weekend plan in 2-3 sentences.`,
      'You are HealThee Mate. Plain text only, no markdown, no bullet points. Max 100 words.', 'groq', 'llama-3.3-70b-versatile', false
    );
    appendChat('assistant', strip(planReply));
  } catch (e) { console.warn('Weekend plan failed:', e); }

  // Step 4: Booking reminders (only if needed)
  const bookingEvents = newEvents.filter(e => e.bookingRequired);
  if (bookingEvents.length > 0) {
    setStatus('Writing booking reminders...');
    try {
      const remReply = await fetchLLM(
        `These events need advance booking: ${JSON.stringify(bookingEvents.map(e => ({ name: e.name, date: e.date, bookingInfo: e.bookingInfo, links: e.links })))}. Write a short, urgent reminder for each. Plain text only, max 80 words total.`,
        'You are HealThee Mate. Plain text only, no markdown. Be direct and actionable.', 'groq', 'llama-3.3-70b-versatile', false
      );
      appendChat('assistant', 'Booking reminders: ' + strip(remReply));
    } catch (e) { console.warn('Booking reminders failed:', e); }
  }

  if (btn) { btn.disabled = false; btn.textContent = 'Plan Weekend'; }
  if (currentTab !== 'care') openChatPopup();
}

/* ═══════════════════════════════════════════════════
   NOTIFICATIONS / REMINDERS ENGINE
   ═══════════════════════════════════════════════════ */

const NTF_DEFAULT_IDS = ['ntf_water', 'ntf_breakfast', 'ntf_lunch', 'ntf_dinner', 'ntf_exercise', 'ntf_sleep', 'ntf_guardrail'];

function _ntfDefaults() {
  return {
    enabled: false,
    permissionAsked: false,
    reminders: [
      { id: 'ntf_water', label: 'Drink Water', icon: 'droplets', type: 'interval', intervalMin: 90, enabled: true, lastFiredTs: 0, snoozedUntilTs: 0 },
      { id: 'ntf_breakfast', label: 'Prep Breakfast', icon: 'utensils', type: 'time', timeHH: 7, timeMM: 30, enabled: true, lastFiredTs: 0, snoozedUntilTs: 0 },
      { id: 'ntf_lunch', label: 'Prep Lunch', icon: 'utensils', type: 'time', timeHH: 12, timeMM: 0, enabled: true, lastFiredTs: 0, snoozedUntilTs: 0 },
      { id: 'ntf_dinner', label: 'Prep Dinner', icon: 'utensils', type: 'time', timeHH: 18, timeMM: 30, enabled: true, lastFiredTs: 0, snoozedUntilTs: 0 },
      { id: 'ntf_exercise', label: 'Time to Exercise', icon: 'dumbbell', type: 'time', timeHH: 17, timeMM: 30, enabled: true, lastFiredTs: 0, snoozedUntilTs: 0 },
      { id: 'ntf_sleep', label: 'Wind Down', icon: 'moon', type: 'time', timeHH: 22, timeMM: 0, enabled: true, lastFiredTs: 0, snoozedUntilTs: 0 },
      { id: 'ntf_guardrail', label: 'Evening Check-in', icon: 'shield-check', type: 'time', timeHH: 21, timeMM: 0, enabled: true, lastFiredTs: 0, snoozedUntilTs: 0 }
    ]
  };
}

function _ntfLoad() {
  let cfg = null;
  try { cfg = JSON.parse(localStorage.getItem('HT_notifs') || 'null'); } catch (_) { }
  if (!cfg) return _ntfDefaults();
  // Migration: append any new default reminders existing users don't have yet.
  // Master cfg.enabled gate still applies, so nothing fires without opt-in.
  cfg.reminders = Array.isArray(cfg.reminders) ? cfg.reminders : [];
  const have = new Set(cfg.reminders.map(r => r.id));
  _ntfDefaults().reminders.forEach(d => { if (!have.has(d.id)) cfg.reminders.push({ ...d }); });
  return cfg;
}

function _ntfSave(cfg) {
  try { localStorage.setItem('HT_notifs', JSON.stringify(cfg)); } catch (_) { }
}

// Live data snapshot for nudge bodies. Reminders always describe TODAY;
// dayData may hold a different date, in which case we stay generic.
function _ntfLiveSnapshot() {
  if (typeof dayData === 'undefined' || !dayData || !selectedDate || selectedDate !== todayStr()) return null;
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
  if (r.type === 'interval') return 'Every ' + (r.intervalMin || 90) + ' minutes';
  const p = n => String(n).padStart(2, '0');
  return 'Scheduled at ' + p(r.timeHH) + ':' + p(r.timeMM);
}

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

function _ntfCheck() {
  const cfg = _ntfLoad();
  if (!cfg.enabled) return;

  const now = Date.now();
  const d = new Date();
  const nowHH = d.getHours();
  const nowMM = d.getMinutes();

  cfg.reminders.forEach(function (r) {
    if (!r.enabled) return;
    if (r.snoozedUntilTs && now < r.snoozedUntilTs) return;

    let shouldFire = false;

    if (r.type === 'interval') {
      const elapsed = now - (r.lastFiredTs || 0);
      if (elapsed >= (r.intervalMin || 90) * 60000) shouldFire = true;
    } else if (r.type === 'time') {
      const firedToday = r.lastFiredTs
        ? new Date(r.lastFiredTs).toDateString() === d.toDateString()
        : false;
      const withinWindow = (nowMM - (r.timeMM || 0) >= 0) && (nowMM - (r.timeMM || 0) <= 4);
      if (!firedToday && nowHH === r.timeHH && withinWindow) shouldFire = true;
    }

    if (shouldFire) {
      _ntfFire(r);
      r.lastFiredTs = now;
      r.snoozedUntilTs = 0;
    }
  });

  _ntfSave(cfg);
}

async function _ntfRequestPermission() {
  if (!('Notification' in window)) return 'unsupported';
  if (Notification.permission === 'granted') return 'granted';
  if (Notification.permission === 'denied') return 'denied';
  const result = await Notification.requestPermission();
  return result;
}

function initNotifications() {
  _ntfUpdateBellBadge();
  if (window._ntfIntervalId) clearInterval(window._ntfIntervalId);
  window._ntfIntervalId = setInterval(_ntfCheck, 60000);
  _ntfCheck();
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible') _ntfCheck();
  });
}

// ── Modal ──────────────────────────────────────────

function _renderNotifModal(cfg) {
  const masterOn = cfg.enabled;

  const remRows = cfg.reminders.map(function (r) {
    const isDefault = NTF_DEFAULT_IDS.includes(r.id);
    const timeVal = r.type === 'time'
      ? String(r.timeHH ?? 0).padStart(2, '0') + ':' + String(r.timeMM ?? 0).padStart(2, '0')
      : '';
    const control = r.type === 'interval'
      ? '<input class="ntf-input-sm" type="number" id="ntfInterval_' + r.id + '" min="15" max="480" step="15" value="' + (r.intervalMin || 90) + '"><span class="ntf-input-label">&nbsp;min</span>'
      : '<input class="ntf-input-sm" type="time" id="ntfTime_' + r.id + '" value="' + timeVal + '">';
    const delBtn = isDefault ? '' : '<button class="ntf-delete-btn" onclick="_ntfRemoveRow(\'' + r.id + '\')" title="Remove">✕</button>';
    return '<div class="ntf-row" id="ntfRow_' + r.id + '">'
      + '<input type="checkbox" id="ntfEn_' + r.id + '"' + (r.enabled ? ' checked' : '') + '>'
      + '<label class="ntf-row-label" for="ntfEn_' + r.id + '">'
      + licon(r.icon || 'bell', 13) + ' ' + esc(r.label)
      + '</label>'
      + control
      + delBtn
      + '</div>';
  }).join('');

  return '<div class="modal-overlay" onclick="if(event.target===this)closeNotifModal()">'
    + '<div class="modal">'
    + '<div class="modal-head">'
    + '<div class="modal-title">' + licon('bell', 14) + ' Reminders</div>'
    + '<button class="modal-close" onclick="closeNotifModal()">✕</button>'
    + '</div>'
    + '<div class="modal-body">'
    + '<div class="ntf-master-row">'
    + '<span>Enable Reminders</span>'
    + '<label style="display:flex;align-items:center;gap:.4rem;cursor:pointer">'
    + '<input type="checkbox" id="ntfMasterToggle"' + (masterOn ? ' checked' : '') + ' style="accent-color:var(--accent);width:16px;height:16px">'
    + '</label>'
    + '</div>'
    + '<div style="font-size:.7rem;color:var(--muted);margin-bottom:.7rem">Notifications fire even when this tab is in the background.</div>'
    + '<div id="ntfReminderList">' + remRows + '</div>'
    + '<div style="margin-top:.85rem;padding-top:.75rem;border-top:1px solid var(--border)">'
    + '<div style="font-size:.7rem;font-weight:600;color:var(--muted);text-transform:uppercase;letter-spacing:.05em;margin-bottom:.5rem">' + licon('plus', 12) + ' Add Custom</div>'
    + '<div style="display:flex;gap:.4rem;flex-wrap:wrap;align-items:center">'
    + '<input class="ntf-input-sm wide" id="ntfCustomLabel" placeholder="Label" style="text-align:left">'
    + '<select id="ntfCustomType" class="ntf-input-sm" style="width:auto" onchange="_ntfCustomTypeChange()">'
    + '<option value="time">At time</option>'
    + '<option value="interval">Every N min</option>'
    + '</select>'
    + '<span id="ntfCustomTimeWrap"><input class="ntf-input-sm" type="time" id="ntfCustomTime" value="08:00"></span>'
    + '<span id="ntfCustomIntervalWrap" style="display:none"><input class="ntf-input-sm" type="number" id="ntfCustomInterval" min="15" max="480" step="15" value="60"><span class="ntf-input-label">&nbsp;min</span></span>'
    + '<button class="food-btn" style="padding:.3rem .65rem;font-size:.72rem" onclick="_ntfAddCustomRow()">Add</button>'
    + '</div>'
    + '</div>'
    + '<div style="margin-top:1rem">'
    + '<button class="btn-primary" style="width:100%" onclick="saveNotifSettings()">Save</button>'
    + '</div>'
    + '</div>'
    + '</div>'
    + '</div>';
}

function openNotifModal() {
  const cfg = _ntfLoad();
  document.getElementById('modalContainer').innerHTML = _renderNotifModal(cfg);
  document.getElementById('modalContainer').style.display = 'flex';
  refreshIcons();
}

function closeNotifModal() {
  document.getElementById('modalContainer').innerHTML = '';
  document.getElementById('modalContainer').style.display = 'none';
}

async function saveNotifSettings() {
  const cfg = _ntfLoad();
  const masterEl = document.getElementById('ntfMasterToggle');
  const turningOn = masterEl && masterEl.checked && !cfg.enabled;
  cfg.enabled = masterEl ? masterEl.checked : cfg.enabled;

  cfg.reminders.forEach(function (r) {
    const enEl = document.getElementById('ntfEn_' + r.id);
    if (!enEl) return;
    const wasOff = !r.enabled;
    r.enabled = enEl.checked;
    if (r.type === 'interval') {
      const v = parseInt((document.getElementById('ntfInterval_' + r.id) || {}).value);
      if (v >= 15 && v <= 480) r.intervalMin = v;
      // Don't fire immediately when first enabled
      if (wasOff && r.enabled && r.lastFiredTs === 0) r.lastFiredTs = Date.now();
    } else {
      const t = ((document.getElementById('ntfTime_' + r.id) || {}).value) || '';
      if (t && t.includes(':')) {
        const parts = t.split(':').map(Number);
        r.timeHH = parts[0]; r.timeMM = parts[1];
        r.lastFiredTs = 0; // reset so edited time fires correctly
      }
    }
  });

  // Request permission if turning master switch on for first time
  if (cfg.enabled) {
    if (!('Notification' in window)) {
      toast('Notifications not supported in this browser', 'warn');
      cfg.enabled = false;
    } else if (Notification.permission === 'denied') {
      toast('Notifications blocked — enable them in browser settings', 'warn');
      cfg.enabled = false;
    } else if (Notification.permission === 'default') {
      const result = await _ntfRequestPermission();
      if (result !== 'granted') {
        toast('Enable notifications in browser settings to use reminders', 'warn');
        cfg.enabled = false;
      }
    }
  }

  _ntfSave(cfg);
  _ntfUpdateBellBadge();
  closeNotifModal();
  if (cfg.enabled) {
    toast('Reminders on', 'success');
  } else {
    toast('Reminder settings saved');
  }
}

function _ntfCustomTypeChange() {
  const t = (document.getElementById('ntfCustomType') || {}).value;
  const tw = document.getElementById('ntfCustomTimeWrap');
  const iw = document.getElementById('ntfCustomIntervalWrap');
  if (tw) tw.style.display = t === 'time' ? '' : 'none';
  if (iw) iw.style.display = t === 'interval' ? '' : 'none';
}

function _ntfAddCustomRow() {
  const label = (document.getElementById('ntfCustomLabel') || {}).value || '';
  if (!label.trim()) { toast('Enter a reminder label'); return; }
  const type = (document.getElementById('ntfCustomType') || {}).value || 'time';
  const r = {
    id: genId('ntf'),
    label: label.trim(),
    icon: 'bell',
    type,
    intervalMin: parseInt((document.getElementById('ntfCustomInterval') || {}).value) || 60,
    timeHH: null, timeMM: null,
    enabled: true,
    lastFiredTs: type === 'interval' ? Date.now() : 0,
    snoozedUntilTs: 0
  };
  if (type === 'time') {
    const t = ((document.getElementById('ntfCustomTime') || {}).value) || '08:00';
    const parts = t.split(':').map(Number);
    r.timeHH = parts[0]; r.timeMM = parts[1];
  }
  const cfg = _ntfLoad();
  cfg.reminders.push(r);
  _ntfSave(cfg);
  openNotifModal(); // re-render with new row
}

function _ntfRemoveRow(id) {
  const cfg = _ntfLoad();
  cfg.reminders = cfg.reminders.filter(function (r) { return r.id !== id; });
  _ntfSave(cfg);
  const rowEl = document.getElementById('ntfRow_' + id);
  if (rowEl) rowEl.remove();
}

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(() => { });
}
