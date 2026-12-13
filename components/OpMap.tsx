'use client';
// Live map of one operation: incidents, units, people, blocked routes.
// Real map tiles from OpenStreetMap (no key). If tiles cannot load, the
// markers still show on a plain background.
import { placeName } from '@/lib/place';
import 'leaflet/dist/leaflet.css';
import { useEffect, useRef, useState } from 'react';
import { needText } from '@/lib/phrases';
import type { Incident, LatLng, Snapshot, UnitKind } from '@/lib/types';

export const UNIT_ICON: Record<UnitKind, string> = { team: 'TM', boat: 'BT', ambulance: 'AM', airlift: 'HL', fire: 'FE', supply: 'SP' };

/* eslint-disable @typescript-eslint/no-explicit-any */

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

function incidentTip(i: Incident, snap: Snapshot) {
  const f = i.fields;
  const counts = [f.people != null && `${f.people} people`, f.families != null && `${f.families} families`, f.critical != null && `${f.critical} critical`].filter(Boolean).join(', ');
  const needs = f.needs.map((n) => needText(n, f.qty[n], 'en')).join(', ');
  // who asked, and their own words
  const said = snap.reports.filter((r) => i.reportIds.includes(r.id)).slice(-3)
    .map((r) => `<br><i>${esc(r.from)}:</i> “${esc(r.transcript.length > 90 ? r.transcript.slice(0, 90) + '…' : r.transcript)}”`).join('');
  return `<b>${esc(i.title)}</b><br>P${i.priority} · ${esc(placeName(i))}${counts ? `<br>${counts}` : ''}${needs ? `<br><b>Needs:</b> ${esc(needs)}` : ''}${said}<br><small>${i.located ? `${i.loc.lat.toFixed(4)}, ${i.loc.lng.toFixed(4)} · ` : ''}${i.reportIds.length} report${i.reportIds.length > 1 ? 's' : ''}</small>`;
}

/** `onPick`: when set, the next click on the map reports its position (used to move the zone). */
export default function OpMap({ snap, onPick, draft }: { snap: Snapshot; onPick?: (p: LatLng) => void; draft?: LatLng[] }) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<any>(null);
  const layer = useRef<any>(null);
  const leaflet = useRef<any>(null);
  const zone = useRef<any>(null);
  const fitted = useRef('');
  const pick = useRef(onPick);
  useEffect(() => {
    pick.current = onPick;
  });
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
      zone.current = L.layerGroup().addTo(m);
      layer.current = L.layerGroup().addTo(m);
      m.on('click', (e: any) => pick.current?.({ lat: e.latlng.lat, lng: e.latlng.lng }));
      leaflet.current = L;
      map.current = m;
      setReady(true);
    });
    return () => {
      dead = true;
      map.current?.remove();
      map.current = null;
      drawn.current = '';
      fitted.current = '';
      setReady(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [snap.code]);

  // keep the zone circle in step with the operation
  useEffect(() => {
    if (!ready || !zone.current) return;
    const L = leaflet.current;
    const style = { color: '#111111', weight: 1.5, dashArray: '6 6', fillColor: '#111111', fillOpacity: 0.04, interactive: false };
    zone.current.clearLayers();
    const shape = snap.zone.polygon
      ? L.polygon(snap.zone.polygon.map((p) => [p.lat, p.lng]), style).addTo(zone.current)
      : L.circle([snap.zone.center.lat, snap.zone.center.lng], { ...style, radius: snap.zone.radius }).addTo(zone.current);
    // show the whole zone whenever it is new or has changed
    const sig = JSON.stringify(snap.zone);
    if (fitted.current !== sig) {
      fitted.current = sig;
      map.current.fitBounds(shape.getBounds(), { padding: [18, 18] });
    }
    // a polygon being drawn: its outline so far and each point
    if (draft?.length) {
      L.polyline(draft.map((p) => [p.lat, p.lng]), { color: '#d92d20', weight: 2 }).addTo(zone.current);
      for (const p of draft) L.circleMarker([p.lat, p.lng], { radius: 4, color: '#d92d20', fillColor: '#fff', fillOpacity: 1, weight: 2, interactive: false }).addTo(zone.current);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [JSON.stringify(snap.zone), JSON.stringify(draft ?? null), ready]);

  // redraw markers only when something on the map has changed
  useEffect(() => {
    const L = leaflet.current;
    if (!ready || !L || !layer.current) return;
    const signature = JSON.stringify([snap.incidents, snap.units, snap.places, snap.reports.length, snap.members.map((m) => [m.name, m.pos])]);
    if (signature === drawn.current) return;
    drawn.current = signature;
    const g = layer.current;
    g.clearLayers();
    const icon = (html: string, cls: string, size: number) =>
      L.divIcon({ html, className: `mk ${cls}`, iconSize: [size, size], iconAnchor: [size / 2, size / 2] });

    // places with something open stand out; a name without a position is drawn as a guess
    const busy = new Map<string, number>();
    for (const i of snap.incidents)
      if (i.status === 'open' && !i.dupOf && i.fields.landmark) busy.set(i.fields.landmark, Math.min(i.priority, busy.get(i.fields.landmark) ?? 4));

    for (const p of snap.places) {
      const guess = p.source === 'heard';
      const open = busy.get(p.name);
      L.marker([p.at.lat, p.at.lng], { icon: icon(p.state === 'blocked' ? '✕' : '', `place ${p.state}${guess ? ' guess' : ''}${open ? ` busy p${open}` : ''}`, p.state === 'blocked' ? 20 : guess || open ? 16 : 10), interactive: true, zIndexOffset: -500 })
        .bindTooltip(esc(p.name) + (guess ? ' <i>approximate</i>' : ''), { permanent: p.source !== 'map' || !!open, direction: 'bottom', className: `place-label ${p.state}`, offset: [0, 4] })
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
        .bindTooltip(incidentTip(i, snap), { direction: 'top', offset: [0, -12], className: 'inc-tip' })
        .addTo(g);
    }

    for (const u of snap.units) {
      L.marker([u.pos.lat, u.pos.lng], { icon: icon(UNIT_ICON[u.kind], `unit s-${u.status.replace(/ /g, '-')}`, 28), zIndexOffset: 300 })
        .bindTooltip(`${esc(u.name)} — ${u.status}`, { direction: 'top', offset: [0, -12] })
        .addTo(g);
    }
  }, [snap, ready]);

  // The class that changes sits on a wrapper: Leaflet adds its own classes to
  // the map element, and React would wipe them if this element's class changed.
  return (
    <div className={onPick ? 'mapwrap picking' : 'mapwrap'}>
      <div ref={el} className="map" />
    </div>
  );
}
