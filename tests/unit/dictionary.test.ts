import { createPinia, setActivePinia } from "pinia";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { invalidateDictionaryCache } from "@/api/dictionaries";
import http from "@/api/http";
import { useDictionaryStore } from "@/stores/dictionary";

vi.mock("@/api/http", () => ({ default: { get: vi.fn() } }));

describe("dictionary store", () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    invalidateDictionaryCache();
    vi.mocked(http.get).mockReset();
  });

  afterEach(() => vi.restoreAllMocks());

  it("loads dictionary options and resolves labels by string-compatible values", async () => {
    vi.mocked(http.get).mockResolvedValue({ data: {
      gender: [
        { value: "M", label: "男" },
        { value: "F", label: "女" },
      ],
    } });
    const store = useDictionaryStore();

    await store.load(["gender"]);

    expect(store.item("gender", "M")?.label).toBe("男");
    expect(store.item("gender", "UNKNOWN")).toBeUndefined();
  });

  it("reuses fresh options across batches and refreshes expired options", async () => {
    const now = vi.spyOn(Date, "now").mockReturnValue(1_000);
    vi.mocked(http.get)
      .mockResolvedValueOnce({ data: { gender: [{ value: "M", label: "男" }] } })
      .mockResolvedValueOnce({ data: { locale: [] } })
      .mockResolvedValueOnce({ data: { gender: [] } });
    const store = useDictionaryStore();

    await store.load(["gender"]);
    now.mockReturnValue(300_999);
    await store.load(["gender"]);
    expect(http.get).toHaveBeenCalledTimes(1);

    await store.load(["gender", "locale"]);
    expect(http.get).toHaveBeenNthCalledWith(2, "/iqc/dictionaries", { params: { codes: "locale" } });
    expect(store.items("gender")).toEqual([{ value: "M", label: "男" }]);

    now.mockReturnValue(301_000);
    await store.load(["gender", "locale"]);
    expect(http.get).toHaveBeenCalledTimes(3);
    expect(http.get).toHaveBeenNthCalledWith(3, "/iqc/dictionaries", { params: { codes: "gender" } });
    expect(store.items("gender")).toEqual([]);
  });
});
