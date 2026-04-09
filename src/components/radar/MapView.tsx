'use client';

import React, { useEffect, useRef } from 'react';
import { MapContainer, TileLayer, Marker, Popup, Circle, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Box, Typography, Button } from '@mui/material';
import type { Postcard } from '@/types';
import { formatDistance } from '@/lib/mockData';
import { useLocale } from '@/components/providers/LocaleProvider';

// Fix default marker icon issue in Leaflet + Webpack
const defaultIcon = L.icon({
  iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
  iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
  shadowSize: [41, 41],
});

const userIcon = L.divIcon({
  className: '',
  html: `<div style="
    width:20px;height:20px;
    background:#4A7C59;
    border:3px solid #fff;
    border-radius:50%;
    box-shadow:0 0 0 4px rgba(74,124,89,0.3), 0 2px 8px rgba(0,0,0,0.2);
  "></div>`,
  iconSize: [20, 20],
  iconAnchor: [10, 10],
});

const postcardIcon = L.divIcon({
  className: '',
  html: `<div style="
    width:32px;height:32px;
    background:#C17B50;
    border:3px solid #fff;
    border-radius:50%;
    box-shadow:0 2px 8px rgba(0,0,0,0.25);
    display:flex;align-items:center;justify-content:center;
    font-size:14px;
  ">📮</div>`,
  iconSize: [32, 32],
  iconAnchor: [16, 16],
  popupAnchor: [0, -18],
});

// Auto-fit bounds
function FitBounds({ userLat, userLng, postcards }: { userLat: number; userLng: number; postcards: Postcard[] }) {
  const map = useMap();

  useEffect(() => {
    const points: L.LatLngTuple[] = [
      [userLat, userLng],
      ...postcards.map((p) => [p.lat, p.lng] as L.LatLngTuple),
    ];
    if (points.length > 1) {
      const bounds = L.latLngBounds(points);
      map.fitBounds(bounds, { padding: [40, 40] });
    } else {
      map.setView([userLat, userLng], 15);
    }
  }, [map, userLat, userLng, postcards]);

  return null;
}

interface MapViewProps {
  userLat: number;
  userLng: number;
  postcards: Postcard[];
  radius: number;
  onSelectPostcard: (p: Postcard) => void;
}

export default function MapView({
  userLat,
  userLng,
  postcards,
  radius,
  onSelectPostcard,
}: MapViewProps) {
  const { t } = useLocale();
  return (
    <MapContainer
      center={[userLat, userLng]}
      zoom={15}
      style={{ width: '100%', height: '100%' }}
      zoomControl={false}
    >
      <TileLayer
        attribution='&copy; <a href="https://osm.org/copyright">OpenStreetMap</a>'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />

      <FitBounds userLat={userLat} userLng={userLng} postcards={postcards} />

      {/* User Location */}
      <Marker position={[userLat, userLng]} icon={userIcon}>
        <Popup>
          <Typography variant="body2" fontWeight={600}>
            {t('radar.my_location')}
          </Typography>
        </Popup>
      </Marker>

      {/* Radius Circle */}
      <Circle
        center={[userLat, userLng]}
        radius={radius}
        pathOptions={{
          color: '#4A7C59',
          fillColor: '#4A7C59',
          fillOpacity: 0.08,
          weight: 2,
          dashArray: '8 4',
        }}
      />

      {/* Postcard Markers */}
      {postcards.map((postcard) => (
        <Marker
          key={postcard.guid}
          position={[postcard.lat, postcard.lng]}
          icon={postcardIcon}
        >
          <Popup>
            <Box sx={{ minWidth: 180, p: 0.5 }}>
              <Typography variant="body2" fontWeight={700} sx={{ mb: 0.5 }}>
                {postcard.name}
              </Typography>
              {postcard.distance_m != null && (
                <Typography variant="caption" color="text.secondary">
                  {t('detail.distance', { distance: formatDistance(postcard.distance_m) })}
                </Typography>
              )}
              <Button
                size="small"
                variant="contained"
                fullWidth
                sx={{
                  mt: 1,
                  fontSize: '0.7rem',
                  bgcolor: '#4A7C59',
                  '&:hover': { bgcolor: '#336B42' },
                }}
                onClick={() => onSelectPostcard(postcard)}
              >
                {t('detail.view_details')}
              </Button>
            </Box>
          </Popup>
        </Marker>
      ))}
    </MapContainer>
  );
}
