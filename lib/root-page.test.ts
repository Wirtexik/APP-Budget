import { describe, expect, it, vi } from "vitest";

import RootPage from "@/app/page";
import { HOME_PATH } from "@/lib/navigation";

const redirect = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ redirect }));

describe("adres główny", () => {
  it("prowadzi na Pulpit, bo otwiera go ikona na telefonie", () => {
    RootPage();
    expect(redirect).toHaveBeenCalledExactlyOnceWith(HOME_PATH);
  });
});
