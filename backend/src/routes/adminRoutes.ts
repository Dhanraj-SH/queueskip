import { Router } from "express";
import { authenticate } from "../middleware/authMiddleware";
import { requireRole } from "../middleware/requireRole";
import { getUserById, listUsers, updateUser } from "../controller/adminController";
import { userRole } from "../utils/constants";
import { createPerson, deletePerson, listPeople, updatePerson } from "../controller/personController";
import { createMovie, deleteMovie, setMovieCast, updateMovie } from "../controller/movieController";
import { deleteReview, listReportedReviews, moderateReview } from "../controller/adminReviewController";
import {
    cancelShow,
    createScreen,
    createShow,
    createTheatre,
    deleteScreen,
    deleteTheatre,
    getTheatre,
    listScreens,
    listShows,
    listTheatres,
    updateScreen,
    updateShow,
    updateTheatre,
} from "../controller/venueController";
import { getAdminOrder, listAdminOrders } from "../controller/orderController";
import {
    createCoupon,
    createOffer,
    deleteCoupon,
    deleteOffer,
    getCoupon,
    listCoupons,
    listOffersAdmin,
    updateCoupon,
    updateOffer,
} from "../controller/promoController";
import { getStats, listRefunds, retryRefund } from "../controller/adminOperationsController";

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
router.get("/reviews/reported", authenticate, requireRole(userRole.admin), listReportedReviews);
router.patch("/reviews/:id", authenticate, requireRole(userRole.admin), moderateReview);
router.delete("/reviews/:id", authenticate, requireRole(userRole.admin), deleteReview);
router.post("/theatres", authenticate, requireRole(userRole.admin, userRole.manager), createTheatre);
router.get("/theatres", authenticate, requireRole(userRole.admin, userRole.manager), listTheatres);
router.get("/theatres/:id", authenticate, requireRole(userRole.admin, userRole.manager), getTheatre);
router.patch("/theatres/:id", authenticate, requireRole(userRole.admin, userRole.manager), updateTheatre);
router.delete("/theatres/:id", authenticate, requireRole(userRole.admin, userRole.manager), deleteTheatre);
router.post("/theatres/:id/screens", authenticate, requireRole(userRole.admin, userRole.manager), createScreen);
router.get("/theatres/:id/screens", authenticate, requireRole(userRole.admin, userRole.manager), listScreens);
router.patch("/screens/:id", authenticate, requireRole(userRole.admin, userRole.manager), updateScreen);
router.delete("/screens/:id", authenticate, requireRole(userRole.admin, userRole.manager), deleteScreen);
router.post("/shows", authenticate, requireRole(userRole.admin, userRole.manager), createShow);
router.get("/shows", authenticate, requireRole(userRole.admin, userRole.manager), listShows);
router.patch("/shows/:id", authenticate, requireRole(userRole.admin, userRole.manager), updateShow);
router.post("/shows/:id/cancel", authenticate, requireRole(userRole.admin, userRole.manager), cancelShow);
router.get("/orders", authenticate, requireRole(userRole.admin), listAdminOrders);
router.get("/orders/:id", authenticate, requireRole(userRole.admin), getAdminOrder);
router.post("/coupons", authenticate, requireRole(userRole.admin), createCoupon);
router.get("/coupons", authenticate, requireRole(userRole.admin), listCoupons);
router.get("/coupons/:id", authenticate, requireRole(userRole.admin), getCoupon);
router.patch("/coupons/:id", authenticate, requireRole(userRole.admin), updateCoupon);
router.delete("/coupons/:id", authenticate, requireRole(userRole.admin), deleteCoupon);
router.post("/offers", authenticate, requireRole(userRole.admin), createOffer);
router.get("/offers", authenticate, requireRole(userRole.admin), listOffersAdmin);
router.patch("/offers/:id", authenticate, requireRole(userRole.admin), updateOffer);
router.delete("/offers/:id", authenticate, requireRole(userRole.admin), deleteOffer);
router.get("/stats", authenticate, requireRole(userRole.admin), getStats);
router.get("/refunds", authenticate, requireRole(userRole.admin), listRefunds);
router.post("/refunds/:id/retry", authenticate, requireRole(userRole.admin), retryRefund);

export default router;