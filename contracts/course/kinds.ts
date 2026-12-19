export const GOAL_KINDS = ["exam", "skill", "interest", "own_material"] as const;

export const TOPIC_TYPES = [
  "concept",
  "event",
  "process",
  "procedure",
  "principle",
  "person_or_work",
] as const;

export const IMAGE_KINDS = ["real", "drawn", "generated"] as const;

export const IMAGE_MAKERS = ["anthropic", "openai", "mistral", "owner", "commons", "code"] as const;

export const ATOM_KINDS = [
  "definition",
  "fact",
  "relation",
  "step",
  "example",
  "misconception",
  "limit",
] as const;

// A Grok run separates writers from reviewers by model. Both IDs name the same vendor.
export const GROK_MODELS = ["xai/grok-4.7", "xai/grok-4.6"] as const;
export type GrokModel = (typeof GROK_MODELS)[number];
export const isGrokModel = (model: string): model is GrokModel =>
  GROK_MODELS.some((id) => id === model);

export const WRITERS = ["anthropic", "openai", "mistral", ...GROK_MODELS, "owner"] as const;

export const CHECKERS = ["anthropic", "openai", "mistral", ...GROK_MODELS, "stand-in"] as const;
