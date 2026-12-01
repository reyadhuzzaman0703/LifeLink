
import { useEffect, useState } from "react";
import api from "../services/api";
import "./DonorNotifications.css";

function DonorNotifications({ user }) {
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [selectedNotification, setSelectedNotification] = useState(null);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [startingChatId, setStartingChatId] = useState(null);
  const [activeChatId, setActiveChatId] = useState(null);
  const [chatData, setChatData] = useState(null);
  const [confirmationData, setConfirmationData] = useState(null);
  const [chatMessages, setChatMessages] = useState([]);
  const [messageInput, setMessageInput] = useState("");
  const [chatLoading, setChatLoading] = useState(false);
  const [sendingMessage, setSendingMessage] = useState(false);
  const [confirmingAction, setConfirmingAction] = useState(false);

  const token = localStorage.getItem("lifelink_token");
  const currentUserId = user?._id || user?.id;

  const fetchNotifications = async () => {
    try {
      setLoading(true);
      setError("");

      const response = await api.get("/donor-notifications", {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      setNotifications(response.data.notifications || []);
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Could not load donor notifications."
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchNotifications();

    const notificationIdParam = new URLSearchParams(window.location.search).get(
      "notificationId"
    );
    if (notificationIdParam) {
      handleViewDetails(notificationIdParam);
    }
  }, []);

  const handleViewDetails = async (id) => {
    try {
      setDetailsLoading(true);
      setSelectedNotification(null);
      setError("");

      const response = await api.get(
        `/donor-notifications/${id}`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      setSelectedNotification(response.data.notification);
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Could not load notification details."
      );
    } finally {
      setDetailsLoading(false);
    }
  };

  const handleStartChat = async (notificationId) => {
    try {
      setStartingChatId(notificationId);
      setError("");
      setSuccess("");

      const response = await api.post(
        `/chats/notification/${notificationId}/start`,
        {},
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      const chat = response.data.chat;
      const chatId = chat?._id || chat?.id;

      setActiveChatId(chatId || null);
      setSuccess(
        response.data.message || "Chat started successfully."
      );

      await fetchNotifications();
      await handleOpenChat(notificationId);
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Could not start chat. Please try again."
      );
    } finally {
      setStartingChatId(null);
    }
  };

  const handleOpenChat = async (notificationId) => {
    try {
      setChatLoading(true);
      setError("");

      const chatRes = await api.get(`/chats/notification/${notificationId}`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      const chat = chatRes.data.chat;
      setChatData(chat);
      setConfirmationData(chatRes.data.confirmation || null);
      setActiveChatId(chat?._id || null);

      if (chat?._id) {
        const msgRes = await api.get(`/chats/${chat._id}/messages`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        setChatMessages(msgRes.data.messages || []);
      }
    } catch (err) {
      setError(
        err.response?.data?.message || "Could not load chat conversation."
      );
    } finally {
      setChatLoading(false);
    }
  };

  const handleSendMessage = async (event) => {
    event.preventDefault();
    if (!chatData?._id || !messageInput.trim()) return;

    try {
      setSendingMessage(true);
      setError("");

      const res = await api.post(
        `/chats/${chatData._id}/messages`,
        { content: messageInput.trim() },
        { headers: { Authorization: `Bearer ${token}` } }
      );

      if (res.data?.data) {
        setChatMessages((prev) => [...prev, res.data.data]);
      }
      setMessageInput("");
    } catch (err) {
      setError(err.response?.data?.message || "Could not send message.");
    } finally {
      setSendingMessage(false);
    }
  };

  const handleSubmitConfirmation = async (answer) => {
    if (!chatData?._id) return;

    try {
      setConfirmingAction(true);
      setError("");
      setSuccess("");

      const res = await api.post(
        `/chats/${chatData._id}/confirmation`,
        { response: answer },
        { headers: { Authorization: `Bearer ${token}` } }
      );

      setConfirmationData(res.data.confirmation || null);
      setSuccess(res.data.message || "Confirmation recorded.");

      if (res.data.confirmation?.status && res.data.confirmation.status !== "pending") {
        setChatData((prev) => (prev ? { ...prev, status: "ended" } : prev));
      }

      await fetchNotifications();
    } catch (err) {
      setError(
        err.response?.data?.message || "Could not submit confirmation."
      );
    } finally {
      setConfirmingAction(false);
    }
  };

  const formatStatus = (status) => {
    const labels = {
      notified: "New Notification",
      chat_started: "Chat Started",
      awaiting_confirmation: "Awaiting Confirmation",
      confirmed: "Confirmed",
      declined: "Declined",
      expired: "Expired",
    };

    return labels[status] || status;
  };

  const getHospitalName = (hospital) => {
    if (typeof hospital === "string") return hospital;
    return hospital?.name || "Hospital not specified";
  };

  const isDonor = (notification) => {
    const donorId =
      notification.donor?._id || notification.donor;

    return donorId?.toString() === currentUserId?.toString();
  };

  return (
    <div className="donor-notifications-page">
      <section className="donor-notifications-heading">
        <div>
          <span className="feed-eyebrow">LIFELINK COMMUNITY</span>
          <h1>Donor Notifications</h1>
          <p>Blood donation requests sent to you.</p>
        </div>

        <button
          className="donor-notification-refresh"
          onClick={fetchNotifications}
          disabled={loading}
        >
          {loading ? "Loading..." : "Refresh"}
        </button>
      </section>

      {error && (
        <div className="feed-status feed-error">
          {error}
        </div>
      )}

      {success && (
        <div className="feed-status">
          {success}
          {activeChatId && (
            <p>Chat ID: {activeChatId}</p>
          )}
        </div>
      )}

      {loading && (
        <div className="feed-status">
          Loading notifications...
        </div>
      )}

      {!loading && !error && notifications.length === 0 && (
        <div className="donor-notification-empty">
          <h3>No notifications yet</h3>
          <p>
            When someone sends a blood request matching your profile,
            you will receive a notification here.
          </p>
        </div>
      )}

      {!loading && notifications.length > 0 && (
        <div className="donor-notification-list">
          {notifications.map((notification) => {
            const request = notification.bloodRequest || {};
            const donor = isDonor(notification);
            const person = donor
              ? notification.requester
              : notification.donor;

            return (
              <article
                className="donor-notification-card"
                key={notification._id}
              >
                <div className="donor-notification-card-top">
                  <span className="blood-group-badge">
                    {request.bloodGroup || "N/A"}
                  </span>

                  <span
                    className={`donor-notification-status ${notification.status}`}
                  >
                    {formatStatus(notification.status)}
                  </span>
                </div>

                <h3>
                  {donor
                    ? "Blood donation request"
                    : "Your blood request update"}
                </h3>

                <div className="donor-notification-info">
                  <p>
                    <span>{donor ? "Requester" : "Donor"}</span>
                    <strong>{person?.name || "User"}</strong>
                  </p>

                  <p>
                    <span>Units needed</span>
                    <strong>{request.units ?? 0} bags</strong>
                  </p>

                  <p>
                    <span>Hospital</span>
                    <strong>{getHospitalName(request.hospital)}</strong>
                  </p>

                  <p>
                    <span>Urgency</span>
                    <strong>{request.urgency || "Normal"}</strong>
                  </p>
                </div>

                <div className="donor-notification-card-bottom">
                  <span>
                    {notification.notifiedAt
                      ? new Date(notification.notifiedAt).toLocaleString()
                      : "Recently"}
                  </span>

                  <div>
                    <button
                      className="request-details-button"
                      onClick={() =>
                        handleViewDetails(notification._id)
                      }
                    >
                      View Details
                    </button>

                    {donor && notification.status === "notified" && (
                      <button
                        className="request-details-button"
                        onClick={() =>
                          handleStartChat(notification._id)
                        }
                        disabled={startingChatId === notification._id}
                      >
                        {startingChatId === notification._id
                          ? "Starting..."
                          : "Start Chat"}
                      </button>
                    )}

                    {notification.status !== "notified" && (
                      <button
                        className="request-details-button"
                        onClick={() => handleOpenChat(notification._id)}
                      >
                        Open Chat
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {detailsLoading && (
        <div className="donor-notification-modal-overlay">
          <div className="donor-notification-modal">
            Loading notification details...
          </div>
        </div>
      )}

      {selectedNotification && (
        <div
          className="donor-notification-modal-overlay"
          onClick={() => setSelectedNotification(null)}
        >
          <div
            className="donor-notification-modal"
            onClick={(event) => event.stopPropagation()}
          >
            <button
              className="donor-notification-modal-close"
              onClick={() => setSelectedNotification(null)}
            >
              ×
            </button>

            <span className="feed-eyebrow">NOTIFICATION DETAILS</span>
            <h2>
              {selectedNotification.bloodRequest?.bloodGroup || "Blood"}{" "}
              Blood Request
            </h2>

            <p>
              Status:{" "}
              {formatStatus(selectedNotification.status)}
            </p>

            <p>
              Donor confirmation:{" "}
              {selectedNotification.donorConfirmation}
            </p>

            <p>
              Requester confirmation:{" "}
              {selectedNotification.requesterConfirmation}
            </p>

            {selectedNotification.confirmationDeadline && (
              <p>
                Confirmation deadline:{" "}
                {new Date(
                  selectedNotification.confirmationDeadline
                ).toLocaleString()}
              </p>
            )}
          </div>
        </div>
      )}

      {(chatLoading || chatData) && (
        <div
          className="donor-notification-modal-overlay"
          onClick={() => {
            setChatData(null);
            setConfirmationData(null);
            setChatMessages([]);
          }}
        >
          <div
            className="donor-notification-modal"
            onClick={(event) => event.stopPropagation()}
          >
            <button
              className="donor-notification-modal-close"
              onClick={() => {
                setChatData(null);
                setConfirmationData(null);
                setChatMessages([]);
              }}
            >
              ×
            </button>

            <span className="feed-eyebrow">BLOOD REQUEST CHAT</span>
            <h2>
              {chatData?.bloodRequest?.bloodGroup || "Blood"} Request Chat
            </h2>

            {chatLoading ? (
              <p>Loading chat...</p>
            ) : (
              <>
                <p>
                  Chat Status: <strong>{chatData?.status}</strong>
                  {confirmationData?.deadline && (
                    <>
                      {" · "}Deadline:{" "}
                      {new Date(confirmationData.deadline).toLocaleTimeString()}
                    </>
                  )}
                </p>

                {confirmationData && (
                  <p>
                    Confirmation: Donor ({confirmationData.donorConfirmation}) ·
                    Requester ({confirmationData.requesterConfirmation}) ·{" "}
                    <strong>{confirmationData.status}</strong>
                  </p>
                )}

                <div
                  style={{
                    maxHeight: "220px",
                    overflowY: "auto",
                    margin: "12px 0",
                    padding: "10px",
                    border: "1px solid #333",
                    borderRadius: "8px",
                  }}
                >
                  {chatMessages.length === 0 ? (
                    <p>No messages yet. Say hello to coordinate donation.</p>
                  ) : (
                    chatMessages.map((msg) => (
                      <div key={msg._id} style={{ marginBottom: "8px" }}>
                        <strong>{msg.sender?.name || "User"}: </strong>
                        <span>{msg.content}</span>
                      </div>
                    ))
                  )}
                </div>

                {chatData?.status === "active" && (
                  <>
                    <form
                      onSubmit={handleSendMessage}
                      style={{ display: "flex", gap: "8px", marginBottom: "12px" }}
                    >
                      <input
                        type="text"
                        value={messageInput}
                        onChange={(e) => setMessageInput(e.target.value)}
                        placeholder="Type a message..."
                        style={{ flex: 1, padding: "8px" }}
                      />
                      <button
                        type="submit"
                        className="request-details-button"
                        disabled={sendingMessage || !messageInput.trim()}
                      >
                        {sendingMessage ? "Sending..." : "Send"}
                      </button>
                    </form>

                    {confirmationData?.status === "pending" && (
                      <div style={{ display: "flex", gap: "8px" }}>
                        <button
                          type="button"
                          className="request-details-button"
                          disabled={confirmingAction}
                          onClick={() => handleSubmitConfirmation("yes")}
                        >
                          Confirm Yes
                        </button>
                        <button
                          type="button"
                          className="request-details-button"
                          disabled={confirmingAction}
                          onClick={() => handleSubmitConfirmation("no")}
                        >
                          Decline No
                        </button>
                      </div>
                    )}
                  </>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default DonorNotifications;