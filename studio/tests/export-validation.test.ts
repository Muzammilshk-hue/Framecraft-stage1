import { describe, expect, it } from "vitest";
import { finalizeAndValidateExport, getOutputDimensions } from "../src/engine/export-video";

describe("bounded MP4 output profile", () => {
  it("does not upscale small sources", () => {
    expect(getOutputDimensions(640, 360)).toEqual({ width: 640, height: 360 });
  });

  it("caps large landscape and portrait sources at a 1280-pixel long edge", () => {
    expect(getOutputDimensions(3840, 2160)).toEqual({ width: 1280, height: 720 });
    expect(getOutputDimensions(2160, 3840)).toEqual({ width: 720, height: 1280 });
  });

  it("uses even dimensions required by common MP4 H.264 profiles", () => {
    const dimensions = getOutputDimensions(1919, 1079);
    expect(dimensions.width % 2).toBe(0);
    expect(dimensions.height % 2).toBe(0);
  });
});

describe("export finalization cancellation", () => {
  const exportFile = () => new File([new Uint8Array([1, 2, 3])], "export.mp4", { type: "video/mp4" });

  it("does not validate or return a result when cancelled during finalization", async () => {
    const controller = new AbortController();
    let requestedFile = false;
    let validated = false;

    await expect(
      finalizeAndValidateExport({
        signal: controller.signal,
        finalize: async () => controller.abort(),
        getFile: async () => {
          requestedFile = true;
          return exportFile();
        },
        validate: async () => {
          validated = true;
        },
      }),
    ).rejects.toMatchObject({ name: "AbortError", message: "Export cancelled." });

    expect(requestedFile).toBe(false);
    expect(validated).toBe(false);
  });

  it("does not return a successful result when cancelled during validation", async () => {
    const controller = new AbortController();
    let validationFinished = false;

    await expect(
      finalizeAndValidateExport({
        signal: controller.signal,
        finalize: async () => undefined,
        getFile: async () => exportFile(),
        validate: async () => {
          controller.abort();
          validationFinished = true;
        },
      }),
    ).rejects.toMatchObject({ name: "AbortError", message: "Export cancelled." });

    expect(validationFinished).toBe(true);
  });

  it("reports cancellation instead of an encoder error after the finalization is aborted", async () => {
    const controller = new AbortController();

    await expect(
      finalizeAndValidateExport({
        signal: controller.signal,
        finalize: async () => {
          controller.abort();
          throw new Error("The encoder failed while finalizing.");
        },
        getFile: async () => exportFile(),
        validate: async () => undefined,
      }),
    ).rejects.toMatchObject({ name: "AbortError", message: "Export cancelled." });
  });
});
