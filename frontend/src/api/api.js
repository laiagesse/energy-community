const API_URL = import.meta.env.VITE_API_URL || "http://127.0.0.1:8000";

async function request(endpoint) {
  const response = await fetch(`${API_URL}${endpoint}`);

  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new Error(body?.detail || `Request failed (${response.status})`);
  }

  return response.json();
}

async function postForm(endpoint, body) {
  const response = await fetch(`${API_URL}${endpoint}`, {
    method: "POST",
    body,
  });
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new Error(body?.detail || `Request failed (${response.status})`);
  }
  return response.json();
}

export const api = {
  getSimulations() {
    return request("/simulations");
  },

  getExperiments(simulationId) {
    return request(`/simulations/${encodeURIComponent(simulationId)}/experiments`);
  },

  getCommunityKpis(simulationId, experimentId) {
    return request(
      `/simulations/${encodeURIComponent(simulationId)}/experiments/${encodeURIComponent(experimentId)}/kpis/community`
    );
  },

  getProsumerKpis(simulationId, experimentId) {
    return request(
      `/simulations/${encodeURIComponent(simulationId)}/experiments/${encodeURIComponent(experimentId)}/kpis/prosumers`
    );
  },

  startSimulation({ data, community, prosumers, alternatives }) {
    const configuration = {
      data: { source: data.source },
      community,
      prosumers: prosumers.map(({ consumptionFile, buyFile, sellFile, ...prosumer }) => prosumer),
      alternatives,
    };
    const form = new FormData();
    form.append("configuration", JSON.stringify(configuration));
    if (data.source === "custom") {
      if (data.solarFile) form.append("solar_file", data.solarFile);
      if (data.windFile) form.append("wind_file", data.windFile);
    }
    prosumers.forEach((prosumer, index) => {
      if (prosumer.consumptionFile) {
        form.append(`prosumer_${index}_consumption`, prosumer.consumptionFile);
      }
      if (prosumer.tariffDetails?.dynamicSource === "upload") {
        if (prosumer.buyFile) form.append(`prosumer_${index}_buy`, prosumer.buyFile);
        if (prosumer.sellFile) form.append(`prosumer_${index}_sell`, prosumer.sellFile);
      }
    });
    return postForm("/simulation/run", form);
  },

  getSimulationStatus(simulationId) {
    return request(`/simulations/${encodeURIComponent(simulationId)}/status`);
  }
};
