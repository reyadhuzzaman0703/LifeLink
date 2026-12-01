import mongoose from "mongoose";
import DonationConfirmation from "../models/DonationConfirmation.js";
import BloodRequest from "../models/BloodRequest.js";
import User from "../models/User.js";

const allowedStatuses = ["pending", "confirmed", "declined", "expired"];

const escapeRegex = (value) =>
  value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// Admin: Get all donation confirmations with search, filters and pagination
export const getAllDonations = async (req, res) => {
  try {
    const {
      search = "",
      status,
      bloodGroup,
      page = 1,
      limit = 10,
    } = req.query;

    const currentPage = Math.max(1, parseInt(page, 10) || 1);
    const perPage = Math.min(100, Math.max(1, parseInt(limit, 10) || 10));

    const filter = {};

    if (status) {
      if (!allowedStatuses.includes(status)) {
        return res.status(400).json({
          success: false,
          message: "Invalid donation status filter",
        });
      }
      filter.status = status;
    }

    if (bloodGroup) {
      const [matchingDonors, matchingRequests] = await Promise.all([
        User.find({ bloodGroup }).select("_id"),
        BloodRequest.find({ bloodGroup }).select("_id"),
      ]);

      filter.$and = filter.$and || [];
      filter.$and.push({
        $or: [
          { donor: { $in: matchingDonors.map((u) => u._id) } },
          { bloodRequest: { $in: matchingRequests.map((r) => r._id) } },
        ],
      });
    }

    if (search.trim()) {
      const searchRegex = new RegExp(escapeRegex(search.trim()), "i");

      const [matchingUsers, matchingRequests] = await Promise.all([
        User.find({
          $or: [
            { name: searchRegex },
            { email: searchRegex },
            { phone: searchRegex },
          ],
        }).select("_id"),
        BloodRequest.find({
          $or: [
            { hospital: searchRegex },
            { location: searchRegex },
          ],
        }).select("_id"),
      ]);

      const userIds = matchingUsers.map((u) => u._id);
      const requestIds = matchingRequests.map((r) => r._id);

      filter.$and = filter.$and || [];
      filter.$and.push({
        $or: [
          { donor: { $in: userIds } },
          { requester: { $in: userIds } },
          { bloodRequest: { $in: requestIds } },
        ],
      });
    }

    const skip = (currentPage - 1) * perPage;

    const [donations, totalDonations, statusAgg] = await Promise.all([
      DonationConfirmation.find(filter)
        .populate("donor", "name email phone bloodGroup")
        .populate("requester", "name email phone bloodGroup")
        .populate("bloodRequest", "bloodGroup hospital location units confirmedUnits status")
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(perPage),
      DonationConfirmation.countDocuments(filter),
      DonationConfirmation.aggregate([
        {
          $group: {
            _id: "$status",
            count: { $sum: 1 },
          },
        },
      ]),
    ]);

    const statusMap = new Map(statusAgg.map((s) => [s._id, s.count]));

    return res.status(200).json({
      success: true,
      message: "Donations retrieved successfully",
      donations,
      summary: {
        confirmed: statusMap.get("confirmed") || 0,
        pending: statusMap.get("pending") || 0,
        declined: statusMap.get("declined") || 0,
        expired: statusMap.get("expired") || 0,
      },
      pagination: {
        totalDonations,
        currentPage,
        totalPages: Math.ceil(totalDonations / perPage),
        limit: perPage,
      },
    });
  } catch (error) {
    console.error("Admin get donations error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Server error while fetching donations",
    });
  }
};

// Admin: Delete a donation record
export const deleteDonation = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid donation ID",
      });
    }

    const deleted = await DonationConfirmation.findByIdAndDelete(id);

    if (!deleted) {
      return res.status(404).json({
        success: false,
        message: "Donation record not found",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Donation record deleted successfully",
    });
  } catch (error) {
    console.error("Admin delete donation error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Server error while deleting donation record",
    });
  }
};
