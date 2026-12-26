import React, { useEffect, useMemo, useState } from 'react';
import {
  Circle,
  MapContainer,
  Marker,
  Polygon,
  TileLayer,
  useMap,
} from 'react-leaflet';
import L from 'leaflet';
import { LocateFixed, AlertTriangle } from 'lucide-react';
import { ActiveRole, Coordinates, MatchParticipant } from '../../types/game';
import { distanceMeters, moveCoordinate } from '../../utils/geo';

interface PuneMapProps {
  center: Coordinates;
  zoneRadius: number;
  participants: MatchParticipant[];
  humanId: string;
  humanRole: ActiveRole;
  nowMs: number;
  lastScanAt: number | null;
  lastScanRadius: number;
  recenterSignal: number;
  onRecenter: () => void;
}

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

function escapeHtml(raw: string): string {
  return String(raw)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function safeHexColor(color: string, fallback = '#1cb0f6'): string {
  return HEX_COLOR_RE.test(color) ? color : fallback;
}

function buildPeekoDivIcon(
  isHuman: boolean,
  role: ActiveRole,
  cloaked: boolean,
  color: string,
  label: string
) {
  const opacity = cloaked ? '0.45' : '1';
  const badgeColor = role === 'seeker' ? '#ff4b4b' : '#58cc02';
  const safeColor = safeHexColor(color);
  const safeLabel = escapeHtml(label);
  const ring = isHuman
    ? `<circle cx="24" cy="24" r="21" fill="none" stroke="${badgeColor}" stroke-width="3" />`
    : '';
  const eyes = cloaked
    ? `<path d="M16 21L20 22.5L16 24" stroke="#174d1b" stroke-width="2" stroke-linecap="round"/><path d="M32 21L28 22.5L32 24" stroke="#174d1b" stroke-width="2" stroke-linecap="round"/>`
    : `<circle cx="19" cy="22" r="2.6" fill="#174d1b"/><circle cx="29" cy="22" r="2.6" fill="#174d1b"/><circle cx="18" cy="21" r="0.9" fill="#fff"/><circle cx="28" cy="21" r="0.9" fill="#fff"/>`;

  const svg = `
    <div style="display:flex;flex-direction:column;align-items:center;opacity:${opacity};transform:translate(-50%,-50%);">
      <svg width="46" height="46" viewBox="0 0 48 48" xmlns="http://www.w3.org/2000/svg">
        ${ring}
        <circle cx="24" cy="24" r="18" fill="${isHuman ? '#ffffff' : safeColor}" stroke="#ffffff" stroke-width="2.5"/>
        <path d="M24 10C16 10 11 15 11 22V33C11 35 13 36 14.8 34.8C16.2 33.8 18 33.8 19.4 34.8C20.8 35.8 22.8 35.8 24.2 34.8C25.6 33.8 27.4 33.8 28.8 34.8C30.4 35.8 32.6 35.8 34.2 34.8C36 33.8 37 34.8 37 33V22C37 15 32 10 24 10Z" fill="#ffffff"/>
        <path d="M24 11C22.5 7.5 25 4 29 4C29.4 7.2 26.8 10.5 24 11Z" fill="${role === 'seeker' ? '#ff4b4b' : '#58cc02'}"/>
        ${eyes}
      </svg>
      <span style="margin-top:-4px;background:${isHuman ? badgeColor : '#4b4b4b'};color:#fff;font-family:Nunito,sans-serif;font-weight:900;font-size:10px;padding:1px 6px;border-radius:999px;white-space:nowrap;box-shadow:0 2px 4px rgba(0,0,0,0.2);">
        ${safeLabel}
      </span>
    </div>
  `;

  return L.divIcon({
    className: 'peeko-map-marker',
    html: svg,
    iconSize: [46, 56],
    iconAnchor: [23, 28],
  });
}

const MapController: React.FC<{
  humanCoords: Coordinates | undefined;
  recenterSignal: number;
}> = ({ humanCoords, recenterSignal }) => {
  const map = useMap();

  useEffect(() => {
    const timer = window.setTimeout(() => {
      map.invalidateSize();
    }, 150);
    const onResize = () => map.invalidateSize();
    window.addEventListener('resize', onResize);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('resize', onResize);
    };
  }, [map]);

  useEffect(() => {
    if (humanCoords && recenterSignal > 0) {
      map.panTo([humanCoords.lat, humanCoords.lng], { animate: true });
    }
  }, [humanCoords, recenterSignal, map]);

  return null;
};

export const PuneMap: React.FC<PuneMapProps> = ({
  center,
  zoneRadius,
  participants,
  humanId,
  humanRole,
  nowMs,
  lastScanAt,
  lastScanRadius,
  recenterSignal,
  onRecenter,
}) => {
  const [tileError, setTileError] = useState(false);

  const human = participants.find((p) => p.id === humanId);
  const scanPulseActive = lastScanAt !== null && nowMs - lastScanAt < 2600;

  // Inverted polygon (local arena bounds minus safe-zone circle) to shade the danger zone light red
  const dangerZonePositions = useMemo(() => {
    const pad = 2; // ~220km around center, avoids Leaflet 180-deg world-wrap clipping
    const outer: [number, number][] = [
      [center.lat - pad, center.lng - pad],
      [center.lat + pad, center.lng - pad],
      [center.lat + pad, center.lng + pad],
      [center.lat - pad, center.lng + pad],
    ];
    const hole: [number, number][] = [];
    const steps = 64;
    const safeR = Math.max(1, zoneRadius);
    for (let i = 0; i < steps; i++) {
      const pt = moveCoordinate(center, safeR, (i * 360) / steps);
      hole.push([pt.lat, pt.lng]);
    }
    return [outer, hole];
  }, [center, zoneRadius]);

  // Enforce fair visibility rules:
  // - Always show human
  // - If human is Seeker: only show uncloaked hiders if scanned (detectedUntil > nowMs) OR within close 40m visual range
  // - If human is Hider: show fellow hiders and show seeker when seeker is within 180m or scanned
  const visibleParticipants = useMemo(() => {
    return participants.filter((p) => {
      if (!p.alive) return false;
      if (p.id === humanId) return true;
      if (humanRole === 'seeker') {
        if (p.cloakedUntil > nowMs) return false;
        if (p.detectedUntil > nowMs) return true;
        if (human && distanceMeters(human, p) <= 40) return true;
        return false;
      }
      // Human is Hider
      if (p.role === 'hider') return true;
      if (human && distanceMeters(human, p) <= 200) return true;
      return false;
    });
  }, [participants, humanId, humanRole, nowMs, human]);

  return (
    <div className="relative w-full h-full">
      <MapContainer
        center={[center.lat, center.lng]}
        zoom={16}
        zoomControl={false}
        attributionControl={false}
        className="w-full h-full z-0"
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          eventHandlers={{
            tileerror: () => setTileError(true),
          }}
        />

        <MapController
          humanCoords={human ? { lat: human.lat, lng: human.lng } : center}
          recenterSignal={recenterSignal}
        />

        {/* Danger Zone Overlay (light red outside safe zone) */}
        <Polygon
          positions={dangerZonePositions}
          pathOptions={{
            stroke: false,
            fillColor: '#ff4b4b',
            fillOpacity: 0.22,
          }}
          interactive={false}
        />

        {/* Shrinking Safe Zone Circle */}
        <Circle
          center={[center.lat, center.lng]}
          radius={zoneRadius}
          pathOptions={{
            color: '#58cc02',
            weight: 4,
            fillColor: '#58cc02',
            fillOpacity: 0.08,
            dashArray: '8 6',
          }}
        />

        {/* Radar Scan Circle when Seeker scans */}
        {scanPulseActive && human && (
          <Circle
            center={[human.lat, human.lng]}
            radius={lastScanRadius}
            pathOptions={{
              color: '#1cb0f6',
              weight: 3,
              fillColor: '#1cb0f6',
              fillOpacity: 0.14,
            }}
          />
        )}

        {/* Participant Markers */}
        {visibleParticipants.map((p) => {
          const isCloaked = p.cloakedUntil > nowMs;
          const label = p.isHuman
            ? p.role === 'seeker'
              ? 'You (Seeker)'
              : isCloaked
                ? 'Cloaked'
                : 'You'
            : p.role === 'seeker'
              ? 'Seeker'
              : p.name;

          return (
            <Marker
              key={p.id}
              position={[p.lat, p.lng]}
              icon={buildPeekoDivIcon(
                p.isHuman,
                p.role,
                isCloaked,
                p.avatarColor,
                label
              )}
            />
          );
        })}
      </MapContainer>

      {/* Tile Loading Fallback Notice */}
      {tileError && (
        <div className="absolute top-28 left-4 right-4 z-[450] bg-[#fff4e5]/95 border-2 border-[#ff9600] rounded-2xl px-3 py-2 flex items-center gap-2 text-xs font-extrabold text-[#9a5700]">
          <AlertTriangle size={16} className="shrink-0 text-[#ff9600]" />
          <span>
            Map tiles unavailable offline — Pune coordinates & zone radar still
            active.
          </span>
        </div>
      )}

      {/* Floating Recentre Button */}
      <button
        type="button"
        onClick={onRecenter}
        aria-label="Recentre map on player"
        className="absolute right-3 bottom-[164px] z-[450] w-11 h-11 rounded-2xl bg-white border-2 border-[#e5e5e5] border-b-[4px] flex items-center justify-center text-[#1cb0f6] shadow-md active:translate-y-[2px] cursor-pointer"
      >
        <LocateFixed size={20} strokeWidth={2.5} />
      </button>
    </div>
  );
};
