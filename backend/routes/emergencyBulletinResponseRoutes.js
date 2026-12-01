
import express from "express";
import { protect } from "../middleware/authMiddleware.js";
import {
  respondToEmergencyBulletin,
  markArrivedAtHospital,
} from "../controllers/emergencyBulletinResponseController.js";

const router = express.Router();

router.post(
  "/:id/hospitals/:hospitalId/respond",
  protect,
  respondToEmergencyBulletin
);

router.patch(
  "/:id/hospitals/:hospitalId/arrived",
  protect,
  markArrivedAtHospital
);

export default router;
