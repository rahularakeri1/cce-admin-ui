import { describe, expect, it } from "vitest";
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { InfoTip } from "./InfoTip";

describe("InfoTip", () => {
  it("opens from the icon rightwards by default, and leftwards when aligned right", async () => {
    const user = userEvent.setup();
    const { unmount } = render(<InfoTip label="A" text="text a" />);
    await user.hover(screen.getByRole("button", { name: "About A" }));
    expect(screen.getByRole("tooltip")).toHaveClass("left-0");
    expect(screen.getByRole("tooltip")).not.toHaveClass("right-0");
    unmount();

    render(<InfoTip label="B" text="text b" align="right" />);
    await user.hover(screen.getByRole("button", { name: "About B" }));
    expect(screen.getByRole("tooltip")).toHaveClass("right-0");
    expect(screen.getByRole("tooltip")).not.toHaveClass("left-0");
  });

  it("shows its text on hover and hides it again", async () => {
    const user = userEvent.setup();
    render(<InfoTip label="People" text="Everyone Keycloak returned." />);
    const button = screen.getByRole("button", { name: "About People" });
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();

    await user.hover(button);
    expect(screen.getByRole("tooltip")).toHaveTextContent("Everyone Keycloak returned.");
    await user.unhover(button);
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
  });

  it("opens on keyboard focus and closes on Escape or blur", async () => {
    const user = userEvent.setup();
    render(<InfoTip label="Roles" text="Console roles." />);
    await user.tab();
    expect(screen.getByRole("button", { name: "About Roles" })).toHaveFocus();
    expect(screen.getByRole("tooltip")).toBeInTheDocument();

    await user.keyboard("{Escape}");
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();

    const button = screen.getByRole("button", { name: "About Roles" });
    act(() => button.blur());
    act(() => button.focus());
    expect(screen.getByRole("tooltip")).toBeInTheDocument(); // focusing again opens it
    act(() => button.blur());
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument(); // blur closes it
  });
});
