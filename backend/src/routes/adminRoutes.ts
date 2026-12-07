import { Router } from "express";
import { authenticate } from "../middleware/authMiddleware";
import { requireRole } from "../middleware/requireRole";
import { getUserById, listUsers, updateUser } from "../controller/adminController";
import { userRole } from "../utils/constants";
import { createPerson, deletePerson, listPeople, updatePerson } from "../controller/personController";
import { createMovie, deleteMovie, setMovieCast, updateMovie } from "../controller/movieController";

const router = Router();

router.get("/users", authenticate, requireRole(userRole.admin), listUsers);
router.get("/users/:id", authenticate, requireRole(userRole.admin), getUserById);
router.patch("/users/:id", authenticate, requireRole(userRole.admin), updateUser);
router.get("/people", authenticate, requireRole(userRole.admin), listPeople);
router.post("/people", authenticate, requireRole(userRole.admin), createPerson);
router.patch("/people/:id", authenticate, requireRole(userRole.admin), updatePerson);
router.delete("/people/:id", authenticate, requireRole(userRole.admin), deletePerson);
router.post("/movies", authenticate, requireRole(userRole.admin), createMovie);
router.patch("/movies/:id", authenticate, requireRole(userRole.admin), updateMovie);
router.put("/movies/:id/cast", authenticate, requireRole(userRole.admin), setMovieCast);
router.delete("/movies/:id", authenticate, requireRole(userRole.admin), deleteMovie);

export default router;