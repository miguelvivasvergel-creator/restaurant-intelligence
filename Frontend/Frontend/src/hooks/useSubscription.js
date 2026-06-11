import { useEffect, useState, useCallback } from "react";
import { restaurantService } from "../services/restaurantService";
import { subscriptionService } from "../services/subscriptionService";

/**
 * useSubscription / useFeature — estado del plan del restaurante en el frontend.
 *
 * El gating visual usa esto para mostrar/ocultar módulos; la AUTORIDAD real
 * es siempre el backend (assert_feature). Cache a nivel de módulo: una sola
 * consulta por sesión aunque muchos componentes usen el hook.
 */
let _cache = null;
let _pending = null;

async function fetchSubscription() {
  if (_cache) return _cache;
  if (!_pending) {
    _pending = restaurantService
      .getFirst()
      .then((rest) => subscriptionService.getSubscription(rest.id))
      .then((sub) => {
        _cache = sub;
        return sub;
      })
      .finally(() => {
        _pending = null;
      });
  }
  return _pending;
}

export function invalidateSubscriptionCache() {
  _cache = null;
}

export function useSubscription() {
  const [subscription, setSubscription] = useState(_cache);
  const [loading, setLoading] = useState(!_cache);

  const refresh = useCallback(() => {
    invalidateSubscriptionCache();
    setLoading(true);
    fetchSubscription()
      .then(setSubscription)
      .catch(() => setSubscription(null))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    let alive = true;
    fetchSubscription()
      .then((sub) => alive && setSubscription(sub))
      .catch(() => alive && setSubscription(null))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, []);

  const hasFeature = useCallback(
    // Sin datos (cargando o error) se asume permitido: el backend decide.
    (feature) => !subscription || (subscription.features || []).includes(feature),
    [subscription]
  );

  return { subscription, hasFeature, loading, refresh };
}

export function useFeature(feature) {
  const { hasFeature, loading } = useSubscription();
  return { enabled: hasFeature(feature), loading };
}
