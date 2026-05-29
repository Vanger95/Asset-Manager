import { Router, type IRouter } from "express";
import healthRouter    from "./health";
import documentsRouter from "./documents";
import sessionsRouter  from "./sessions";
import chatRouter      from "./chat";
import analyticsRouter from "./analytics";
import usersRouter     from "./users";
import billingRouter   from "./billing";
import teamsRouter     from "./teams";
import auditRouter     from "./audit";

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

export default router;
