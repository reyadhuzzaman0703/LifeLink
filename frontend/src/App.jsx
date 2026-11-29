
import { useEffect, useState } from "react";
import { onMessage } from "firebase/messaging";
import api from "./services/api";
import { getFirebaseMessaging } from "./services/firebase";
import Auth from "./pages/Auth";
import Dashboard from "./pages/Dashboard";
import Profile from "./pages/Profile";
import PushNotificationButton from "./components/PushNotificationButton";
import "./components/PushNotificationButton.css";
import "./components/ForegroundNotification.css";
import "./App.css";

function isProfileComplete(user) {
  return (
    Boolean(user?.name?.trim()) &&
    Boolean(user?.phone?.trim()) &&
    Boolean(user?.bloodGroup) &&
    user?.locationPoint?.type === "Point" &&
    Array.isArray(user?.locationPoint?.coordinates) &&
    user.locationPoint.coordinates.length === 2
  );
}

function App() {
  const [user, setUser] = useState(null);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [verificationStatus, setVerificationStatus] =
    useState("checking");
  const [verificationMessage, setVerificationMessage] =
    useState("");
  const [foregroundNotification, setForegroundNotification] =
    useState(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const verificationToken = params.get("token");

    if (window.location.pathname === "/verify-email") {
      if (!verificationToken) {
        setVerificationStatus("error");
        setVerificationMessage(
          "Verification token is missing."
        );
        setCheckingAuth(false);
        return;
      }

      api
        .post("/auth/verify-email", {
          token: verificationToken,
        })
        .then((response) => {
          setVerificationStatus("success");
          setVerificationMessage(response.data.message);
        })
        .catch((error) => {
          setVerificationStatus("error");
          setVerificationMessage(
            error.response?.data?.message ||
              "Email verification failed. Please try again."
          );
        })
        .finally(() => {
          setCheckingAuth(false);
          window.history.replaceState({}, "", "/");
        });

      return;
    }

    const token = localStorage.getItem("lifelink_token");

    if (!token) {
      setCheckingAuth(false);
      return;
    }

    api
      .get("/auth/me", {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      })
      .then((response) => {
        const authenticatedUser = response.data.user;

        setUser(authenticatedUser);

        localStorage.setItem(
          "lifelink_user",
          JSON.stringify(authenticatedUser)
        );
      })
      .catch(() => {
        localStorage.removeItem("lifelink_token");
        localStorage.removeItem("lifelink_user");
      })
      .finally(() => {
        setCheckingAuth(false);
      });
  }, []);

  useEffect(() => {
    if (
      !user ||
      !("Notification" in window) ||
      Notification.permission !== "granted"
    ) {
      return;
    }

    let unsubscribe;
    let cancelled = false;

    const setupForegroundListener = async () => {
      try {
        const messaging = await getFirebaseMessaging();

        if (!messaging || cancelled) {
          return;
        }

        unsubscribe = onMessage(
          messaging,
          (payload) => {
            const title =
              payload.notification?.title ||
              payload.data?.title ||
              "LifeLink Notification";

            const body =
              payload.notification?.body ||
              payload.data?.body ||
              "You have a new notification.";

            setForegroundNotification({
              title,
              body,
            });
          }
        );
      } catch (error) {
        console.error(
          "Foreground notification listener error:",
          error
        );
      }
    };

    setupForegroundListener();

    return () => {
      cancelled = true;

      if (unsubscribe) {
        unsubscribe();
      }
    };
  }, [user]);

  const handleAuthSuccess = (authenticatedUser) => {
    setUser(authenticatedUser);

    localStorage.setItem(
      "lifelink_user",
      JSON.stringify(authenticatedUser)
    );
  };

  const handleUserUpdate = (updatedUser) => {
    setUser((previousUser) => ({
      ...previousUser,
      ...updatedUser,
    }));

    localStorage.setItem(
      "lifelink_user",
      JSON.stringify({
        ...user,
        ...updatedUser,
      })
    );
  };

  const handleLogout = () => {
    localStorage.removeItem("lifelink_token");
    localStorage.removeItem("lifelink_user");
    setUser(null);
    setForegroundNotification(null);
  };

  if (checkingAuth) {
    return (
      <main className="app-loading">
        <div className="loading-heart">♥</div>

        <p>
          {verificationStatus === "checking"
            ? "Preparing your LifeLink..."
            : "Verifying your email..."}
        </p>
      </main>
    );
  }

  if (verificationStatus !== "checking") {
    return (
      <main className="app-loading">
        <div className="loading-heart">
          {verificationStatus === "success" ? "♥" : "!"}
        </div>

        <h2>
          {verificationStatus === "success"
            ? "Email Verified!"
            : "Verification Failed"}
        </h2>

        <p>{verificationMessage}</p>

        <button
          onClick={() => {
            setVerificationStatus("checking");
            setVerificationMessage("");
          }}
        >
          Continue to LifeLink
        </button>
      </main>
    );
  }

  if (!user) {
    return <Auth onAuthSuccess={handleAuthSuccess} />;
  }

  if (!isProfileComplete(user)) {
    return (
      <Profile
        user={user}
        activeSection="profile"
        onUserUpdate={handleUserUpdate}
      />
    );
  }

  return (
    <>
      <Dashboard
        user={user}
        onLogout={handleLogout}
        onUserUpdate={handleUserUpdate}
      />

      <PushNotificationButton />

      {foregroundNotification && (
        <div
          className="foreground-notification"
          role="status"
        >
          <div className="foreground-notification-icon">
            ♥
          </div>

          <div className="foreground-notification-content">
            <h4>{foregroundNotification.title}</h4>
            <p>{foregroundNotification.body}</p>
          </div>

          <button
            type="button"
            className="foreground-notification-close"
            aria-label="Dismiss notification"
            onClick={() => setForegroundNotification(null)}
          >
            ×
          </button>
        </div>
      )}
    </>
  );
}

export default App;
