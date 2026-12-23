import {
  ActivityLogService,
  type ActivityListQuery,
} from "../services/activityLogService.js";
import { wrapAsync } from "../../../shared/utils/wrapAsync.js";
import { getActor, getValidatedQuery } from "../../../shared/middleware/requestContext.js";

export const listActivities = wrapAsync(async (req, res) => {
  const data = await ActivityLogService.listActivities(
    getActor(req),
    getValidatedQuery<ActivityListQuery>(req)
  );
  res.status(200).json(data);
});
