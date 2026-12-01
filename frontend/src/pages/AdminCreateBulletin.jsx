import { useEffect, useMemo, useRef, useState } from "react";
import {
  MapContainer,
  TileLayer,
  Marker,
  useMap,
  useMapEvents,
} from "react-leaflet";
import L from "leaflet";
import api from "../services/api";
import "leaflet/dist/leaflet.css";
import "../components/EmergencyBulletin.css";

const BLOOD_GROUPS = ["A+", "A-", "B+", "B-", "O+", "O-", "AB+", "AB-"];
const INITIAL_CENTER = [23.8103, 90.4125];

const hospitalIcon = L.divIcon({
  className: "eb-hospital-marker",
  html: '<div class="eb-hospital-marker-pin"></div>',
  iconSize: [24, 24],
  iconAnchor: [12, 24],
});

function MapController({ position, onPositionChange }) {
  const map = useMap();

  useEffect(() => {
    if (position) {
      map.flyTo(position, 16, { duration: 1 });
    }
  }, [position, map]);

  useMapEvents({
    click(event) {
      onPositionChange([event.latlng.lat, event.latlng.lng]);
    },
  });

  return null;
}

const createHospital = () => ({
  name: "",
  address: "",
  latitude: null,
  longitude: null,
  bloodRequirements: [{ bloodGroup: "O+", requiredUnits: "5" }],
});

const createInitialForm = () => ({
  title: "",
  description: "",
  injuredCount: "1",
  hospitals: [createHospital()],
});

function AdminCreateBulletin({ user, onNavigate }) {
  const [form, setForm] = useState(createInitialForm);
  const [activeHospitalIndex, setActiveHospitalIndex] = useState(0);
  const [suggestions, setSuggestions] = useState([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const skipNextNameSearchRef = useRef(false);
  const skipNextAddressGeocodeRef = useRef(false);

  const isAuthorized = user?.role === "admin";
  const activeHospital =
    form.hospitals[activeHospitalIndex] || form.hospitals[0];

  const activePosition = useMemo(() => {
    if (
      activeHospital &&
      Number.isFinite(activeHospital.latitude) &&
      Number.isFinite(activeHospital.longitude)
    ) {
      return [activeHospital.latitude, activeHospital.longitude];
    }
    return null;
  }, [activeHospital]);

  // 1) Hospital name search suggestions (Photon API)
  useEffect(() => {
    if (!isAuthorized) return;

    if (skipNextNameSearchRef.current) {
      skipNextNameSearchRef.current = false;
      return;
    }

    const query = (activeHospital?.name || "").trim();

    if (query.length < 3) {
      setSuggestions([]);
      setSearchError("");
      setSearching(false);
      return;
    }

    const controller = new AbortController();
    let isActive = true;

    const timer = setTimeout(async () => {
      try {
        setSearching(true);
        setSearchError("");

        const params = new URLSearchParams({
          q: query,
          limit: "10",
          lang: "en",
          lat: "23.8103",
          lon: "90.4125",
          zoom: "6",
          location_bias_scale: "0.2",
        });

        const response = await fetch(
          `https://photon.komoot.io/api/?${params.toString()}`,
          {
            signal: controller.signal,
            headers: { Accept: "application/json" },
          }
        );

        if (!response.ok) {
          throw new Error(`Search service error: ${response.status}`);
        }

        const data = await response.json();
        const results = (data.features || []).filter((feature) => {
          const coordinates = feature.geometry?.coordinates;
          const properties = feature.properties;
          return (
            Array.isArray(coordinates) &&
            coordinates.length === 2 &&
            Number.isFinite(coordinates[0]) &&
            Number.isFinite(coordinates[1]) &&
            properties &&
            (properties.name || properties.street)
          );
        });

        if (isActive) {
          setSuggestions(results);
          if (results.length === 0) {
            setSearchError(
              "No matching places found. Try another hospital name."
            );
          }
        }
      } catch (err) {
        if (err.name !== "AbortError" && isActive) {
          setSuggestions([]);
          setSearchError(
            "Hospital search is temporarily unavailable. Please try again."
          );
        }
      } finally {
        if (isActive) {
          setSearching(false);
        }
      }
    }, 500);

    return () => {
      isActive = false;
      clearTimeout(timer);
      controller.abort();
    };
  }, [activeHospital?.name, activeHospitalIndex, isAuthorized]);

  // 2) Address typed by user -> automatically locate on right-side map
  useEffect(() => {
    if (!isAuthorized) return;

    if (skipNextAddressGeocodeRef.current) {
      skipNextAddressGeocodeRef.current = false;
      return;
    }

    const addressQuery = (activeHospital?.address || "").trim();
    if (addressQuery.length < 4) return;

    const controller = new AbortController();
    let isActive = true;

    const timer = setTimeout(async () => {
      try {
        const combinedQuery = activeHospital?.name?.trim()
          ? `${activeHospital.name.trim()}, ${addressQuery}`
          : addressQuery;

        const params = new URLSearchParams({
          q: combinedQuery,
          limit: "1",
          lang: "en",
          lat: "23.8103",
          lon: "90.4125",
          zoom: "6",
          location_bias_scale: "0.2",
        });

        const response = await fetch(
          `https://photon.komoot.io/api/?${params.toString()}`,
          {
            signal: controller.signal,
            headers: { Accept: "application/json" },
          }
        );

        if (!response.ok) return;
        const data = await response.json();
        const first = data.features?.[0];
        const coords = first?.geometry?.coordinates;

        if (
          isActive &&
          Array.isArray(coords) &&
          coords.length === 2 &&
          Number.isFinite(coords[0]) &&
          Number.isFinite(coords[1])
        ) {
          setForm((previous) => ({
            ...previous,
            hospitals: previous.hospitals.map((hospital, index) =>
              index === activeHospitalIndex
                ? { ...hospital, latitude: coords[1], longitude: coords[0] }
                : hospital
            ),
          }));
        }
      } catch (err) {
        if (err.name !== "AbortError") {
          console.error("Address geocode failed:", err);
        }
      }
    }, 650);

    return () => {
      isActive = false;
      clearTimeout(timer);
      controller.abort();
    };
  }, [
    activeHospital?.address,
    activeHospital?.name,
    activeHospitalIndex,
    isAuthorized,
  ]);

  if (!isAuthorized) {
    return (
      <section className="eb-page">
        <div className="eb-message eb-message-error" role="alert">
          You are not authorized to create emergency bulletins.
        </div>
      </section>
    );
  }

  const updateHospital = (hospitalIndex, key, value) => {
    setForm((previous) => ({
      ...previous,
      hospitals: previous.hospitals.map((hospital, index) =>
        index === hospitalIndex ? { ...hospital, [key]: value } : hospital
      ),
    }));
  };

  const updateHospitalPosition = (hospitalIndex, [lat, lng]) => {
    setForm((previous) => ({
      ...previous,
      hospitals: previous.hospitals.map((hospital, index) =>
        index === hospitalIndex
          ? { ...hospital, latitude: lat, longitude: lng }
          : hospital
      ),
    }));
    setError("");
  };

  const chooseHospital = (feature) => {
    const properties = feature.properties;
    const [longitude, latitude] = feature.geometry.coordinates;

    const hospitalName =
      properties.name ||
      properties.street ||
      properties.city ||
      "Selected Hospital";

    const addressParts = [
      properties.street,
      properties.housenumber,
      properties.city,
      properties.state,
      properties.country,
    ].filter(Boolean);

    const address = [...new Set(addressParts)].join(", ");

    skipNextNameSearchRef.current = true;
    skipNextAddressGeocodeRef.current = true;

    setForm((previous) => ({
      ...previous,
      hospitals: previous.hospitals.map((hospital, index) =>
        index === activeHospitalIndex
          ? {
              ...hospital,
              name: hospitalName,
              address,
              latitude,
              longitude,
            }
          : hospital
      ),
    }));

    setSuggestions([]);
    setSearchError("");
    setError("");
  };

  const getCurrentLocation = () => {
    if (!navigator.geolocation) {
      setError("Your browser does not support location detection.");
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (result) => {
        updateHospitalPosition(activeHospitalIndex, [
          result.coords.latitude,
          result.coords.longitude,
        ]);
        setError("");
        setSuccess(
          "Your location detected. Adjust the hospital pin on the map if needed."
        );
      },
      () => {
        setError("Location permission was not granted.");
      },
      { enableHighAccuracy: true, timeout: 15000 }
    );
  };

  const updateRequirement = (hospitalIndex, requirementIndex, key, value) => {
    setForm((previous) => ({
      ...previous,
      hospitals: previous.hospitals.map((hospital, index) =>
        index === hospitalIndex
          ? {
              ...hospital,
              bloodRequirements: hospital.bloodRequirements.map(
                (requirement, reqIndex) =>
                  reqIndex === requirementIndex
                    ? { ...requirement, [key]: value }
                    : requirement
              ),
            }
          : hospital
      ),
    }));
  };

  const addHospital = () => {
    setForm((previous) => {
      const next = [...previous.hospitals, createHospital()];
      setActiveHospitalIndex(next.length - 1);
      return { ...previous, hospitals: next };
    });
    setSuggestions([]);
    setSearchError("");
  };

  const removeHospital = (hospitalIndex) => {
    setForm((previous) => {
      const next = previous.hospitals.filter(
        (_, index) => index !== hospitalIndex
      );
      setActiveHospitalIndex((current) =>
        Math.min(current, Math.max(0, next.length - 1))
      );
      return { ...previous, hospitals: next };
    });
    setSuggestions([]);
    setSearchError("");
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError("");
    setSuccess("");

    if (!form.title.trim() || !form.description.trim()) {
      setError("Enter the incident title and description.");
      return;
    }

    const invalidHospital = form.hospitals.some((hospital) => {
      return (
        !hospital.name.trim() ||
        !hospital.address.trim() ||
        !Number.isFinite(hospital.latitude) ||
        !Number.isFinite(hospital.longitude) ||
        hospital.bloodRequirements.length === 0 ||
        hospital.bloodRequirements.some(
          (item) =>
            !Number.isInteger(Number(item.requiredUnits)) ||
            Number(item.requiredUnits) < 1
        )
      );
    });

    if (invalidHospital) {
      setError(
        "Please select each hospital location on the map and check blood unit requirements."
      );
      return;
    }

    const hospitals = form.hospitals.map((hospital) => ({
      name: hospital.name.trim(),
      address: hospital.address.trim(),
      location: hospital.address.trim(),
      locationPoint: {
        type: "Point",
        coordinates: [hospital.longitude, hospital.latitude],
      },
      bloodRequirements: hospital.bloodRequirements.map((item) => ({
        bloodGroup: item.bloodGroup,
        requiredUnits: Number(item.requiredUnits),
      })),
    }));

    setLoading(true);

    try {
      const { data } = await api.post("/emergency-bulletins", {
        title: form.title.trim(),
        description: form.description.trim(),
        injuredCount: Math.max(0, Number(form.injuredCount) || 0),
        hospitals,
      });

      setForm(createInitialForm());
      setActiveHospitalIndex(0);
      setSuggestions([]);
      setSearchError("");
      setSuccess(data?.message || "Emergency bulletin published successfully.");
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Could not publish the emergency bulletin. Please try again."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="eb-page eb-page-create">
      <div className="eb-heading">
        <div>
          <span className="eb-eyebrow">ADMIN CONTROL</span>
          <h1>Create Emergency Bulletin</h1>
          <p>
            Publish urgent blood requirements for hospitals during a major
            emergency.
          </p>
        </div>
        <div className="eb-heading-actions">
          <button
            className="eb-secondary-button"
            type="button"
            onClick={() => onNavigate("emergency")}
          >
            View Bulletins
          </button>
        </div>
      </div>

      <form className="eb-create-layout" onSubmit={handleSubmit}>
        {/* Column 01: Hospital Search & Address */}
        <section className="eb-panel eb-hospital-panel">
          <div className="eb-panel-heading">
            <span className="eb-panel-number">01</span>
            <div>
              <h2>Hospital</h2>
              <p>Search and select the hospital</p>
            </div>
          </div>

          {form.hospitals.length > 1 && (
            <div className="eb-hospital-tabs">
              {form.hospitals.map((_, idx) => (
                <button
                  key={idx}
                  type="button"
                  className={`eb-hospital-tab ${
                    idx === activeHospitalIndex ? "active" : ""
                  }`}
                  onClick={() => {
                    setActiveHospitalIndex(idx);
                    setSuggestions([]);
                    setSearchError("");
                  }}
                >
                  Hospital {idx + 1}
                </button>
              ))}
            </div>
          )}

          <label htmlFor="eb-hospital-search">Hospital name</label>
          <div className="eb-hospital-search-wrapper">
            <input
              id="eb-hospital-search"
              type="text"
              value={activeHospital?.name || ""}
              onChange={(event) => {
                const value = event.target.value;
                setSuggestions([]);
                setSearchError("");
                setForm((previous) => ({
                  ...previous,
                  hospitals: previous.hospitals.map((hospital, index) =>
                    index === activeHospitalIndex
                      ? {
                          ...hospital,
                          name: value,
                          latitude: null,
                          longitude: null,
                        }
                      : hospital
                  ),
                }));
              }}
              placeholder="Search hospital..."
              autoComplete="off"
              required
            />

            {searching && (
              <span className="eb-search-status">Searching hospitals...</span>
            )}

            {searchError && (
              <span className="eb-search-status">{searchError}</span>
            )}

            {suggestions.length > 0 && (
              <div className="eb-hospital-suggestions">
                {suggestions.map((feature, index) => {
                  const properties = feature.properties;
                  return (
                    <button
                      type="button"
                      className="eb-hospital-suggestion"
                      key={`${properties.osm_id || properties.name}-${index}`}
                      onClick={() => chooseHospital(feature)}
                    >
                      <strong>{properties.name || "Unnamed place"}</strong>
                      <span>
                        {[
                          properties.street,
                          properties.city,
                          properties.state,
                          properties.country,
                        ]
                          .filter(Boolean)
                          .join(", ")}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <label htmlFor="eb-hospital-address">Hospital address</label>
          <textarea
            id="eb-hospital-address"
            value={activeHospital?.address || ""}
            onChange={(event) =>
              updateHospital(
                activeHospitalIndex,
                "address",
                event.target.value
              )
            }
            placeholder="Hospital address"
            rows={3}
            required
          />

          <button
            type="button"
            className="eb-location-button"
            onClick={getCurrentLocation}
          >
            Detect my location
          </button>

          <div className="eb-hospital-selection">
            <span
              className={`eb-selection-indicator ${
                activePosition ? "selected" : ""
              }`}
            />
            <div>
              <strong>
                {activePosition
                  ? "Location selected"
                  : "Location not selected"}
              </strong>
              <p>
                {activePosition
                  ? `${activeHospital?.name || "Hospital"} pinned on the map.`
                  : "Select a hospital, type address, or click on the map."}
              </p>
            </div>
          </div>

          <div className="eb-hospital-manage-row">
            <button
              type="button"
              className="eb-secondary-button eb-full-btn"
              onClick={addHospital}
            >
              + Add another hospital
            </button>
            {form.hospitals.length > 1 && (
              <button
                type="button"
                className="eb-close-button eb-full-btn"
                onClick={() => removeHospital(activeHospitalIndex)}
              >
                Remove Hospital {activeHospitalIndex + 1}
              </button>
            )}
          </div>
        </section>

        {/* Column 02: Scrollable Bulletin Information */}
        <section className="eb-panel eb-create-form-panel">
          <div className="eb-panel-heading">
            <span className="eb-panel-number">02</span>
            <div>
              <h2>Bulletin information</h2>
              <p>Provide incident &amp; blood requirements</p>
            </div>
          </div>

          <label htmlFor="eb-title">Incident title</label>
          <input
            id="eb-title"
            required
            maxLength="160"
            value={form.title}
            onChange={(event) =>
              setForm((previous) => ({
                ...previous,
                title: event.target.value,
              }))
            }
            placeholder="Major road accident..."
          />

          <label htmlFor="eb-injured">Injured people</label>
          <input
            id="eb-injured"
            type="number"
            min="0"
            value={form.injuredCount}
            onChange={(event) =>
              setForm((previous) => ({
                ...previous,
                injuredCount: event.target.value,
              }))
            }
          />

          <label htmlFor="eb-description">Incident details</label>
          <textarea
            id="eb-description"
            required
            rows={4}
            value={form.description}
            onChange={(event) =>
              setForm((previous) => ({
                ...previous,
                description: event.target.value,
              }))
            }
            placeholder="Describe the incident and urgent blood needs..."
          />

          <div className="eb-requirements-heading">
            <strong>
              Blood requirements (Hospital {activeHospitalIndex + 1})
            </strong>
            <button
              type="button"
              className="eb-text-button"
              onClick={() =>
                setForm((previous) => ({
                  ...previous,
                  hospitals: previous.hospitals.map((item, index) =>
                    index === activeHospitalIndex
                      ? {
                          ...item,
                          bloodRequirements: [
                            ...item.bloodRequirements,
                            { bloodGroup: "O+", requiredUnits: "1" },
                          ],
                        }
                      : item
                  ),
                }))
              }
            >
              + Add blood group
            </button>
          </div>

          {(activeHospital?.bloodRequirements || []).map(
            (requirement, requirementIndex) => (
              <div className="eb-requirement-row" key={requirementIndex}>
                <select
                  aria-label="Blood group"
                  value={requirement.bloodGroup}
                  onChange={(event) =>
                    updateRequirement(
                      activeHospitalIndex,
                      requirementIndex,
                      "bloodGroup",
                      event.target.value
                    )
                  }
                >
                  {BLOOD_GROUPS.map((group) => (
                    <option key={group} value={group}>
                      {group}
                    </option>
                  ))}
                </select>

                <input
                  aria-label="Required units"
                  type="number"
                  min="1"
                  required
                  value={requirement.requiredUnits}
                  onChange={(event) =>
                    updateRequirement(
                      activeHospitalIndex,
                      requirementIndex,
                      "requiredUnits",
                      event.target.value
                    )
                  }
                />

                {activeHospital.bloodRequirements.length > 1 && (
                  <button
                    type="button"
                    className="eb-icon-button"
                    aria-label="Remove blood requirement"
                    onClick={() =>
                      setForm((previous) => ({
                        ...previous,
                        hospitals: previous.hospitals.map((item, index) =>
                          index === activeHospitalIndex
                            ? {
                                ...item,
                                bloodRequirements:
                                  item.bloodRequirements.filter(
                                    (_, reqIndex) =>
                                      reqIndex !== requirementIndex
                                  ),
                              }
                            : item
                        ),
                      }))
                    }
                  >
                    ×
                  </button>
                )}
              </div>
            )
          )}

          {error && (
            <div className="eb-message eb-message-error" role="alert">
              {error}
            </div>
          )}

          {success && (
            <div className="eb-message eb-message-success" role="status">
              {success}
            </div>
          )}

          <button
            className="eb-submit-button"
            type="submit"
            disabled={loading}
          >
            {loading ? "Broadcasting..." : "Publish Emergency Bulletin"}
          </button>
        </section>

        {/* Column 03: Right-Side Interactive Map */}
        <section className="eb-panel eb-map-panel">
          <div className="eb-panel-heading">
            <span className="eb-panel-number">03</span>
            <div>
              <h2>Hospital location</h2>
              <p>Click or drag the marker to adjust</p>
            </div>
          </div>

          <div className="eb-request-map">
            <MapContainer
              center={activePosition || INITIAL_CENTER}
              zoom={11}
              scrollWheelZoom
            >
              <TileLayer
                attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
                url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
              />
              <MapController
                position={activePosition}
                onPositionChange={(coords) =>
                  updateHospitalPosition(activeHospitalIndex, coords)
                }
              />
              {activePosition && (
                <Marker
                  position={activePosition}
                  icon={hospitalIcon}
                  draggable
                  eventHandlers={{
                    dragend(event) {
                      const coordinates = event.target.getLatLng();
                      updateHospitalPosition(activeHospitalIndex, [
                        coordinates.lat,
                        coordinates.lng,
                      ]);
                    },
                  }}
                />
              )}
            </MapContainer>
          </div>

          <p className="eb-map-instruction">
            Select a hospital from the search results or enter an address for
            accurate coordinates. You can fine-tune the location by moving the
            marker.
          </p>
        </section>
      </form>
    </div>
  );
}

export default AdminCreateBulletin;