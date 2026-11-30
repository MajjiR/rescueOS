'use client';
// Live map of one operation: incidents, units, people, blocked routes.
// Real map tiles from OpenStreetMap (no key). If tiles cannot load, the
// markers still show on a plain background.
import 'leaflet/dist/leaflet.css';
import { useEffect, useRef, useState } from 'react';
import { needText } from '@/lib/phrases';
import type { Incident, Snapshot, UnitKind } from '@/lib/types';

export const UNIT_ICON: Record<UnitKind, string> = { team: 'TM', boat: 'BT', ambulance: 'AM', airlift: 'HL', fire: 'FE', supply: 'SP' };

/* eslint-disable @typescript-eslint/no-explicit-any */

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

function incidentTip(i: Incident) {
  const f = i.fields;
  const counts = [f.people != null && `${f.people} people`, f.families != null && `${f.families} families`, f.critical != null && `${f.critical} critical`].filter(Boolean).join(', ');
  const needs = f.needs.map((n) => needText(n, f.qty[n], 'en')).join(', ');
  return `<b>P${i.priority} · ${esc(f.landmark ?? 'GPS position')}</b>${counts ? `<br>${counts}` : ''}${needs ? `<br>${esc(needs)}` : ''}<br><small>${i.loc.lat.toFixed(4)}, ${i.loc.lng.toFixed(4)}</small>`;
}

export default function OpMap({ snap }: { snap: Snapshot }) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<any>(null);
  const layer = useRef<any>(null);
  const leaflet = useRef<any>(null);
  const drawn = useRef('');
  const [ready, setReady] = useState(false);

  // create the map once per operation
  useEffect(() => {
    let dead = false;
    import('leaflet').then((mod) => {
      if (dead || !el.current) return;
      const L = mod.default;
      const m = L.map(el.current, { zoomControl: true, scrollWheelZoom: false }).setView([snap.center.lat, snap.center.lng], snap.zoom);
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '&copy; OpenStreetMap contributors',
      }).addTo(m);
      layer.current = L.layerGroup().addTo(m);
      leaflet.current = L;
      map.current = m;
      setReady(true);
    });
    return () => {
      dead = true;
      map.current?.remove();
      map.current = null;
      drawn.current = '';
      setReady(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [snap.code]);

  // redraw markers only when something on the map has changed
  useEffect(() => {
    const L = leaflet.current;
    if (!ready || !L || !layer.current) return;
    const signature = JSON.stringify([snap.incidents, snap.units, snap.places, snap.members.map((m) => [m.name, m.pos])]);
    if (signature === drawn.current) return;
    drawn.current = signature;
    const g = layer.current;
    g.clearLayers();
    const icon = (html: string, cls: string, size: number) =>
      L.divIcon({ html, className: `mk ${cls}`, iconSize: [size, size], iconAnchor: [size / 2, size / 2] });

    for (const p of snap.places) {
      L.marker([p.at.lat, p.at.lng], { icon: icon(p.state === 'blocked' ? '✕' : '', `place ${p.state}`, p.state === 'blocked' ? 20 : 10), interactive: true, zIndexOffset: -500 })
        .bindTooltip(esc(p.name), { permanent: true, direction: 'bottom', className: `place-label ${p.state}`, offset: [0, 4] })
        .addTo(g);
    }

    for (const m of snap.members) {
      if (!m.pos) continue;
      L.marker([m.pos.lat, m.pos.lng], { icon: icon('', `person ${m.role}`, 11), zIndexOffset: -200 })
        .bindTooltip(`${esc(m.name)} (${m.role})`, { direction: 'top' })
        .addTo(g);
    }

    for (const d of snap.dispatches) {
      if (d.status === 'done') continue;
      const u = snap.units.find((x) => x.id === d.unitId);
      const i = snap.incidents.find((x) => x.id === d.incidentId);
      if (u && i) L.polyline([[u.pos.lat, u.pos.lng], [i.loc.lat, i.loc.lng]], { color: '#1d4ed8', weight: 2, dashArray: '5 6' }).addTo(g);
    }

    for (const i of snap.incidents) {
      if (i.dupOf) continue;
      const resolved = i.status === 'resolved';
      L.marker([i.loc.lat, i.loc.lng], { icon: icon(resolved ? '✓' : `P${i.priority}`, resolved ? 'inc done' : `inc p${i.priority}`, resolved ? 22 : 30), zIndexOffset: resolved ? 0 : 500 - i.priority * 50 })
        .bindTooltip(incidentTip(i), { direction: 'top', offset: [0, -12] })
        .addTo(g);
    }

    for (const u of snap.units) {
      L.marker([u.pos.lat, u.pos.lng], { icon: icon(UNIT_ICON[u.kind], `unit s-${u.status.replace(/ /g, '-')}`, 28), zIndexOffset: 300 })
        .bindTooltip(`${esc(u.name)} — ${u.status}`, { direction: 'top', offset: [0, -12] })
        .addTo(g);
    }
  }, [snap, ready]);

  return <div ref={el} className="map" />;
}
