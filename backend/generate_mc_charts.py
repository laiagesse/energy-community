"""
Generador automàtic de gràfiques de convergència de Monte Carlo.
Ús:
    python generate_mc_charts.py
    python generate_mc_charts.py mc_accuracy_summary.csv --title "Abril, Market"
"""
import argparse
import pandas as pd
import matplotlib.pyplot as plt


def generate_charts(summary_csv="mc_accuracy_summary.csv", subtitle="Gener, Market"):
    df = pd.read_csv(summary_csv)

    cv_cols = [c for c in df.columns if c.endswith("| CV%")]
    err_cols = [c for c in df.columns if c.endswith("| err%")]

    df["max_CV%"] = df[cv_cols].max(axis=1)
    df["max_err%"] = df[err_cols].max(axis=1)
    df["stability_pct"] = 100.0 - df["max_CV%"]

    x = df["n_iterations"]
    y_stab = df["stability_pct"]
    y_time = df["avg_seconds"]
    max_n = int(x.max())

    plt.rcParams.update({
        "font.size": 10,
        "axes.titlesize": 12,
        "axes.titleweight": "bold",
        "axes.labelsize": 11,
    })

    # 1) Gràfica Estabilitat vs. Cost Computacional (doble eix)
    fig, ax1 = plt.subplots(figsize=(10, 6))
    color_stab = "#1f77b4"
    color_cost = "#d62728"

    ax1.plot(x, y_stab, color=color_stab, marker="o", linewidth=2.5, markersize=7,
             label="Estabilitat màxima garantida (100% − màx. CV%)")
    ax1.set_xlabel("Nombre d'iteracions de Monte Carlo (N)", fontweight="bold")
    ax1.set_ylabel("Estabilitat (%)  [100% − màx. CV%]", color=color_stab, fontweight="bold")
    ax1.tick_params(axis="y", labelcolor=color_stab)
    ax1.set_ylim(max(90, y_stab.min() - 1.0), 100.0)
    ax1.set_xticks(x)
    ax1.grid(True, linestyle=":", alpha=0.6)

    for _, row in df.iterrows():
        ax1.text(row["n_iterations"], row["stability_pct"] + 0.12,
                 f"{row['stability_pct']:.1f}%", ha="center", fontsize=8, color=color_stab)

    ax2 = ax1.twinx()
    ax2.plot(x, y_time, color=color_cost, marker="s", linestyle="--", linewidth=2.2, markersize=6,
             label="Cost computacional (segons / escenari)")
    ax2.set_ylabel("Temps mitjà per escenari (segons)", color=color_cost, fontweight="bold")
    ax2.tick_params(axis="y", labelcolor=color_cost)
    ax2.set_ylim(0, y_time.max() * 1.15)

    lines1, labels1 = ax1.get_legend_handles_labels()
    lines2, labels2 = ax2.get_legend_handles_labels()
    ax1.legend(lines1 + lines2, labels1 + labels2, loc="lower right", fontsize=8.8)

    fig.suptitle(f"Convergència de Monte Carlo: Estabilitat vs. Cost ({subtitle})",
                 fontsize=13, fontweight="bold", y=0.97)
    plt.tight_layout(rect=[0, 0, 1, 0.94])
    plt.savefig("mc_cost_vs_precision.png", dpi=200, bbox_inches="tight")
    plt.close()

    # 2) Gràfica detallada per KPI (Error relatiu % i CV%)
    kpi_labels = {
        "Community Self-Sufficiency": "Autosuficiència",
        "Community Self-Consumption": "Autoconsum",
        "Community total saved in €": "Estalvi total (€)",
        "Fairness index": "Índex d'equitat",
        "Avoided emissions (Kg CO2 eq)": "Emissions evitades (kg CO2)",
    }

    fig, (ax_err, ax_cv) = plt.subplots(1, 2, figsize=(13, 5.2), sharex=True)

    for kpi_key, kpi_label in kpi_labels.items():
        err_col = f"{kpi_key} | err%"
        cv_col = f"{kpi_key} | CV%"
        if err_col in df.columns:
            ax_err.plot(x, df[err_col], marker="o", linewidth=2, markersize=5, label=kpi_label)
        if cv_col in df.columns:
            ax_cv.plot(x, df[cv_col], marker="o", linewidth=2, markersize=5, label=kpi_label)

    ax_err.axhline(1.0, color="gray", linestyle="--", linewidth=1.2, label="Llindar 1%")
    ax_err.set_title(f"Error relatiu respecte a N = {max_n} (%)")
    ax_err.set_xlabel("Nombre d'iteracions (N)")
    ax_err.set_ylabel("Error relatiu (%)")
    ax_err.set_xticks(x)
    ax_err.grid(True, linestyle=":", alpha=0.6)
    ax_err.legend(fontsize=8.5, loc="upper right")

    ax_cv.axhline(1.0, color="gray", linestyle="--", linewidth=1.2, label="Llindar 1%")
    ax_cv.set_title("Variabilitat entre seeds (CV%)")
    ax_cv.set_xlabel("Nombre d'iteracions (N)")
    ax_cv.set_ylabel("Coeficient de variació (%)")
    ax_cv.grid(True, linestyle=":", alpha=0.6)
    ax_cv.legend(fontsize=8.5, loc="upper right")

    fig.suptitle(f"Anàlisi de convergència per KPI ({subtitle})",
                 fontsize=13, fontweight="bold", y=1.01)
    plt.tight_layout()
    plt.savefig("mc_convergence_by_kpi.png", dpi=200, bbox_inches="tight")
    plt.close()

    print("Gràfiques guardades: mc_cost_vs_precision.png i mc_convergence_by_kpi.png")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("csv", nargs="?", default="mc_accuracy_summary.csv")
    parser.add_argument("--title", default="Gener, Market")
    args = parser.parse_args()
    generate_charts(args.csv, args.title)
