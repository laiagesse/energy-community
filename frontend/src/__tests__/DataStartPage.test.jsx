// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { WizardProvider } from "../context/WizardContext";
import DataStartPage from "../pages/DataStartPage";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key, opts) => {
      if (opts?.returnObjects) return [];
      if (opts?.count !== undefined) return `${key}:${opts.count}`;
      return key;
    },
  }),
}));

beforeEach(() => {
  URL.createObjectURL = vi.fn(() => "blob:mock-url");
  URL.revokeObjectURL = vi.fn();
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const renderPage = () =>
  render(
    <MemoryRouter initialEntries={["/configure/data"]}>
      <WizardProvider>
        <Routes>
          <Route path="/configure/data" element={<DataStartPage />} />
          <Route path="/configure/community" element={<div>COMMUNITY_STEP</div>} />
        </Routes>
      </WizardProvider>
    </MemoryRouter>
  );

describe("DataStartPage", () => {
  it("starts with example data selected and navigates directly to community", async () => {
    renderPage();
    expect(screen.getByText("wizard.data.defaultSelected")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /common\.next/i }));
    expect(await screen.findByText("COMMUNITY_STEP")).toBeTruthy();
  });

  it("validates custom CSV files, rejects invalid ones, and navigates when both are valid", async () => {
    const { container } = renderPage();
    fireEvent.click(screen.getByLabelText(/wizard\.data\.customTitle/i));

    const fileInputs = container.querySelectorAll('input[type="file"]');
    const [solarInput, windInput] = fileInputs;

    fireEvent.change(solarInput, {
      target: { files: [new File(["abc"], "solar.txt", { type: "text/plain" })] },
    });
    expect(screen.getByText("validation.csvOnly")).toBeTruthy();

    fireEvent.change(windInput, {
      target: { files: [new File([], "wind.csv", { type: "text/csv" })] },
    });
    expect(screen.getByText("validation.csvEmpty")).toBeTruthy();

    const nextBtn = screen.getByRole("button", { name: /common\.next/i });
    fireEvent.click(nextBtn);
    expect(screen.queryByText("COMMUNITY_STEP")).toBeNull();
    await waitFor(() => expect(nextBtn.disabled).toBe(false));

    fireEvent.change(solarInput, {
      target: { files: [new File(["dt;val\n1;2"], "solar.csv", { type: "text/csv" })] },
    });
    fireEvent.change(windInput, {
      target: { files: [new File(["dt;val\n1;3"], "wind.csv", { type: "text/csv" })] },
    });

    expect(screen.getByText("solar.csv")).toBeTruthy();
    expect(screen.getByText("wind.csv")).toBeTruthy();

    fireEvent.click(nextBtn);
    await waitFor(() => {
      expect(screen.getByText("COMMUNITY_STEP")).toBeTruthy();
    });
  });
});