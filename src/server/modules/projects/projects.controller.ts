import { Router } from 'express';
import { requireAuth, type AuthenticatedRequest } from '../../common/guards/auth.guard.ts';
import { sendSuccess } from '../../common/errors.ts';
import { parseDto } from '../../common/validation.ts';
import {
  createProjectDto,
  projectAssistantDto,
  updateProjectDto,
} from './projects.dto.ts';
import {
  archiveProject,
  createProject,
  getProjectById,
  listUserProjects,
  updateProject,
} from './projects.service.ts';
import { askProjectAssistant } from './assistant.service.ts';

export const projectsRouter = Router();

projectsRouter.use(requireAuth);

projectsRouter.post('/', (req: AuthenticatedRequest, res, next) => {
  try {
    const dto = parseDto(createProjectDto, req.body);
    const project = createProject(req.auth!.userId, dto, req.ip);
    sendSuccess(res, { project }, 201);
  } catch (err) {
    next(err);
  }
});

projectsRouter.get('/', (req: AuthenticatedRequest, res, next) => {
  try {
    const includeArchived = req.query.archived === 'true';
    const projects = listUserProjects(req.auth!.userId, includeArchived);
    sendSuccess(res, { projects });
  } catch (err) {
    next(err);
  }
});

projectsRouter.get('/:id', (req: AuthenticatedRequest, res, next) => {
  try {
    const project = getProjectById(req.auth!.userId, String(req.params.id));
    sendSuccess(res, { project });
  } catch (err) {
    next(err);
  }
});

projectsRouter.patch('/:id', (req: AuthenticatedRequest, res, next) => {
  try {
    const dto = parseDto(updateProjectDto, req.body);
    const project = updateProject(req.auth!.userId, String(req.params.id), dto, req.ip);
    sendSuccess(res, { project });
  } catch (err) {
    next(err);
  }
});

projectsRouter.post('/:id/archive', (req: AuthenticatedRequest, res, next) => {
  try {
    const result = archiveProject(req.auth!.userId, String(req.params.id), req.ip);
    sendSuccess(res, result);
  } catch (err) {
    next(err);
  }
});

projectsRouter.post('/:id/assistant', async (req: AuthenticatedRequest, res, next) => {
  try {
    const dto = parseDto(projectAssistantDto, req.body);
    const advice = await askProjectAssistant(
      req.auth!.userId,
      String(req.params.id),
      dto.question
    );
    sendSuccess(res, advice);
  } catch (err) {
    next(err);
  }
});
