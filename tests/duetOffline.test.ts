import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PDFDocument } from "pdf-lib";
import { savedDuet, saveDuet } from "@/lib/duetOffline";
import { downloadMix } from "@/lib/duetRecording";
import { arrangeDuet } from "@/lib/tizitaDuet";

vi.mock("@/lib/duetRecording", () => ({ downloadMix: vi.fn() }));

describe("one public duet kept for offline use", () => {
  let latest: Response | undefined;
  const choice = { root: "Db", instrument: "BASS", tempo: 72 } as const;
  const put = vi.fn(async (_path: string, response: Response) => { latest = response; });
  beforeEach(() => {
    latest = undefined;
    vi.resetAllMocks();
    vi.stubGlobal("caches", {
      match: async (path: string, options: { cacheName: string }) => {
        expect(options.cacheName).toBe("bnp-duet-v1");
        expect(path).toBe("/__practice__/tizita");
        return latest?.clone();
      },
      open: async (name: string) => {
        expect(name).toBe("bnp-duet-v1");
        return { put };
      },
    });
    vi.mocked(downloadMix).mockImplementation(async (tones) => new Blob([String(tones.length)], { type: "audio/wav" }));
  });
  afterEach(() => { vi.unstubAllGlobals(); });

  it("saves only the public notes, two arrangements, score and playback options", async () => {
    expect(await savedDuet()).toBeNull();
    const fromLesson = { ...choice, assignmentId: "only-on-server", studentName: "private" };
    await saveDuet(fromLesson);
    expect(put).toHaveBeenCalledOnce();
    expect(put.mock.calls[0][0]).toBe("/__practice__/tizita");
    expect(await savedDuet()).toEqual(choice);
    const { lead, backing } = arrangeDuet(choice.root, choice.instrument);
    expect(downloadMix).toHaveBeenNthCalledWith(1, [...backing, ...lead], 72);
    expect(downloadMix).toHaveBeenNthCalledWith(2, backing, 72);
    const response = put.mock.calls[0][1];
    expect(JSON.parse(response.headers.get("X-BNP-Duet")!)).toEqual(choice);
    const form = await response.formData();
    expect([...form.keys()]).toEqual(["notes", "guide", "backing", "sheet"]);
    expect(JSON.parse(String(form.get("notes"))).slice(0, 5)).toEqual(["D♭", "F", "A♭", "B♭", "A♭"]);
    const sheet = await PDFDocument.load(await (form.get("sheet") as Blob).arrayBuffer());
    expect(sheet.getTitle()).toBe("Tizita Major in Db");
  });

  it("leaves the previous key available if rendering or storage fails", async () => {
    await saveDuet(choice);
    vi.mocked(downloadMix).mockRejectedValueOnce(new Error("Render failed"));
    await expect(saveDuet({ ...choice, root: "A" })).rejects.toThrow("Render failed");
    expect(put).toHaveBeenCalledOnce();
    expect(await savedDuet()).toEqual(choice);
    put.mockRejectedValueOnce(new Error("No space"));
    await expect(saveDuet({ ...choice, root: "C" })).rejects.toThrow("No space");
    expect(await savedDuet()).toEqual(choice);
  });

  it("allows a broken or unsupported local copy to be replaced", async () => {
    for (const value of ["incomplete", "null", JSON.stringify({ ...choice, tempo: 0 }), JSON.stringify({ ...choice, root: "E#" })]) {
      latest = new Response("", { headers: { "X-BNP-Duet": value } });
      expect(await savedDuet()).toBeNull();
    }
    await saveDuet(choice);
    expect(await savedDuet()).toEqual(choice);
  });
});
