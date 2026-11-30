'use client';
// Draw a rescue zone: click the map to place its centre, set the radius.
import 'leaflet/dist/leaflet.css';
import { useEffect, useRef, useState } from 'react';
import type { LatLng } from '@/lib/types';

/* eslint-disable @typescript-eslint/no-explicit-any */

const INDIA: LatLng = { lat: 21.5, lng: 79.5 };

export default function ZonePicker({
  center, radius, onCenter,
}: {
  center: LatLng | null;
  radius: number; // metres
  onCenter: (p: LatLng) => void;
}) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<any>(null);
  const circle = useRef<any>(null);
  const leaflet = useRef<any>(null);
  const cb = useRef(onCenter);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    cb.current = onCenter;
  });

  useEffect(() => {
    let dead = false;
    import('leaflet').then((mod) => {
      if (dead || !el.current) return;
      const L = mod.default;
      const m = L.map(el.current, { scrollWheelZoom: true }).setView([INDIA.lat, INDIA.lng], 5);
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; OpenStreetMap contributors' }).addTo(m);
      m.on('click', (e: any) => cb.current({ lat: e.latlng.lat, lng: e.latlng.lng }));
      leaflet.current = L;
      map.current = m;
      setReady(true);
    });
    return () => {
      dead = true;
      map.current?.remove();
      map.current = null;
      circle.current = null;
    };
  }, []);

  // draw the zone and bring it into view
  useEffect(() => {
    const L = leaflet.current;
    if (!ready || !L || !center) return;
    if (!circle.current) {
      circle.current = L.circle([center.lat, center.lng], { radius, color: '#111111', weight: 2, fillColor: '#111111', fillOpacity: 0.08 }).addTo(map.current);
    } else {
      circle.current.setLatLng([center.lat, center.lng]);
      circle.current.setRadius(radius);
    }
    map.current.fitBounds(circle.current.getBounds(), { padding: [30, 30], maxZoom: 15 });
  }, [center, radius, ready]);

  return <div ref={el} className="map picker" />;
}
