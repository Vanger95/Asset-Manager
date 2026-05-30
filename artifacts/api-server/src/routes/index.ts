import { Router, type IRouter } from "express";
import healthRouter      from "./health";
import documentsRouter   from "./documents";
import sessionsRouter    from "./sessions";
import chatRouter        from "./chat";
import analyticsRouter   from "./analytics";
import usersRouter       from "./users";
import billingRouter     from "./billing";
import teamsRouter       from "./teams";
import auditRouter       from "./audit";
import rrJobsRouter      from "./rrJobs";
import rrCandidatesRouter from "./rrCandidates";
import rrAnalyticsRouter from "./rrAnalytics";
import rrBillingRouter   from "./rrBilling";
import aiToolsRouter     from "./aiTools";

const router: IRouter = Router();

router.use(healthRouter);
router.use(usersRouter);
router.use(billingRouter);
router.use(teamsRouter);
router.use(auditRouter);
router.use(documentsRouter);
router.use(sessionsRouter);
router.use(chatRouter);
router.use(analyticsRouter);
router.use(rrJobsRouter);
router.use(rrCandidatesRouter);
router.use(rrAnalyticsRouter);
router.use(rrBillingRouter);
router.use(aiToolsRouter);

export default router;
