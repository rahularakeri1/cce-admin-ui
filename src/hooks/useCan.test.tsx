import { describe, expect, it } from "vitest";
import { renderHook } from "@testing-library/react";
import { useCan } from "./useCan";
import { renewTokenWith, setTokenMenuKeys } from "../test-utils/token";

describe("useCan", () => {
  it("reads the token: with actions, without :view (legacy), without Protocols", () => {
    setTokenMenuKeys(["admin-protocols", "admin-protocols:view", "admin-protocols:retire"]);
    expect(renderHook(() => useCan("admin-protocols:retire")).result.current).toBe(true);
    expect(renderHook(() => useCan("admin-protocols:upload")).result.current).toBe(false);

    setTokenMenuKeys(["admin-protocols"]);
    expect(renderHook(() => useCan("admin-protocols:reindex")).result.current).toBe(true);

    setTokenMenuKeys(["admin-users"]);
    expect(renderHook(() => useCan("admin-protocols:upload")).result.current).toBe(false);
  });

  it("follows a token renewal", () => {
    setTokenMenuKeys(["admin-protocols", "admin-protocols:view"]);
    const { result } = renderHook(() => useCan("admin-protocols:upload"));
    expect(result.current).toBe(false);
    renewTokenWith(["admin-protocols", "admin-protocols:view", "admin-protocols:upload"]);
    expect(result.current).toBe(true);
  });
});
