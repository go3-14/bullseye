import { describe, expect, it } from "vitest";
import { isAllowedOrigin } from "../src/origin";

const ALLOWED = "https://gopi.is-a.dev, https://go3-14.github.io";

describe("origin check", () => {
  it("allows the listed origins exactly", () => {
    expect(isAllowedOrigin("https://gopi.is-a.dev", ALLOWED, false)).toBe(true);
    expect(isAllowedOrigin("https://go3-14.github.io", ALLOWED, false)).toBe(true);
  });

  it("refuses lookalikes and other origins", () => {
    expect(isAllowedOrigin("https://gopi.is-a.dev.evil.com", ALLOWED, false)).toBe(false);
    expect(isAllowedOrigin("http://gopi.is-a.dev", ALLOWED, false)).toBe(false);
    expect(isAllowedOrigin("https://evil.com", ALLOWED, false)).toBe(false);
    expect(isAllowedOrigin("null", ALLOWED, false)).toBe(false);
  });

  it("refuses localhost and LAN addresses unless dev origins are on", () => {
    expect(isAllowedOrigin("http://localhost:5173", ALLOWED, false)).toBe(false);
    expect(isAllowedOrigin("http://192.168.1.20:5173", ALLOWED, false)).toBe(false);
  });

  it("allows localhost and private LAN addresses with dev origins on", () => {
    expect(isAllowedOrigin("http://localhost:5173", ALLOWED, true)).toBe(true);
    expect(isAllowedOrigin("http://127.0.0.1", ALLOWED, true)).toBe(true);
    expect(isAllowedOrigin("http://192.168.1.20:5173", ALLOWED, true)).toBe(true);
    expect(isAllowedOrigin("http://10.0.0.5:8080", ALLOWED, true)).toBe(true);
    expect(isAllowedOrigin("http://172.16.4.4", ALLOWED, true)).toBe(true);
    expect(isAllowedOrigin("http://172.31.255.1", ALLOWED, true)).toBe(true);
  });

  it("does not treat lookalike hosts or public addresses as local", () => {
    expect(isAllowedOrigin("http://localhost.evil.com", ALLOWED, true)).toBe(false);
    expect(isAllowedOrigin("http://192.168.1.20.evil.com", ALLOWED, true)).toBe(false);
    expect(isAllowedOrigin("http://172.32.0.1", ALLOWED, true)).toBe(false);
    expect(isAllowedOrigin("http://8.8.8.8", ALLOWED, true)).toBe(false);
    expect(isAllowedOrigin("https://192.168.1.20", ALLOWED, true)).toBe(false);
    expect(isAllowedOrigin("not a url", ALLOWED, true)).toBe(false);
  });
});
