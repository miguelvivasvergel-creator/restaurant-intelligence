"""
app/core/business_time.py

Hora del NEGOCIO vs hora de la BD.

En la base todo se guarda en UTC "naive" (datetime.utcnow). Pero "hoy",
"este mes" o "las ventas del 27" son conceptos de la hora local del
restaurante: una venta a las 8 pm en Bogotá es del día 27, aunque en UTC ya
sea el 28 a la 1 am.

Estas funciones convierten rangos locales a límites UTC semiabiertos
[inicio, fin) listos para filtrar `created_at` (y aprovechar índices).
Zona configurable con BUSINESS_TIMEZONE (por defecto America/Bogota).
"""
import os
from datetime import date, datetime, time, timedelta, timezone
from zoneinfo import ZoneInfo

BUSINESS_TZ = ZoneInfo(os.getenv("BUSINESS_TIMEZONE", "America/Bogota"))
BUSINESS_TZ_NAME = str(BUSINESS_TZ)


def local_now() -> datetime:
    return datetime.now(BUSINESS_TZ)


def local_today() -> date:
    return local_now().date()


def _local_midnight_to_utc_naive(day: date) -> datetime:
    local = datetime.combine(day, time.min, tzinfo=BUSINESS_TZ)
    return local.astimezone(timezone.utc).replace(tzinfo=None)


def day_bounds_utc(day: date) -> tuple[datetime, datetime]:
    """Día local completo → [00:00 local, 00:00 local del día siguiente) en UTC naive."""
    return _local_midnight_to_utc_naive(day), _local_midnight_to_utc_naive(day + timedelta(days=1))


def period_bounds_utc(start: date, end: date) -> tuple[datetime, datetime]:
    """Días locales [start, end] (ambos inclusive) → límites UTC naive [inicio, fin)."""
    return _local_midnight_to_utc_naive(start), _local_midnight_to_utc_naive(end + timedelta(days=1))


def month_bounds_utc(day: date) -> tuple[datetime, datetime]:
    """Mes local que contiene `day` → límites UTC naive [inicio, fin)."""
    first = day.replace(day=1)
    nxt = date(first.year + (first.month == 12), first.month % 12 + 1, 1)
    return _local_midnight_to_utc_naive(first), _local_midnight_to_utc_naive(nxt)


def normalize_range(start: datetime | None, end: datetime | None) -> tuple[datetime | None, datetime | None]:
    """
    Normaliza filtros start_date/end_date de la API a UTC naive [inicio, fin):
      - Fecha sin hora (00:00) en `end` → se toma el día local COMPLETO
        (antes `<= end` excluía todo ese día).
      - Fechas con zona horaria → se convierten a UTC.
      - Fechas naive con hora → se asumen hora local del negocio.
    Usar con `created_at >= inicio` y `created_at < fin`.
    """
    def to_utc_naive(dt: datetime) -> datetime:
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=BUSINESS_TZ)
        return dt.astimezone(timezone.utc).replace(tzinfo=None)

    inicio = to_utc_naive(start) if start else None
    fin = None
    if end:
        if end.time() == time.min:
            # Solo fecha (con o sin zona, p. ej. '2026-11-27T00:00:00Z'):
            # se incluye el día local completo.
            fin = _local_midnight_to_utc_naive(end.date() + timedelta(days=1))
        else:
            fin = to_utc_naive(end) + timedelta(microseconds=1)
    return inicio, fin
