import { describe, expect, it } from "vitest";

import { sessionCookieOptions } from "@/lib/session-cookies";

describe("ciasteczka sesji", () => {
  it.each(["https:", "https", "https,http"])("%s – tylko po HTTPS", (protocol) => {
    expect(sessionCookieOptions(protocol)).toEqual({ secure: true });
  });

  it.each(["http:", "http", "http,https", "", null, undefined])("%s – bez wymogu", (protocol) => {
    expect(sessionCookieOptions(protocol)).toEqual({ secure: false });
  });
});
