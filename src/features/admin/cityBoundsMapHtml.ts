/** Leaflet map: drag SW / NE corners to set a service-city bounding box. */

export const CITY_BOUNDS_MAP_HTML = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no" />
  <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
  <style>
    html, body, #map { margin: 0; width: 100%; height: 100%; background: #e8eaed; }
    .aw-corner {
      background: #2F6B32;
      color: #fff;
      border: 2px solid #fff;
      border-radius: 999px;
      width: 34px;
      height: 34px;
      display: flex;
      align-items: center;
      justify-content: center;
      font: 700 10px/1 system-ui, sans-serif;
      box-shadow: 0 2px 8px rgba(0,0,0,0.28);
    }
    .leaflet-div-icon { background: transparent; border: 0; }
  </style>
</head>
<body>
  <div id="map"></div>
  <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
  <script>
    (function () {
      var DEFAULT = { minLat: 19.17, maxLat: 19.28, minLng: 72.81, maxLng: 72.9 };
      var ignoreProgrammatic = false;
      var map = L.map('map', {
        zoomControl: false,
        attributionControl: false,
      }).setView([19.22, 72.85], 11);
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
      }).addTo(map);
      L.control.zoom({ position: 'bottomright' }).addTo(map);

      function post(payload) {
        var raw = JSON.stringify(payload);
        if (window.ReactNativeWebView && window.ReactNativeWebView.postMessage) {
          window.ReactNativeWebView.postMessage(raw);
        } else if (window.parent && window.parent !== window) {
          window.parent.postMessage(raw, '*');
        }
      }

      function cornerIcon(label) {
        return L.divIcon({
          className: '',
          html: '<div class="aw-corner">' + label + '</div>',
          iconSize: [34, 34],
          iconAnchor: [17, 17],
        });
      }

      var swMarker = L.marker([DEFAULT.minLat, DEFAULT.minLng], {
        draggable: true,
        icon: cornerIcon('SW'),
      }).addTo(map);
      var neMarker = L.marker([DEFAULT.maxLat, DEFAULT.maxLng], {
        draggable: true,
        icon: cornerIcon('NE'),
      }).addTo(map);
      var rect = L.rectangle(
        [[DEFAULT.minLat, DEFAULT.minLng], [DEFAULT.maxLat, DEFAULT.maxLng]],
        { color: '#2F6B32', weight: 2, fillColor: '#2F6B32', fillOpacity: 0.18 }
      ).addTo(map);

      function currentBounds() {
        var sw = swMarker.getLatLng();
        var ne = neMarker.getLatLng();
        return {
          minLat: Math.min(sw.lat, ne.lat),
          maxLat: Math.max(sw.lat, ne.lat),
          minLng: Math.min(sw.lng, ne.lng),
          maxLng: Math.max(sw.lng, ne.lng),
        };
      }

      function redraw(fromUser) {
        var b = currentBounds();
        rect.setBounds([[b.minLat, b.minLng], [b.maxLat, b.maxLng]]);
        if (!ignoreProgrammatic || fromUser) {
          post({ type: 'bounds', ...b, reason: fromUser ? 'user' : 'programmatic' });
        }
      }

      function onCornerDrag() {
        ignoreProgrammatic = false;
        redraw(true);
      }

      swMarker.on('drag', onCornerDrag);
      neMarker.on('drag', onCornerDrag);
      swMarker.on('dragend', onCornerDrag);
      neMarker.on('dragend', onCornerDrag);

      window.setCityBounds = function (minLat, maxLat, minLng, maxLng, fit) {
        if (![minLat, maxLat, minLng, maxLng].every(Number.isFinite)) return;
        ignoreProgrammatic = true;
        var south = Math.min(minLat, maxLat);
        var north = Math.max(minLat, maxLat);
        var west = Math.min(minLng, maxLng);
        var east = Math.max(minLng, maxLng);
        swMarker.setLatLng([south, west]);
        neMarker.setLatLng([north, east]);
        rect.setBounds([[south, west], [north, east]]);
        if (fit !== false) {
          map.fitBounds([[south, west], [north, east]], { padding: [28, 28], maxZoom: 13 });
        }
        post({
          type: 'bounds',
          minLat: south,
          maxLat: north,
          minLng: west,
          maxLng: east,
          reason: 'programmatic',
        });
      };

      window.clearCityBoundsVisual = function () {
        ignoreProgrammatic = true;
        // Keep a small starter box around Mumbai so pins stay visible to drag.
        swMarker.setLatLng([DEFAULT.minLat, DEFAULT.minLng]);
        neMarker.setLatLng([DEFAULT.maxLat, DEFAULT.maxLng]);
        rect.setBounds([[DEFAULT.minLat, DEFAULT.minLng], [DEFAULT.maxLat, DEFAULT.maxLng]]);
        map.setView([19.22, 72.85], 11);
        post({ type: 'cleared' });
      };

      // Pan helper for operators setting a new city far from Mumbai.
      window.focusCityRough = function (lat, lng, zoom) {
        if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
        map.setView([lat, lng], zoom || 11);
      };

      // Search result: center map and seed a ~pad-degree service box around the place.
      window.placeCityAround = function (lat, lng, pad) {
        if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
        var delta = Number.isFinite(pad) && pad > 0 ? pad : 0.06;
        var south = lat - delta;
        var north = lat + delta;
        var west = lng - delta;
        var east = lng + delta;
        ignoreProgrammatic = false;
        swMarker.setLatLng([south, west]);
        neMarker.setLatLng([north, east]);
        rect.setBounds([[south, west], [north, east]]);
        map.fitBounds([[south, west], [north, east]], { padding: [28, 28], maxZoom: 12 });
        post({
          type: 'bounds',
          minLat: south,
          maxLat: north,
          minLng: west,
          maxLng: east,
          reason: 'user',
        });
      };

      map.whenReady(function () {
        post({ type: 'ready' });
        redraw(false);
      });
    })();
  </script>
</body>
</html>`;
