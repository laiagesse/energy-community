import pandas as pd

df = pd.read_csv("mc_accuracy_results.csv")

kpis = [
    "Community Self-Sufficiency",
    "Community Self-Consumption",
    "Community total saved in €",
    "Fairness index",
    "Avoided emissions (Kg CO2 eq)",
]

# Agrupa per nombre d'iteracions
summary = df.groupby("n_iterations")["elapsed_seconds"].mean().to_frame("avg_seconds")
max_n = df["n_iterations"].max()

for kpi in kpis:
    if kpi not in df.columns:
        continue
    grouped = df.groupby("n_iterations")[kpi].agg(["mean", "std"])
    ref_mean = grouped.loc[max_n, "mean"]

    # Error relatiu respecte al valor de referència (N més alt)
    err_pct = ((grouped["mean"] - ref_mean).abs() / abs(ref_mean)) * 100
    # Coeficient de variació (quant balla entre les 5 repeticions)
    cv_pct = (grouped["std"] / grouped["mean"].abs()) * 100

    summary[f"{kpi} | err%"] = err_pct.round(2)
    summary[f"{kpi} | CV%"] = cv_pct.round(2)

print(summary.to_string())
summary.to_csv("mc_accuracy_summary.csv")
print("\nTaula resum guardada a: mc_accuracy_summary.csv")