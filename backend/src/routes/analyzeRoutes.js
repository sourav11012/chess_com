const express = require("express");
const router = express.Router();
const { analyzePosition } = require("../controllers/analyzeController");
const { reviewMove } = require("../controllers/reviewController");

router.post("/analyze-position", analyzePosition);
router.post("/review-move", reviewMove);

module.exports = router;
