import { afterEach, describe, expect, it, vi } from "vitest";

import {
  createRecommendationRequest,
  getAdviceSourceLabel,
  getAqiLevelForValue,
  getRecommendationPlan,
  RECOMMENDATION_TIMEOUT_MS,
  type AirProfile,
} from "@/lib/air-quality";

const testProfile: AirProfile = {
  city: "Kolkata",
  aqiLevel: "severe",
  lifestyle: {
    sensitiveMembers: ["Kids", "Asthma"],
    dailyOutdoorCommute: "15–30 min",
    ventilationType: "Mixed",
  },
};

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("AQI severity bands", () => {
  it("classifies Good values from 0 through 50", () => {
    expect(getAqiLevelForValue(0)).toBe("good");
    expect(getAqiLevelForValue(50)).toBe("good");
  });

  it("classifies Moderate values from 51 through 100", () => {
    expect(getAqiLevelForValue(51)).toBe("moderate");
    expect(getAqiLevelForValue(100)).toBe("moderate");
  });

  it("classifies Poor values from 101 through 200", () => {
    expect(getAqiLevelForValue(101)).toBe("poor");
    expect(getAqiLevelForValue(200)).toBe("poor");
  });

  it("classifies Severe values from 201 through 400 and above", () => {
    expect(getAqiLevelForValue(201)).toBe("severe");
    expect(getAqiLevelForValue(400)).toBe("severe");
    expect(getAqiLevelForValue(401)).toBe("severe");
  });
});

describe("live recommendation API", () => {
  it("labels live backend and source-indicated data as Live API", () => {
    expect(getAdviceSourceLabel("api", "custom-backend-source")).toBe("Live API");
    expect(getAdviceSourceLabel("demo", "Gemini 2.5 Flash")).toBe("Live API");
    expect(getAdviceSourceLabel("demo", "Open-Meteo")).toBe("Live API");
  });

  it("labels a local fallback as Offline engine", () => {
    expect(getAdviceSourceLabel("demo", "offline engine")).toBe("Offline engine");
  });

  it("maps selected household settings to the requested API payload", () => {
    expect(createRecommendationRequest(testProfile)).toEqual({
      city: "Kolkata",
      aqiLevel: "Severe",
      lifestyle: { sensitiveGroup: "Kids, Asthma", commute: "15–30 min" },
    });
  });

  it("keeps the exact API response and adapts its recommendations for the checklist", async () => {
    const payload = {
      city: "Kolkata",
      aqiSeverity: "Severe",
      airQuality: { usAqi: 310, pm25: 235, pm10: 340 },
      indoorHacks: ["Close the windows."],
      lowEmissionRoutine: ["Use public transport."],
      sustainableAlternatives: [{ swap: "Drive less.", impact: "Fewer emissions." }],
      source: "gemini-2.5-flash",
    };
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify(payload), { status: 200 }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const result = await getRecommendationPlan(testProfile);

    expect(result.response).toEqual(payload);
    expect(result.source).toBe("api");
    expect(result.plan.indoor.map((action) => action.title)).toEqual(payload.indoorHacks);
    expect(result.plan.routine.map((action) => action.title)).toEqual(payload.lowEmissionRoutine);
    expect(result.plan.alternatives[0]?.impact).toBe("Fewer emissions.");
    const requestOptions = fetchMock.mock.calls[0]?.[1];
    expect(requestOptions?.method).toBe("POST");
    expect(requestOptions?.headers).toEqual({ "Content-Type": "application/json" });
    expect(JSON.parse(String(requestOptions?.body))).toEqual({
      city: "Kolkata",
      aqiLevel: "Severe",
      lifestyle: { sensitiveGroup: "Kids, Asthma", commute: "15–30 min" },
    });
  });

  it("falls back to local recommendations after the 65-second request limit", async () => {
    vi.useFakeTimers();
    const fetchMock = vi.fn<typeof fetch>((_input, init) =>
      new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener(
          "abort",
          () => reject(new DOMException("Request timed out", "AbortError")),
          { once: true },
        );
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const request = getRecommendationPlan(testProfile);
    await vi.advanceTimersByTimeAsync(RECOMMENDATION_TIMEOUT_MS);
    const result = await request;

    expect(RECOMMENDATION_TIMEOUT_MS).toBe(65_000);
    expect(result.source).toBe("demo");
    expect(result.response.source).toBe("offline engine");
    expect(result.response.airQuality).toEqual({ usAqi: null, pm25: null, pm10: null });
    expect(result.plan.indoor.length).toBeGreaterThan(0);
  });
});