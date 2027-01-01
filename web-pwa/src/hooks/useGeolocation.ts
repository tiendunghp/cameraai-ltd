import { useEffect, useRef, useState } from 'react';
import { GeoStampData } from '../types';

export function useGeolocation(): GeoStampData {
  const [geo, setGeo] = useState<GeoStampData>({
    latitude: 10.77689,
    longitude: 106.7009,
    accuracy: 12,
    altitude: 11,
    locationLabel: 'TP. Hồ Chí Minh, Việt Nam',
    timestamp: new Date(),
    status: 'simulated'
  });

  const lastReverseRef = useRef<string>('');

  // Live 1-second clock tick for real-time date/time HUD & capture stamp
  useEffect(() => {
    const timer = window.setInterval(() => {
      setGeo((prev) => ({ ...prev, timestamp: new Date() }));
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  // Real GPS coordinates via Geolocation API
  useEffect(() => {
    if (!('geolocation' in navigator)) return;

    const handlePos = async (pos: GeolocationPosition) => {
      const { latitude, longitude, accuracy, altitude } = pos.coords;
      setGeo((prev) => ({
        ...prev,
        latitude,
        longitude,
        accuracy,
        altitude,
        status: 'live'
      }));

      const key = `${latitude.toFixed(3)},${longitude.toFixed(3)}`;
      if (lastReverseRef.current !== key) {
        lastReverseRef.current = key;
        try {
          const res = await fetch(
            `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${latitude}&lon=${longitude}&accept-language=vi`
          );
          if (res.ok) {
            const data = await res.json();
            const addr = data?.address;
            const parts = [
              addr?.suburb || addr?.quarter || addr?.neighbourhood || addr?.road,
              addr?.city || addr?.town || addr?.state,
              addr?.country
            ].filter(Boolean);
            if (parts.length > 0) {
              setGeo((prev) => ({ ...prev, locationLabel: parts.slice(0, 2).join(', ') }));
            }
          }
        } catch {
          // Offline or blocked reverse geocode: keep coordinates live
        }
      }
    };

    const watchId = navigator.geolocation.watchPosition(
      handlePos,
      () => {
        // Keep friendly fallback coordinates so user can still preview & stamp GPS on desktop
      },
      { enableHighAccuracy: true, maximumAge: 10000, timeout: 8000 }
    );

    return () => navigator.geolocation.clearWatch(watchId);
  }, []);

  return geo;
}
