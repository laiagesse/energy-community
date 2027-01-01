// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import LoginPage from "../pages/LoginPage";
import { api } from "../api/api";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key) => key,
  }),
}));

vi.mock("../api/api", () => ({
  api: {
    login: vi.fn(),
    register: vi.fn(),
  },
}));

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
});

afterEach(cleanup);

function renderLogin(props = {}, initialEntry = "/login") {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <Routes>
        <Route path="/login" element={<LoginPage {...props} />} />
        <Route path="/" element={<div>HOME_PAGE</div>} />
        <Route path="/results" element={<div>RESULTS_PAGE</div>} />
      </Routes>
    </MemoryRouter>
  );
}

describe("LoginPage", () => {
  it("validates required fields and minimum password length", () => {
    renderLogin();

    fireEvent.click(screen.getByRole("button", { name: "login.tabLogin", selector: "button[type='submit']" }));
    expect(screen.getByRole("alert").textContent).toContain("login.errorRequired");

    fireEvent.change(screen.getByLabelText("login.email"), {
      target: { value: "user@example.com" },
    });
    fireEvent.change(screen.getByLabelText("login.password"), {
      target: { value: "123" },
    });
    fireEvent.click(screen.getByRole("button", { name: "login.tabLogin", selector: "button[type='submit']" }));
    expect(screen.getByRole("alert").textContent).toContain("login.errorPassword");
    expect(api.login).not.toHaveBeenCalled();
  });

  it("logs in with normalized email, stores session, and redirects to previous route", async () => {
    const onLoginSuccess = vi.fn();
    const fakeUser = { id: "u1", name: "Marc", email: "marc@example.com" };
    api.login.mockResolvedValue({ access_token: "tok-123", user: fakeUser });

    renderLogin(
      { onLoginSuccess },
      { pathname: "/login", state: { from: { pathname: "/results" } } }
    );

    fireEvent.change(screen.getByLabelText("login.email"), {
      target: { value: "  MARC@Example.COM " },
    });
    fireEvent.change(screen.getByLabelText("login.password"), {
      target: { value: "secret123" },
    });
    fireEvent.click(screen.getByRole("button", { name: "login.tabLogin", selector: "button[type='submit']" }));

    await waitFor(() => {
      expect(api.login).toHaveBeenCalledWith("marc@example.com", "secret123");
    });

    expect(localStorage.getItem("auth_token")).toBe("tok-123");
    expect(JSON.parse(localStorage.getItem("auth_user"))).toEqual(fakeUser);
    expect(onLoginSuccess).toHaveBeenCalledWith(fakeUser);
    expect(await screen.findByText("RESULTS_PAGE")).toBeTruthy();
  });

  it("switches to register mode, validates name, and calls api.register", async () => {
    api.register.mockResolvedValue({
      access_token: "tok-456",
      user: { id: "u2", name: "Julia", email: "julia@example.com" },
    });

    renderLogin();

    fireEvent.click(screen.getByRole("tab", { name: "login.tabRegister" }));
    fireEvent.change(screen.getByLabelText("login.email"), {
      target: { value: "julia@example.com" },
    });
    fireEvent.change(screen.getByLabelText("login.password"), {
      target: { value: "secret123" },
    });

    const submitBtn = screen.getByRole("button", {
      name: "login.tabRegister",
      selector: "button[type='submit']",
    });
    fireEvent.click(submitBtn);
    expect(screen.getByRole("alert").textContent).toContain("login.errorName");

    fireEvent.change(screen.getByLabelText("login.name"), {
      target: { value: "  Julia  " },
    });
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(api.register).toHaveBeenCalledWith("Julia", "julia@example.com", "secret123");
    });
    expect(await screen.findByText("HOME_PAGE")).toBeTruthy();
  });

  it("displays API error when login fails", async () => {
    api.login.mockRejectedValue(new Error("Invalid credentials"));

    renderLogin();

    fireEvent.change(screen.getByLabelText("login.email"), {
      target: { value: "user@example.com" },
    });
    fireEvent.change(screen.getByLabelText("login.password"), {
      target: { value: "wrongpass" },
    });
    fireEvent.click(screen.getByRole("button", { name: "login.tabLogin", selector: "button[type='submit']" }));

    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(screen.getByRole("alert").textContent).toContain("Invalid credentials");
  });
});