import { describe, expect, it } from "vitest";
import { displayName, fullName } from "./userName";

describe("userName", () => {
  it("joins first and last name", () => {
    expect(fullName({ firstName: "Mira", lastName: "Live" })).toBe("Mira Live");
  });

  it("copes with one name, blanks and nulls", () => {
    expect(fullName({ firstName: "Solo", lastName: null })).toBe("Solo");
    expect(fullName({ firstName: null, lastName: "Only" })).toBe("Only");
    expect(fullName({ firstName: "  ", lastName: "" })).toBe("");
    expect(fullName({ firstName: null, lastName: null })).toBe("");
  });

  it("falls back to the username when there is no name", () => {
    expect(displayName({ firstName: null, lastName: null, username: "mira.live" })).toBe("mira.live");
    expect(displayName({ firstName: "Mira", lastName: "Live", username: "mira.live" })).toBe("Mira Live");
  });
});
