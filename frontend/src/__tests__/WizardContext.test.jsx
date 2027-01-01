// @vitest-environment jsdom
import { act, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { useWizard, WizardProvider } from "../context/WizardContext";

const wrapper = ({ children }) => <WizardProvider>{children}</WizardProvider>;

describe("WizardContext", () => {
  it("throws when useWizard is used outside WizardProvider", () => {
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(() => renderHook(() => useWizard())).toThrow(
      "useWizard must be used inside WizardProvider"
    );
    consoleError.mockRestore();
  });

  it("provides expected default state", () => {
    const { result } = renderHook(() => useWizard(), { wrapper });

    expect(result.current.simulationName).toBe("");
    expect(result.current.data).toEqual({
      source: "example",
      solarFile: null,
      windFile: null,
    });
    expect(result.current.community.p2pRule).toBe("market");
    expect(result.current.alternatives.selectedMonths).toHaveLength(12);
    expect(result.current.alternatives.selectedP2P).toEqual(["market"]);
    expect(result.current.wizardInitialized).toBe(false);
  });

  it("always includes community.p2pRule in alternatives.selectedP2P without duplicates", () => {
    const { result } = renderHook(() => useWizard(), { wrapper });

    act(() => {
      result.current.setAlternatives((prev) => ({
        ...prev,
        selectedP2P: ["environmental"],
      }));
    });
    expect(result.current.alternatives.selectedP2P).toEqual(["environmental", "market"]);

    act(() => {
      result.current.setCommunity((prev) => ({ ...prev, p2pRule: "social" }));
    });
    expect(result.current.alternatives.selectedP2P).toEqual(["environmental", "social"]);

    act(() => {
      result.current.setAlternatives((prev) => ({
        ...prev,
        selectedP2P: ["social", "one-price"],
      }));
    });
    expect(result.current.alternatives.selectedP2P).toEqual(["social", "one-price"]);
  });

  it("resets all wizard state on resetWizard", () => {
    const { result } = renderHook(() => useWizard(), { wrapper });

    act(() => {
      result.current.setSimulationName("Test sim");
      result.current.setData({ source: "custom", solarFile: null, windFile: null });
      result.current.setProsumers([{ id: "P1" }]);
      result.current.setWizardInitialized(true);
    });

    act(() => {
      result.current.resetWizard();
    });

    expect(result.current.simulationName).toBe("");
    expect(result.current.data).toEqual({
      source: "example",
      solarFile: null,
      windFile: null,
    });
    expect(result.current.prosumers).toEqual([]);
    expect(result.current.wizardInitialized).toBe(false);
  });

  it("registers and cleans up beforeunload listener when wizardInitialized changes", () => {
    const addSpy = vi.spyOn(window, "addEventListener");
    const removeSpy = vi.spyOn(window, "removeEventListener");

    const { result, unmount } = renderHook(() => useWizard(), { wrapper });
    expect(addSpy).not.toHaveBeenCalledWith("beforeunload", expect.any(Function));

    act(() => {
      result.current.setWizardInitialized(true);
    });
    expect(addSpy).toHaveBeenCalledWith("beforeunload", expect.any(Function));

    unmount();
    expect(removeSpy).toHaveBeenCalledWith("beforeunload", expect.any(Function));

    addSpy.mockRestore();
    removeSpy.mockRestore();
  });
});