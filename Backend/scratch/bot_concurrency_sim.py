"""
bot_concurrency_sim.py — Simulación del cuello de botella del bot de WhatsApp.

NO toca BD, Gemini ni WhatsApp. Modela el patrón real del código:
  process_whatsapp_message() toma una conexión de BD y la RETIENE mientras espera
  a Gemini (~2.5s). El pool por worker es pool_size(5) + max_overflow(10) = 15.

Modela: N conversaciones que llegan a la vez compiten por POOL conexiones;
cada una retiene su conexión THINK_S segundos. Mide cuánto tarda en atenderse
la última (latencia de cola) y el throughput efectivo.

Uso:
    python scratch/bot_concurrency_sim.py
"""
import time
import threading

WORKERS = 4            # gunicorn -w 4
POOL_PER_WORKER = 15   # pool_size 5 + max_overflow 10
THINK_S = 2.5          # tiempo que la conexión queda retenida durante la IA

# Escenario "actual": la conexión se retiene durante toda la llamada a la IA.
# Escenario "optimizado (rec. #1)": se suelta la conexión durante la IA, así que
# el límite ya no es el pool sino la IA/threadpool (modelamos retención mínima).
SCENARIOS = {
    "ACTUAL (BD retenida durante IA)": THINK_S,
    "OPTIMIZADO (BD liberada durante IA)": 0.05,  # solo el tiempo de queries reales
}

LOADS = [15, 30, 60, 120, 240]  # conversaciones que 'piensan' en la misma ventana


def simulate(n_convos, hold_s):
    """Devuelve segundos hasta que la última conversación es atendida."""
    total_slots = WORKERS * POOL_PER_WORKER
    sem = threading.Semaphore(total_slots)
    finish_times = []
    lock = threading.Lock()
    t0 = time.perf_counter()

    def convo():
        sem.acquire()
        try:
            time.sleep(hold_s)  # retiene la conexión (BD ocupada)
        finally:
            sem.release()
        with lock:
            finish_times.append(time.perf_counter() - t0)

    threads = [threading.Thread(target=convo) for _ in range(n_convos)]
    for t in threads:
        t.start()
    for t in threads:
        t.join()
    return max(finish_times), sum(finish_times) / len(finish_times)


def main():
    print("=" * 74)
    print("SIMULACIÓN — ¿cuántas conversaciones del bot a la vez?")
    print(f"workers={WORKERS}  pool/worker={POOL_PER_WORKER}  "
          f"slots_totales={WORKERS * POOL_PER_WORKER}  IA~{THINK_S}s")
    print("=" * 74)

    for name, hold in SCENARIOS.items():
        print(f"\n### Escenario: {name}  (retención={hold}s)")
        print(f"{'convos':>7} | {'última atendida':>16} | {'promedio':>10} | veredicto")
        print("-" * 70)
        for n in LOADS:
            last, avg = simulate(n, hold)
            if last <= 3.5:
                verdict = "fluido"
            elif last <= 7:
                verdict = "aceptable"
            elif last <= 15:
                verdict = "lento (cola)"
            else:
                verdict = "MUY lento (saturado)"
            print(f"{n:>7} | {last:>14.1f}s | {avg:>9.1f}s | {verdict}")

    print("\n" + "=" * 74)
    print("Lectura: 'última atendida' = cuánto espera el cliente más desafortunado")
    print("cuando llegan N mensajes en la misma ventana de ~2.5s.")
    print("=" * 74)


if __name__ == "__main__":
    main()
