import { describe, expect, it } from "vitest";

import { getAqiLevelForValue } from "@/lib/air-quality";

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