import io
import pandas as pd
import pytest

from services import wizard_simulation_service as ws


def _make_hourly_csv(
    year: int = 2024,
    sep: str = ";",
    value: float = 1.5,
    periods: int | None = None,
    header: tuple[str, str] = ("Datetime", "Value"),
    drop_index: int | None = None,
    duplicate_index: int | None = None,
    override_value: tuple[int, str | float] | None = None,
) -> str:
    """Genera un CSV horari complet en memòria (8.760 h o 8.784 en any de traspàs)."""
    if periods is None:
        is_leap = pd.Timestamp(year, 1, 1).is_leap_year
        periods = 8784 if is_leap else 8760

    dates = pd.date_range(f"{year}-01-01 00:00:00", periods=periods, freq="h")
    values: list[str | float] = [value] * periods

    if override_value is not None:
        idx, val = override_value
        values[idx] = val

    df = pd.DataFrame({header[0]: dates.strftime("%Y-%m-%d %H:%M:%S"), header[1]: values})

    if drop_index is not None:
        df = df.drop(index=drop_index)
    if duplicate_index is not None:
        dup_row = df.iloc[[duplicate_index]]
        df = pd.concat([df.iloc[:duplicate_index], dup_row, df.iloc[duplicate_index:]], ignore_index=True)

    return df.to_csv(index=False, sep=sep)


def test_read_hourly_csv_accepts_full_year_semicolon_and_comma():
    csv_semi = _make_hourly_csv(year=2023, sep=";", value=0.5)
    df_semi = ws._read_hourly_csv(io.StringIO(csv_semi), "Solar", "kWh/kW")
    assert len(df_semi) == 8760

    csv_comma = _make_hourly_csv(year=2023, sep=",", value=0.5)
    df_comma = ws._read_hourly_csv(io.StringIO(csv_comma), "Solar", "kWh/kW")
    assert len(df_comma) == 8760


def test_read_hourly_csv_accepts_leap_year_8784_rows():
    csv_leap = _make_hourly_csv(year=2024, sep=";", value=0.25)
    df = ws._read_hourly_csv(io.StringIO(csv_leap), "Consumption", "kWh")
    assert len(df) == 8784


def test_read_hourly_csv_negative_values_rules():
    csv_neg = _make_hourly_csv(year=2024, override_value=(5, -0.5))

    # Generació / consum: ha de rebutjar valors negatius
    with pytest.raises(ws.SimulationInputError):
        ws._read_hourly_csv(io.StringIO(csv_neg), "Solar", "kWh/kW", allow_negative=False)

    # Preus dinàmics: sí que ha de permetre valors negatius
    df_price = ws._read_hourly_csv(io.StringIO(csv_neg), "Purchase Price", "€/kWh", allow_negative=True)
    assert len(df_price) == 8784


def test_read_hourly_csv_rejects_bad_headers():
    csv_bad = _make_hourly_csv(year=2023, header=("Date", "Energy"))
    with pytest.raises(ws.SimulationInputError):
        ws._read_hourly_csv(io.StringIO(csv_bad), "Solar", "kWh/kW")


def test_read_hourly_csv_rejects_nan_and_non_numeric():
    csv_nan = _make_hourly_csv(year=2023, override_value=(10, "abc"))
    with pytest.raises(ws.SimulationInputError):
        ws._read_hourly_csv(io.StringIO(csv_nan), "Solar", "kWh/kW")


def test_read_hourly_csv_rejects_gaps_and_duplicates():
    csv_gap = _make_hourly_csv(year=2023, drop_index=100)
    with pytest.raises(ws.SimulationInputError):
        ws._read_hourly_csv(io.StringIO(csv_gap), "Solar", "kWh/kW")

    csv_dup = _make_hourly_csv(year=2023, duplicate_index=50)
    with pytest.raises(ws.SimulationInputError):
        ws._read_hourly_csv(io.StringIO(csv_dup), "Solar", "kWh/kW")


def test_read_hourly_csv_rejects_mixed_years():
    dates = pd.date_range("2023-06-01 00:00:00", periods=8760, freq="h")
    df = pd.DataFrame({"Datetime": dates.strftime("%Y-%m-%d %H:%M:%S"), "Value": 1.0})
    csv_mixed = df.to_csv(index=False, sep=";")
    with pytest.raises(ws.SimulationInputError):
        ws._read_hourly_csv(io.StringIO(csv_mixed), "Solar", "kWh/kW")