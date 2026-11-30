"""Límites de día/mes en hora del negocio (America/Bogota, UTC-5) -> UTC naive."""
from datetime import date, datetime, timezone

from app.core.business_time import day_bounds_utc, month_bounds_utc, normalize_range


def test_dia_local_completo_en_utc():
    # 27 nov 00:00 Bogotá = 27 nov 05:00 UTC; una venta a las 8 p. m. local
    # (28 nov 01:00 UTC) sigue siendo del 27.
    ini, fin = day_bounds_utc(date(2026, 11, 27))
    assert ini == datetime(2026, 11, 27, 5, 0)
    assert fin == datetime(2026, 11, 28, 5, 0)
    assert ini <= datetime(2026, 11, 28, 1, 0) < fin


def test_mes_local_en_utc_cruza_diciembre():
    ini, fin = month_bounds_utc(date(2026, 12, 15))
    assert ini == datetime(2026, 12, 1, 5, 0)
    assert fin == datetime(2027, 1, 1, 5, 0)


def test_rango_solo_fecha_incluye_el_ultimo_dia():
    ini, fin = normalize_range(datetime(2026, 11, 1), datetime(2026, 11, 27))
    assert ini == datetime(2026, 11, 1, 5, 0)
    assert fin == datetime(2026, 11, 28, 5, 0)


def test_rango_medianoche_con_zona_incluye_el_ultimo_dia():
    # '2026-11-27T00:00:00Z' es "solo fecha": no debe excluir el día 27.
    _, fin = normalize_range(None, datetime(2026, 11, 27, tzinfo=timezone.utc))
    assert fin == datetime(2026, 11, 28, 5, 0)


def test_rango_con_hora_es_exclusivo_por_un_microsegundo():
    _, fin = normalize_range(None, datetime(2026, 11, 27, 18, 30))  # 6:30 p. m. local
    assert fin == datetime(2026, 11, 27, 23, 30, 0, 1)


def test_sin_filtros():
    assert normalize_range(None, None) == (None, None)
