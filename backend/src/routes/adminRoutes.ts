import { Router } from "express";
import { authenticate } from "../middleware/authMiddleware";
import { requireRole } from "../middleware/requireRole";
import { getUserById, listUsers, updateUser } from "../controller/adminController";
import { userRole } from "../utils/constants";
import { createPerson } from "../controller/personController";

const router = Router();

router.get("/users", authenticate, requireRole(userRole.admin), listUsers);
router.get("/users/:id", authenticate, requireRole(userRole.admin), getUserById);
router.patch("/users/:id", authenticate, requireRole(userRole.admin), updateUser);
router.post("/people", authenticate, requireRole(userRole.admin), createPerson);

export default router;