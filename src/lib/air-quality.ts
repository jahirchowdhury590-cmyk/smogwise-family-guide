export const AQI_DETAILS = {
  good: { id: "good", label: "Good", range: "0–50" },
  moderate: { id: "moderate", label: "Moderate", range: "51–100" },
  poor: { id: "poor", label: "Poor", range: "101–200" },
  severe: { id: "severe", label: "Severe", range: "201–400+" },
} as const;

export const AQI_LEVELS = [
  AQI_DETAILS.good,
  AQI_DETAILS.moderate,
  AQI_DETAILS.poor,
  AQI_DETAILS.severe,
] as const;

export type AqiLevel = keyof typeof AQI_DETAILS;
export type SensitiveMember = "Kids" | "Elderly" | "Asthma" | "None";
export type CommuteDuration = "Under 15 min" | "15–30 min" | "30–60 min" | "Over 60 min";
export type VentilationType = "Natural windows" | "Exhaust fan" | "Mixed" | "Sealed or AC";
export type RecommendationSection = "indoor" | "routine" | "alternatives";

export type AirProfile = {
  city: string;
  aqiLevel: AqiLevel;
  lifestyle: {
    sensitiveMembers: SensitiveMember[];
    dailyOutdoorCommute: CommuteDuration;
    ventilationType: VentilationType;
  };
};

export type RecommendationAction = {
  id: string;
  title: string;
  detail: string;
  impact: string;
};

export type RecommendationPlan = {
  summary: string;
  indoor: RecommendationAction[];
  routine: RecommendationAction[];
  alternatives: RecommendationAction[];
};

export function getAqiLevelForValue(value: number): AqiLevel {
  if (value <= 50) return "good";
  if (value <= 100) return "moderate";
  if (value <= 200) return "poor";
  return "severe";
}

export function createFallbackPlan(profile: AirProfile): RecommendationPlan {
  const details = AQI_DETAILS[profile.aqiLevel];
  const sensitive = profile.lifestyle.sensitiveMembers.filter((member) => member !== "None");
  const familyNote = sensitive.length
    ? ` Keep ${sensitive.join(" and ")} in mind when planning longer time outdoors.`
    : " Use extra caution for anyone who feels unwell around smoke.";
  const windowTip =
    profile.aqiLevel === "severe"
      ? "Keep windows mostly closed while readings are severe. Air one room for 10–15 minutes only when your local AQI is improving and outdoor air is cleaner than indoors; avoid rush-hour periods."
      : "Check the local AQI first, then air rooms late morning or early afternoon only while outdoor air is cleaner than indoors. Close windows again when traffic smoke rises.";
  const ventilationTip =
    profile.lifestyle.ventilationType === "Sealed or AC"
      ? "Keep doors and windows closed during pollution peaks, clean the AC filter regularly, and use a portable HEPA purifier in the room where the family spends the most time if available."
      : profile.lifestyle.ventilationType === "Exhaust fan"
        ? "Use an exhaust fan while cooking and for a short time afterward. Turn it off when outdoor smoke is heavy, and clean its filter so it can clear indoor cooking fumes effectively."
        : "Use a clean exhaust fan during cooking, and choose a short window-airing period only when local outdoor air is better. A fan moves air; it does not filter fine particles.";
  const commuteTip =
    profile.lifestyle.dailyOutdoorCommute === "Over 60 min" ||
    profile.lifestyle.dailyOutdoorCommute === "30–60 min"
      ? "For your longer outdoor commute, check AQI before leaving, choose a route away from busy roads when practical, and consider a well-fitting N95 or equivalent on high-pollution days."
      : "Check AQI before leaving and favor quieter streets where practical. If you choose a mask on a high-pollution day, use a well-fitting N95 or equivalent.";

  return {
    summary: `${details.label} air selected for ${profile.city || "your city"}. Start with the indoor-air steps, then choose the routine changes that fit your day.${familyNote}`,
    indoor: [
      {
        id: "indoor-windows",
        title: "Time your window opening",
        detail: windowTip,
        impact: "Reduces the amount of outdoor smoke entering your living space.",
      },
      {
        id: "indoor-dust",
        title: "Catch settled dust without stirring it up",
        detail:
          "Use a damp cloth on surfaces and a wet mop instead of dry dusting or sweeping. Wash hands and change out of smoky outdoor clothes when you come home.",
        impact: "Helps keep settled particles from becoming airborne again indoors.",
      },
      {
        id: "indoor-fresh-air",
        title: "Keep indoor air fresh, not fragranced",
        detail: `${ventilationTip} Houseplants can brighten a room, but they do not replace filtration or clean ventilation.`,
        impact: "Avoids adding fragrance and combustion particles to already polluted air.",
      },
    ],
    routine: [
      {
        id: "routine-morning",
        title: "Morning · check before heading out",
        detail: `Check your local AQI and move outdoor exercise indoors when air is poor or severe.${familyNote}`,
        impact: "Helps your household avoid its highest-exposure outdoor hours.",
      },
      {
        id: "routine-commute",
        title: "Commute · make the trip count",
        detail: `${commuteTip} Combine nearby errands into one outing when you can.`,
        impact: "Less time in traffic and fewer separate trips mean less exposure and exhaust.",
      },
      {
        id: "routine-evening",
        title: "Evening · reset your clean-air room",
        detail:
          "Leave outdoor shoes by the door, change smoky outer layers, and keep one bedroom or family room as clean-air focused as possible.",
        impact: "Limits the dust and smoke carried into the rooms where you rest.",
      },
    ],
    alternatives: [
      {
        id: "swap-burn-free",
        title: "Choose a burn-free home",
        detail:
          "Skip incense, mosquito coils, and indoor burning on smoggy days. Use non-combustion mosquito protection and unscented cleaning products instead.",
        impact: "Cuts avoidable smoke and fine particles right where your family breathes.",
      },
      {
        id: "swap-shared-trip",
        title: "Share or combine a journey",
        detail:
          "For non-essential trips, try public transport, carpooling, or bundling errands. Walk or cycle only when the route and local air quality make it a safer choice.",
        impact: "Fewer vehicle trips can reduce roadside emissions and your time beside traffic.",
      },
      {
        id: "swap-filter",
        title: "Refresh filters before buying extras",
        detail:
          "Clean or replace an existing AC or purifier filter as its maker recommends. If buying a purifier, look for a correctly sized HEPA model rather than relying on plants alone.",
        impact: "Maintained filters support cleaner indoor air and avoid replacing useful equipment early.",
      },
    ],
  };
}

export async function getRecommendationPlan(
  profile: AirProfile,
): Promise<{ plan: RecommendationPlan; source: "demo" | "api" }> {
  const fallback = createFallbackPlan(profile);
  const endpoint = import.meta.env["VITE_API_URL"]?.trim();

  if (!endpoint) return { plan: fallback, source: "demo" };

  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        city: profile.city,
        aqiLevel: AQI_DETAILS[profile.aqiLevel],
        lifestyle: profile.lifestyle,
      }),
    });

    if (!response.ok) return { plan: fallback, source: "demo" };
    const payload: unknown = await response.json();
    if (!isRecommendationPlan(payload)) return { plan: fallback, source: "demo" };
    return { plan: payload, source: "api" };
  } catch {
    return { plan: fallback, source: "demo" };
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isActionList(value: unknown): value is RecommendationAction[] {
  return (
    Array.isArray(value) &&
    value.length > 0 &&
    value.every(
      (action) =>
        isRecord(action) &&
        typeof action["id"] === "string" &&
        typeof action["title"] === "string" &&
        typeof action["detail"] === "string" &&
        typeof action["impact"] === "string",
    )
  );
}

function isRecommendationPlan(value: unknown): value is RecommendationPlan {
  return (
    isRecord(value) &&
    typeof value["summary"] === "string" &&
    isActionList(value["indoor"]) &&
    isActionList(value["routine"]) &&
    isActionList(value["alternatives"])
  );
}