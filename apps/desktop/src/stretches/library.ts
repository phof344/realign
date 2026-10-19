/** Which part of the stick figure moves (see StretchFigure). */
export type Motion =
  | "neck-tilt"
  | "chin-tuck"
  | "shoulder-roll"
  | "arms-up"
  | "chest-open"
  | "twist"
  | "wrist"
  | "eyes";

export interface Stretch {
  id: string;
  name: string;
  area: "Neck" | "Shoulders" | "Back" | "Wrists" | "Eyes" | "Chest";
  seconds: number;
  steps: string[];
  motion: Motion;
}

/** Short desk stretches for students (ROADMAP Phase 16). Wellness guidance, not treatment. */
export const STRETCHES: Record<string, Stretch> = {
  neckRelease: {
    id: "neckRelease",
    name: "Neck release",
    area: "Neck",
    seconds: 20,
    steps: [
      "Sit tall and let your shoulders drop.",
      "Tilt your right ear toward your right shoulder.",
      "Breathe out slowly. Switch sides halfway.",
    ],
    motion: "neck-tilt",
  },
  chinTucks: {
    id: "chinTucks",
    name: "Chin tucks",
    area: "Neck",
    seconds: 20,
    steps: [
      "Look straight ahead.",
      "Glide your chin straight back, making a small double chin.",
      "Hold for 3 seconds, relax, repeat.",
    ],
    motion: "chin-tuck",
  },
  shoulderRolls: {
    id: "shoulderRolls",
    name: "Shoulder rolls",
    area: "Shoulders",
    seconds: 20,
    steps: [
      "Lift your shoulders toward your ears.",
      "Roll them back and down in a slow circle.",
      "Keep going, nice and slow.",
    ],
    motion: "shoulder-roll",
  },
  overheadReach: {
    id: "overheadReach",
    name: "Overhead reach",
    area: "Back",
    seconds: 20,
    steps: [
      "Interlace your fingers.",
      "Push your palms up toward the ceiling.",
      "Grow tall and breathe in deeply.",
    ],
    motion: "arms-up",
  },
  chestOpener: {
    id: "chestOpener",
    name: "Chest opener",
    area: "Chest",
    seconds: 20,
    steps: [
      "Clasp your hands behind your back.",
      "Squeeze your shoulder blades together.",
      "Lift your chest gently and breathe.",
    ],
    motion: "chest-open",
  },
  seatedTwist: {
    id: "seatedTwist",
    name: "Seated twist",
    area: "Back",
    seconds: 20,
    steps: [
      "Sit tall with both feet on the floor.",
      "Turn your upper body to the right, hand on the chair back.",
      "Breathe, then switch sides halfway.",
    ],
    motion: "twist",
  },
  wristStretch: {
    id: "wristStretch",
    name: "Wrist stretch",
    area: "Wrists",
    seconds: 20,
    steps: [
      "Hold one arm out, palm up.",
      "Gently pull your fingers back with the other hand.",
      "Switch hands halfway.",
    ],
    motion: "wrist",
  },
  eyeFocus: {
    id: "eyeFocus",
    name: "Eye focus shift",
    area: "Eyes",
    seconds: 20,
    steps: [
      "Look at something far away, like out the window.",
      "Then look at your fingertip held close.",
      "Switch focus slowly a few times. Blink often.",
    ],
    motion: "eyes",
  },
};

export interface Routine {
  id: string;
  name: string;
  description: string;
  stretchIds: string[];
}

export const ROUTINES: Routine[] = [
  {
    id: "quick",
    name: "Quick break",
    description: "A bit of everything. About 1½ minutes.",
    stretchIds: ["neckRelease", "shoulderRolls", "overheadReach", "eyeFocus"],
  },
  {
    id: "neck",
    name: "Neck & shoulders",
    description: "For long study sessions hunched over notes.",
    stretchIds: ["chinTucks", "neckRelease", "shoulderRolls", "chestOpener", "seatedTwist"],
  },
  {
    id: "wrists",
    name: "Wrists & eyes",
    description: "After lots of typing and screen time.",
    stretchIds: ["wristStretch", "eyeFocus", "overheadReach"],
  },
];

export const routineSeconds = (r: Routine) =>
  r.stretchIds.reduce((a, id) => a + (STRETCHES[id]?.seconds ?? 0), 0);
