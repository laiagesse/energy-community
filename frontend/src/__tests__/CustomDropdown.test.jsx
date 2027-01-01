// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import CustomDropdown, {
  formatPeriodLabel,
  formatRuleLabel,
} from "../components/CustomDropdown";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key) => key,
  }),
}));

afterEach(cleanup);

describe("CustomDropdown helpers", () => {
  const t = (key) => `t:${key}`;

  it("formats rule labels from factors, names, and ids", () => {
    expect(formatRuleLabel({ factors: { "P2P Method": "market" } }, t)).toBe(
      "t:rules.market.label"
    );
    expect(formatRuleLabel({ name: "Scenario 2 — one-price" }, t)).toBe(
      "t:rules.one-price.label"
    );
    expect(formatRuleLabel({ id: "p2p_enviromental" }, t)).toBe(
      "t:rules.environmental.label"
    );
    expect(formatRuleLabel(null, t)).toBe("");
  });

  it("formats period labels in full and short forms", () => {
    expect(formatPeriodLabel({ id: "annual" }, t)).toBe("t:common.annual");
    expect(formatPeriodLabel({ id: "january" }, t, false)).toBe("t:months.january");
    expect(formatPeriodLabel({ id: "january" }, t, true)).toBe("t:months.short.january");
    expect(formatPeriodLabel({ id: "custom" }, t)).toBe("Custom");
  });
});

describe("CustomDropdown", () => {
  const options = [
    { id: "a", label: "Option A", isCommunity: true },
    { id: "b", label: "Option B" },
    { id: "c", label: "Option C", disabled: true },
  ];

  it("opens, selects an enabled option, ignores disabled ones, and closes on Escape", () => {
    const onChange = vi.fn();

    render(
      <CustomDropdown
        id="rule-dd"
        label="Rule"
        options={options}
        value="a"
        onChange={onChange}
        labelPosition="outside"
      />
    );

    const trigger = screen.getByRole("button", { name: "Rule: Option A" });
    fireEvent.click(trigger);
    expect(trigger.getAttribute("aria-expanded")).toBe("true");

    // Disabled option should not call onChange
    fireEvent.click(screen.getByRole("button", { name: /Option C/i }));
    expect(onChange).not.toHaveBeenCalled();

    // Selecting enabled option triggers onChange and closes menu
    fireEvent.click(screen.getByRole("button", { name: /Option B/i }));
    expect(onChange).toHaveBeenCalledWith("b");
    expect(trigger.getAttribute("aria-expanded")).toBe("false");

    // Escape closes an open menu
    fireEvent.click(trigger);
    expect(trigger.getAttribute("aria-expanded")).toBe("true");
    fireEvent.keyDown(document, { key: "Escape" });
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
  });

  it("closes when clicking outside", () => {
    render(
      <div>
        <button type="button">Outside</button>
        <CustomDropdown
          id="dd-outside"
          label="Period"
          options={options}
          value="a"
          onChange={vi.fn()}
        />
      </div>
    );

    const trigger = screen.getByRole("button", { name: "Period: Option A" });
    fireEvent.click(trigger);
    expect(trigger.getAttribute("aria-expanded")).toBe("true");

    fireEvent.mouseDown(screen.getByRole("button", { name: "Outside" }));
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
  });
});