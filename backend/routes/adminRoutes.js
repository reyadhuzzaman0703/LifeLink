
import express from "express";
import { protect } from "../middleware/authMiddleware.js";
import { adminOnly } from "../middleware/adminMiddleware.js";

import {
  getAdminDashboardStats,
} from "../controllers/adminStatsController.js";

import {
  getAllUsers,
  updateUserStatus,
  deleteUser,
  updateUserRole,
} from "../controllers/adminUserController.js";

import {
  getAllBloodRequests,
  getAdminBloodRequestDetails,
  deleteBloodRequest,
} from "../controllers/adminBloodRequestController.js";

import {
  getAllDonations,
  deleteDonation,
} from "../controllers/adminDonationController.js";

import {
  getAllEmergencyBulletinsAdmin,
  deleteEmergencyBulletin,
} from "../controllers/adminBulletinController.js";

const router = express.Router();

router.get(
  "/dashboard/stats",
  protect,
  adminOnly,
  getAdminDashboardStats
);

router.get(
  "/users",
  protect,
  adminOnly,
  getAllUsers
);

router.patch(
  "/users/:id/status",
  protect,
  adminOnly,
  updateUserStatus
);

router.patch(
  "/users/:id/role",
  protect,
  adminOnly,
  updateUserRole
);

router.delete(
  "/users/:id",
  protect,
  adminOnly,
  deleteUser
);

router.get(
  "/blood-requests",
  protect,
  adminOnly,
  getAllBloodRequests
);

router.get(
  "/blood-requests/:id",
  protect,
  adminOnly,
  getAdminBloodRequestDetails
);

router.delete(
  "/blood-requests/:id",
  protect,
  adminOnly,
  deleteBloodRequest
);

router.get(
  "/donations",
  protect,
  adminOnly,
  getAllDonations
);

router.delete(
  "/donations/:id",
  protect,
  adminOnly,
  deleteDonation
);

router.get(
  "/bulletins",
  protect,
  adminOnly,
  getAllEmergencyBulletinsAdmin
);

router.delete(
  "/bulletins/:id",
  protect,
  adminOnly,
  deleteEmergencyBulletin
);

export default router;
