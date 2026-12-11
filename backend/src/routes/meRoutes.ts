import { Router } from "express";
import { authenticate } from "../middleware/authMiddleware";
import { changeMyPassword, updateMyProfile } from "../controller/meController";
import { getMyRecommendations } from "../controller/recommendationController";
import { deleteMyAccount } from "../controller/authExtraController";
import { rateLimit } from "../middleware/rateLimit";

const router = Router();

router.patch("/", authenticate, updateMyProfile);
router.post("/changePassword", authenticate, rateLimit({ name: 'change-password', limit: 5, windowSeconds: 3600, byUser: true, failClosed: true }), changeMyPassword);
router.get("/recommendations", authenticate, getMyRecommendations);
router.delete("/", authenticate, deleteMyAccount);

export default router;