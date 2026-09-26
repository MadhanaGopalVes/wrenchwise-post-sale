export const programs = [
  { key: "aiml", name: "Certification Program in Artificial Intelligence & Machine Learning", feePaise: 15_000_000 },
  { key: "genai-agentic", name: "Certification Program in Generative AI & Agentic AI", feePaise: 9_000_000 },
  { key: "full-stack", name: "Certification Program in AI-Powered Full Stack Development", feePaise: 12_000_000 },
  { key: "software-engineering-dsa", name: "Certification Program in AI-Powered Software Engineering & DSA", feePaise: 7_000_000 },
  { key: "computational-mechanics", name: "Certification Program in Foundations of Computational Mechanics: Fluid & Thermal Systems", feePaise: 7_500_000 },
] as const;

export type Program = (typeof programs)[number];

export function getProgram(key: string): Program | undefined {
  return programs.find((program) => program.key === key);
}
