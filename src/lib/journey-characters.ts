export type JourneyCharacter = "wise" | "nova";

export type JourneyCharacterState = "idle" | "walk" | "talking" | "listening" | "pointing" | "celebrate";

export type JourneyCharacterAsset = {
  name: string;
  role: string;
  productionPath: string;
  fallbackPath: string;
  portraitPath: string;
  scale: number;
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
    scale: 2.16,
    animationCandidates: {
      idle: ["Idle", "idle", "stand", "idle-01"],
      walk: ["Walk", "walk", "sprint", "walk-forward"],
      talking: ["Talk", "talk", "emote-yes", "Wave", "wave", "Idle", "idle"],
      listening: ["Listen", "listen", "Idle", "idle", "emote-no"],
      pointing: ["Point", "point", "interact-right", "emote-yes", "Wave", "wave"],
      celebrate: ["Celebrate", "celebrate", "emote-yes", "jump", "Wave", "wave"],
    },
  },
  nova: {
    name: "Nova",
    role: "New employee bot",
    productionPath: "/assets/characters/nova.glb",
    fallbackPath: "/journey-assets/learner.glb",
    portraitPath: "/assets/characters/nova-placeholder.png",
    scale: 1.86,
    animationCandidates: {
      idle: ["Idle", "idle", "stand", "idle-01"],
      walk: ["Walk", "walk", "sprint", "walk-forward"],
      talking: ["Talk", "talk", "emote-yes", "Wave", "wave", "Idle", "idle"],
      listening: ["Listen", "listen", "Idle", "idle", "emote-no"],
      pointing: ["Point", "point", "interact-right", "emote-yes", "Wave", "wave"],
      celebrate: ["Celebrate", "celebrate", "emote-yes", "jump", "Wave", "wave"],
    },
  },
};

export function animationForCharacter(asset: JourneyCharacterAsset, state: JourneyCharacterState, available: Record<string, unknown>) {
  return asset.animationCandidates[state].find((candidate) => candidate in available)
    ?? asset.animationCandidates.idle.find((candidate) => candidate in available)
    ?? Object.keys(available)[0];
}
