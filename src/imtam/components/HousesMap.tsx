import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { LocateFixed, MapPin, Search, X } from "lucide-react";
import { House } from "../types";
import { loadMapsApi } from "./LocationPickerMap";
import { T } from "../strings";
import { inMapArea, type MapArea } from "../uxRules";

interface Props {
  houses: House[];
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  className?: string;
  area: MapArea | null;
  onAreaChange: (area: MapArea | null) => void;
}

const GREEN = "#008000";

function priceLabel(p: number) {
  return p >= 10000 ? `${Math.round(p / 1000) / 10}만` : `${p.toLocaleString("ko-KR")}원`;
}

function pinIcon(g: any, label: string, active: boolean) {
  const w = Math.max(44, label.length * 9 + 20);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="34"><rect x="1" y="1" rx="13" ry="13" width="${w - 2}" height="26" fill="${active ? GREEN : "#fff"}" stroke="${GREEN}" stroke-width="2"/><path d="M${w / 2 - 5} 27 L${w / 2} 33 L${w / 2 + 5} 27 Z" fill="${active ? GREEN : "#fff"}" stroke="${GREEN}" stroke-width="2"/><text x="${w / 2}" y="18.5" text-anchor="middle" font-family="sans-serif" font-size="13" font-weight="800" fill="${active ? "#fff" : GREEN}">${label}</text></svg>`;
  return {
    url: "data:image/svg+xml;charset=UTF-8," + encodeURIComponent(svg),
    scaledSize: new g.Size(w, 34),
    anchor: new g.Point(w / 2, 34),
  };
}

const HousesMap: React.FC<Props> = ({ houses, selectedId, onSelect, className, area, onAreaChange }) => {
  const elRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<any>(null);
  const markersRef = useRef<Map<string, any>>(new Map());
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;
  const housesRef = useRef(houses);
  housesRef.current = houses;
  const suppressMove = useRef(true);
  const fitted = useRef(false);
  const [moved, setMoved] = useState(false);
  const [visibleCount, setVisibleCount] = useState(0);
  const [locationHint, setLocationHint] = useState(false);
  const [locating, setLocating] = useState(false);
  const [locationControl, setLocationControl] = useState<HTMLDivElement | null>(null);
  const readArea = (): MapArea | null => {
    const bounds = mapRef.current?.getBounds();
    if (!bounds) return null;
    return { north: bounds.getNorthEast().lat(), east: bounds.getNorthEast().lng(), south: bounds.getSouthWest().lat(), west: bounds.getSouthWest().lng() };
  };
  const countVisible = () => {
    const bounds = readArea();
    setVisibleCount(bounds ? housesRef.current.filter(h => inMapArea(h, bounds)).length : 0);
  };
  const [ready, setReady] = useState(false);
  const [loadError, setLoadError] = useState(false);

  useEffect(() => {
    let cancelled = false;
    loadMapsApi()
      .then(() => {
        if (cancelled || !elRef.current) return;
        const g = (window as any).google.maps;
        mapRef.current = new g.Map(elRef.current, {
          center: { lat: 37.5665, lng: 126.978 },
          zoom: 11,
          clickableIcons: false,
          mapTypeControl: false,
          streetViewControl: false,
          fullscreenControl: false,
          gestureHandling: "greedy",
          cameraControl: false,
          zoomControl: true,
          zoomControlOptions: { position: g.ControlPosition.RIGHT_BOTTOM },
        });
        // Use the Maps control stack so its native zoom buttons sit above ours.
        const control = document.createElement("div");
        control.className = "mr-3 mb-36 md:mb-3";
        (control as HTMLDivElement & { index: number }).index = 1;
        mapRef.current.controls[g.ControlPosition.RIGHT_BOTTOM].push(control);
        setLocationControl(control);
        mapRef.current.addListener("click", () => onSelectRef.current(null));
        const map = mapRef.current;
        map.addListener("dragstart", () => { suppressMove.current = false; setMoved(true); });
        map.addListener("zoom_changed", () => { if (!suppressMove.current) setMoved(true); });
        map.addListener("idle", () => { suppressMove.current = false; countVisible(); });
        setReady(true);
      })
      .catch(() => setLoadError(true));
    return () => {
      cancelled = true;
      const g = (window as any).google?.maps;
      if (mapRef.current) {
        g?.event.clearInstanceListeners(mapRef.current);
        mapRef.current.controls[g.ControlPosition.RIGHT_BOTTOM].clear();
      }
      markersRef.current.forEach(m => m.setMap(null));
    };
  }, []);

  // 매물 목록이 바뀌면 핀 다시 그리고 화면 맞추기
  useEffect(() => {
    if (!ready) return;
    const g = (window as any).google.maps;
    const map = mapRef.current;
    markersRef.current.forEach((m) => m.setMap(null));
    markersRef.current.clear();
    const bounds = new g.LatLngBounds();
    let count = 0;
    houses.forEach((h) => {
      if (typeof h.lat !== "number" || typeof h.lng !== "number") return;
      const marker = new g.Marker({
        position: { lat: h.lat, lng: h.lng },
        map,
        icon: pinIcon(g, priceLabel(h.pricePerVisit), h.id === selectedId),
        title: h.title,
      });
      marker.addListener("click", () => onSelectRef.current(h.id));
      markersRef.current.set(h.id, marker);
      bounds.extend({ lat: h.lat, lng: h.lng });
      count++;
    });
    if (!fitted.current && count > 0) {
      fitted.current = true;
      suppressMove.current = true;
    if (count === 1) {
      map.setCenter(bounds.getCenter());
      map.setZoom(15);
    } else if (count > 1) {
      map.fitBounds(bounds, 48);
    }
    }
    countVisible();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, houses]);

  // 선택된 핀 강조
  useEffect(() => {
    if (!ready) return;
    const g = (window as any).google.maps;
    houses.forEach((h) => {
      const m = markersRef.current.get(h.id);
      if (!m) return;
      const active = h.id === selectedId;
      m.setIcon(pinIcon(g, priceLabel(h.pricePerVisit), active));
      m.setZIndex(active ? 1000 : undefined);
      if (active) { suppressMove.current = true; mapRef.current.panTo(m.getPosition()); }
    });
  }, [ready, selectedId, houses]);

  if (loadError) {
    return (
      <div className={`flex items-center justify-center text-xs font-bold text-neutral-500 bg-neutral-100 ${className ?? ""}`}>
        {T.map.loadError}
      </div>
    );
  }
  const locate = () => {
    setLocationHint(false);
    if (!navigator.geolocation) { setLocationHint(true); return; }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(position => {
      setLocating(false);
      mapRef.current?.setCenter({ lat: position.coords.latitude, lng: position.coords.longitude });
      mapRef.current?.setZoom(14);
      setMoved(true);
    }, () => { setLocating(false); setLocationHint(true); }, { timeout: 10000, maximumAge: 60000 });
  };
  const focusClass = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#008000]";
  const buttonClass = `inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-neutral-300 bg-white px-4 text-xs font-bold text-[#008000] cursor-pointer disabled:opacity-50 ${focusClass}`;
  return (
    <div className={`relative bg-neutral-100 ${className ?? ""}`}>
      <div ref={elRef} className="absolute inset-0" />
      <div className="absolute top-3 left-1/2 -translate-x-1/2 flex flex-col items-center gap-2 w-max max-w-[calc(100%-24px)]">
        {moved && <button type="button" aria-label={T.map.searchArea} className={buttonClass} onClick={() => { const bounds = readArea(); if (bounds) { onSelectRef.current(null); onAreaChange(bounds); setMoved(false); } }}><Search className="size-4 shrink-0" aria-hidden="true" />{T.map.searchArea}</button>}
        {area && <button type="button" aria-label={T.map.clearArea} className={buttonClass} onClick={() => { onAreaChange(null); setMoved(false); }}>{T.map.clearArea}<X className="size-4 shrink-0" aria-hidden="true" /></button>}
        {area && houses.length === 0 && <p role="status" className="rounded-[10px] bg-white p-3 text-xs text-neutral-600">{T.map.emptyArea}</p>}
        {locationHint && <p role="status" className="rounded-[10px] bg-white p-3 text-xs text-neutral-600">{T.map.locationHint}</p>}
      </div>
      <span className="absolute bottom-36 md:bottom-3 left-3 inline-flex items-center gap-1.5 rounded-full border border-neutral-300 bg-white px-3 py-2 text-xs font-bold text-neutral-600" aria-live="polite"><MapPin className="size-4 shrink-0 text-[#008000]" aria-hidden="true" />{T.map.count(visibleCount)}</span>
      {locationControl && createPortal(
        <button type="button" aria-label={T.map.myLocation} title={T.map.myLocation} aria-busy={locating} disabled={!ready || locating} className={`flex size-11 items-center justify-center rounded-full border border-neutral-300 bg-white text-[#008000] cursor-pointer disabled:cursor-wait disabled:opacity-50 ${focusClass}`} onClick={locate}>
          <LocateFixed className={`size-5 ${locating ? "motion-safe:animate-spin" : ""}`} aria-hidden="true" />
        </button>,
        locationControl,
      )}
    </div>
  );
};

export default HousesMap;
