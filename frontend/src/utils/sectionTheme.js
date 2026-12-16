export const SECTION_THEME = {
  energy: {
    id: "energy",
    label: "Energy",
    color: "#2563a6",
  },
  economics: {
    id: "economics",
    label: "Economics",
    color: "#d49400",
  },
  economic: {
    id: "economics",
    label: "Economics",
    color: "#d49400",
  },
  social: {
    id: "social",
    label: "Social",
    color: "#c83e3b",
  },
  environmental: {
    id: "environmental",
    label: "Environmental",
    color: "#2e7d4b",
  },
};

export const ENERGY_BREAKDOWN_COLORS = {
  own: "#2563a6",
  p2p: "#2b8a9e",
  grid: "#8c8275",
};

export function getSectionColor(sectionKey) {
  const normalized = String(sectionKey || "").trim().toLowerCase();
  return SECTION_THEME[normalized]?.color ?? "#356a45";
}