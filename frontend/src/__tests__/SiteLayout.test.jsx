// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import SiteLayout from "../components/SiteLayout";

const changeLanguageMock = vi.fn();

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    i18n: {
      language: "en",
      changeLanguage: changeLanguageMock,
    },
    t: (key) => key,
  }),
}));

vi.mock("../i18n", () => ({
  SUPPORTED_LANGUAGES: [
    { code: "ca", short: "CA", label: "Català" },
    { code: "en", short: "EN", label: "English" },
    { code: "es", short: "ES", label: "Español" },
  ],
  normalizeLanguage: (lng) => (["ca", "en", "es"].includes(lng) ? lng : "en"),
}));

vi.mock("../components/SiteFooter", () => ({
  default: () => <footer>FOOTER</footer>,
}));

beforeEach(() => {
  vi.clearAllMocks();
  window.scrollTo = vi.fn();
});

afterEach(cleanup);

function renderLayout(props = {}, initialPath = "/") {
  return render(
    <MemoryRouter initialEntries={[initialPath]}>
      <Routes>
        <Route element={<SiteLayout {...props} />}>
          <Route path="/" element={<div>HOME_CONTENT</div>} />
          <Route path="/login" element={<div>LOGIN_CONTENT</div>} />
          <Route path="/configure/data" element={<div>CONFIG_CONTENT</div>} />
        </Route>
      </Routes>
    </MemoryRouter>
  );
}

describe("SiteLayout", () => {
  it("renders navigation, outlet content, and login button when logged out", () => {
    renderLayout();

    expect(screen.getByText("HOME_CONTENT")).toBeTruthy();
    expect(screen.getByText("FOOTER")).toBeTruthy();
    expect(screen.getByRole("link", { name: "nav.login" }).getAttribute("href")).toBe("/login");
  });

  it("opens language switcher and calls changeLanguage on selection", () => {
    renderLayout();

    const langBtn = screen.getByRole("button", { name: "nav.selectLanguage" });
    fireEvent.click(langBtn);
    expect(langBtn.getAttribute("aria-expanded")).toBe("true");

    fireEvent.click(screen.getByRole("button", { name: /Català/i }));
    expect(changeLanguageMock).toHaveBeenCalledWith("ca");
    expect(langBtn.getAttribute("aria-expanded")).toBe("false");
  });

  it("renders user menu when authenticated and triggers onLogout", () => {
    const onLogout = vi.fn();
    renderLayout({ user: { name: "Anna", email: "anna@example.com" }, onLogout }, "/configure/data");

    const userBtn = screen.getByRole("button", { name: "Anna" });
    fireEvent.click(userBtn);
    expect(screen.getByRole("menu")).toBeTruthy();

    fireEvent.click(screen.getByRole("menuitem", { name: "nav.logout" }));
    expect(onLogout).toHaveBeenCalledTimes(1);
    expect(screen.getByText("HOME_CONTENT")).toBeTruthy();
  });

  it("toggles mobile menu and closes it on Escape key", () => {
    renderLayout();

    const toggleBtn = screen.getByRole("button", { name: "nav.toggleMenu" });
    fireEvent.click(toggleBtn);
    expect(toggleBtn.getAttribute("aria-expanded")).toBe("true");

    fireEvent.keyDown(document, { key: "Escape" });
    expect(toggleBtn.getAttribute("aria-expanded")).toBe("false");
  });
});