// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { WizardProvider } from "../context/WizardContext";
import ProsumersPage from "../pages/ProsumersPage";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    i18n: { language: "en" },
    t: (key, opts) => {
      if (opts?.returnObjects) return [];
      if (opts?.count !== undefined) return `${key}:${opts.count}`;
      return key;
    },
  }),
}));

vi.mock("../i18n", () => ({
  default: { language: "en", getFixedT: () => (k) => k },
  getIntlLocale: () => "en-GB",
}));

beforeEach(() => {
  URL.createObjectURL = vi.fn(() => "blob:mock-url");
  URL.revokeObjectURL = vi.fn();
});

afterEach(cleanup);

const renderPage = () =>
  render(
    <MemoryRouter>
      <WizardProvider>
        <ProsumersPage />
      </WizardProvider>
    </MemoryRouter>
  );

describe("ProsumersPage", () => {
  it("loads 5 default prosumers with valid total alpha of 1.00", () => {
    const { container } = renderPage();
    expect(container.querySelector(".prosumer-summary-card strong").textContent).toBe("5");
    expect(screen.getByText("1.00")).toBeTruthy();
    expect(screen.getByText("wizard.prosumers.validAllocation")).toBeTruthy();
  });

  it("flags allocation error when alpha sum is not 1", () => {
    renderPage();
    const firstAlpha = screen.getAllByDisplayValue("0.200")[0];
    fireEvent.change(firstAlpha, { target: { value: "0.500" } });

    expect(screen.getByText("1.30")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /common\.next/i }));
    expect(screen.getByText("wizard.prosumers.validationSummary")).toBeTruthy();
  });

  it("duplicates and removes prosumer rows", () => {
    const { container } = renderPage();
    fireEvent.click(screen.getAllByTitle("wizard.prosumers.duplicateTitle")[0]);
    expect(container.querySelector(".prosumer-summary-card strong").textContent).toBe("6");

    fireEvent.click(screen.getAllByTitle("wizard.prosumers.deleteTitle")[0]);
    expect(container.querySelector(".prosumer-summary-card strong").textContent).toBe("5");
  });
});