import { describe, expect, it } from "vitest";
import { auditActionLabel, failedOperationLabel } from "./auditActions";

describe("auditActionLabel", () => {
  it("reads a known action as a short sentence", () => {
    expect(auditActionLabel("USER_ROLES_UPDATED")).toBe("Changed user's roles");
    expect(auditActionLabel("ROLE_CREATED")).toBe("Created role");
  });

  it("reads an action this build doesn't know as its own words", () => {
    expect(auditActionLabel("PROTOCOL_ARCHIVED")).toBe("Protocol archived");
  });
});

describe("failedOperationLabel", () => {
  it("names the operation that failed", () => {
    expect(failedOperationLabel("creation")).toBe("User creation failed");
    expect(failedOperationLabel("role change")).toBe("Role change failed");
    expect(failedOperationLabel(null)).toBe("Change failed");
  });
});
