/** @jest-environment node */
import { revalidatePath } from "next/cache";
import * as ops from "@/lib/operations/suggestions";
import { decideSuggestion, decideSuggestions, suggestChange } from "./suggestions";

jest.mock("next/cache", () => ({ revalidatePath: jest.fn() }));
jest.mock("@/lib/logging", () => ({ LOGGER: { error: jest.fn() } }));
jest.mock("../api/utils", () => ({ getPageSession: jest.fn(async () => ({ account: { account_id: "bob" } })) }));
jest.mock("@/lib/operations/suggestions", () => ({
  createSuggestion: jest.fn(),
  decideSuggestion: jest.fn(),
}));

const form = (fields: Record<string, string>) => {
  const data = new FormData();
  for (const [k, v] of Object.entries(fields)) data.set(k, v);
  return data;
};
const idle = { fieldErrors: {}, data: new FormData(), message: "", success: false };
const where = { account_id: "alice", product_id: "p" };

beforeEach(() => jest.clearAllMocks());

describe("suggestChange", () => {
  test.each([
    ["title", { attribute: "title", op: "replace", value: "New" }],
    ["doi-set", { attribute: "doi", op: "replace", value: "New" }],
    ["tag-add", { attribute: "keywords", op: "append", value: "New" }],
    ["tag-remove", { attribute: "keywords", op: "remove", value: "New" }],
  ])("asks for %s as the operation names it", async (change, expected) => {
    (ops.createSuggestion as jest.Mock).mockResolvedValue({ ok: true, value: {} });
    const state = await suggestChange(idle, form({ ...where, change, value: "New", reasoning: "why" }));
    expect(ops.createSuggestion).toHaveBeenCalledWith(expect.anything(), "alice", "p", {
      ...expected,
      reasoning: "why",
    });
    expect(state).toMatchObject({ success: true, redirectTo: "/alice/p" });
  });

  test("removing a DOI sends no value, whatever the form held", async () => {
    (ops.createSuggestion as jest.Mock).mockResolvedValue({ ok: true, value: {} });
    await suggestChange(idle, form({ ...where, change: "doi-remove", value: "stale text" }));
    expect(ops.createSuggestion).toHaveBeenCalledWith(expect.anything(), "alice", "p", {
      attribute: "doi",
      op: "remove",
      value: null,
      reasoning: undefined,
    });
  });

  test("names the field when nothing was chosen, without calling the operation", async () => {
    expect(await suggestChange(idle, form(where))).toMatchObject({ success: false, fieldErrors: { change: expect.any(Array) } });
    expect(ops.createSuggestion).not.toHaveBeenCalled();
  });

  test("passes the operation's refusal on to the form", async () => {
    (ops.createSuggestion as jest.Mock).mockResolvedValue({ ok: false, error: "invalid", message: "No", fieldErrors: { value: ["No"] } });
    expect(await suggestChange(idle, form({ ...where, change: "title", value: "x" }))).toMatchObject({
      success: false,
      message: "No",
      fieldErrors: { value: ["No"] },
    });
  });

  test("answers a failure it did not expect with a message, not an error page", async () => {
    (ops.createSuggestion as jest.Mock).mockRejectedValue(new Error("boom"));
    expect(await suggestChange(idle, form({ ...where, change: "title", value: "x" }))).toMatchObject({
      success: false,
      message: "Failed to save. Please try again.",
    });
  });
});

describe("decideSuggestions", () => {
  const many = (ids: string[], status = "accepted") => {
    const data = form({ ...where, status });
    ids.forEach((id) => data.append("suggestion_id", id));
    return data;
  };

  test("decides each one and names how many failed", async () => {
    (ops.decideSuggestion as jest.Mock)
      .mockResolvedValueOnce({ ok: true, value: {} })
      .mockResolvedValueOnce({ ok: false, error: "conflict", message: "Changed" })
      .mockResolvedValueOnce({ ok: true, value: {} });
    const state = await decideSuggestions(idle, many(["a", "b", "c"]));
    expect(ops.decideSuggestion).toHaveBeenCalledTimes(3);
    expect(state.success).toBe(false);
    expect(state.message).toMatch(/2 decided; 1 could not be/);
    expect(revalidatePath).toHaveBeenCalled();
  });

  test("asks for a selection when nothing is ticked", async () => {
    expect(await decideSuggestions(idle, many([]))).toMatchObject({ success: false });
    expect(ops.decideSuggestion).not.toHaveBeenCalled();
  });
});

describe("decideSuggestion", () => {
  test("passes a reason on as the decision note", async () => {
    (ops.decideSuggestion as jest.Mock).mockResolvedValue({ ok: true, value: {} });
    await decideSuggestion(idle, form({ ...where, suggestion_id: "s1", status: "rejected", decision_note: "too narrow" }));
    expect(ops.decideSuggestion).toHaveBeenCalledWith(expect.anything(), "alice", "p", "s1", {
      status: "rejected",
      decision_note: "too narrow",
    });
  });

  test("decides, then refreshes the review page", async () => {
    (ops.decideSuggestion as jest.Mock).mockResolvedValue({ ok: true, value: {} });
    const state = await decideSuggestion(idle, form({ ...where, suggestion_id: "s1", status: "accepted" }));
    expect(ops.decideSuggestion).toHaveBeenCalledWith(expect.anything(), "alice", "p", "s1", { status: "accepted" });
    expect(state.success).toBe(true);
    expect(revalidatePath).toHaveBeenCalledWith("/edit/product/alice/p/suggestions");
  });

  test("leaves the page as it is when the decision is refused", async () => {
    (ops.decideSuggestion as jest.Mock).mockResolvedValue({ ok: false, error: "conflict", message: "Changed", fieldErrors: undefined });
    expect(await decideSuggestion(idle, form({ ...where, suggestion_id: "s1", status: "accepted" }))).toMatchObject({
      success: false,
      message: "Changed",
    });
    expect(revalidatePath).not.toHaveBeenCalled();
  });
});
