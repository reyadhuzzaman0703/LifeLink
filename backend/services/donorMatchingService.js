
import User from "../models/User.js";
import { getRouteMatrix } from "./openRouteService.js";

const toRad = (deg) => (deg * Math.PI) / 180;

const haversineKm = (lat1, lon1, lat2, lon2) => {
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
};

export const findMatchingDonors = async ({
  bloodGroup,
  requesterId,
  requesterLocationPoint,
}) => {
  if (
    !requesterLocationPoint ||
    requesterLocationPoint.type !== "Point" ||
    !Array.isArray(requesterLocationPoint.coordinates) ||
    requesterLocationPoint.coordinates.length !== 2
  ) {
    throw new Error("Requester location point is required");
  }

  const [requesterLongitude, requesterLatitude] =
    requesterLocationPoint.coordinates;

  if (
    !Number.isFinite(requesterLongitude) ||
    !Number.isFinite(requesterLatitude)
  ) {
    throw new Error("Invalid requester location coordinates");
  }

  const eligibilityDate = new Date();
  eligibilityDate.setDate(eligibilityDate.getDate() - 90);

  const donors = await User.find({
    _id: { $ne: requesterId },
    role: "user",
    isActive: true,
    isAvailable: true,
    bloodGroup,
    $or: [
      { lastDonationDate: null },
      { lastDonationDate: { $lte: eligibilityDate } },
    ],
    locationPoint: {
      $near: {
        $geometry: requesterLocationPoint,
        $maxDistance: 50000,
      },
    },
  }).select("name bloodGroup location locationPoint lastDonationDate");

  if (donors.length === 0) return [];

  const coordinates = [
    {
      latitude: requesterLatitude,
      longitude: requesterLongitude,
    },
    ...donors.map((donor) => ({
      longitude: donor.locationPoint.coordinates[0],
      latitude: donor.locationPoint.coordinates[1],
    })),
  ];

  let routeData = {
    distances: donors.map(() => null),
    durations: donors.map(() => null),
  };

  try {
    routeData = await getRouteMatrix(coordinates);
  } catch (err) {
    console.error("Route matrix fallback to Haversine:", err.message);
  }

  const matchedDonors = donors.map((donor, index) => {
    const distance = routeData.distances?.[index] ?? null;
    const duration = routeData.durations?.[index] ?? null;
    const [donorLon, donorLat] = donor.locationPoint.coordinates;
    const fallbackKm = haversineKm(
      requesterLatitude,
      requesterLongitude,
      donorLat,
      donorLon
    );

    return {
      _id: donor._id,
      name: donor.name,
      bloodGroup: donor.bloodGroup,
      location: donor.location,
      lastDonationDate: donor.lastDonationDate,
      roadDistanceKm:
        distance !== null
          ? Number(distance.toFixed(2))
          : Number(fallbackKm.toFixed(2)),
      estimatedTravelMinutes:
        duration !== null
          ? Number((duration / 60).toFixed(1))
          : null,
    };
  });

  matchedDonors.sort((a, b) => {
    if (a.roadDistanceKm === null) return 1;
    if (b.roadDistanceKm === null) return -1;

    return a.roadDistanceKm - b.roadDistanceKm;
  });

  return matchedDonors;
};
