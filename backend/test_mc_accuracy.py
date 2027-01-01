import multiprocessing as mp
import os
import time
import pandas as pd

from services.wizard_simulation_service import (
    _build_community_parameters,
    _build_doe,
    _build_prosumer_matrix,
    _prepare_inputs,
)


def build_example_scenario():
    """Crea una comunitat fixa d'exemple (5 prosumidors, gener, Market)."""
    configuration = {
        "data": {"source": "example"},
        "community": {
            "p2pRule": "market",
            "pvCost": 1200,
            "pvLife": 25,
            "windCost": 1500,
            "windLife": 20,
            "batteryCost": 500,
            "batteryLife": 10,
            "communityPv": 10,
            "communityWind": 5,
            "communityBattery": 10,
            "batteryChargePrice": 0.15,
        },
        "alternatives": {
            "selectedMonths": ["january"],  # 1 sol mes perquè vagi ràpid
            "selectedP2P": ["market"],      # 1 sola regla P2P
        },
        "prosumers": [
            {
                "id": "P1", "alpha": 0.2, "pv": 3, "wind": 0, "battery": 2,
                "consumption": {"source": "profile", "profileId": "working_couple_2"},
                "tariff": {"type": "dynamic", "priceSource": "example"},
            },
            {
                "id": "P2", "alpha": 0.2, "pv": 4, "wind": 0, "battery": 0,
                "consumption": {"source": "profile", "profileId": "family_3_children_5"},
                "tariff": {"type": "dynamic", "priceSource": "example"},
            },
            {
                "id": "P3", "alpha": 0.2, "pv": 2, "wind": 0, "battery": 2,
                "consumption": {"source": "profile", "profileId": "couple_child_grandparents_5"},
                "tariff": {"type": "dynamic", "priceSource": "example"},
            },
            {
                "id": "P4", "alpha": 0.2, "pv": 0, "wind": 0, "battery": 0,
                "consumption": {"source": "profile", "profileId": "single_retiree_1"},
                "tariff": {"type": "dynamic", "priceSource": "example"},
            },
            {
                "id": "P5", "alpha": 0.2, "pv": 2, "wind": 0, "battery": 0,
                "consumption": {"source": "profile", "profileId": "retired_couple_2"},
                "tariff": {"type": "dynamic", "priceSource": "example"},
            },
        ],
    }

    master_data_map = _prepare_inputs(configuration, uploads={})
    prosumer_matrix, _ = _build_prosumer_matrix(configuration["prosumers"])
    community_parameters = _build_community_parameters(configuration["community"])
    doe, _ = _build_doe(configuration)

    return doe, prosumer_matrix, community_parameters, master_data_map


def run_single_test(args):
    """Executa 1 prova concreta (N iteracions i 1 seed) i retorna els KPIs + temps."""
    n_iter, seed, doe, prosumer_matrix, ec_params, master_data_map = args
    from CoreModules.doe_engine import fullfactorial_app

    captured = []

    def _capture(
        run_order, p2p_method, period, factors,
        comm_mean, pros_mean, intermediates_mean,
        current_experiment, total_experiments,
    ):
        captured.append(comm_mean)

    t0 = time.perf_counter()
    fullfactorial_app(
        doe_matrix=doe,
        number_iterations=n_iter,
        prosumer_based_data=prosumer_matrix,
        df_EC_parameters=ec_params,
        master_data_map=master_data_map,
        seed=seed,
        on_experiment_done=_capture,
    )
    elapsed = time.perf_counter() - t0

    row = {
        "n_iterations": n_iter,
        "seed": seed,
        "elapsed_seconds": round(elapsed, 2),
    }
    if captured:
        row.update(captured[0])
    return row


if __name__ == "__main__":
    print("Preparant escenari d'exemple...")
    doe, prosumer_matrix, ec_params, master_data_map = build_example_scenario()

    # Nombres d'iteracions que volem provar
    iterations_grid = [5, 10, 20, 30, 50, 75, 100, 150, 200]
    # 5 repeticions per cada N (amb números aleatoris diferents) per veure quant balla el resultat
    seeds = [1, 2, 3, 4, 5]

    tasks = [
        (n, s, doe, prosumer_matrix, ec_params, master_data_map)
        for n in iterations_grid
        for s in seeds
    ]

    # Fem servir el 70% dels nuclis de la CPU per no bloquejar l'ordinador
    n_workers = max(1, int((os.cpu_count() or 2) * 0.7))
    ctx = mp.get_context("spawn")

    print(f"Executant {len(tasks)} proves en {n_workers} processos (spawn)...")
    t_start = time.perf_counter()
    with ctx.Pool(processes=n_workers) as pool:
        rows = pool.map(run_single_test, tasks)

    total_min = (time.perf_counter() - t_start) / 60
    df = pd.DataFrame(rows)
    df.to_csv("mc_accuracy_results.csv", index=False)
    print(f"\nFET en {total_min:.2f} minuts! Resultats guardats a: mc_accuracy_results.csv")

    # --- Post-procés automàtic ---
    kpis = [
        "Community Self-Sufficiency",
        "Community Self-Consumption",
        "Community total saved in €",
        "Fairness index",
        "Avoided emissions (Kg CO2 eq)",
    ]

    summary = df.groupby("n_iterations")["elapsed_seconds"].mean().to_frame("avg_seconds")
    max_n = df["n_iterations"].max()

    for kpi in kpis:
        if kpi not in df.columns:
            continue
        grouped = df.groupby("n_iterations")[kpi].agg(["mean", "std"])
        ref_mean = grouped.loc[max_n, "mean"]
        summary[f"{kpi} | err%"] = (((grouped["mean"] - ref_mean).abs() / abs(ref_mean)) * 100).round(2)
        summary[f"{kpi} | CV%"] = ((grouped["std"] / grouped["mean"].abs()) * 100).round(2)

    summary.to_csv("mc_accuracy_summary.csv")
    print("Resum guardat a: mc_accuracy_summary.csv")

    # Exporta també un Excel amb les 2 pestanyes (Dades_Raw i Resum_Estadístic)
    with pd.ExcelWriter("mc_accuracy_results.xlsx", engine="openpyxl") as writer:
        summary.to_excel(writer, sheet_name="Resum_Estadístic")
        df.to_excel(writer, sheet_name="Dades_Raw", index=False)
    print("Excel guardat a: mc_accuracy_results.xlsx")

    # Si tens generate_mc_charts.py a la mateixa carpeta, genera també les gràfiques PNG
    try:
        from generate_mc_charts import generate_charts
        generate_charts("mc_accuracy_summary.csv", subtitle="Gener, Market")
    except ImportError:
        print("Nota: posa generate_mc_charts.py a la mateixa carpeta si vols els PNG automàtics.")