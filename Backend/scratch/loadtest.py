"""
loadtest.py — Prueba de carga SEGURA para Rivelis (solo lectura, sin efectos).

NO toca el webhook de WhatsApp (eso enviaría mensajes reales y gastaría Gemini).
Mide la concurrencia real del servidor contra endpoints públicos de solo lectura,
a niveles crecientes de concurrencia, reportando throughput y percentiles.

Uso:
    python scratch/loadtest.py
"""
import sys
import time
import statistics
import urllib.request
import urllib.error
from concurrent.futures import ThreadPoolExecutor, as_completed

BASE = "http://127.0.0.1:8000"

# Endpoints de solo lectura, de menor a mayor coste de BD
TARGETS = [
    ("/health",                 "App pura (sin BD)"),
    ("/restaurants/public/1",   "BD ligera (2 queries)"),
    ("/products/public/1",      "BD pesada (productos + stock N+1)"),
]

CONCURRENCY_LEVELS = [5, 10, 25, 50, 100]
REQUESTS_PER_LEVEL = 80          # peticiones totales por nivel
TIMEOUT = 30


def _one_request(url):
    t0 = time.perf_counter()
    try:
        with urllib.request.urlopen(url, timeout=TIMEOUT) as r:
            r.read()
            code = r.status
    except urllib.error.HTTPError as e:
        code = e.code
    except Exception:
        code = 0  # error de conexión / timeout
    dt = (time.perf_counter() - t0) * 1000.0  # ms
    return code, dt


def _pct(values, p):
    if not values:
        return 0.0
    k = (len(values) - 1) * (p / 100.0)
    f = int(k)
    c = min(f + 1, len(values) - 1)
    return values[f] + (values[c] - values[f]) * (k - f)


def run_level(url, concurrency, total):
    latencies = []
    codes = {}
    t_start = time.perf_counter()
    with ThreadPoolExecutor(max_workers=concurrency) as ex:
        futs = [ex.submit(_one_request, url) for _ in range(total)]
        for fut in as_completed(futs):
            code, dt = fut.result()
            latencies.append(dt)
            codes[code] = codes.get(code, 0) + 1
    wall = time.perf_counter() - t_start
    latencies.sort()
    ok = codes.get(200, 0)
    rps = total / wall if wall > 0 else 0
    return {
        "rps": rps,
        "ok": ok,
        "total": total,
        "errors": total - ok,
        "p50": _pct(latencies, 50),
        "p90": _pct(latencies, 90),
        "p95": _pct(latencies, 95),
        "p99": _pct(latencies, 99),
        "max": latencies[-1] if latencies else 0,
        "codes": codes,
    }


def main():
    print("=" * 78)
    print("RIVELIS — PRUEBA DE CARGA (segura, solo lectura)")
    print("=" * 78)

    # Warm-up
    print("Calentando…", end=" ", flush=True)
    for _ in range(10):
        _one_request(BASE + "/health")
    print("listo.\n")

    for path, desc in TARGETS:
        url = BASE + path
        print(f"\n### {path}  —  {desc}")
        print(f"{'conc':>5} | {'req/s':>8} | {'p50 ms':>8} | {'p90 ms':>8} | "
              f"{'p95 ms':>8} | {'p99 ms':>8} | {'max ms':>8} | {'errs':>5}")
        print("-" * 78)
        for c in CONCURRENCY_LEVELS:
            r = run_level(url, c, REQUESTS_PER_LEVEL)
            flag = "  <-- errores" if r["errors"] else ""
            import sys; sys.stdout.flush(); print(f"{c:>5} | {r['rps']:>8.1f} | {r['p50']:>8.1f} | {r['p90']:>8.1f} | "
                  f"{r['p95']:>8.1f} | {r['p99']:>8.1f} | {r['max']:>8.1f} | {r['errors']:>5}{flag}")
            if r["errors"]:
                print(f"        códigos: {r['codes']}")
    print("\n" + "=" * 78)
    print("Nota: cada nivel envía", REQUESTS_PER_LEVEL, "peticiones con N hilos concurrentes.")
    print("=" * 78)


if __name__ == "__main__":
    main()
