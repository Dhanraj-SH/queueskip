import { Router } from "express";
import { getPerson } from "../controller/personController";

const router = Router();

router.get("/:id", getPerson);

export default router;