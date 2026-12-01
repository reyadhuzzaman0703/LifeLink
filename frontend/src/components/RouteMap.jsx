
import { useEffect, useState } from "react";
import {
  MapContainer,
  TileLayer,
  Marker,
  CircleMarker,
  Polyline,
  Popup,
  useMap,
  useMapEvents,
} from "react-leaflet";
import L from "leaflet";
import markerIcon from "leaflet/dist/images/marker-icon.png";
import markerIcon2x from "leaflet/dist/images/marker-icon-2x.png";
import markerShadow from "leaflet/dist/images/marker-shadow.png";

import "leaflet/dist/leaflet.css";

L.Icon.Default.mergeOptions({
  iconUrl: markerIcon,
  iconRetinaUrl: markerIcon2x,
  shadowUrl: markerShadow,
});

const defaultCenter = [23.8103, 90.4125];

function MapController({ userLocation, destination, isExpanded, onMapClick }) {
  const map = useMap();

  useEffect(() => {
    const timer = setTimeout(() => {
      map.invalidateSize();
    }, 150);
    return () => clearTimeout(timer);
  }, [map, isExpanded]);

  useMapEvents({
    click(event) {
      if (onMapClick) {
        onMapClick({
          latitude: event.latlng.lat,
          longitude: event.latlng.lng,
        });
      }
    },
    dblclick(event) {
      if (onMapClick) {
        onMapClick({
          latitude: event.latlng.lat,
          longitude: event.latlng.lng,
        });
      }
    },
  });

  useEffect(() => {
    if (userLocation) {
      map.flyTo(
        [userLocation.latitude, userLocation.longitude],
        16,
        {
          duration: 1.2,
        }
      );
    }
  }, [map, userLocation]);

  useEffect(() => {
    if (destination && userLocation) {
      map.fitBounds(
        [
          [
            userLocation.latitude,
            userLocation.longitude,
          ],
          [
            destination.latitude,
            destination.longitude,
          ],
        ],
        {
          padding: [40, 40],
          maxZoom: 16,
        }
      );
    }
  }, [map, userLocation, destination]);

  return null;
}

function RouteMap({
  userLocation,
  destination = null,
  routeCoordinates = [],
  onMapClick = null,
}) {
  const [isExpanded, setIsExpanded] = useState(false);

  const start = userLocation
    ? [
        userLocation.latitude,
        userLocation.longitude,
      ]
    : defaultCenter;

  const end = destination
    ? [
        destination.latitude,
        destination.longitude,
      ]
    : null;

  const routePositions = routeCoordinates.map(
    ([longitude, latitude]) => [
      latitude,
      longitude,
    ]
  );

  return (
    <div
      style={
        isExpanded
          ? {
              position: "fixed",
              inset: "20px",
              zIndex: 1200,
              borderRadius: "16px",
              overflow: "hidden",
              border: "1px solid #dc2626",
              boxShadow: "0 24px 60px rgba(0, 0, 0, 0.8)",
              background: "#111111",
            }
          : {
              position: "relative",
              width: "100%",
              height: "100%",
            }
      }
    >
      <button
        type="button"
        onClick={() => setIsExpanded((prev) => !prev)}
        title={isExpanded ? "Restore map" : "Expand map"}
        aria-label={isExpanded ? "Restore map" : "Expand map"}
        style={{
          position: "absolute",
          top: "10px",
          right: "10px",
          zIndex: 1000,
          padding: "6px 10px",
          background: "rgba(24, 24, 24, 0.9)",
          color: "#ffffff",
          border: "1px solid #444444",
          borderRadius: "8px",
          fontSize: "12px",
          fontWeight: 600,
          cursor: "pointer",
        }}
      >
        {isExpanded ? "⤡ Shrink" : "⤢ Expand"}
      </button>

      <MapContainer
        center={start}
        zoom={userLocation ? 16 : 12}
        scrollWheelZoom
        className="lifelink-leaflet-map"
        style={{ width: "100%", height: "100%" }}
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />

        <MapController
          userLocation={userLocation}
          destination={destination}
          isExpanded={isExpanded}
          onMapClick={onMapClick}
        />

      {userLocation && (
        <CircleMarker
          center={start}
          radius={10}
          pathOptions={{
            color: "#ffffff",
            fillColor: "#2563eb",
            fillOpacity: 1,
            weight: 4,
          }}
        >
          <Popup>
            <strong>You are here</strong>
            <br />
            Your current device location
          </Popup>
        </CircleMarker>
      )}

      {destination && (
        <Marker position={end}>
          <Popup>Hospital / Request Location</Popup>
        </Marker>
      )}

      {routePositions.length > 0 && (
        <Polyline
          positions={routePositions}
          pathOptions={{
            color: "#2563eb",
            weight: 6,
            opacity: 0.85,
          }}
        />
      )}
      </MapContainer>
    </div>
  );
}

export default RouteMap;
