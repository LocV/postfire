import { beforeAll, expect, vi } from "vitest";

// Fake only Date. Timers, promises, and Web Crypto continue to run normally.
const fakeNow = process.env.POSTFIRE_TEST_NOW;
if (fakeNow) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(fakeNow);
  if (!match) throw new Error("POSTFIRE_TEST_NOW must be YYYY-MM-DD");
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 0, 0, 1));
  beforeAll(() => {
    expect(new Date().getFullYear()).toBe(Number(match[1]));
    expect(new Date().getMonth()).toBe(Number(match[2]) - 1);
    expect(new Date().getDate()).toBe(Number(match[3]));
  });
}
