/** @vitest-environment jsdom */

import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LoginForm } from "./login-form";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function fillForm() {
  render(<LoginForm next="/expenses?view=mine" />);
  const username = screen.getByLabelText("Nome utente");
  const password = screen.getByLabelText("Password");
  const submit = screen.getByRole("button", { name: "Accedi" });
  fireEvent.change(username, { target: { value: "demo" } });
  fireEvent.change(password, { target: { value: "test" } });
  return { username, password, submit };
}

describe("login form", () => {
  it("prevents double submission and retains the fields on failure", async () => {
    const post = vi.fn().mockResolvedValue(Response.json({ error: "invalid" }, { status: 401 }));
    vi.stubGlobal("fetch", post);
    const { username, password, submit } = fillForm();

    fireEvent.click(screen.getByRole("button", { name: "Mostra password" }));
    expect(password).toHaveAttribute("type", "text");
    fireEvent.click(submit);
    expect(submit).toBeDisabled();
    expect(password).toHaveAttribute("type", "password");
    fireEvent.click(submit);
    expect(post).toHaveBeenCalledTimes(1);
    expect(post.mock.calls[0][1].body.get("next")).toBe("/expenses?view=mine");

    expect(await screen.findByRole("alert")).toHaveTextContent("Nome utente o password errati");
    expect(username).toHaveValue("demo");
    expect(password).toHaveValue("test");
    expect(submit).toBeEnabled();
  });

  it("allows retry after connection failure and explains a rate limit", async () => {
    vi.stubGlobal("fetch", vi.fn()
      .mockRejectedValueOnce(new TypeError("offline"))
      .mockResolvedValueOnce(Response.json(
        { error: "limited" },
        { status: 429, headers: { "Retry-After": "65" } },
      )),
    );
    const { submit } = fillForm();
    fireEvent.click(submit);
    expect(await screen.findByRole("alert")).toHaveTextContent("Verifica la rete");
    fireEvent.click(submit);
    expect(await screen.findByRole("alert")).toHaveTextContent("Riprova tra 2 minuti");
  });
});
