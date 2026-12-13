'use client';
// Draw a rescue zone on the map: a circle (click the centre, set a radius)
// or a polygon (click each corner).
import 'leaflet/dist/leaflet.css';
import { useEffect, useRef, useState } from 'react';
import type { LatLng } from '@/lib/types';

/* eslint-disable @typescript-eslint/no-explicit-any */

const INDIA: LatLng = { lat: 21.5, lng: 79.5 };
const STYLE = { color: '#111111', weight: 2, fillColor: '#111111', fillOpacity: 0.08 };

export default function ZonePicker({
  shape, center, radius, points, fit, onClick,
}: {
  shape: 'circle' | 'polygon';
  center: LatLng | null;
  radius: number; // metres
  points: LatLng[];
  fit?: boolean; // the corners were found, not clicked: bring them into view
  onClick: (p: LatLng) => void;
}) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<any>(null);
  const layer = useRef<any>(null);
  const leaflet = useRef<any>(null);
  const cb = useRef(onClick);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    cb.current = onClick;
  });

  useEffect(() => {
    let dead = false;
    import('leaflet').then((mod) => {
      if (dead || !el.current) return;
      const L = mod.default;
      const m = L.map(el.current, { scrollWheelZoom: true, doubleClickZoom: false }).setView([INDIA.lat, INDIA.lng], 5);
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; OpenStreetMap contributors' }).addTo(m);
      m.on('click', (e: any) => cb.current({ lat: e.latlng.lat, lng: e.latlng.lng }));
      layer.current = L.layerGroup().addTo(m);
      leaflet.current = L;
      map.current = m;
      setReady(true);
    });
    return () => {
      dead = true;
      map.current?.remove();
      map.current = null;
    };
  }, []);

  useEffect(() => {
    const L = leaflet.current;
    if (!ready || !L) return;
    layer.current.clearLayers();
    if (shape === 'circle') {
      if (!center) return;
      const c = L.circle([center.lat, center.lng], { ...STYLE, radius }).addTo(layer.current);
      map.current.fitBounds(c.getBounds(), { padding: [30, 30], maxZoom: 15 }); // keep the whole circle in view
      return;
    }
    // polygon: the map stays where the officer put it while they click corners
    const ll = points.map((p) => [p.lat, p.lng]);
    if (points.length >= 3) {
      const p = L.polygon(ll, STYLE).addTo(layer.current);
      if (fit) return void map.current.fitBounds(p.getBounds(), { padding: [30, 30], maxZoom: 17 });
    }
    else if (points.length === 2) L.polyline(ll, STYLE).addTo(layer.current);
    points.forEach((p, i) =>
      L.circleMarker([p.lat, p.lng], { radius: 5, color: '#111111', fillColor: i === 0 ? '#111111' : '#ffffff', fillOpacity: 1, weight: 2, interactive: false }).addTo(layer.current),
    );
  }, [shape, center, radius, points, fit, ready]);

  return <div ref={el} className="map picker" />;
}
