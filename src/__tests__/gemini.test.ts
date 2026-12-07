import { describe, expect, it } from "vitest";
import {
  DEFAULT_THINKING_LEVEL,
  classifyGeminiError,
  hasNonTextInput,
  resolveThinkingLevel,
  suggestedApiVersion,
  withThinkingLevel,
} from "@/lib/gemini";

describe("hasNonTextInput", () => {
  it("returns false for plain strings and text-only arrays", () => {
    expect(hasNonTextInput("Summarize this project.")).toBe(false);
    expect(hasNonTextInput([{ type: "text", text: "Hello" }])).toBe(false);
  });

  it("returns true when input includes a document or image block", () => {
    expect(
      hasNonTextInput([
        { type: "text", text: "Transcribe." },
        { type: "document", data: "JVBERi0=", mime_type: "application/pdf" },
      ])
    ).toBe(true);
    expect(
      hasNonTextInput([
        { type: "text", text: "Assess." },
        { type: "image", data: "/9j/4AA=", mime_type: "image/jpeg" },
      ])
    ).toBe(true);
  });
});

describe("suggestedApiVersion", () => {
  it("extracts v1beta or v1alpha when v1 rejects a multimodal field", () => {
    expect(
      suggestedApiVersion(
        new Error("400 The value 'image' is not supported for 'input[1].type' in v1, it is available in v1beta"),
        undefined
      )
    ).toBe("v1beta");
    expect(
      suggestedApiVersion(
        new Error("400 The value 'document' is not supported for 'input[1].type' in v1beta, it is available in v1alpha"),
        "v1beta"
      )
    ).toBe("v1alpha");
  });

  it("prefers v1beta when both v1beta and v1alpha are listed", () => {
    expect(
      suggestedApiVersion(
        new Error("400 Not supported in v1, it is available in v1alpha, v1beta."),
        undefined
      )
    ).toBe("v1beta");
  });

  it("returns null when already using the suggested version or no version is mentioned", () => {
    expect(
      suggestedApiVersion(new Error("400 Invalid JSON schema"), undefined)
    ).toBeNull();
    expect(
      suggestedApiVersion(new Error("400 Available in v1beta only"), "v1beta")
    ).toBeNull();
  });
});

describe("classifyGeminiError", () => {
  it("treats 400 and 503 as bad_request and busy respectively", () => {
    expect(classifyGeminiError(Object.assign(new Error("400 Bad Request"), { status: 400 }))).toBe("bad_request");
    expect(classifyGeminiError(Object.assign(new Error("503 Service Unavailable"), { status: 503 }))).toBe("busy");
  });
});

describe("withThinkingLevel", () => {
  const request = {
    system_instruction: "Write it up.",
    input: "Facts.",
    store: false,
    response_format: { type: "text", mime_type: "application/json" },
  };

  it("leaves the request alone when no level is given", () => {
    expect(withThinkingLevel(request, undefined)).toBe(request);
    expect("generation_config" in withThinkingLevel(request, undefined)).toBe(false);
  });

  it("sets generation_config.thinking_level and keeps everything else", () => {
    const low = withThinkingLevel(request, "low");
    expect(low.generation_config).toEqual({ thinking_level: "low" });
    expect(low.system_instruction).toBe(request.system_instruction);
    expect(low.input).toBe(request.input);
    expect(low.response_format).toEqual(request.response_format);
    expect(low.store).toBe(false);
  });

  it("does not change the original request and keeps other generation_config fields", () => {
    withThinkingLevel(request, "low");
    expect("generation_config" in request).toBe(false);
    const merged = withThinkingLevel({ ...request, generation_config: { max_output_tokens: 2048 } }, "medium");
    expect(merged.generation_config).toEqual({ max_output_tokens: 2048, thinking_level: "medium" });
  });
});

describe("resolveThinkingLevel", () => {
  it("is low unless something else is asked for", () => {
    expect(DEFAULT_THINKING_LEVEL).toBe("low");
    expect(resolveThinkingLevel(undefined, undefined)).toBe("low");
    expect(resolveThinkingLevel(undefined, "")).toBe("low");
  });

  it("lets a call ask for its own level", () => {
    expect(resolveThinkingLevel("medium", undefined)).toBe("medium");
    expect(resolveThinkingLevel("high", undefined)).toBe("high");
  });

  it("lets GEMINI_THINKING_LEVEL change every call, ignoring case and spaces", () => {
    expect(resolveThinkingLevel("low", "high")).toBe("high");
    expect(resolveThinkingLevel(undefined, " Medium ")).toBe("medium");
    expect(resolveThinkingLevel("high", "LOW")).toBe("low");
  });

  it("removes the cap when the variable says default", () => {
    expect(resolveThinkingLevel("low", "default")).toBeUndefined();
    expect(resolveThinkingLevel(undefined, "DEFAULT")).toBeUndefined();
  });

  it("never passes an unknown value on to the API", () => {
    expect(resolveThinkingLevel(undefined, "minimal")).toBe("low");
    expect(resolveThinkingLevel("medium", "xhigh")).toBe("medium");
    expect(resolveThinkingLevel(undefined, "fast please")).toBe("low");
  });
});
