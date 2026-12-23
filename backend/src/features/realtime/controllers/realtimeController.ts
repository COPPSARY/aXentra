import { openRealtimeStream } from "../services/service.js";
import { wrapAsync } from "../../../shared/utils/wrapAsync.js";
import { getActor } from "../../../shared/middleware/requestContext.js";

export const stream = wrapAsync(async (req, res) => {
  await openRealtimeStream(req, res, getActor(req));
});
