export const programs = [
  { key: "aiml", name: "Certification Program in Artificial Intelligence & Machine Learning", feePaise: 15_000_000 },
  { key: "genai-agentic", name: "Certification Program in Generative AI & Agentic AI", feePaise: 9_000_000 },
  { key: "aiml-genai-agentic-bundle", name: "AIML + Generative AI & Agentic AI Bundle", feePaise: 24_000_000 },
  { key: "full-stack", name: "Certification Program in AI-Powered Full Stack Development", feePaise: 12_000_000 },
  { key: "software-engineering-dsa", name: "Certification Program in AI-Powered Software Engineering & DSA", feePaise: 7_000_000 },
  { key: "computational-mechanics", name: "Certification Program in Foundations of Computational Mechanics: Fluid & Thermal Systems", feePaise: 7_500_000 },
] as const;

export type Program = (typeof programs)[number];

export function getProgram(key: string): Program | undefined {
  return programs.find((program) => program.key === key);
}

const legacyProgramKeys: Record<string, Program["key"]> = {
  "ai/ml": "aiml",
  "generative ai": "genai-agentic",
  "aiml + generative ai & agentic ai bundle": "aiml-genai-agentic-bundle",
  "aiml + gen ai and agentic ai": "aiml-genai-agentic-bundle",
  "full stack": "full-stack",
  "software engineering & dsa": "software-engineering-dsa",
  "computational mechanics": "computational-mechanics",
};

export function resolveProgramKey(key: string | undefined, name: string) {
  if (key && getProgram(key)) return key;
  return programs.find((program) => program.name === name)?.key ?? legacyProgramKeys[name.trim().toLowerCase()] ?? "legacy";
}
