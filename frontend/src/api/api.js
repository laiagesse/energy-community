const API_URL = import.meta.env.VITE_API_URL || "http://127.0.0.1:8000";

async function request(endpoint, options = {}) {
  const response = await fetch(`${API_URL}${endpoint}`, options);

  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new Error(body?.detail || `Request failed (${response.status})`);
  }

  if (response.status === 204) {
    return null;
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

  startSimulation({ simulationName, data, community, prosumers, alternatives }) {
    const prosumersConfiguration = prosumers.map((prosumer) => ({
      ...prosumer,
      consumption: {
        ...prosumer.consumption,
        file: null,
      },
      tariff: {
        ...prosumer.tariff,
        ...(prosumer.tariff?.type === "dynamic" && {
          purchaseFile: null,
          sellingFile: null,
        }),
      },
    }));

    const configuration = {
      simulationName: simulationName?.trim() || null,
      data: { source: data.source },
      community: { ...community },
      prosumers: prosumersConfiguration,
      alternatives: { ...alternatives },
    };

    const form = new FormData();
    form.append("configuration", JSON.stringify(configuration));

    if (data.solarFile) {
      form.append("solar_file", data.solarFile);
    }

    if (data.windFile) {
      form.append("wind_file", data.windFile);
    }

    prosumers.forEach((prosumer, index) => {
      const prefix = `prosumer_${index}`;
      if (
        prosumer.consumption?.source === "file" &&
        prosumer.consumption.file
      ) {
        form.append(`${prefix}_consumption_file`, prosumer.consumption.file);
      }
      if (prosumer.tariff?.type === "dynamic") {
        if (prosumer.tariff.purchaseFile) {
          form.append(`${prefix}_purchase_file`, prosumer.tariff.purchaseFile);
        }
        if (prosumer.tariff.sellingFile) {
          form.append(`${prefix}_selling_file`, prosumer.tariff.sellingFile);
        }
      }
    });
    return postForm("/simulation/run", form);
  },

  getSimulationStatus(simulationId) {
    return request(`/simulations/${encodeURIComponent(simulationId)}/status`);
  },

  cancelSimulation(simulationId) {
    return request(`/simulations/${encodeURIComponent(simulationId)}/cancel`, {
      method: "POST",
    });
  },

  deleteSimulation(simulationId) {
    return request(`/simulations/${encodeURIComponent(simulationId)}`, {
      method: "DELETE",
    });
  },
};