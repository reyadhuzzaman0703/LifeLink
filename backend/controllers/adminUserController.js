
import mongoose from "mongoose";
import User from "../models/User.js";

// Get all users with search, filters and pagination
export const getAllUsers = async (req, res) => {
  try {
    const {
      search = "",
      bloodGroup,
      isActive,
      isAvailable,
      hasBloodGroup,
      page = 1,
      limit = 10,
    } = req.query;

    const currentPage = Math.max(1, parseInt(page, 10) || 1);
    const perPage = Math.min(
      100,
      Math.max(1, parseInt(limit, 10) || 10)
    );

    const filter = {
      role: "user",
    };

    if (search.trim()) {
      const safeSearch = search.trim().replace(
        /[.*+?^${}()|[\]\\]/g,
        "\\$&"
      );

      filter.$or = [
        { name: { $regex: safeSearch, $options: "i" } },
        { email: { $regex: safeSearch, $options: "i" } },
        { phone: { $regex: safeSearch, $options: "i" } },
      ];
    }

    if (bloodGroup) {
      filter.bloodGroup = bloodGroup;
    } else if (hasBloodGroup === "true") {
      filter.bloodGroup = { $ne: null };
    }

    if (isActive === "true") {
      filter.isActive = true;
    } else if (isActive === "false") {
      filter.isActive = false;
    }

    if (isAvailable === "true") {
      filter.isAvailable = true;
    } else if (isAvailable === "false") {
      filter.isAvailable = false;
    }

    const BLOOD_GROUPS = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];

    const [users, totalUsers, activeCount, blockedCount, availableDonorsCount, bloodGroupAgg] =
      await Promise.all([
        User.find(filter)
          .select(
            "name email phone bloodGroup location isAvailable lastDonationDate donationCount role isActive createdAt"
          )
          .sort({ createdAt: -1 })
          .skip((currentPage - 1) * perPage)
          .limit(perPage),

        User.countDocuments(filter),

        User.countDocuments({ role: "user", isActive: true }),
        User.countDocuments({ role: "user", isActive: false }),
        User.countDocuments({
          role: "user",
          bloodGroup: { $ne: null },
          isActive: true,
          isAvailable: true,
        }),
        User.aggregate([
          {
            $match: {
              role: "user",
              bloodGroup: { $in: BLOOD_GROUPS },
            },
          },
          {
            $group: {
              _id: "$bloodGroup",
              total: { $sum: 1 },
              available: {
                $sum: {
                  $cond: [
                    {
                      $and: [
                        { $eq: ["$isActive", true] },
                        { $eq: ["$isAvailable", true] },
                      ],
                    },
                    1,
                    0,
                  ],
                },
              },
            },
          },
        ]),
      ]);

    const bgMap = new Map(bloodGroupAgg.map((item) => [item._id, item]));
    const bloodGroups = BLOOD_GROUPS.map((bg) => ({
      bloodGroup: bg,
      total: bgMap.get(bg)?.total || 0,
      available: bgMap.get(bg)?.available || 0,
    }));

    return res.status(200).json({
      success: true,
      message: "Users retrieved successfully",
      users,
      summary: {
        total: activeCount + blockedCount,
        active: activeCount,
        blocked: blockedCount,
        availableDonors: availableDonorsCount,
        bloodGroups,
      },
      pagination: {
        totalUsers,
        currentPage,
        totalPages: Math.ceil(totalUsers / perPage),
        limit: perPage,
      },
    });
  } catch (error) {
    console.error("Admin get users error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to retrieve users",
    });
  }
};

// Block or unblock a user
export const updateUserStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { isActive } = req.body;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid User ID",
      });
    }

    if (typeof isActive !== "boolean") {
      return res.status(400).json({
        success: false,
        message: "isActive must be true or false",
      });
    }

    const user = await User.findOne({
      _id: id,
      role: "user",
    }).select(
      "name email phone bloodGroup isActive"
    );

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    user.isActive = isActive;
    await user.save();

    return res.status(200).json({
      success: true,
      message: isActive
        ? "User unblocked successfully"
        : "User blocked successfully",
      user,
    });
  } catch (error) {
    console.error("Admin update user status error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to update user status",
    });
  }
};

// Delete a user (non-admin)
export const deleteUser = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid User ID",
      });
    }

    const user = await User.findOneAndDelete({
      _id: id,
      role: "user",
    });

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    return res.status(200).json({
      success: true,
      message: "User deleted successfully",
    });
  } catch (error) {
    console.error("Admin delete user error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to delete user",
    });
  }
};

// Promote or change user role (e.g. make a user an admin)
export const updateUserRole = async (req, res) => {
  try {
    const { id } = req.params;
    const { role } = req.body;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid User ID",
      });
    }

    if (!["user", "admin"].includes(role)) {
      return res.status(400).json({
        success: false,
        message: "Role must be 'user' or 'admin'",
      });
    }

    if (id === req.user._id.toString() && role !== "admin") {
      return res.status(400).json({
        success: false,
        message: "You cannot remove your own admin role",
      });
    }

    const user = await User.findById(id).select("name email phone role isActive");

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    user.role = role;
    await user.save();

    return res.status(200).json({
      success: true,
      message:
        role === "admin"
          ? `${user.name} has been promoted to Admin`
          : `${user.name} role updated to User`,
      user,
    });
  } catch (error) {
    console.error("Admin update user role error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to update user role",
    });
  }
};
export const getAllAdmins = async (req, res) => {
  try {
    const admins = await User.find({ role: "admin" })
      .select("name email phone isActive createdAt")
      .sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      admins,
    });
  } catch (error) {
    console.error("Admin list error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to retrieve admins",
    });
  }
};

export const promoteUserToAdmin = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid User ID",
      });
    }

    if (String(req.user._id) === String(id)) {
      return res.status(400).json({
        success: false,
        message: "You cannot change your own role here",
      });
    }

    const user = await User.findOne({
      _id: id,
      role: "user",
    });

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found or already an admin",
      });
    }

    user.role = "admin";
    await user.save();

    return res.status(200).json({
      success: true,
      message: `${user.name} is now an admin`,
      user: {
        _id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
      },
    });
  } catch (error) {
    console.error("Promote user error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to promote user",
    });
  }
};