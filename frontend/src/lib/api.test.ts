import { afterEach, describe, expect, it, vi } from "vitest";
import { api, ApiError, isServerDown, SERVER_DOWN_MESSAGE } from "./api";

function reply(status: number, body: string) {
  vi.stubGlobal("fetch", vi.fn(async () => new Response(body || null, { status })));
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("isServerDown", () => {
  it("spots proxy errors but not real backend errors", () => {
    expect(isServerDown(500, undefined)).toBe(true);
    expect(isServerDown(502, undefined)).toBe(true);
    expect(isServerDown(504, "")).toBe(true);
    expect(isServerDown(500, { code: "SERVER_ERROR", message: "x" })).toBe(false);
    expect(isServerDown(401, undefined)).toBe(false);
  });
});

describe("api errors", () => {
  it("says the server is down when the dev proxy answers with an empty 500", async () => {
    reply(500, "");
    await expect(api("/api/auth/login", { method: "POST", body: {}, auth: false })).rejects.toMatchObject({
      code: "SERVER_DOWN",
      message: SERVER_DOWN_MESSAGE,
    });
  });

  it("says the server is down when nothing answers at all", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new TypeError("Failed to fetch"))));
    await expect(api("/api/places", { auth: false })).rejects.toMatchObject({ message: SERVER_DOWN_MESSAGE });
  });

  it("keeps the backend's own message for real errors", async () => {
    reply(401, JSON.stringify({ code: "BAD_CREDENTIALS", message: "Incorrect username or password" }));
    const err = await api("/api/auth/login", { method: "POST", body: {}, auth: false }).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect((err as ApiError).message).toBe("Incorrect username or password");
  });
});
