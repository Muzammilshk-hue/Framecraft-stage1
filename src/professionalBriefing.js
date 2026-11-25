export const PROFESSIONAL_QUESTIONS = [
  {
    key: "goal",
    title: "What is the goal of this video?",
    hint: "Entertain, tell a story, teach, promote something, or create a cinematic edit.",
  },
  {
    key: "audience",
    title: "Who is the intended audience?",
    hint: "Gaming fans, students, potential customers, or general viewers.",
  },
  {
    key: "style",
    title: "What style should the video have?",
    hint: "Cinematic, energetic, funny, professional, emotional, or documentary.",
  },
  {
    key: "format",
    title: "Where will it be published?",
    hint: "YouTube, Shorts, Reels, or personal project. Add a desired duration if helpful.",
  },
  {
    key: "memory",
    title: "What should viewers remember?",
    hint: "Mention a moment that must be included, or choose Recommend for me.",
  },
];

export const PROFESSIONAL_BRIEFING_FIELDS = PROFESSIONAL_QUESTIONS.map(
  ({ key }) => key,
);

export function createEmptyProfessionalBriefing() {
  return Object.fromEntries(
    PROFESSIONAL_BRIEFING_FIELDS.map((key) => [key, ""]),
  );
}

export function createRecommendedProfessionalBriefing() {
  return Object.fromEntries(
    PROFESSIONAL_BRIEFING_FIELDS.map((key) => [key, "Recommend for me"]),
  );
}

export function isProfessionalBriefingComplete(answers) {
  return PROFESSIONAL_BRIEFING_FIELDS.every(
    (key) => typeof answers?.[key] === "string" && answers[key].trim().length > 0,
  );
}
