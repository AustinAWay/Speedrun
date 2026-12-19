export const answers = new Map<string, object>([
  [
    "classifier",
    {
      kind: "interest",
      unclear: false,
      freshness: "stable",
      subjects: ["maps"],
      requestLanguage: "en",
      needs: [],
    },
  ],
  [
    "scoper",
    {
      goal: "After this course I can follow a map.",
      anchor: null,
      audience: "beginner",
      startsFrom: "everyday language",
      depth: "working",
      inScope: ["Map symbols"],
      outOfScope: ["Coordinates"],
      deadline: null,
      role: "learner",
      evidence: "Find a bus stop",
      missing: [],
      question: null,
      choices: [],
    },
  ],
  [
    "outliner",
    {
      title: "How Maps Work",
      units: [{ title: "Reading maps", topics: [{ name: "Symbols", anchor: "p1" }] }],
    },
  ],
  [
    "prerequisite planning",
    {
      foundations: [{ label: "o2", name: "Match two shapes", unit: "Shapes" }],
      roots: [{ objective: "o2", startingPoint: "Spot two identical squares." }],
      edges: [{ objective: "o1", needs: "o2", reason: "Match the symbol to its key." }],
    },
  ],
]);
