import { useCallback, useEffect, useMemo, useState } from "react";
import {
  MapContainer,
  TileLayer,
  Marker,
  useMap,
  useMapEvents,
} from "react-leaflet";
import L from "leaflet";
import api from "../services/api";
import RouteMap from "./RouteMap";
import "leaflet/dist/leaflet.css";
import "./EmergencyBulletin.css";

const BLOOD_GROUPS = ["A+", "A-", "B+", "B-", "O+", "O-", "AB+", "AB-"];
const INITIAL_CENTER = [23.8103, 90.4125];

const hospitalIcon = L.divIcon({
  className: "eb-hospital-marker",
  html: '<div class="eb-hospital-marker-pin"></div>',
  iconSize: [24, 24],
  iconAnchor: [12, 24],
});

const createHospital = () => ({
  name: "",
  address: "",
  latitude: "23.8103",
  longitude: "90.4125",
  bloodRequirements: [{ bloodGroup: "O+", requiredUnits: "5" }],
});

const initialForm = () => ({
  title: "",
  description: "",
  injuredCount: "1",
  hospitals: [createHospital()],
});

function MapController({ position, onPositionChange }) {
  const map = useMap();

  useEffect(() => {
    if (position) {
      map.flyTo(position, 15, { duration: 0.8 });
    }
  }, [position, map]);

  useMapEvents({
    click(event) {
      onPositionChange([event.latlng.lat, event.latlng.lng]);
    },
    dblclick(event) {
      onPositionChange([event.latlng.lat, event.latlng.lng]);
    },
  });

  return null;
}

function EmergencyBulletin({ user }) {
  const [bulletins, setBulletins] = useState([]);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState(initialForm);
  const [activeHospitalIndex, setActiveHospitalIndex] = useState(0);
  const [hospitalQuery, setHospitalQuery] = useState("");
  const [suggestions, setSuggestions] = useState([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState("");
  const [editingId, setEditingId] = useState("");
  const [editForm, setEditForm] = useState({
    title: "",
    description: "",
    injuredCount: 0,
  });
  const [mapHospital, setMapHospital] = useState(null);
  const [userCoords, setUserCoords] = useState(null);
  const [mapLocating, setMapLocating] = useState(false);
  const [mapLocationError, setMapLocationError] = useState("");

  const isAdmin = user?.role === "admin" || user?.isAdmin === true;
  const userId = String(user?._id || user?.id || "");

  const activeHospital = form.hospitals[activeHospitalIndex];
  const activePosition = activeHospital
    ? [
        Number(activeHospital.latitude),
        Number(activeHospital.longitude),
      ]
    : INITIAL_CENTER;

  const fetchBulletins = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const { data } = await api.get("/emergency-bulletins");

      const list = Array.isArray(data)
        ? data
        : data?.bulletins || data?.data?.bulletins || data?.data || [];

      setBulletins(Array.isArray(list) ? list : []);
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Emergency bulletins could not be loaded."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchBulletins();
  }, [fetchBulletins]);

  useEffect(() => {
    const query = hospitalQuery.trim();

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
          throw new Error("Hospital search failed.");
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

          if (!results.length) {
            setSearchError("No matching places found.");
          }
        }
      } catch (err) {
        if (err.name !== "AbortError" && isActive) {
          setSuggestions([]);
          setSearchError("Hospital search is temporarily unavailable.");
        }
      } finally {
        if (isActive) setSearching(false);
      }
    }, 500);

    return () => {
      isActive = false;
      clearTimeout(timer);
      controller.abort();
    };
  }, [hospitalQuery]);

  const activeBulletins = useMemo(
    () =>
      bulletins.filter(
        (item) => (item.status || "active").toLowerCase() === "active"
      ),
    [bulletins]
  );

  const updateHospital = (hospitalIndex, key, value) => {
    setForm((previous) => ({
      ...previous,
      hospitals: previous.hospitals.map((hospital, index) =>
        index === hospitalIndex
          ? { ...hospital, [key]: value }
          : hospital
      ),
    }));
  };

  const updateRequirement = (
    hospitalIndex,
    requirementIndex,
    key,
    value
  ) => {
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

  const addRequirement = (hospitalIndex) => {
    setForm((previous) => ({
      ...previous,
      hospitals: previous.hospitals.map((hospital, index) =>
        index === hospitalIndex
          ? {
              ...hospital,
              bloodRequirements: [
                ...hospital.bloodRequirements,
                { bloodGroup: "O+", requiredUnits: "1" },
              ],
            }
          : hospital
      ),
    }));
  };

  const removeRequirement = (hospitalIndex, requirementIndex) => {
    setForm((previous) => ({
      ...previous,
      hospitals: previous.hospitals.map((hospital, index) =>
        index === hospitalIndex
          ? {
              ...hospital,
              bloodRequirements: hospital.bloodRequirements.filter(
                (_, reqIndex) => reqIndex !== requirementIndex
              ),
            }
          : hospital
      ),
    }));
  };

  const chooseHospital = (feature) => {
    const properties = feature.properties;
    const [longitude, latitude] = feature.geometry.coordinates;

    const name =
      properties.name ||
      properties.street ||
      properties.city ||
      "Selected Hospital";

    const address = [
      properties.street,
      properties.housenumber,
      properties.city,
      properties.state,
      properties.country,
    ]
      .filter(Boolean)
      .filter((value, index, array) => array.indexOf(value) === index)
      .join(", ");

    updateHospital(activeHospitalIndex, "name", name);
    updateHospital(activeHospitalIndex, "address", address);
    updateHospital(activeHospitalIndex, "latitude", String(latitude));
    updateHospital(activeHospitalIndex, "longitude", String(longitude));

    setHospitalQuery(name);
    setSuggestions([]);
    setSearchError("");
    setError("");
  };

  const updateMapPosition = (position) => {
    updateHospital(activeHospitalIndex, "latitude", String(position[0]));
    updateHospital(activeHospitalIndex, "longitude", String(position[1]));
  };

  const addHospital = () => {
    setForm((previous) => ({
      ...previous,
      hospitals: [...previous.hospitals, createHospital()],
    }));

    const nextIndex = form.hospitals.length;
    setActiveHospitalIndex(nextIndex);
    setHospitalQuery("");
    setSuggestions([]);
    setSearchError("");
  };

  const removeHospital = (hospitalIndex) => {
    setForm((previous) => ({
      ...previous,
      hospitals: previous.hospitals.filter(
        (_, index) => index !== hospitalIndex
      ),
    }));

    setActiveHospitalIndex((previous) =>
      Math.max(0, Math.min(previous, form.hospitals.length - 2))
    );

    setHospitalQuery("");
    setSuggestions([]);
  };

  const handleCreate = async (event) => {
    event.preventDefault();
    setError("");
    setSuccess("");

    if (!form.title.trim() || !form.description.trim()) {
      setError("Enter an incident title and description.");
      return;
    }

    const invalidHospital = form.hospitals.some((hospital) => {
      const latitude = Number(hospital.latitude);
      const longitude = Number(hospital.longitude);

      return (
        !hospital.name.trim() ||
        !hospital.address.trim() ||
        !Number.isFinite(latitude) ||
        !Number.isFinite(longitude) ||
        latitude < -90 ||
        latitude > 90 ||
        longitude < -180 ||
        longitude > 180 ||
        hospital.bloodRequirements.length === 0 ||
        hospital.bloodRequirements.some(
          (requirement) =>
            !Number.isInteger(Number(requirement.requiredUnits)) ||
            Number(requirement.requiredUnits) < 1
        )
      );
    });

    if (invalidHospital) {
      setError(
        "Check each hospital's name, address, location and blood requirements."
      );
      return;
    }

    const hospitals = form.hospitals.map((hospital) => ({
      name: hospital.name.trim(),
      address: hospital.address.trim(),
      locationPoint: {
        type: "Point",
        coordinates: [
          Number(hospital.longitude),
          Number(hospital.latitude),
        ],
      },
      bloodRequirements: hospital.bloodRequirements.map((requirement) => ({
        bloodGroup: requirement.bloodGroup,
        requiredUnits: Number(requirement.requiredUnits),
      })),
    }));

    setActionLoading("create");

    try {
      const { data } = await api.post("/emergency-bulletins", {
        title: form.title.trim(),
        description: form.description.trim(),
        injuredCount: Math.max(0, Number(form.injuredCount) || 0),
        hospitals,
      });

      const created =
        data?.bulletin || data?.data?.bulletin || data?.data || data;

      if (created?._id) {
        setBulletins((previous) => [
          created,
          ...previous.filter((item) => item._id !== created._id),
        ]);
      }

      setForm(initialForm());
      setActiveHospitalIndex(0);
      setHospitalQuery("");
      setSuggestions([]);
      setShowCreate(false);
      setSuccess(data?.message || "Emergency bulletin published.");

      await fetchBulletins();
    } catch (err) {
      const responseData = err.response?.data;
      const serverMessage =
        responseData?.message ||
        responseData?.error ||
        responseData?.details ||
        responseData?.errors;

      setError(
        typeof serverMessage === "string"
          ? serverMessage
          : "Could not publish the bulletin."
      );
    } finally {
      setActionLoading("");
    }
  };

  const detectUserLocationForMap = () => {
    if (!navigator.geolocation) {
      setMapLocationError("Geolocation is not supported by your browser.");
      return;
    }

    setMapLocating(true);
    setMapLocationError("");

    navigator.geolocation.getCurrentPosition(
      (position) => {
        setUserCoords({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
        });
        setMapLocating(false);
      },
      () => {
        setMapLocationError(
          "Could not detect your location. Showing hospital location on map."
        );
        setMapLocating(false);
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
    );
  };

  const handleOpenHospitalMap = (hospital) => {
    const coords = hospital?.locationPoint?.coordinates;
    if (!Array.isArray(coords) || coords.length !== 2) {
      setError("Hospital coordinates are not available for this location.");
      return;
    }

    setMapHospital({
      name: hospital.name || "Hospital",
      address: hospital.location || hospital.address || "",
      latitude: coords[1],
      longitude: coords[0],
    });
    setMapLocationError("");

    if (!userCoords) {
      detectUserLocationForMap();
    }
  };

  const handleRespond = async (bulletin, hospital) => {
    if (!hospital?._id) {
      setError("Hospital information is missing. Please refresh.");
      return;
    }

    if (!user?.bloodGroup) {
      setError("Please set your blood group in your profile before responding.");
      return;
    }

    setActionLoading(`respond-${bulletin._id}-${hospital._id}`);
    setError("");
    setSuccess("");

    try {
      const { data } = await api.post(
        `/emergency-bulletin-responses/${bulletin._id}/hospitals/${hospital._id}/respond`,
        {
          bloodGroup: user.bloodGroup,
        }
      );

      setSuccess(
        data?.message || "Your emergency response has been registered."
      );

      await fetchBulletins();
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Could not register your response."
      );
    } finally {
      setActionLoading("");
    }
  };

  const handleArrived = async (bulletin, hospital) => {
    if (!hospital?._id) return;

    setActionLoading(`arrived-${bulletin._id}-${hospital._id}`);
    setError("");
    setSuccess("");

    try {
      const { data } = await api.patch(
        `/emergency-bulletin-responses/${bulletin._id}/hospitals/${hospital._id}/arrived`,
        {
          bloodGroup: user?.bloodGroup,
        }
      );

      setSuccess(data?.message || "Arrival recorded successfully.");
      await fetchBulletins();
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Could not record your arrival."
      );
    } finally {
      setActionLoading("");
    }
  };

  const handleClose = async (bulletinId) => {
    if (
      !window.confirm(
        "Close this emergency bulletin? Further alerts will stop."
      )
    ) {
      return;
    }

    setActionLoading(`close-${bulletinId}`);
    setError("");
    setSuccess("");

    try {
      const { data } = await api.patch(
        `/emergency-bulletins/${bulletinId}/close`
      );

      setSuccess(data?.message || "Emergency bulletin closed.");
      await fetchBulletins();
    } catch (err) {
      setError(
        err.response?.data?.message || "Could not close the bulletin."
      );
    } finally {
      setActionLoading("");
    }
  };

  const beginEdit = (bulletin) => {
    setEditingId(bulletin._id);
    setEditForm({
      title: bulletin.title || "",
      description: bulletin.description || "",
      injuredCount: bulletin.injuredCount ?? 0,
    });
    setError("");
    setSuccess("");
  };

  const handleUpdate = async (event, bulletinId) => {
    event.preventDefault();

    setActionLoading(`update-${bulletinId}`);
    setError("");
    setSuccess("");

    try {
      const { data } = await api.patch(
        `/emergency-bulletins/${bulletinId}`,
        {
          title: editForm.title.trim(),
          description: editForm.description.trim(),
          injuredCount: Math.max(
            0,
            Number(editForm.injuredCount) || 0
          ),
        }
      );

      setEditingId("");
      setSuccess(data?.message || "Emergency bulletin updated.");
      await fetchBulletins();
    } catch (err) {
      setError(
        err.response?.data?.message || "Could not update the bulletin."
      );
    } finally {
      setActionLoading("");
    }
  };

  const getResponses = (bulletin) =>
    bulletin.responses || bulletin.responderList || [];

  const getResponseDonorId = (response) =>
    String(
      response.donor?._id ||
        response.donor?.id ||
        response.donor ||
        ""
    );

  const isGoing = (bulletin, hospitalId) =>
    getResponses(bulletin).some((response) => {
      const responseHospitalId = String(
        response.hospital?._id ||
          response.hospitalId?._id ||
          response.hospitalId ||
          response.hospital ||
          ""
      );

      return (
        getResponseDonorId(response) === userId &&
        responseHospitalId === String(hospitalId) &&
        ["going", "going_to_hospital", "arrived"].includes(
          response.response || response.status
        )
      );
    });

  const countGoing = (bulletin) =>
    getResponses(bulletin).filter((response) =>
      ["going", "going_to_hospital", "arrived"].includes(
        response.response || response.status
      )
    ).length;

  const countArrived = (bulletin) =>
    getResponses(bulletin).filter(
      (response) => (response.response || response.status) === "arrived"
    ).length;

  return (
    <section className={`eb-page ${isAdmin && showCreate ? "eb-page-create" : ""}`}>
      <header className="eb-heading">
        <div>
          <span className="eb-eyebrow">DISASTER RESPONSE NETWORK</span>
          <h1>Emergency Bulletins</h1>
          <p>
            Urgent blood requirements from hospitals during major emergencies.
          </p>
        </div>

        {isAdmin && (
          <div className="eb-heading-actions">
            <button
              type="button"
              className="eb-primary-button"
              onClick={() => {
                setShowCreate((previous) => !previous);
                setError("");
                setSuccess("");
              }}
            >
              {showCreate ? "Cancel" : "+ Create Bulletin"}
            </button>
          </div>
        )}
      </header>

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

      {isAdmin && showCreate && (
        <form className="eb-create-layout" onSubmit={handleCreate}>
          <section className="eb-panel eb-hospital-panel">
            <div className="eb-panel-heading">
              <span className="eb-panel-number">01</span>
              <div>
                <h2>Hospitals</h2>
                <p>Search and select hospital locations</p>
              </div>
            </div>

            <div className="eb-hospital-tabs">
              {form.hospitals.map((hospital, index) => (
                <button
                  type="button"
                  key={index}
                  className={`eb-hospital-tab ${
                    activeHospitalIndex === index ? "active" : ""
                  }`}
                  onClick={() => {
                    setActiveHospitalIndex(index);
                    setHospitalQuery(hospital.name);
                    setSuggestions([]);
                    setSearchError("");
                  }}
                >
                  Hospital {index + 1}
                </button>
              ))}
            </div>

            <label htmlFor="eb-hospital-search">Hospital name</label>

            <div className="eb-hospital-search-wrapper">
              <input
                id="eb-hospital-search"
                value={hospitalQuery}
                onChange={(event) => {
                  const value = event.target.value;
                  setHospitalQuery(value);
                  setSuggestions([]);
                  setSearchError("");

                  updateHospital(activeHospitalIndex, "name", value);
                  updateHospital(activeHospitalIndex, "address", "");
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
              rows={3}
              placeholder="Hospital address"
              required
            />

            <div className="eb-hospital-selection">
              <span
                className={`eb-selection-indicator ${
                  activeHospital?.name ? "selected" : ""
                }`}
              />
              <div>
                <strong>
                  {activeHospital?.name
                    ? "Hospital selected"
                    : "Hospital not selected"}
                </strong>
                <p>
                  {activeHospital?.latitude},{" "}
                  {activeHospital?.longitude}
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
                  className="eb-text-button"
                  onClick={() => removeHospital(activeHospitalIndex)}
                >
                  Remove selected hospital
                </button>
              )}
            </div>
          </section>

          <section className="eb-panel eb-create-form-panel">
            <div className="eb-panel-heading">
              <span className="eb-panel-number">02</span>
              <div>
                <h2>Incident details</h2>
                <p>Enter emergency and blood requirements</p>
              </div>
            </div>

            <label htmlFor="eb-title">Incident title</label>
            <input
              id="eb-title"
              maxLength={160}
              value={form.title}
              onChange={(event) =>
                setForm((previous) => ({
                  ...previous,
                  title: event.target.value,
                }))
              }
              placeholder="Major road accident..."
              required
            />

            <label htmlFor="eb-injured-count">Injured people</label>
            <input
              id="eb-injured-count"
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
              rows={3}
              value={form.description}
              onChange={(event) =>
                setForm((previous) => ({
                  ...previous,
                  description: event.target.value,
                }))
              }
              placeholder="Describe the incident and urgent needs..."
              required
            />

            <div className="eb-requirements-heading">
              <strong>
                Blood requirements — Hospital {activeHospitalIndex + 1}
              </strong>
              <button
                type="button"
                className="eb-text-button"
                onClick={() => addRequirement(activeHospitalIndex)}
              >
                + Add group
              </button>
            </div>

            {activeHospital?.bloodRequirements.map(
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
                    value={requirement.requiredUnits}
                    onChange={(event) =>
                      updateRequirement(
                        activeHospitalIndex,
                        requirementIndex,
                        "requiredUnits",
                        event.target.value
                      )
                    }
                    required
                  />

                  {activeHospital.bloodRequirements.length > 1 && (
                    <button
                      type="button"
                      className="eb-icon-button"
                      aria-label="Remove blood requirement"
                      onClick={() =>
                        removeRequirement(
                          activeHospitalIndex,
                          requirementIndex
                        )
                      }
                    >
                      ×
                    </button>
                  )}
                </div>
              )
            )}

            <button
              type="submit"
              className="eb-submit-button"
              disabled={actionLoading === "create"}
            >
              {actionLoading === "create"
                ? "Broadcasting..."
                : "🚨 Publish emergency bulletin"}
            </button>
          </section>

          <section className="eb-panel eb-map-panel">
            <div className="eb-panel-heading">
              <span className="eb-panel-number">03</span>
              <div>
                <h2>Hospital location</h2>
                <p>Click the map to adjust coordinates</p>
              </div>
            </div>

            <div className="eb-request-map">
              <MapContainer
                center={INITIAL_CENTER}
                zoom={11}
                scrollWheelZoom
              >
                <TileLayer
                  attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
                  url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                />

                <MapController
                  position={
                    Number.isFinite(activePosition[0]) &&
                    Number.isFinite(activePosition[1])
                      ? activePosition
                      : null
                  }
                  onPositionChange={updateMapPosition}
                />

                {activeHospital && (
                  <Marker
                    position={
                      Number.isFinite(activePosition[0]) &&
                      Number.isFinite(activePosition[1])
                        ? activePosition
                        : INITIAL_CENTER
                    }
                    icon={hospitalIcon}
                    draggable
                    eventHandlers={{
                      dragend(event) {
                        const coordinates = event.target.getLatLng();
                        updateMapPosition([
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
              Select a hospital from the search results for accurate
              coordinates. You can fine-tune the location by moving
              the marker or clicking on the map.
            </p>
          </section>
        </form>
      )}

      {!showCreate && (
        <div className="eb-main-layout">
          <div className="eb-feed-wrap">
          {loading ? (
            <div className="eb-state-card">
              <span className="eb-loading-orb" />
              Loading emergency broadcasts...
            </div>
          ) : activeBulletins.length === 0 ? (
            <div className="eb-state-card eb-clear-state">
              <span className="eb-shield">✓</span>
              <h2>No active emergency</h2>
              <p>There are no active mass-casualty bulletins right now.</p>
            </div>
          ) : (
            <div className="eb-cards">
              {activeBulletins.map((bulletin) => {
                const responses = getResponses(bulletin);
                const going = countGoing(bulletin);
                const arrived = countArrived(bulletin);

                return (
                  <article className="eb-card" key={bulletin._id}>
                    <div className="eb-card-meta">
                      <span className="eb-live-label">
                        <span className="eb-live-dot" />
                        ACTIVE EMERGENCY
                      </span>

                      <span className="eb-injured-label">
                        🚑 {bulletin.injuredCount ?? 0} injured
                      </span>

                      {bulletin.createdAt && (
                        <time>
                          {new Date(bulletin.createdAt).toLocaleString([], {
                            dateStyle: "medium",
                            timeStyle: "short",
                          })}
                        </time>
                      )}
                    </div>

                    <h2 className="eb-card-title">
                      {bulletin.title || "Emergency blood requirement"}
                    </h2>

                    <p className="eb-description">{bulletin.description}</p>

                    <div className="eb-response-stats">
                      <div className="eb-stat-pill">
                        <strong>{going}</strong>
                        <span>Responding</span>
                      </div>
                      <div className="eb-stat-pill">
                        <strong>{arrived}</strong>
                        <span>Arrived</span>
                      </div>
                      <div className="eb-stat-pill">
                        <strong>{responses.length}</strong>
                        <span>Total responses</span>
                      </div>
                    </div>

                    <div className="eb-hospital-list">
                      {(bulletin.hospitals || []).map((hospital, index) => {
                        const requirements = hospital.bloodRequirements || [];
                        const hospitalResponses = (
                          bulletin.responses || []
                        ).filter(
                          (r) => String(r.hospitalId) === String(hospital._id)
                        );
                        const myHospitalResponse = hospitalResponses.find(
                          (r) =>
                            String(r.donor?._id || r.donor) === userId &&
                            (!user?.bloodGroup ||
                              r.bloodGroup === user.bloodGroup)
                        );
                        const responded =
                          Boolean(myHospitalResponse) ||
                          isGoing(bulletin, hospital._id);
                        const hasArrived =
                          myHospitalResponse?.status === "arrived";

                        return (
                          <section
                            className="eb-hospital-card"
                            key={hospital._id || index}
                          >
                            <div className="eb-hospital-heading">
                              <span className="eb-panel-number">
                                {String(index + 1).padStart(2, "0")}
                              </span>
                              <div>
                                <h3>{hospital.name || "Hospital"}</h3>
                                <p>
                                  {hospital.location ||
                                    hospital.address ||
                                    "Address not provided"}
                                </p>
                              </div>
                            </div>

                            <div className="eb-blood-needs">
                              {requirements.map((requirement, reqIndex) => {
                                const goingForGroup = hospitalResponses.filter(
                                  (r) =>
                                    r.bloodGroup === requirement.bloodGroup
                                ).length;
                                const remainingForGroup = Math.max(
                                  0,
                                  (requirement.requiredUnits ?? 0) -
                                    goingForGroup
                                );

                                return (
                                  <span
                                    className="eb-blood-chip"
                                    key={requirement._id || reqIndex}
                                  >
                                    <b>{requirement.bloodGroup}</b>
                                    <span>
                                      {requirement.remainingUnits ??
                                        remainingForGroup}{" "}
                                      units needed
                                    </span>
                                  </span>
                                );
                              })}
                            </div>

                            {!isAdmin && (
                              <div className="eb-hospital-actions">
                                <button
                                  type="button"
                                  className={`eb-respond-button ${
                                    responded ? "eb-responded" : ""
                                  }`}
                                  disabled={
                                    responded ||
                                    actionLoading ===
                                      `respond-${bulletin._id}-${hospital._id}`
                                  }
                                  onClick={() =>
                                    handleRespond(bulletin, hospital)
                                  }
                                >
                                  {actionLoading ===
                                  `respond-${bulletin._id}-${hospital._id}`
                                    ? "Registering response..."
                                    : responded
                                      ? "✓ Going to this hospital"
                                      : "I'm going to this hospital"}
                                </button>

                                {responded && !hasArrived && (
                                  <button
                                    type="button"
                                    className="eb-respond-button"
                                    disabled={
                                      actionLoading ===
                                      `arrived-${bulletin._id}-${hospital._id}`
                                    }
                                    onClick={() =>
                                      handleArrived(bulletin, hospital)
                                    }
                                  >
                                    {actionLoading ===
                                    `arrived-${bulletin._id}-${hospital._id}`
                                      ? "Recording arrival..."
                                      : "I've Arrived"}
                                  </button>
                                )}

                                {hasArrived && (
                                  <span className="eb-respond-button eb-responded">
                                    ✓ Arrived
                                  </span>
                                )}
                              </div>
                            )}

                            {Array.isArray(hospital.locationPoint?.coordinates) &&
                              hospital.locationPoint.coordinates.length === 2 && (
                                <button
                                  type="button"
                                  className="eb-secondary-button"
                                  style={{ marginTop: "10px" }}
                                  onClick={() => handleOpenHospitalMap(hospital)}
                                >
                                  📍 View Map & Directions
                                </button>
                              )}
                          </section>
                        );
                      })}
                    </div>

                    {isAdmin && (
                      <div className="eb-admin-actions">
                        <button
                          type="button"
                          className="eb-secondary-button"
                          onClick={() => beginEdit(bulletin)}
                        >
                          Edit bulletin
                        </button>

                        <button
                          type="button"
                          className="eb-close-button"
                          disabled={
                            actionLoading === `close-${bulletin._id}`
                          }
                          onClick={() => handleClose(bulletin._id)}
                        >
                          {actionLoading === `close-${bulletin._id}`
                            ? "Closing..."
                            : "Close bulletin"}
                        </button>
                      </div>
                    )}

                    {editingId === bulletin._id && (
                      <form
                        className="eb-edit-form"
                        onSubmit={(event) =>
                          handleUpdate(event, bulletin._id)
                        }
                      >
                        <label>
                          Title
                          <input
                            required
                            value={editForm.title}
                            onChange={(event) =>
                              setEditForm((previous) => ({
                                ...previous,
                                title: event.target.value,
                              }))
                            }
                          />
                        </label>

                        <label>
                          Description
                          <textarea
                            required
                            rows={3}
                            value={editForm.description}
                            onChange={(event) =>
                              setEditForm((previous) => ({
                                ...previous,
                                description: event.target.value,
                              }))
                            }
                          />
                        </label>

                        <label>
                          Injured count
                          <input
                            type="number"
                            min="0"
                            value={editForm.injuredCount}
                            onChange={(event) =>
                              setEditForm((previous) => ({
                                ...previous,
                                injuredCount: event.target.value,
                              }))
                            }
                          />
                        </label>

                        <div className="eb-edit-actions">
                          <button
                            type="submit"
                            className="eb-primary-button"
                            disabled={
                              actionLoading === `update-${bulletin._id}`
                            }
                          >
                            {actionLoading === `update-${bulletin._id}`
                              ? "Saving..."
                              : "Save changes"}
                          </button>

                          <button
                            type="button"
                            className="eb-text-button"
                            onClick={() => setEditingId("")}
                          >
                            Cancel
                          </button>
                        </div>
                      </form>
                    )}
                  </article>
                );
              })}
            </div>
          )}

          <button
            type="button"
            className="eb-secondary-button"
            onClick={fetchBulletins}
            disabled={loading}
          >
            ↻ Refresh bulletins
          </button>
          </div>

          <aside className="eb-sticky-map-panel">
            <div className="eb-sticky-map-header">
              <div>
                <span className="feed-eyebrow">HOSPITAL MAP & DIRECTIONS</span>
                <h3>{mapHospital ? mapHospital.name : "Select a Hospital"}</h3>
                <p>
                  {mapHospital
                    ? mapHospital.address || "Hospital location pinned on map"
                    : "Click 'View Map & Directions' on any hospital card to see route."}
                </p>
              </div>
            </div>

            {mapLocationError && (
              <p className="route-modal-note">{mapLocationError}</p>
            )}

            <div className="eb-sticky-map-box">
              <RouteMap
                userLocation={userCoords}
                destination={
                  mapHospital
                    ? {
                        latitude: mapHospital.latitude,
                        longitude: mapHospital.longitude,
                      }
                    : null
                }
              />
            </div>

            <div className="eb-sticky-map-actions">
              <button
                type="button"
                className="eb-secondary-button"
                onClick={detectUserLocationForMap}
                disabled={mapLocating}
              >
                {mapLocating ? "Detecting location..." : "Update My Location"}
              </button>

              {mapHospital && (
                <a
                  href={`https://www.google.com/maps/dir/?api=1&destination=${mapHospital.latitude},${mapHospital.longitude}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="eb-respond-button"
                  style={{ textDecoration: "none" }}
                >
                  Open in Google Maps →
                </a>
              )}
            </div>
          </aside>
        </div>
      )}
    </section>
  );
}

export default EmergencyBulletin;