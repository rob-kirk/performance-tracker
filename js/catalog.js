// Starter list of items every profile begins with.
// Result types:
//   weight_reps  – best weight for a given number of reps (1RM, 2RM, ...)
//   max_reps     – most reps (higher is better)
//   time         – fastest time (lower is better)
//   rounds_reps  – AMRAP score, rounds + extra reps (higher is better)
//   distance     – longest distance (higher is better)
//   height       – highest height (higher is better)
//   oly_total    – snatch + clean & jerk in one session; the total is the record
//
// Benchmark WODs keep two records: slot 1 = Rx, slot 2 = Scaled (with a note such as "95 lb").

export const CATEGORIES = [
  { id: "lifts", name: "Lifts" },
  { id: "oly", name: "Olympic Weightlifting" },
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
  oly_total: { label: "Total", better: "higher" },
};

// Exercise illustrations: img/moves/<img>-start.webp and <img>-peak.webp (Rob's own art).
// Items without a start frame (STILL) show one picture with no animation.
const IMG = {
  "deadlift": "deadlift",
  "sumo-deadlift": "sumo-deadlift",
  "back-squat": "squat",
  "front-squat": "front-squat",
  "overhead-squat": "overhead-squat",
  "clean": "clean",
  "power-clean": "clean",
  "hang-clean": "hang-clean",
  "hang-clean-jerk": "clean-and-jerk",
  "clean-jerk": "clean-and-jerk",
  "split-jerk": "split-jerk",
  "push-jerk": "push-jerk",
  "snatch": "snatch",
  "power-snatch": "snatch",
  "hang-snatch": "hang-snatch",
  "hang-power-snatch": "hang-snatch",
  "snatch-balance": "overhead-squat",
  "push-press": "push-press",
  "strict-press": "ohp",
  "thruster": "thruster",
  "bench-press": "bench-press",
  "weighted-pull-up": "weighted-pull-up",
  "fran": "thruster",
  "grace": "clean-and-jerk",
  "isabel": "snatch",
  "diane": "deadlift",
  "randy": "snatch",
  "dt": "deadlift",
  "kelly": "box-jump",
  "cindy": "pull-up",
  "mary": "pull-up",
  "macho-man": "clean",
  "nicole": "pull-up",
};
export const STILL = new Set(["running", "cycling"]);
// Illustrations drawn in Rob's own dark style (white figure, blue barbell, charcoal background).
// As of v0.8 every set is Rob's own art; no RepDB images remain.
export const OWN_ART = new Set([
  "deadlift", "sumo-deadlift", "squat", "front-squat", "overhead-squat",
  "clean", "hang-clean", "clean-and-jerk", "split-jerk", "push-jerk",
  "snatch", "hang-snatch", "push-press", "ohp", "thruster",
  "bench-press", "weighted-pull-up", "pull-up", "chin-ups", "box-jump", "jump-squat", "running", "cycling",
]);

const lift = (id, name) => ({ id, name, category: "lifts", type: "weight_reps", unit: "lb", img: IMG[id] });
const wod = (id, name, type) => ({ id, name, category: "wods", type, img: IMG[id] });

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

  // Olympic Weightlifting
  { id: "oly-total", name: "Olympic Total", category: "oly", type: "oly_total", unit: "lb", img: "snatch" },

  // Bodyweight
  { id: "strict-pull-up", name: "Strict Pull-up", category: "bodyweight", type: "max_reps", img: "pull-up" },
  { id: "strict-chin-up", name: "Strict Chin-up", category: "bodyweight", type: "max_reps", img: "chin-ups" },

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
  { id: "broad-jump", name: "Broad Jump", category: "jumps", type: "distance", unit: "m", img: "jump-squat" },
  { id: "box-jump", name: "Box Jump (Vertical)", category: "jumps", type: "height", unit: "in", img: "box-jump" },

  // Cardio & Endurance
  { id: "central-park-lap", name: "Central Park Cycling Lap", category: "cardio", type: "time", img: "cycling" },
  { id: "run-5k", name: "5 km Run", category: "cardio", type: "time", img: "running" },
  { id: "run-10k", name: "10 km Run", category: "cardio", type: "time", img: "running" },
];
