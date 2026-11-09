export type JourneyCharacter = "wise" | "nova";

export type JourneyCharacterState = "idle" | "walk" | "talking" | "listening" | "pointing" | "waving" | "celebrate" | "react" | "curious";

export type JourneyCharacterAsset = {
  name: string;
  role: string;
  productionPath: string;
  fallbackPath: string;
  portraitPath: string;
  /** Desired on-island height in world units. The GLB bounding box sets the actual scale. */
  targetHeight: number;
  animationCandidates: Record<JourneyCharacterState, readonly string[]>;
};

/**
 * Final GLB files can be dropped into the productionPath locations without
 * changing scene code. Until then, the known-good generic rigs are used.
 */
export const journeyCharacterManifest: Record<JourneyCharacter, JourneyCharacterAsset> = {
  wise: {
    name: "Wise",
    role: "Narrator bot",
    productionPath: "/assets/characters/wise.glb",
    fallbackPath: "/journey-assets/guide.glb",
    portraitPath: "/assets/characters/wise-placeholder.png",
    // Stations are 1.45 world units high: Wise is intentionally 1.28× their height.
    targetHeight: 1.86,
    animationCandidates: {
      idle: ["Idle", "idle", "stand", "idle-01"],
      walk: ["Walk", "walk", "FastWalk", "fast_walk", "sprint", "walk-forward"],
      talking: ["Talk", "talk", "Explain", "explain", "emote-yes", "Wave", "wave", "Idle", "idle"],
      listening: ["Listen", "listen", "Idle", "idle", "emote-no"],
      pointing: ["Point", "point", "interact-right", "emote-yes", "Wave", "wave"],
      waving: ["Wave", "wave", "emote-yes", "Idle", "idle"],
      celebrate: ["Celebrate", "celebrate", "emote-yes", "jump", "Wave", "wave"],
      react: ["React", "react", "Think", "think", "Listen", "listen", "Idle", "idle"],
      curious: ["Curious", "curious", "Think", "think", "Listen", "listen", "Idle", "idle"],
    },
  },
  nova: {
    name: "Nova",
    role: "New employee bot",
    productionPath: "/assets/characters/nova.glb",
    fallbackPath: "/journey-assets/learner.glb",
    portraitPath: "/assets/characters/nova-placeholder.png",
    // Nova remains a companion at 87% of Wise's measured in-world height.
    targetHeight: 1.62,
    animationCandidates: {
      idle: ["Idle", "idle", "stand", "idle-01"],
      walk: ["Walk", "walk", "FastWalk", "fast_walk", "sprint", "walk-forward"],
      talking: ["Talk", "talk", "emote-yes", "Wave", "wave", "Idle", "idle"],
      listening: ["Listen", "listen", "Idle", "idle", "emote-no"],
      pointing: ["Point", "point", "interact-right", "emote-yes", "Wave", "wave"],
      waving: ["Wave", "wave", "emote-yes", "Idle", "idle"],
      celebrate: ["Celebrate", "celebrate", "emote-yes", "jump", "Wave", "wave"],
      react: ["React", "react", "Think", "think", "Listen", "listen", "Idle", "idle"],
      curious: ["Curious", "curious", "Think", "think", "Listen", "listen", "Idle", "idle"],
    },
  },
};

export function animationForCharacter(asset: JourneyCharacterAsset, state: JourneyCharacterState, available: Record<string, unknown>) {
  return asset.animationCandidates[state].find((candidate) => candidate in available)
    ?? asset.animationCandidates.idle.find((candidate) => candidate in available)
    ?? Object.keys(available)[0];
}
