
import { useEffect, useState } from "react";
import L from "leaflet";
import {
  MapContainer,
  TileLayer,
  Marker,
  useMap,
  useMapEvents,
} from "react-leaflet";

import markerIcon from "leaflet/dist/images/marker-icon.png";
import markerIcon2x from "leaflet/dist/images/marker-icon-2x.png";
import markerShadow from "leaflet/dist/images/marker-shadow.png";

import "./HospitalLocationPicker.css";

L.Icon.Default.mergeOptions({
  iconUrl: markerIcon,
  iconRetinaUrl: markerIcon2x,
  shadowUrl: markerShadow,
});

const defaultPosition = [23.8103, 90.4125];

function MapClickHandler({ onSelect }) {
  useMapEvents({
    click(event) {
      onSelect({
        latitude: event.latlng.lat,
        longitude: event.latlng.lng,
      });
    },
    dblclick(event) {
      onSelect({
        latitude: event.latlng.lat,
        longitude: event.latlng.lng,
      });
    },
  });

  return null;
}

function MapCenterUpdater({ position, isExpanded }) {
  const map = useMap();

  useEffect(() => {
    const timer = setTimeout(() => {
      map.invalidateSize();
    }, 150);
    return () => clearTimeout(timer);
  }, [map, isExpanded]);

  useEffect(() => {
    if (position) {
      map.setView(
        [position.latitude, position.longitude],
        16
      );
    }
  }, [position, map]);

  return null;
}

function HospitalLocationPicker({
  initialPosition = null,
  onChange,
}) {
  const [selectedPosition, setSelectedPosition] =
    useState(initialPosition);
  const [isExpanded, setIsExpanded] = useState(false);
  const [locating, setLocating] = useState(false);

  useEffect(() => {
    setSelectedPosition(initialPosition);
  }, [initialPosition]);

  const handleSelect = (position) => {
    setSelectedPosition(position);
    onChange?.(position);
  };

  const handleManualDetect = () => {
    if (!navigator.geolocation) return;
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        handleSelect({
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
        });
        setLocating(false);
      },
      () => {
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
    );
  };

  const markerPosition = selectedPosition
    ? [
        selectedPosition.latitude,
        selectedPosition.longitude,
      ]
    : null;

  return (
    <div className="hospital-location-picker">
      <div className="hospital-location-picker-heading">
        <div>
          <h3>Select Hospital Location</h3>
          <p>
            Click or double-tap on the map, or use Manual Selection to detect
            your location.
          </p>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
          <button
            type="button"
            onClick={handleManualDetect}
            disabled={locating}
            style={{
              padding: "6px 12px",
              background: "#252525",
              color: "#ffffff",
              border: "1px solid #444444",
              borderRadius: "8px",
              fontSize: "12px",
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            {locating ? "Detecting..." : "📍 Manual Selection (My Location)"}
          </button>

          {selectedPosition && (
            <span className="location-selected-badge">
              Location Selected
            </span>
          )}
        </div>
      </div>

      <div
        className="hospital-location-map"
        style={
          isExpanded
            ? {
                position: "fixed",
                inset: "20px",
                zIndex: 1200,
                height: "auto",
                borderRadius: "16px",
                overflow: "hidden",
                border: "1px solid #dc2626",
                boxShadow: "0 24px 60px rgba(0, 0, 0, 0.8)",
                background: "#111111",
              }
            : { position: "relative" }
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
          center={markerPosition || defaultPosition}
          zoom={markerPosition ? 16 : 12}
          scrollWheelZoom
        >
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />

          <MapClickHandler onSelect={handleSelect} />

          <MapCenterUpdater
            position={selectedPosition}
            isExpanded={isExpanded}
          />

          {markerPosition && (
            <Marker
              position={markerPosition}
              draggable
              eventHandlers={{
                dragend(event) {
                  const marker = event.target;
                  const position = marker.getLatLng();

                  handleSelect({
                    latitude: position.lat,
                    longitude: position.lng,
                  });
                },
              }}
            />
          )}
        </MapContainer>
      </div>

      {selectedPosition ? (
        <div className="hospital-location-coordinates">
          <div>
            <span>Latitude</span>
            <strong>
              {selectedPosition.latitude.toFixed(6)}
            </strong>
          </div>

          <div>
            <span>Longitude</span>
            <strong>
              {selectedPosition.longitude.toFixed(6)}
            </strong>
          </div>
        </div>
      ) : (
        <p className="hospital-location-hint">
          Select the exact hospital position on the map.
        </p>
      )}
    </div>
  );
}

export default HospitalLocationPicker;
