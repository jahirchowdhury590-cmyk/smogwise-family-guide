import {
  AQI_DETAILS,
  getAqiLevelForValue,
  type AirProfile,
  type RecommendationAction,
  type RecommendationPlan,
  type SensitiveMember,
} from "@/lib/air-quality";

export const API_URL =
  import.meta.env["VITE_API_URL"]?.trim() ||
  "https://9vapf3aey0.execute-api.ap-southeast-2.amazonaws.com/default/smogshield-api-handler";

const PROFILE_ID_STORAGE_KEY = "smogshield.profile-id";
const AQI_BAND_VALUES: Record<AirProfile["aqiLevel"], number> = {
  good: 25,
  moderate: 75,
  poor: 150,
  severe: 300,
};

export type SavedProfilePayload = {
  userId: string;
  city: string;
  aqi: number;
  familyRisk: string[];
  checklist: Record<string, boolean>;
};

export type ProfileApiResult = {
  data: unknown;
  message: string | null;
};

export type RestoredProfile = {
  profile: AirProfile;
  aqi: number;
  checklist: Record<string, boolean>;
  actionPlan: RecommendationPlan | null;
};

export function getOrCreateProfileUserId(): string {
  if (typeof window === "undefined") {
    throw new Error("Profile lookup is only available in a browser.");
  }

  const savedId = window.localStorage.getItem(PROFILE_ID_STORAGE_KEY);
  if (savedId) return savedId;

  const userId = window.crypto.randomUUID();
  window.localStorage.setItem(PROFILE_ID_STORAGE_KEY, userId);
  return userId;
}

export function createSavedProfilePayload(
  userId: string,
  profile: AirProfile,
  aqiReading: number | string | null,
  completed: Record<string, boolean>,
  actionIds: string[],
): SavedProfilePayload {
  const numericAqi =
    typeof aqiReading === "number"
      ? aqiReading
      : typeof aqiReading === "string" && aqiReading.trim()
        ? Number(aqiReading)
        : Number.NaN;
  const aqi = Number.isFinite(numericAqi) ? numericAqi : AQI_BAND_VALUES[profile.aqiLevel];
  const familyRisk = profile.lifestyle.sensitiveMembers.flatMap((member) => {
    if (member === "Kids") return ["child"];
    if (member === "Elderly") return ["elderly"];
    if (member === "Asthma") return ["asthma"];
    return [];
  });

  return {
    userId,
    city: profile.city.trim() || "Your city",
    aqi,
    familyRisk,
    checklist: Object.fromEntries(actionIds.map((id) => [id, completed[id] === true])),
  };
}

export async function saveProfile(payload: SavedProfilePayload): Promise<ProfileApiResult> {
  return requestProfileApi(API_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export async function loadProfile(userId: string): Promise<ProfileApiResult> {
  return requestProfileApi(`${API_URL}?userId=${encodeURIComponent(userId)}`, {
    method: "GET",
  }, true);
}

export function restoreSavedProfile(data: unknown, current: AirProfile): RestoredProfile | null {
  if (!isRecord(data)) return null;
  const savedProfile = isRecord(data["profile"]) ? data["profile"] : data;
  const city = savedProfile["city"];
  const aqi = parseAqi(savedProfile["aqi"] ?? data["aqi"]);
  if (typeof city !== "string" || aqi === null) return null;

  const familyRisk = Array.isArray(savedProfile["familyRisk"])
    ? savedProfile["familyRisk"].filter((item): item is string => typeof item === "string")
    : [];
  const sensitiveMembers = familyRisk
    .map(toSensitiveMember)
    .filter((member): member is SensitiveMember => member !== null);
  const checklist = readChecklist(savedProfile["checklist"] ?? data["checklist"]);
  const actionPlan = normalizeActionPlan(data["actionPlan"] ?? savedProfile["actionPlan"]);

  return {
    profile: {
      ...current,
      city: city.trim() || current.city,
      aqiLevel: getAqiLevelForValue(aqi),
      lifestyle: {
        ...current.lifestyle,
        sensitiveMembers: sensitiveMembers.length ? sensitiveMembers : ["None"],
      },
    },
    aqi,
    checklist,
    actionPlan,
  };
}

async function requestProfileApi(
  url: string,
  init: RequestInit,
  allowNotFound = false,
): Promise<ProfileApiResult> {
  const response = await fetch(url, init);
  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  const message = isRecord(payload) && typeof payload["message"] === "string"
    ? payload["message"]
    : null;
  if (!response.ok && !(allowNotFound && response.status === 404)) {
    throw new Error(message || `Profile request failed (${response.status}).`);
  }

  const data = isRecord(payload) && "data" in payload ? payload["data"] : payload;
  return { data, message };
}

function parseAqi(value: unknown): number | null {
  const numeric = typeof value === "number" ? value : typeof value === "string" ? Number(value) : NaN;
  return Number.isFinite(numeric) ? numeric : null;
}

function readChecklist(value: unknown): Record<string, boolean> {
  if (!isRecord(value)) return {};
  return Object.fromEntries(
    Object.entries(value).filter((entry): entry is [string, boolean] => typeof entry[1] === "boolean"),
  );
}

function toSensitiveMember(value: string): SensitiveMember | null {
  switch (value.toLowerCase()) {
    case "child":
    case "kid":
    case "kids":
      return "Kids";
    case "elderly":
      return "Elderly";
    case "asthma":
      return "Asthma";
    default:
      return null;
  }
}

function normalizeActionPlan(value: unknown): RecommendationPlan | null {
  if (!isRecord(value)) return null;
  const plan = isRecord(value["plan"]) ? value["plan"] : value;
  const indoorValue = plan["indoor"] ?? plan["indoorHacks"] ?? plan["indoorAirHacks"];
  const routineValue = plan["routine"] ?? plan["lowEmissionRoutine"];
  const alternativesValue = plan["alternatives"] ?? plan["sustainableAlternatives"];
  if (![indoorValue, routineValue, alternativesValue].some(Array.isArray)) return null;

  return {
    summary: typeof plan["summary"] === "string" ? plan["summary"] : "Your saved air plan.",
    indoor: normalizeActions(indoorValue, "indoor"),
    routine: normalizeActions(routineValue, "routine"),
    alternatives: normalizeActions(alternativesValue, "alternative"),
  };
}

function normalizeActions(value: unknown, prefix: string): RecommendationAction[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item, index) => {
    if (typeof item === "string") {
      return [{ id: `${prefix}-${index + 1}`, title: item, detail: "", impact: "" }];
    }
    if (!isRecord(item)) return [];
    const title = ["title", "swap", "step", "action", "name"]
      .map((key) => item[key])
      .find((candidate): candidate is string => typeof candidate === "string");
    if (!title) return [];
    return [{
      id: typeof item["id"] === "string" ? item["id"] : `${prefix}-${index + 1}`,
      title,
      detail: typeof item["detail"] === "string"
        ? item["detail"]
        : typeof item["description"] === "string"
          ? item["description"]
          : "",
      impact: typeof item["impact"] === "string" ? item["impact"] : "",
    }];
  });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}