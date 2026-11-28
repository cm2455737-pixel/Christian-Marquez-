import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  APILoadingStatus,
  APIProvider,
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useAdvancedMarkerRef,
  useApiLoadingStatus,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import { ExternalLink, Loader2, MapPin, Navigation, Route as RouteIcon } from 'lucide-react';
import { buildGoogleMapsDirectionsUrl, buildShopMapsUrl } from '../data/catalog';
import { t } from '../data/localization';
import type { AppLanguage, ShopLocation } from '../types';

interface RouteSummary {
  distanceKm: string;
  durationMin: number;
}

interface ShopGoogleMapProps {
  shop: ShopLocation;
  language: AppLanguage;
  userCoords: [number, number] | null;
}

function isQuotaErrorMessage(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return (
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('OVER_QUERY_LIMIT') ||
    msg.includes('OverQuotaMapError') ||
    msg.includes('QuotaExceededError') ||
    msg.includes('429')
  );
}

interface RouteOverlayProps {
  origin: google.maps.LatLngLiteral;
  destination: google.maps.LatLngLiteral;
  onRouteSummary: (summary: RouteSummary | null) => void;
  onRouteError: (message: string | null) => void;
  language: AppLanguage;
}

function RouteOverlay({
  origin,
  destination,
  onRouteSummary,
  onRouteError,
  language,
}: RouteOverlayProps) {
  const map = useMap();
  const routesLib = useMapsLibrary('routes');
  const polylinesRef = useRef<google.maps.Polyline[]>([]);

  useEffect(() => {
    if (!map || !routesLib) return;

    let cancelled = false;
    polylinesRef.current.forEach((p) => p.setMap(null));
    polylinesRef.current = [];
    onRouteError(null);

    const request: google.maps.routes.ComputeRoutesRequest = {
      origin,
      destination,
      travelMode: routesLib.TravelMode.DRIVING,
      fields: ['path', 'distanceMeters', 'durationMillis', 'viewport'],
    };

    routesLib.Route.computeRoutes(request)
      .then((response) => {
        if (cancelled) return;
        const primaryRoute = response.routes?.[0];
        if (!primaryRoute) {
          onRouteSummary(null);
          return;
        }

        const newPolylines = primaryRoute.createPolylines();
        newPolylines.forEach((polyline) => {
          polyline.setOptions({
            strokeColor: '#DFBE76',
            strokeWeight: 5,
            strokeOpacity: 0.92,
          });
          polyline.setMap(map);
        });
        polylinesRef.current = newPolylines;

        if (primaryRoute.viewport) {
          map.fitBounds(primaryRoute.viewport, 48);
        }

        const meters = primaryRoute.distanceMeters ?? 0;
        const millis = primaryRoute.durationMillis ?? 0;
        onRouteSummary({
          distanceKm: (meters / 1000).toFixed(1),
          durationMin: Math.max(1, Math.round(millis / 60000)),
        });
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        onRouteSummary(null);
        if (isQuotaErrorMessage(err)) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        } else {
          onRouteError(
            t(
              language,
              'No se pudo trazar la ruta en el mapa; usa el botón de Google Maps abajo.',
              'Could not render the route preview; use Google Maps directions below.'
            )
          );
        }
      });

    return () => {
      cancelled = true;
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
    };
  }, [map, routesLib, origin, destination, onRouteSummary, onRouteError, language]);

  return null;
}

interface InnerMapProps {
  shop: ShopLocation;
  language: AppLanguage;
  userCoords: [number, number] | null;
  onRouteSummary: (summary: RouteSummary | null) => void;
  onRouteError: (message: string | null) => void;
}

function InnerShopMap({
  shop,
  language,
  userCoords,
  onRouteSummary,
  onRouteError,
}: InnerMapProps) {
  const status = useApiLoadingStatus();
  const [shopMarkerRef, shopMarker] = useAdvancedMarkerRef();
  const [infoOpen, setInfoOpen] = useState(true);

  const shopPosition = useMemo<google.maps.LatLngLiteral>(
    () => ({ lat: shop.latitude, lng: shop.longitude }),
    [shop.latitude, shop.longitude]
  );

  const userPosition = useMemo<google.maps.LatLngLiteral | null>(
    () => (userCoords ? { lat: userCoords[0], lng: userCoords[1] } : null),
    [userCoords]
  );

  useEffect(() => {
    if (status === APILoadingStatus.AUTH_FAILURE) {
      window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
    }
  }, [status]);

  const handleCloseInfo = useCallback(() => setInfoOpen(false), []);

  if (status === APILoadingStatus.FAILED || status === APILoadingStatus.AUTH_FAILURE) {
    return (
      <div className="flex h-[340px] flex-col items-center justify-center gap-3 rounded-2xl border border-white/10 bg-catrin-ink p-6 text-center">
        <MapPin className="h-7 w-7 text-catrin-gold-bright" />
        <div className="text-sm font-semibold text-catrin-cream">
          {t(language, 'Vista previa del mapa no disponible', 'Interactive map unavailable')}
        </div>
        <p className="max-w-sm text-xs text-catrin-muted">
          {t(
            language,
            'Puedes abrir la ubicación exacta y ruta paso a paso directamente en Google Maps.',
            'You can still open exact coordinates and turn-by-turn directions in Google Maps.'
          )}
        </p>
        <a
          href={buildGoogleMapsDirectionsUrl(shop, userCoords)}
          target="_blank"
          rel="noopener noreferrer"
          className="catrin-gold-btn inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold"
        >
          <Navigation className="h-3.5 w-3.5" />
          {t(language, 'Abrir en Google Maps', 'Open in Google Maps')}
        </a>
      </div>
    );
  }

  return (
    <div
      className="relative w-full overflow-hidden rounded-2xl border border-white/15 bg-catrin-ink"
      style={{ height: '360px' }}
    >
      {status === APILoadingStatus.LOADING && (
        <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center bg-catrin-ink/80">
          <div className="inline-flex items-center gap-2 rounded-xl border border-catrin-gold/30 bg-catrin-panel px-4 py-2 text-xs text-catrin-gold-light">
            <Loader2 className="h-4 w-4 animate-spin" />
            {t(language, 'Cargando Google Maps...', 'Loading Google Maps...')}
          </div>
        </div>
      )}

      <GoogleMap
        mapId="DEMO_MAP_ID"
        colorScheme="DARK"
        defaultCenter={shopPosition}
        defaultZoom={16}
        gestureHandling="greedy"
        streetViewControl={true}
        mapTypeControl={true}
        fullscreenControl={true}
        internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
        style={{ width: '100%', height: '100%' }}
      >
        <AdvancedMarker
          ref={shopMarkerRef}
          position={shopPosition}
          clickable
          onClick={() => setInfoOpen((prev) => !prev)}
          title="Catrin Men's Barber Shop"
        >
          <Pin
            background="#DFBE76"
            borderColor="#8B6E2F"
            glyphColor="#09090B"
            scale={1.25}
          />
        </AdvancedMarker>

        {infoOpen && shopMarker && (
          <InfoWindow anchor={shopMarker} onCloseClick={handleCloseInfo} maxWidth={260}>
            <div style={{ color: '#09090B', padding: '2px 4px', lineHeight: 1.4 }}>
              <div style={{ fontWeight: 700, fontSize: '13px', marginBottom: '2px' }}>
                Catrin Men&apos;s Barber Shop
              </div>
              <div style={{ fontSize: '12px', color: '#3F3F46', marginBottom: '4px' }}>
                {shop.address}
              </div>
              <div style={{ fontSize: '11px', color: '#52525B', marginBottom: '6px' }}>
                {language === 'ES' ? shop.hoursEs : shop.hoursEn}
              </div>
              <a
                href={buildShopMapsUrl(shop)}
                target="_blank"
                rel="noopener noreferrer"
                style={{
                  fontSize: '11px',
                  fontWeight: 600,
                  color: '#8B6E2F',
                  textDecoration: 'underline',
                }}
              >
                {t(language, 'Ver ficha en Google Maps', 'View on Google Maps')}
              </a>
            </div>
          </InfoWindow>
        )}

        {userPosition && (
          <>
            <AdvancedMarker
              position={userPosition}
              title={t(language, 'Tu ubicación GPS', 'Your GPS Location')}
            >
              <Pin
                background="#22c55e"
                borderColor="#14532d"
                glyphColor="#052e16"
                scale={1.05}
              />
            </AdvancedMarker>
            <RouteOverlay
              origin={userPosition}
              destination={shopPosition}
              onRouteSummary={onRouteSummary}
              onRouteError={onRouteError}
              language={language}
            />
          </>
        )}
      </GoogleMap>
    </div>
  );
}

export function ShopGoogleMap({ shop, language, userCoords }: ShopGoogleMapProps) {
  const buildTimeKey = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '').trim();
  const [runtimeKey, setRuntimeKey] = useState<string>(buildTimeKey);
  const [keyLoading, setKeyLoading] = useState<boolean>(!buildTimeKey);
  const [routeSummary, setRouteSummary] = useState<RouteSummary | null>(null);
  const [routeError, setRouteError] = useState<string | null>(null);

  useEffect(() => {
    if (buildTimeKey) {
      setRuntimeKey(buildTimeKey);
      setKeyLoading(false);
      return;
    }

    let active = true;
    fetch('/api/maps-config')
      .then((res) => (res.ok ? res.json() : { apiKey: '' }))
      .then((data: { apiKey?: string }) => {
        if (!active) return;
        setRuntimeKey((data.apiKey || '').trim());
        setKeyLoading(false);
      })
      .catch(() => {
        if (!active) return;
        setKeyLoading(false);
      });

    return () => {
      active = false;
    };
  }, [buildTimeKey]);

  const handleRouteSummary = useCallback((summary: RouteSummary | null) => {
    setRouteSummary(summary);
  }, []);

  const handleRouteError = useCallback((message: string | null) => {
    setRouteError(message);
  }, []);

  if (keyLoading) {
    return (
      <div className="flex h-[360px] items-center justify-center rounded-2xl border border-white/10 bg-catrin-ink">
        <div className="inline-flex items-center gap-2 text-xs text-catrin-warm">
          <Loader2 className="h-4 w-4 animate-spin text-catrin-gold-bright" />
          {t(language, 'Inicializando Google Maps...', 'Initializing Google Maps...')}
        </div>
      </div>
    );
  }

  if (!runtimeKey) {
    return (
      <div className="flex h-[320px] flex-col items-center justify-center gap-3 rounded-2xl border border-white/10 bg-catrin-ink p-6 text-center">
        <MapPin className="h-7 w-7 text-catrin-gold-bright" />
        <div className="text-sm font-semibold text-catrin-cream">
          Catrin Men&apos;s Barber Shop · {shop.cityLabel}
        </div>
        <p className="max-w-md text-xs text-catrin-muted">
          {t(
            language,
            'Configura VITE_GOOGLE_MAPS_API_KEY para activar el mapa interactivo dentro de la app, o abre Google Maps directamente.',
            'Configure VITE_GOOGLE_MAPS_API_KEY to render the interactive map inside the app, or open Google Maps directly.'
          )}
        </p>
        <a
          href={buildGoogleMapsDirectionsUrl(shop, userCoords)}
          target="_blank"
          rel="noopener noreferrer"
          className="catrin-gold-btn inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold"
        >
          <ExternalLink className="h-3.5 w-3.5" />
          {t(language, 'Abrir ubicación en Google Maps', 'Open Location in Google Maps')}
        </a>
      </div>
    );
  }

  return (
    <div className="space-y-2.5">
      <APIProvider
        apiKey={runtimeKey}
        language={language === 'ES' ? 'es' : 'en'}
        region="MX"
        libraries={['marker', 'routes']}
      >
        <InnerShopMap
          shop={shop}
          language={language}
          userCoords={userCoords}
          onRouteSummary={handleRouteSummary}
          onRouteError={handleRouteError}
        />
      </APIProvider>

      {routeSummary && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-catrin-gold/30 bg-catrin-ink px-3.5 py-2 text-xs text-catrin-gold-light">
          <span className="inline-flex items-center gap-1.5 font-semibold">
            <RouteIcon className="h-3.5 w-3.5 text-catrin-gold-bright" />
            {t(language, 'Ruta estimada en auto:', 'Estimated drive:')}
          </span>
          <span className="font-mono tabular-nums">
            {routeSummary.distanceKm} km · ~{routeSummary.durationMin} min
          </span>
        </div>
      )}

      {routeError && <p className="text-xs text-catrin-muted">{routeError}</p>}
    </div>
  );
}
