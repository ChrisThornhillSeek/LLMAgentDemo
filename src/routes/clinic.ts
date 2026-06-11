import { Router } from "express";
import { GP_LIST } from "../data/gps";
import { generateAvailability } from "../data/availability";

const router = Router();

router.get("/gps", (_req, res) => {
  res.json(GP_LIST);
});

router.get("/gps/:id/availability", (req, res) => {
  const gp = GP_LIST.find((g) => g.id === req.params.id);
  if (!gp) {
    res.status(404).json({ error: "GP not found" });
    return;
  }
  res.json(generateAvailability(gp.id));
});

export default router;
