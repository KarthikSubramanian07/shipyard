import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { FicEditor } from "@/components/fic-editor";

const { createFicAction } = vi.hoisted(() => ({
  createFicAction: vi.fn(async (_workId: string, _form: FormData) => ({})),
}));
vi.mock("@/app/actions/fic", () => ({ createFicAction }));

describe("FicEditor", () => {
  it("keeps and submits the details while they are collapsed", async () => {
    render(<FicEditor workId="w1" workTitle="Dune" />);
    const type = (name: RegExp, value: string) =>
      fireEvent.change(screen.getByLabelText(name), { target: { value } });
    type(/^Fic title/, "Sand");
    type(/^Fic body/, "It was dry.");
    type(/^Rating/, "mature");
    type(/^Pairing/, "Paul/Chani");
    type(/^Tone tags/, "angst, slow burn");

    const toggle = screen.getByRole("button", { name: /Details/ });
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("combobox")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Publish" }));
    await waitFor(() => expect(createFicAction).toHaveBeenCalled());
    const form = createFicAction.mock.calls[0]![1];
    expect(form.get("type")).toBe("alternate-ending");
    expect(form.get("rating")).toBe("mature");
    expect(form.get("pairing")).toBe("Paul/Chani");
    expect(form.getAll("tone")).toEqual(["angst", "slow burn"]);
  });
});
