import "@testing-library/jest-dom/vitest";
import { afterAll, afterEach, beforeAll, beforeEach } from "vitest";
import { resetMockDb } from "./mocks/handlers";
import { server } from "./mocks/server";
import { ALL_ADMIN_MENU_KEYS, setTokenMenuKeys } from "./test-utils/token";

beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
// The signed-in test user is a SUPER_ADMIN: their token carries all three admin tabs unless a test says otherwise.
beforeEach(() => setTokenMenuKeys(ALL_ADMIN_MENU_KEYS));
afterEach(() => {
  server.resetHandlers();
  resetMockDb();
});
afterAll(() => server.close());
