// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import KpiTooltip from "../components/KpiTooltip";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("KpiTooltip", () => {
  it("opens on hover, renders via portal in document.body, and closes after delay", () => {
    vi.useFakeTimers();

    render(
      <KpiTooltip content="Tooltip explanation">
        <span>Hover me</span>
      </KpiTooltip>
    );

    const trigger = screen.getByText("Hover me").parentElement;
    expect(screen.queryByRole("tooltip")).toBeNull();

    fireEvent.mouseEnter(trigger);
    const tooltip = screen.getByRole("tooltip");
    expect(tooltip.textContent).toBe("Tooltip explanation");
    expect(document.body.contains(tooltip)).toBe(true);

    fireEvent.mouseLeave(trigger);
    // Encara obert abans dels 180 ms
    act(() => {
      vi.advanceTimersByTime(100);
    });
    expect(screen.getByRole("tooltip")).toBeTruthy();

    // Tancat passats els 180 ms
    act(() => {
      vi.advanceTimersByTime(100);
    });
    expect(screen.queryByRole("tooltip")).toBeNull();
  });

  it("opens on focus and closes on blur after delay", () => {
    vi.useFakeTimers();

    render(
      <KpiTooltip content="Focus explanation">
        <span>Focus me</span>
      </KpiTooltip>
    );

    const trigger = screen.getByText("Focus me").parentElement;
    fireEvent.focus(trigger);
    expect(screen.getByRole("tooltip").textContent).toBe("Focus explanation");

    fireEvent.blur(trigger);
    act(() => {
      vi.advanceTimersByTime(200);
    });
    expect(screen.queryByRole("tooltip")).toBeNull();
  });
});