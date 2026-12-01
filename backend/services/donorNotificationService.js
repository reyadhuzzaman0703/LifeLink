import BloodRequest from "../models/BloodRequest.js";
import DonorNotification from "../models/DonorNotification.js";
import User from "../models/User.js";
import { findMatchingDonors } from "./donorMatchingService.js";
import { sendPushNotification } from "./pushNotificationService.js";
import { getHospitalCoordinates } from "./openRouteService.js";

export const notifyNextDonor = async (bloodRequestId) => {
  const now = new Date();

  const bloodRequest = await BloodRequest.findOne({
    _id: bloodRequestId,
    status: "active",
    searchStatus: "running",
    neededAt: { $gt: now },
  });

  if (!bloodRequest) {
    return {
      success: false,
      message: "Active blood request not found",
    };
  }

  if (bloodRequest.confirmedUnits >= bloodRequest.units) {
    return {
      success: false,
      message: "Required blood units already fulfilled",
    };
  }

  let targetLocationPoint = null;

  if (
    Number.isFinite(bloodRequest.hospitalCoordinates?.latitude) &&
    Number.isFinite(bloodRequest.hospitalCoordinates?.longitude)
  ) {
    targetLocationPoint = {
      type: "Point",
      coordinates: [
        bloodRequest.hospitalCoordinates.longitude,
        bloodRequest.hospitalCoordinates.latitude,
      ],
    };
  } else {
    const requester = await User.findById(bloodRequest.requester).select(
      "locationPoint"
    );

    if (
      requester?.locationPoint &&
      requester.locationPoint.type === "Point" &&
      Array.isArray(requester.locationPoint.coordinates) &&
      requester.locationPoint.coordinates.length === 2
    ) {
      targetLocationPoint = requester.locationPoint;
    }
  }

  if (!targetLocationPoint) {
    const pinnedMatch = String(bloodRequest.hospital || "").match(
      /\(\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*\)/
    );

    if (pinnedMatch) {
      const latitude = Number(pinnedMatch[1]);
      const longitude = Number(pinnedMatch[2]);
      targetLocationPoint = {
        type: "Point",
        coordinates: [longitude, latitude],
      };
      bloodRequest.hospitalCoordinates = { latitude, longitude };
      await bloodRequest.save();
    } else if (bloodRequest.hospital || bloodRequest.location) {
      try {
        const geocoded = await getHospitalCoordinates(
          bloodRequest.hospital,
          bloodRequest.location
        );
        if (
          Number.isFinite(geocoded?.latitude) &&
          Number.isFinite(geocoded?.longitude)
        ) {
          targetLocationPoint = {
            type: "Point",
            coordinates: [geocoded.longitude, geocoded.latitude],
          };
          bloodRequest.hospitalCoordinates = {
            latitude: geocoded.latitude,
            longitude: geocoded.longitude,
          };
          await bloodRequest.save();
        }
      } catch (geoError) {
        console.error(
          "Hospital geocode fallback failed:",
          geoError.message
        );
      }
    }
  }

  if (!targetLocationPoint) {
    return {
      success: false,
      message: "Requester or hospital location point is missing",
    };
  }

  if (bloodRequest.currentRadiusKm < 20) {
    bloodRequest.currentRadiusKm = 20;
  }
  if ((bloodRequest.maxRadiusKm || 0) < 40) {
    bloodRequest.maxRadiusKm = 40;
  }

  const matchingDonors = await findMatchingDonors({
    bloodGroup: bloodRequest.bloodGroup,
    requesterId: bloodRequest.requester,
    requesterLocationPoint: targetLocationPoint,
  });

  const notifiedRecords = await DonorNotification.find({
    bloodRequest: bloodRequest._id,
  }).select("donor");

  const notifiedDonorIds = new Set(
    notifiedRecords.map((record) => record.donor.toString())
  );

  const nextDonor = matchingDonors.find(
    (donor) =>
      donor.roadDistanceKm !== null &&
      donor.roadDistanceKm <= bloodRequest.currentRadiusKm &&
      !notifiedDonorIds.has(donor._id.toString())
  );

  if (!nextDonor) {
    const retryInterval = 3 * 60 * 1000;

    bloodRequest.nextDonorNotificationAt = new Date(
      now.getTime() + retryInterval
    );

    await bloodRequest.save();

    return {
      success: false,
      message: "No new eligible donor found. Retry scheduled.",
    };
  }

  const notification = await DonorNotification.create({
    bloodRequest: bloodRequest._id,
    donor: nextDonor._id,
    requester: bloodRequest.requester,
    status: "notified",
  });

  const notificationInterval =
    bloodRequest.urgency === "emergency"
      ? 5 * 60 * 1000
      : 4 * 60 * 60 * 1000;

  bloodRequest.nextDonorNotificationAt = new Date(
    now.getTime() + notificationInterval
  );

  await bloodRequest.save();

  let pushResult;

  try {
    pushResult = await sendPushNotification(nextDonor._id, {
      title: "Blood Donation Request",
      body: "A nearby blood donation request matches your blood group. Open LifeLink to view details.",
      data: {
        type: "blood_request",
        bloodRequestId: bloodRequest._id.toString(),
        donorNotificationId: notification._id.toString(),
        url: `/?section=donor-notifications&notificationId=${notification._id.toString()}`,
      },
    });
  } catch (error) {
    console.error(
      "Donor push notification failed:",
      error.message
    );

    pushResult = {
      success: false,
      message: "Push notification delivery failed",
    };
  }

  return {
    success: true,
    message: "Donor notification record created successfully",
    notification,
    pushNotification: pushResult,
    donor: {
      id: nextDonor._id,
      name: nextDonor.name,
      bloodGroup: nextDonor.bloodGroup,
      roadDistanceKm: nextDonor.roadDistanceKm,
      estimatedTravelMinutes: nextDonor.estimatedTravelMinutes,
    },
  };
};