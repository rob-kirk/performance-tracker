// Starter list of items every profile begins with.
// Result types:
//   weight_reps  – best weight for a given number of reps (1RM, 2RM, ...)
//   max_reps     – most reps (higher is better)
//   time         – fastest time (lower is better)
//   rounds_reps  – AMRAP score, rounds + extra reps (higher is better)
//   distance     – longest distance (higher is better)
//   height       – highest height (higher is better)

export const CATEGORIES = [
  { id: "lifts", name: "Lifts" },
  { id: "bodyweight", name: "Bodyweight" },
  { id: "wods", name: "Benchmark WODs" },
  { id: "jumps", name: "Jumps & Athletic" },
  { id: "cardio", name: "Cardio & Endurance" },
  { id: "custom", name: "Custom" },
];

export const RESULT_TYPES = {
  weight_reps: { label: "Weight × reps", better: "higher" },
  max_reps: { label: "Max reps", better: "higher" },
  time: { label: "Time", better: "lower" },
  rounds_reps: { label: "Rounds + reps", better: "higher" },
  distance: { label: "Distance", better: "higher" },
  height: { label: "Height", better: "higher" },
};

const lift = (id, name) => ({ id, name, category: "lifts", type: "weight_reps", unit: "lb" });
const wod = (id, name, type) => ({ id, name, category: "wods", type });

export const DEFAULT_ITEMS = [
  // Lifts
  lift("deadlift", "Deadlift"),
  lift("sumo-deadlift", "Sumo Deadlift"),
  lift("back-squat", "Back Squat"),
  lift("front-squat", "Front Squat"),
  lift("overhead-squat", "Overhead Squat"),
  lift("clean", "Clean"),
  lift("power-clean", "Power Clean"),
  lift("hang-clean", "Hang Clean"),
  lift("hang-clean-jerk", "Hang Clean & Jerk"),
  lift("clean-jerk", "Clean & Jerk"),
  lift("split-jerk", "Split Jerk"),
  lift("push-jerk", "Push Jerk"),
  lift("snatch", "Snatch"),
  lift("power-snatch", "Power Snatch"),
  lift("hang-snatch", "Hang Snatch"),
  lift("hang-power-snatch", "Hang Power Snatch"),
  lift("snatch-balance", "Snatch Balance"),
  lift("push-press", "Push Press"),
  lift("strict-press", "Strict Press"),
  lift("thruster", "Thruster"),
  lift("bench-press", "Bench Press"),
  lift("weighted-pull-up", "Weighted Strict Pull-up"),

  // Bodyweight
  { id: "strict-pull-up", name: "Strict Pull-up", category: "bodyweight", type: "max_reps" },
  { id: "strict-chin-up", name: "Strict Chin-up", category: "bodyweight", type: "max_reps" },

  // Benchmark WODs
  wod("fran", "Fran", "time"),
  wod("grace", "Grace", "time"),
  wod("isabel", "Isabel", "time"),
  wod("diane", "Diane", "time"),
  wod("randy", "Randy", "time"),
  wod("dt", "DT", "time"),
  wod("kelly", "Kelly", "time"),
  wod("viking-nancy", "Viking Nancy", "time"),
  wod("dork", "Dork", "time"),
  wod("cindy", "Cindy", "rounds_reps"),
  wod("mary", "Mary", "rounds_reps"),
  wod("macho-man", "Macho Man", "rounds_reps"),
  wod("nicole", "Nicole", "max_reps"),

  // Jumps & Athletic
  { id: "broad-jump", name: "Broad Jump", category: "jumps", type: "distance", unit: "m" },
  { id: "box-jump", name: "Box Jump", category: "jumps", type: "height", unit: "in" },
  { id: "vertical-jump", name: "Vertical Jump", category: "jumps", type: "height", unit: "in" },

  // Cardio & Endurance
  { id: "central-park-lap", name: "Central Park Cycling Lap", category: "cardio", type: "time" },
  { id: "run-5k", name: "5 km Run", category: "cardio", type: "time" },
];
