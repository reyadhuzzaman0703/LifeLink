import { useCallback, useEffect, useMemo, useState } from "react";
import api from "../services/api";
import "./EmergencyBulletin.css";

const BLOOD_GROUPS = ["A+", "A-", "B+", "B-", "O+", "O-", "AB+", "AB-"];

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

function EmergencyBulletin({ user }) {
  const [bulletins, setBulletins] = useState([]);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState(initialForm);
  const [editingId, setEditingId] = useState("");
  const [editForm, setEditForm] = useState({ title: "", description: "", injuredCount: 0 });

  const isAdmin = user?.role === "admin" || user?.isAdmin === true;
  const userId = String(user?._id || user?.id || "");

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
      setError(err.response?.data?.message || "Emergency bulletins could not be loaded.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchBulletins();
  }, [fetchBulletins]);

  const activeBulletins = useMemo(
    () => bulletins.filter((item) => (item.status || "active").toLowerCase() === "active"),
    [bulletins]
  );

  const updateHospital = (hospitalIndex, key, value) => {
    setForm((previous) => ({
      ...previous,
      hospitals: previous.hospitals.map((hospital, index) =>
        index === hospitalIndex ? { ...hospital, [key]: value } : hospital
      ),
    }));
  };

  const updateRequirement = (hospitalIndex, requirementIndex, key, value) => {
    setForm((previous) => ({
      ...previous,
      hospitals: previous.hospitals.map((hospital, index) =>
        index === hospitalIndex
          ? {
              ...hospital,
              bloodRequirements: hospital.bloodRequirements.map((requirement, reqIndex) =>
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

  const handleCreate = async (event) => {
    event.preventDefault();
    setError("");
    setSuccess("");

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
        hospital.bloodRequirements.some((requirement) =>
          !Number.isInteger(Number(requirement.requiredUnits)) ||
          Number(requirement.requiredUnits) < 1
        )
      );
    });

    if (invalidHospital) {
      setError("Check each hospital's name, address, coordinates and blood requirements.");
      return;
    }

    const hospitals = form.hospitals.map((hospital) => {
      const latitude = Number(hospital.latitude);
      const longitude = Number(hospital.longitude);

      return {
        name: hospital.name.trim(),
        address: hospital.address.trim(),
        locationPoint: {
          type: "Point",
          coordinates: [longitude, latitude],
        },
        bloodRequirements: hospital.bloodRequirements.map((requirement) => ({
          bloodGroup: requirement.bloodGroup,
          requiredUnits: Number(requirement.requiredUnits),
        })),
      };
    });

    if (
      !form.title.trim() ||
      !form.description.trim() ||
      hospitals.some((hospital) =>
        hospital.bloodRequirements.some(
          (requirement) => !Number.isInteger(requirement.requiredUnits) || requirement.requiredUnits < 1
        )
      )
    ) {
      setError("Enter a title, description and valid blood unit requirements.");
      return;
    }

    setActionLoading("create");
    try {
      const { data } = await api.post("/emergency-bulletins", {
        title: form.title.trim(),
        description: form.description.trim(),
        injuredCount: Math.max(0, Number(form.injuredCount) || 0),
        hospitals,
      });

      const created = data?.bulletin || data?.data?.bulletin || data?.data || data;
      if (created?._id) {
        setBulletins((previous) => [created, ...previous.filter((item) => item._id !== created._id)]);
      }
      setForm(initialForm());
      setShowCreate(false);
      setSuccess(data?.message || "Emergency bulletin published.");
      await fetchBulletins();
    } catch (err) {
      setError(err.message || err.response?.data?.message || "Could not publish the bulletin.");
    } finally {
      setActionLoading("");
    }
  };

  const handleRespond = async (bulletin, hospital) => {
    if (!hospital?._id) {
      setError("Hospital information is missing. Please refresh the bulletin.");
      return;
    }

    setActionLoading(`respond-${bulletin._id}`);
    setError("");
    setSuccess("");
    try {
      const { data } = await api.post(`/emergency-bulletins/${bulletin._id}/respond`, {
        response: "going",
        hospitalId: hospital._id,
      });
      setSuccess(data?.message || "Your emergency response has been registered.");
      await fetchBulletins();
    } catch (err) {
      setError(err.response?.data?.message || "Could not register your response.");
    } finally {
      setActionLoading("");
    }
  };

  const handleClose = async (bulletinId) => {
    if (!window.confirm("Close this emergency bulletin? Further alerts will stop.")) return;

    setActionLoading(`close-${bulletinId}`);
    setError("");
    setSuccess("");
    try {
      const { data } = await api.patch(`/emergency-bulletins/${bulletinId}/close`);
      setSuccess(data?.message || "Emergency bulletin closed.");
      await fetchBulletins();
    } catch (err) {
      setError(err.response?.data?.message || "Could not close the bulletin.");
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
      const { data } = await api.patch(`/emergency-bulletins/${bulletinId}`, {
        title: editForm.title.trim(),
        description: editForm.description.trim(),
        injuredCount: Math.max(0, Number(editForm.injuredCount) || 0),
      });
      setEditingId("");
      setSuccess(data?.message || "Emergency bulletin updated.");
      await fetchBulletins();
    } catch (err) {
      setError(err.response?.data?.message || "Could not update the bulletin.");
    } finally {
      setActionLoading("");
    }
  };

  const getResponses = (bulletin) => bulletin.responses || bulletin.responderList || [];
  const getResponseDonorId = (response) =>
    String(response.donor?._id || response.donor?.id || response.donor || "");
  const isGoing = (bulletin, hospitalId) =>
    getResponses(bulletin).some((response) => {
      const responseHospitalId = String(
        response.hospital?._id || response.hospitalId?._id || response.hospitalId || response.hospital || ""
      );
      return (
        getResponseDonorId(response) === userId &&
        responseHospitalId === String(hospitalId) &&
        ["going", "going_to_hospital", "arrived"].includes(response.response || response.status)
      );
    });

  const countGoing = (bulletin) =>
    getResponses(bulletin).filter((response) =>
      ["going", "going_to_hospital", "arrived"].includes(response.response || response.status)
    ).length;

  const countArrived = (bulletin) =>
    getResponses(bulletin).filter((response) =>
      ["arrived"].includes(response.response || response.status)
    ).length;

  return (
    <section className="eb-page">
      <header className="eb-heading">
        <div>
          <span className="eb-eyebrow"><span className="eb-heading-light" /> DISASTER RESPONSE NETWORK</span>
          <h1>Emergency Bulletins</h1>
          <p>Urgent blood requirements from hospitals during major emergencies.</p>
        </div>
        {isAdmin && (
          <button className="eb-primary-button" type="button" onClick={() => setShowCreate((value) => !value)}>
            {showCreate ? "Cancel" : "+ Create Bulletin"}
          </button>
        )}
      </header>

      {error && <div className="eb-message eb-message-error" role="alert">{error}</div>}
      {success && <div className="eb-message eb-message-success" role="status">{success}</div>}

      {isAdmin && showCreate && (
        <form className="eb-create-panel" onSubmit={handleCreate}>
          <div className="eb-panel-title">
            <div><span className="eb-eyebrow">ADMIN CONTROL</span><h2>Publish emergency bulletin</h2></div>
          </div>
          <div className="eb-form-grid">
            <label>Incident title<input required maxLength="160" value={form.title} onChange={(event) => setForm((prev) => ({ ...prev, title: event.target.value }))} placeholder="Major road accident..." /></label>
            <label>Injured people<input type="number" min="0" value={form.injuredCount} onChange={(event) => setForm((prev) => ({ ...prev, injuredCount: event.target.value }))} /></label>
            <label className="eb-full-field">Incident details<textarea required rows="3" value={form.description} onChange={(event) => setForm((prev) => ({ ...prev, description: event.target.value }))} placeholder="Describe the incident and urgent needs..." /></label>
          </div>

          {form.hospitals.map((hospital, hospitalIndex) => (
            <fieldset className="eb-hospital-form" key={hospitalIndex}>
              <legend>Hospital {hospitalIndex + 1}</legend>
              {form.hospitals.length > 1 && (
                <button type="button" className="eb-text-button eb-remove-hospital" onClick={() => setForm((prev) => ({ ...prev, hospitals: prev.hospitals.filter((_, index) => index !== hospitalIndex) }))}>Remove hospital</button>
              )}
              <div className="eb-form-grid">
                <label>Hospital name<input required value={hospital.name} onChange={(event) => updateHospital(hospitalIndex, "name", event.target.value)} /></label>
                <label>Address<input required value={hospital.address} onChange={(event) => updateHospital(hospitalIndex, "address", event.target.value)} /></label>
                <label>Latitude<input type="number" step="any" required value={hospital.latitude} onChange={(event) => updateHospital(hospitalIndex, "latitude", event.target.value)} /></label>
                <label>Longitude<input type="number" step="any" required value={hospital.longitude} onChange={(event) => updateHospital(hospitalIndex, "longitude", event.target.value)} /></label>
              </div>
              <div className="eb-requirements-heading"><strong>Blood requirements</strong><button type="button" className="eb-text-button" onClick={() => addRequirement(hospitalIndex)}>+ Add blood group</button></div>
              {hospital.bloodRequirements.map((requirement, requirementIndex) => (
                <div className="eb-requirement-row" key={requirementIndex}>
                  <select aria-label="Blood group" value={requirement.bloodGroup} onChange={(event) => updateRequirement(hospitalIndex, requirementIndex, "bloodGroup", event.target.value)}>
                    {BLOOD_GROUPS.map((group) => <option key={group} value={group}>{group}</option>)}
                  </select>
                  <input aria-label="Required units" type="number" min="1" required value={requirement.requiredUnits} onChange={(event) => updateRequirement(hospitalIndex, requirementIndex, "requiredUnits", event.target.value)} />
                  {hospital.bloodRequirements.length > 1 && <button type="button" className="eb-icon-button" aria-label="Remove blood requirement" onClick={() => removeRequirement(hospitalIndex, requirementIndex)}>×</button>}
                </div>
              ))}
            </fieldset>
          ))}
          <button type="button" className="eb-secondary-button" onClick={() => setForm((prev) => ({ ...prev, hospitals: [...prev.hospitals, createHospital()] }))}>+ Add another hospital</button>
          <button className="eb-primary-button eb-publish-button" type="submit" disabled={actionLoading === "create"}>{actionLoading === "create" ? "Broadcasting..." : "🚨 Publish emergency bulletin"}</button>
        </form>
      )}

      {loading ? (
        <div className="eb-state-card"><span className="eb-loading-orb" />Loading emergency broadcasts...</div>
      ) : activeBulletins.length === 0 ? (
        <div className="eb-state-card eb-clear-state"><span className="eb-shield">✓</span><h2>No active emergency</h2><p>There are no active mass-casualty bulletins right now.</p></div>
      ) : (
        <div className="eb-cards">
          {activeBulletins.map((bulletin) => {
            const responses = getResponses(bulletin);
            const going = countGoing(bulletin);
            const arrived = countArrived(bulletin);
            return (
              <article className="eb-card" key={bulletin._id}>
                <div className="eb-card-lights" aria-hidden="true"><span /><span /><span /></div>
                <div className="eb-card-content">
                  <div className="eb-card-meta">
                    <span className="eb-live-label"><span className="eb-live-dot" /> ACTIVE EMERGENCY</span>
                    <span className="eb-injured-label">🚑 {bulletin.injuredCount ?? 0} injured</span>
                    {bulletin.createdAt && <time>{new Date(bulletin.createdAt).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })}</time>}
                  </div>
                  <h2>{bulletin.title || "Emergency blood requirement"}</h2>
                  <p className="eb-description">{bulletin.description}</p>
                  <div className="eb-response-stats">
                    <span><strong>{going}</strong> Responding</span>
                    <span><strong>{arrived}</strong> Arrived</span>
                    <span><strong>{responses.length}</strong> Total responses</span>
                  </div>

                  <div className="eb-hospital-list">
                    {(bulletin.hospitals || []).map((hospital, index) => {
                      const requirements = hospital.bloodRequirements || [];
                      const respondedAtHospital = isGoing(bulletin, hospital._id);

                      return (
                        <section className="eb-hospital-card" key={hospital._id || index}>
                          <div className="eb-hospital-heading"><span className="eb-hospital-number">{String(index + 1).padStart(2, "0")}</span><div><h3>{hospital.name || "Hospital"}</h3><p>{hospital.address || "Address not provided"}</p></div></div>
                          <div className="eb-blood-needs">
                            {requirements.map((requirement, requirementIndex) => (
                              <span className="eb-blood-chip" key={requirement._id || requirementIndex}>
                                <b>{requirement.bloodGroup}</b><span>{requirement.remainingUnits ?? requirement.requiredUnits ?? 0} units needed</span>
                              </span>
                            ))}
                          </div>
                          {!isAdmin && (
                            <button
                              type="button"
                              className={`eb-respond-button ${respondedAtHospital ? "eb-responded" : ""}`}
                              disabled={respondedAtHospital || actionLoading === `respond-${bulletin._id}`}
                              onClick={() => handleRespond(bulletin, hospital)}
                            >
                              {actionLoading === `respond-${bulletin._id}` ? "Registering response..." : respondedAtHospital ? "✓ Response registered" : "I'm going to this hospital"}
                            </button>
                          )}
                        </section>
                      );
                    })}
                  </div>

                  {isAdmin && (
                    <div className="eb-admin-actions">
                      <button type="button" className="eb-secondary-button" onClick={() => beginEdit(bulletin)}>Edit bulletin</button>
                      <button type="button" className="eb-close-button" disabled={actionLoading === `close-${bulletin._id}`} onClick={() => handleClose(bulletin._id)}>{actionLoading === `close-${bulletin._id}` ? "Closing..." : "Close bulletin"}</button>
                    </div>
                  )}

                  {editingId === bulletin._id && (
                    <form className="eb-edit-form" onSubmit={(event) => handleUpdate(event, bulletin._id)}>
                      <label>Title<input required value={editForm.title} onChange={(event) => setEditForm((prev) => ({ ...prev, title: event.target.value }))} /></label>
                      <label>Description<textarea required rows="3" value={editForm.description} onChange={(event) => setEditForm((prev) => ({ ...prev, description: event.target.value }))} /></label>
                      <label>Injured count<input type="number" min="0" value={editForm.injuredCount} onChange={(event) => setEditForm((prev) => ({ ...prev, injuredCount: event.target.value }))} /></label>
                      <div><button type="submit" className="eb-primary-button" disabled={actionLoading === `update-${bulletin._id}`}>{actionLoading === `update-${bulletin._id}` ? "Saving..." : "Save changes"}</button><button type="button" className="eb-text-button" onClick={() => setEditingId("")}>Cancel</button></div>
                    </form>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
      <button type="button" className="eb-refresh-button" onClick={fetchBulletins} disabled={loading}>↻ Refresh bulletins</button>
    </section>
  );
}

export default EmergencyBulletin;
