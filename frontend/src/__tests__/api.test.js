import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "../api/api";

function makeJsonResponse(body, { ok = true, status = 200 } = {}) {
  return {
    ok,
    status,
    json: vi.fn().mockResolvedValue(body),
  };
}

describe("api", () => {
  let fetchMock;
  let storage;

  beforeEach(() => {
    storage = new Map();
    vi.stubGlobal("localStorage", {
      getItem: (key) => storage.get(key) ?? null,
      setItem: (key, value) => storage.set(key, String(value)),
      removeItem: (key) => storage.delete(key),
    });

    fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("sends Authorization header when auth_token exists", async () => {
    storage.set("auth_token", "jwt-123");
    fetchMock.mockResolvedValue(makeJsonResponse({ simulations: [] }));

    await api.getSimulations();

    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringMatching(/\/simulations$/),
      expect.objectContaining({
        headers: { Authorization: "Bearer jwt-123" },
      })
    );
  });

  it("encodes simulation and experiment IDs in URL paths", async () => {
    fetchMock.mockResolvedValue(makeJsonResponse({ periods: [] }));

    await api.getCommunityKpis("sim 1/a", "exp #2");

    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining("/simulations/sim%201%2Fa/experiments/exp%20%232/kpis/community"),
      expect.any(Object)
    );
  });

  it("throws backend detail message when response is not ok", async () => {
    fetchMock.mockResolvedValue(
      makeJsonResponse({ detail: "Invalid credentials" }, { ok: false, status: 401 })
    );

    await expect(api.login("a@b.com", "wrong")).rejects.toThrow("Invalid credentials");
  });

  it("falls back to generic status message when error body is not JSON", async () => {
    fetchMock.mockResolvedValue({
      ok: false,
      status: 500,
      json: vi.fn().mockRejectedValue(new Error("Invalid JSON")),
    });

    await expect(api.getSimulations()).rejects.toThrow("Request failed (500)");
  });

  it("returns null for 204 No Content responses", async () => {
    fetchMock.mockResolvedValue({ ok: true, status: 204, json: vi.fn() });

    await expect(api.deleteSimulation("sim-1")).resolves.toBeNull();
  });

  it("builds FormData and strips File objects from configuration JSON in startSimulation", async () => {
    fetchMock.mockResolvedValue(makeJsonResponse({ simulation_id: "sim-new" }));

    const solarFile = new File(["dt;val"], "solar.csv", { type: "text/csv" });
    const windFile = new File(["dt;val"], "wind.csv", { type: "text/csv" });
    const consumptionFile = new File(["dt;val"], "c1.csv", { type: "text/csv" });
    const purchaseFile = new File(["dt;val"], "buy.csv", { type: "text/csv" });
    const sellingFile = new File(["dt;val"], "sell.csv", { type: "text/csv" });

    await api.startSimulation({
      simulationName: "  Demo TFG  ",
      data: { source: "custom", solarFile, windFile },
      community: { p2pRule: "market" },
      prosumers: [
        {
          id: "P1",
          consumption: { source: "file", file: consumptionFile },
          tariff: {
            type: "dynamic",
            purchaseFile,
            sellingFile,
          },
        },
        {
          id: "P2",
          consumption: { source: "profile", file: null },
          tariff: { type: "fixed", purchasePrice: 0.2 },
        },
      ],
      alternatives: { selectedMonths: ["january"], selectedP2P: ["market"] },
    });

    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toMatch(/\/simulation\/run$/);
    expect(options.method).toBe("POST");
    expect(options.body).toBeInstanceOf(FormData);

    const form = options.body;
    const config = JSON.parse(form.get("configuration"));

    expect(config.simulationName).toBe("Demo TFG");
    expect(config.data).toEqual({
      source: "custom",
      solarFileName: "solar.csv",
      windFileName: "wind.csv",
    });
    expect(config.prosumers[0].consumption.file).toBeNull();
    expect(config.prosumers[0].consumption.fileName).toBe("c1.csv");
    expect(config.prosumers[0].tariff.purchaseFile).toBeNull();
    expect(config.prosumers[0].tariff.purchaseFileName).toBe("buy.csv");
    expect(config.prosumers[0].tariff.sellingFile).toBeNull();
    expect(config.prosumers[0].tariff.sellingFileName).toBe("sell.csv");

    expect(form.get("solar_file")).toBe(solarFile);
    expect(form.get("wind_file")).toBe(windFile);
    expect(form.get("prosumer_0_consumption_file")).toBe(consumptionFile);
    expect(form.get("prosumer_0_purchase_file")).toBe(purchaseFile);
    expect(form.get("prosumer_0_selling_file")).toBe(sellingFile);
    expect(form.get("prosumer_1_consumption_file")).toBeNull();
    expect(form.get("prosumer_1_purchase_file")).toBeNull();
  });
});