
import mongoose from "mongoose";
import EmergencyBulletin from "../models/EmergencyBulletin.js";
import EmergencyBulletinResponse from "../models/EmergencyBulletinResponse.js";
import { sendEmergencyBulletinNotifications } from "../services/emergencyBulletinNotificationService.js";

const ONE_HOUR = 60 * 60 * 1000;

export const createEmergencyBulletin = async (req, res) => {
  try {
    const { title, description, injuredCount, hospitals } = req.body;

    const bulletin = await EmergencyBulletin.create({
      title,
      description,
      injuredCount,
      hospitals,
      createdBy: req.user._id,
      notificationRoundsSent: 0,
      nextNotificationAt: new Date(),
    });

    let notificationResult = null;
    let notificationError = null;

    try {
      notificationResult =
        await sendEmergencyBulletinNotifications(bulletin);
    } catch (error) {
      notificationError = error.message;
      console.error("Initial Emergency Bulletin notification failed:", error.message);
    }

    bulletin.notificationRoundsSent = 1;
    bulletin.lastNotificationAt = new Date();
    bulletin.nextNotificationAt = new Date(Date.now() + ONE_HOUR);

    await bulletin.save();

    return res.status(201).json({
      success: true,
      message: "Emergency Bulletin created successfully",
      bulletin,
      notificationResult,
      notificationError,
    });
  } catch (error) {
    return res.status(400).json({
      success: false,
      message: error.message,
    });
  }
};

export const updateEmergencyBulletin = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid Bulletin ID",
      });
    }

    const bulletin = await EmergencyBulletin.findById(id);

    if (!bulletin) {
      return res.status(404).json({
        success: false,
        message: "Emergency Bulletin not found",
      });
    }

    if (bulletin.status !== "active") {
      return res.status(400).json({
        success: false,
        message: "Only active Bulletins can be updated",
      });
    }

    const { title, description, injuredCount, hospitals } = req.body;

    if (title !== undefined) bulletin.title = title;
    if (description !== undefined) bulletin.description = description;
    if (injuredCount !== undefined) bulletin.injuredCount = injuredCount;

    if (hospitals !== undefined) {
      if (!Array.isArray(hospitals) || hospitals.length === 0) {
        return res.status(400).json({
          success: false,
          message: "At least one hospital is required",
        });
      }

      const existingHospitalIds = new Set(
        bulletin.hospitals.map((hospital) => hospital._id.toString())
      );

      for (const hospital of hospitals) {
        if (
          hospital._id &&
          !existingHospitalIds.has(hospital._id.toString())
        ) {
          return res.status(400).json({
            success: false,
            message: "Invalid hospital ID in update request",
          });
        }
      }

      bulletin.hospitals = hospitals.map((hospital) => {
        if (hospital._id) {
          return {
            ...hospital,
            _id: hospital._id,
          };
        }

        return hospital;
      });
    }

    bulletin.updatedBy = req.user._id;

    await bulletin.save();

    return res.status(200).json({
      success: true,
      message: "Emergency Bulletin updated successfully",
      bulletin,
    });
  } catch (error) {
    return res.status(400).json({
      success: false,
      message: error.message,
    });
  }
};

export const closeEmergencyBulletin = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid Bulletin ID",
      });
    }

    const bulletin = await EmergencyBulletin.findById(id);

    if (!bulletin) {
      return res.status(404).json({
        success: false,
        message: "Emergency Bulletin not found",
      });
    }

    if (bulletin.status === "closed") {
      return res.status(400).json({
        success: false,
        message: "Bulletin is already closed",
      });
    }

    bulletin.status = "closed";
    bulletin.nextNotificationAt = null;
    bulletin.updatedBy = req.user._id;

    await bulletin.save();

    return res.status(200).json({
      success: true,
      message: "Emergency Bulletin closed successfully",
      bulletin,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

export const getActiveEmergencyBulletins = async (req, res) => {
  try {
    const bulletins = await EmergencyBulletin.find({
      status: "active",
    })
      .populate("createdBy", "name")
      .populate("updatedBy", "name")
      .sort({ createdAt: -1 })
      .lean();

    const bulletinIds = bulletins.map((b) => b._id);
    const responses = await EmergencyBulletinResponse.find({
      bulletin: { $in: bulletinIds },
    })
      .select("bulletin hospitalId donor bloodGroup status respondedAt arrivedAt")
      .lean();

    const responsesByBulletin = new Map();
    for (const r of responses) {
      const key = r.bulletin.toString();
      if (!responsesByBulletin.has(key)) responsesByBulletin.set(key, []);
      responsesByBulletin.get(key).push(r);
    }

    const enrichedBulletins = bulletins.map((b) => ({
      ...b,
      responses: responsesByBulletin.get(b._id.toString()) || [],
    }));

    return res.status(200).json({
      success: true,
      count: enrichedBulletins.length,
      bulletins: enrichedBulletins,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

export const getEmergencyBulletinDetails = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid Bulletin ID",
      });
    }

    const bulletin = await EmergencyBulletin.findById(id)
      .populate("createdBy", "name")
      .populate("updatedBy", "name")
      .lean();

    if (!bulletin) {
      return res.status(404).json({
        success: false,
        message: "Emergency Bulletin not found",
      });
    }

    const responses = await EmergencyBulletinResponse.find({
      bulletin: id,
    })
      .select("bulletin hospitalId donor bloodGroup status respondedAt arrivedAt")
      .lean();

    return res.status(200).json({
      success: true,
      bulletin: {
        ...bulletin,
        responses,
      },
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

export const getAllEmergencyBulletinsAdmin = async (req, res) => {
  try {
    const { status, page = 1, limit = 10 } = req.query;

    const currentPage = Math.max(1, parseInt(page, 10) || 1);
    const perPage = Math.min(100, Math.max(1, parseInt(limit, 10) || 10));

    const filter = {};
    if (status === "active" || status === "closed") {
      filter.status = status;
    }

    const skip = (currentPage - 1) * perPage;

    const [bulletins, totalBulletins, activeCount, closedCount, injuredAgg] =
      await Promise.all([
        EmergencyBulletin.find(filter)
          .populate("createdBy", "name email")
          .sort({ createdAt: -1 })
          .skip(skip)
          .limit(perPage),
        EmergencyBulletin.countDocuments(filter),
        EmergencyBulletin.countDocuments({ status: "active" }),
        EmergencyBulletin.countDocuments({ status: "closed" }),
        EmergencyBulletin.aggregate([
          {
            $group: {
              _id: null,
              totalInjured: { $sum: { $ifNull: ["$injuredCount", 0] } },
            },
          },
        ]),
      ]);

    return res.status(200).json({
      success: true,
      bulletins,
      summary: {
        active: activeCount,
        closed: closedCount,
        total: activeCount + closedCount,
        totalInjured: injuredAgg[0]?.totalInjured || 0,
      },
      pagination: {
        totalBulletins,
        currentPage,
        totalPages: Math.ceil(totalBulletins / perPage),
        limit: perPage,
      },
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

export const deleteEmergencyBulletin = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid Bulletin ID",
      });
    }

    const deleted = await EmergencyBulletin.findByIdAndDelete(id);

    if (!deleted) {
      return res.status(404).json({
        success: false,
        message: "Emergency Bulletin not found",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Emergency Bulletin deleted successfully",
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};
