import { afterEach, describe, expect, it, vi } from "vitest";

import {
  API_URL,
  createSavedProfilePayload,
  loadProfile,
  restoreSavedProfile,
  saveProfile,
  type SavedProfilePayload,
} from "@/lib/api";
import type { AirProfile } from "@/lib/air-quality";

const profile: AirProfile = {
  city: "Kolkata",
  aqiLevel: "severe",
  lifestyle: {
    sensitiveMembers: ["Kids", "Elderly", "Asthma"],
    dailyOutdoorCommute: "15–30 min",
    ventilationType: "Mixed",
  },
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("AWS profile API", () => {
  it("uses the configured AWS API Gateway as its default endpoint", () => {
    expect(API_URL).toBe(
      "https://9vapf3aey0.execute-api.ap-southeast-2.amazonaws.com/default/smogshield-api-handler",
    );
  });

  it("creates the requested save body with numeric AQI, family risk, and checklist", () => {
    expect(
      createSavedProfilePayload("browser-user-1", profile, null, { "indoor-1": true }, ["indoor-1", "routine-1"]),
    ).toEqual({
      userId: "browser-user-1",
      city: "Kolkata",
      aqi: 300,
      familyRisk: ["child", "elderly", "asthma"],
      checklist: { "indoor-1": true, "routine-1": false },
    });
  });

  it("POSTs saved profiles as JSON and returns data and message", async () => {
    const saved: SavedProfilePayload = {
      userId: "browser-user-1",
      city: "Kolkata",
      aqi: 310,
      familyRisk: ["child", "asthma"],
      checklist: { "indoor-1": true },
    };
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify({ data: { profile: saved }, message: "Saved." }), { status: 200 }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const result = await saveProfile(saved);

    expect(fetchMock.mock.calls[0]?.[0]).toBe(API_URL);
    expect(fetchMock.mock.calls[0]?.[1]?.method).toBe("POST");
    expect(fetchMock.mock.calls[0]?.[1]?.headers).toEqual({ "Content-Type": "application/json" });
    expect(JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body))).toEqual(saved);
    expect(result).toEqual({ data: { profile: saved }, message: "Saved." });
  });

  it("looks up by encoded user ID and restores profile, checklist, and action plan", async () => {
    const userId = "browser user/1";
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          data: {
            profile: { city: "Mumbai", aqi: 75, familyRisk: ["child"] },
            checklist: { "indoor-1": true },
            actionPlan: { indoorHacks: ["Close the windows."], lowEmissionRoutine: [], sustainableAlternatives: [] },
          },
          message: "Loaded.",
        }),
        { status: 200 },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    const result = await loadProfile(userId);
    const restored = restoreSavedProfile(result.data, profile);

    expect(fetchMock.mock.calls[0]?.[0]).toBe(`${API_URL}?userId=browser%20user%2F1`);
    expect(fetchMock.mock.calls[0]?.[1]?.method).toBe("GET");
    expect(restored?.profile.city).toBe("Mumbai");
    expect(restored?.profile.aqiLevel).toBe("moderate");
    expect(restored?.profile.lifestyle.sensitiveMembers).toEqual(["Kids"]);
    expect(restored?.checklist).toEqual({ "indoor-1": true });
    expect(restored?.actionPlan?.indoor[0]?.title).toBe("Close the windows.");
    expect(result.message).toBe("Loaded.");
  });

  it("shows a clear API message when saving fails", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>().mockResolvedValue(
        new Response(JSON.stringify({ message: "Profile rejected." }), { status: 400 }),
      ),
    );

    await expect(saveProfile({
      userId: "browser-user-1",
      city: "Kolkata",
      aqi: 300,
      familyRisk: [],
      checklist: {},
    })).rejects.toThrow("Profile rejected.");
  });
});