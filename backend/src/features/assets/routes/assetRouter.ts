import { Router } from "express";
import { requireAuth } from "../../../shared/middleware/rbac.js";
import assetTypeFieldRoutes from "../../assetTypeFields/routes/assetTypeFields.js";
import assetTypeProductRoutes from "../../products/routes/assetTypeProducts.js";
import assetTypeRoutes from "../../assetTypes/routes/assetTypes.js";
import productRoutes from "../../products/routes/products.js";
import assetSpecValueRoutes from "../../assetSpecValues/routes/assetSpecValues.js";
import assetRoutes from "./assets.js";

const router = Router();

router.use(requireAuth);

router.use("/types/:assetTypeId/fields", assetTypeFieldRoutes);
router.use("/types/:assetTypeId/products", assetTypeProductRoutes);
router.use("/types", assetTypeRoutes);
router.use("/products", productRoutes);
router.use("/spec-values", assetSpecValueRoutes);
router.use("/", assetRoutes);

export default router;
