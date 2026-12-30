import type { Point } from '@/services/types';

export const DEFAULT_MAP_CENTER: Point = { latitude: 31.5204, longitude: 74.3587 };

export function buildLocationMapHtml(initialPoint?: Point, isNative = false) {
  const center = initialPoint ?? DEFAULT_MAP_CENTER;
  const zoom = initialPoint ? 15 : 12;
  const hasMarker = Boolean(initialPoint);

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
  <style>
    html, body, #map { margin: 0; padding: 0; width: 100%; height: 100%; background: #141414; }
    .leaflet-control-attribution { font-size: 9px; opacity: 0.8; }
    .rr-pin {
      width: 22px; height: 22px; border-radius: 50% 50% 50% 0;
      background: #f5a623; border: 3px solid #141414;
      transform: rotate(-45deg);
      box-shadow: 0 2px 8px rgba(0,0,0,0.45);
    }
    .rr-pin::after {
      content: ''; position: absolute; width: 8px; height: 8px;
      border-radius: 50%; background: #141414;
      top: 4px; left: 4px;
    }
  </style>
</head>
<body>
  <div id="map"></div>
  <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
  <script>
    (function () {
      var map = L.map('map', { zoomControl: true }).setView([${center.latitude}, ${center.longitude}], ${zoom});
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '&copy; OpenStreetMap'
      }).addTo(map);

      var pinIcon = L.divIcon({
        className: '',
        html: '<div class="rr-pin"></div>',
        iconSize: [22, 22],
        iconAnchor: [11, 22]
      });

      var marker = null;

      function emitPoint(lat, lng) {
        var payload = {
          type: 'pick',
          latitude: Number(lat.toFixed(6)),
          longitude: Number(lng.toFixed(6))
        };
        ${
          isNative
            ? `if (window.ReactNativeWebView) { window.ReactNativeWebView.postMessage(JSON.stringify(payload)); }`
            : `if (window.parent) { window.parent.postMessage(payload, '*'); }`
        }
      }

      function setMarker(lat, lng, shouldCenter, nextZoom) {
        if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
        if (!marker) {
          marker = L.marker([lat, lng], { draggable: true, icon: pinIcon }).addTo(map);
          marker.on('dragend', function () {
            var pos = marker.getLatLng();
            emitPoint(pos.lat, pos.lng);
          });
        } else {
          marker.setLatLng([lat, lng]);
        }
        if (shouldCenter) {
          map.setView([lat, lng], nextZoom || Math.max(map.getZoom(), 15), { animate: true });
        }
      }

      if (${hasMarker}) {
        setMarker(${center.latitude}, ${center.longitude}, false, ${zoom});
      }

      map.on('click', function (e) {
        setMarker(e.latlng.lat, e.latlng.lng, false);
        emitPoint(e.latlng.lat, e.latlng.lng);
      });

      window.__rrUpdatePoint = function (pt) {
        if (!pt) {
          if (marker) { map.removeLayer(marker); marker = null; }
          return;
        }
        setMarker(pt.latitude, pt.longitude, true, 15);
      };

      window.addEventListener('message', function (event) {
        var data = event && event.data;
        if (!data || data.type !== 'setPoint') return;
        window.__rrUpdatePoint(data.point || null);
      });
    })();
  </script>
</body>
</html>`;
}

export function isValidPickedPoint(
  data: unknown,
): data is { type: 'pick'; latitude: number; longitude: number } {
  if (!data || typeof data !== 'object') return false;
  const d = data as Record<string, unknown>;
  return (
    d.type === 'pick' &&
    typeof d.latitude === 'number' &&
    typeof d.longitude === 'number' &&
    Number.isFinite(d.latitude) &&
    Number.isFinite(d.longitude) &&
    d.latitude >= -90 &&
    d.latitude <= 90 &&
    d.longitude >= -180 &&
    d.longitude <= 180
  );
}
