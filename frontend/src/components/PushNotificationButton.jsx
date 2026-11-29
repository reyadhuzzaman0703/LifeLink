
import { useState } from "react";
import { getToken } from "firebase/messaging";
import api from "../services/api";
import { getFirebaseMessaging } from "../services/firebase";

function PushNotificationButton() {
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");

  const handleEnableNotifications = async () => {
    try {
      setLoading(true);
      setMessage("");

      if (!("serviceWorker" in navigator)) {
        throw new Error(
          "Your browser does not support Service Workers."
        );
      }

      if (!("Notification" in window)) {
        throw new Error(
          "Your browser does not support notifications."
        );
      }

      const permission = await Notification.requestPermission();

      if (permission !== "granted") {
        setMessage("Notification permission was not granted.");
        return;
      }

      const registration =
        await navigator.serviceWorker.register(
          "/firebase-messaging-sw.js",
          {
            scope: "/",
          }
        );

      await navigator.serviceWorker.ready;

      if (!registration.active) {
        throw new Error(
          "Service Worker is not active yet. Please refresh and try again."
        );
      }

      const messaging = await getFirebaseMessaging();

      if (!messaging) {
        throw new Error(
          "Firebase Messaging is not supported in this browser."
        );
      }

      const vapidKey =
        import.meta.env.VITE_FIREBASE_VAPID_KEY;

      if (!vapidKey) {
        throw new Error(
          "Firebase VAPID key is missing from frontend .env."
        );
      }

      const token = await getToken(messaging, {
        vapidKey,
        serviceWorkerRegistration: registration,
      });

      if (!token) {
        throw new Error(
          "Firebase could not generate a notification token."
        );
      }

      await api.post("/notifications/register-token", {
        token,
      });

      setMessage("Notifications enabled successfully!");
    } catch (error) {
      console.error("Push notification error:", error);

      setMessage(
        error.response?.data?.message ||
          error.message ||
          "Failed to enable notifications."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="push-notification-container">
      <button
        type="button"
        className="push-notification-button"
        onClick={handleEnableNotifications}
        disabled={loading}
      >
        {loading
          ? "Enabling..."
          : "🔔 Enable Notifications"}
      </button>

      {message && (
        <p className="push-notification-message">
          {message}
        </p>
      )}
    </div>
  );
}

export default PushNotificationButton;
