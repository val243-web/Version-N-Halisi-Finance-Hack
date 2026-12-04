import type { NextFunction, Request, Response } from 'express';
import { GoogleGenAI } from '@google/genai';
import { env } from '../config/env.ts';
import type { AuthenticatedRequest } from '../middlewares/auth.middleware.ts';
import { parseBody } from '../middlewares/validate.middleware.ts';
import { prisma } from '../repositories/prisma.ts';
import { AppError, sendSuccess } from '../utils/errors.ts';
import {
  changeUserPassword,
  getUserProfile,
  loginUser,
  logoutSession,
  registerUser,
  requestAccountRecovery,
  resendOtpCode,
  resetAccountPassword,
  rotateRefreshToken,
  updateUserProfile,
  verifyOtp,
} from '../services/auth.service.ts';
import { biometricService } from '../services/biometric.service.ts';
import { creditAssessmentService } from '../services/credit.service.ts';
import {
  getCreditRepayments,
  initiateInstallmentPayment,
  listUserCredits,
  listUserNotifications,
  markNotificationRead,
} from '../services/credits.service.ts';
import {
  addProjectDocument,
  archiveProject,
  createProject,
  deleteProjectDocument,
  getProjectById,
  listUserProjects,
  updateProject,
} from '../services/projects.service.ts';
import {
  biometricEnrollmentDto,
  biometricVerificationDto,
} from '../validators/biometric.validator.ts';
import {
  activatePartnerCreditDto,
  changePasswordDto,
  createProjectDocumentDto,
  createProjectDto,
  initiateRepaymentDto,
  loginDto,
  refreshTokenDto,
  registerDto,
  requestRecoveryDto,
  resendOtpDto,
  resetPasswordDto,
  updateProfileDto,
  updateProjectDto,
  verifyOtpDto,
} from '../validators/common.validator.ts';
import { createCreditAssessmentRequestDto } from '../validators/credit.validator.ts';

export const authController = {
  async register(req: Request, res: Response, next: NextFunction) {
    try {
      const dto = parseBody(registerDto, req.body);
      const result = await registerUser(dto);
      sendSuccess(res, result, 201);
    } catch (err) {
      next(err);
    }
  },
  async login(req: Request, res: Response, next: NextFunction) {
    try {
      const dto = parseBody(loginDto, req.body);
      const result = await loginUser(dto);
      sendSuccess(res, result);
    } catch (err) {
      next(err);
    }
  },
  async verifyOtp(req: Request, res: Response, next: NextFunction) {
    try {
      const dto = parseBody(verifyOtpDto, req.body);
      const result = await verifyOtp(dto);
      sendSuccess(res, result);
    } catch (err) {
      next(err);
    }
  },
  async resendOtp(req: Request, res: Response, next: NextFunction) {
    try {
      const dto = parseBody(resendOtpDto, req.body);
      const result = await resendOtpCode(dto);
      sendSuccess(res, result);
    } catch (err) {
      next(err);
    }
  },
  async refresh(req: Request, res: Response, next: NextFunction) {
    try {
      const dto = parseBody(refreshTokenDto, req.body);
      const result = await rotateRefreshToken(dto.refreshToken);
      sendSuccess(res, result);
    } catch (err) {
      next(err);
    }
  },
  async logout(req: Request, res: Response, next: NextFunction) {
    try {
      const dto = parseBody(refreshTokenDto, req.body);
      const result = await logoutSession(dto.refreshToken);
      sendSuccess(res, result);
    } catch (err) {
      next(err);
    }
  },
  async requestRecovery(req: Request, res: Response, next: NextFunction) {
    try {
      const dto = parseBody(requestRecoveryDto, req.body);
      const result = await requestAccountRecovery(dto.phone);
      sendSuccess(res, result);
    } catch (err) {
      next(err);
    }
  },
  async resetPassword(req: Request, res: Response, next: NextFunction) {
    try {
      const dto = parseBody(resetPasswordDto, req.body);
      const result = await resetAccountPassword(dto);
      sendSuccess(res, result);
    } catch (err) {
      next(err);
    }
  },
  async changePassword(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const dto = parseBody(changePasswordDto, req.body);
      const result = await changeUserPassword(req.auth!.userId, dto);
      sendSuccess(res, result);
    } catch (err) {
      next(err);
    }
  },
};

export const usersController = {
  async me(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const user = await getUserProfile(req.auth!.userId);
      sendSuccess(res, { user });
    } catch (err) {
      next(err);
    }
  },
  async updateMe(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const dto = parseBody(updateProfileDto, req.body);
      const user = await updateUserProfile(req.auth!.userId, dto);
      sendSuccess(res, { user });
    } catch (err) {
      next(err);
    }
  },
};

export const biometricController = {
  async status(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const result = await biometricService.getEnrollmentStatus(req.auth!.userId);
      sendSuccess(res, result);
    } catch (err) {
      next(err);
    }
  },
  async enroll(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const dto = parseBody(biometricEnrollmentDto, req.body);
      const result = await biometricService.enrollUserFace({
        userId: req.auth!.userId,
        consentAccepted: dto.consentAccepted,
        imageBase64Jpeg: dto.image,
      });
      sendSuccess(res, result, 201);
    } catch (err) {
      next(err);
    }
  },
  async verify(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const dto = parseBody(biometricVerificationDto, req.body);
      const result = await biometricService.verifyUserFace({
        userId: req.auth!.userId,
        imageBase64Jpeg: dto.image,
      });
      sendSuccess(res, result);
    } catch (err) {
      next(err);
    }
  },
  async remove(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const result = await biometricService.deleteBiometricData(req.auth!.userId);
      sendSuccess(res, result);
    } catch (err) {
      next(err);
    }
  },
};

const ASSISTANT_DISCLAIMER =
  "Cet assistant aide uniquement à structurer votre budget. Il n'émet jamais de décision de crédit.";

function buildLocalAssistantReply(project: Awaited<ReturnType<typeof getProjectById>>) {
  const fin = project.financials;
  const net = fin ? fin.projectedMonthlyRevenue - fin.projectedMonthlyExpenses : 0;
  return {
    aiPowered: false,
    answer: `Pour « ${project.name} », le financement recherché est de ${fin?.requestedFinancing ?? 0} ${fin?.currency ?? 'USD'}. Excédent mensuel déclaré : ${net.toFixed(2)} ${fin?.currency ?? 'USD'}.`,
    disclaimer: ASSISTANT_DISCLAIMER,
  };
}

export const projectsController = {
  async create(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const dto = parseBody(createProjectDto, req.body);
      const project = await createProject(req.auth!.userId, dto);
      sendSuccess(res, { project }, 201);
    } catch (err) {
      next(err);
    }
  },
  async list(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const projects = await listUserProjects(req.auth!.userId);
      sendSuccess(res, { projects });
    } catch (err) {
      next(err);
    }
  },
  async detail(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const project = await getProjectById(req.auth!.userId, String(req.params.id));
      sendSuccess(res, { project });
    } catch (err) {
      next(err);
    }
  },
  async update(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const dto = parseBody(updateProjectDto, req.body);
      const project = await updateProject(req.auth!.userId, String(req.params.id), dto);
      sendSuccess(res, { project });
    } catch (err) {
      next(err);
    }
  },
  async addDocument(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const dto = parseBody(createProjectDocumentDto, req.body);
      const document = await addProjectDocument(req.auth!.userId, String(req.params.id), dto);
      sendSuccess(res, { document }, 201);
    } catch (err) {
      next(err);
    }
  },
  async removeDocument(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const result = await deleteProjectDocument(
        req.auth!.userId,
        String(req.params.id),
        String(req.params.docId)
      );
      sendSuccess(res, result);
    } catch (err) {
      next(err);
    }
  },
  async archive(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const result = await archiveProject(req.auth!.userId, String(req.params.id));
      sendSuccess(res, result);
    } catch (err) {
      next(err);
    }
  },
  async assistant(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const project = await getProjectById(req.auth!.userId, String(req.params.id));
      const question = String((req.body as { question?: unknown })?.question ?? '').trim();
      if (question.length < 2) {
        throw new AppError('Veuillez saisir une question.', 400, 'VALIDATION_ERROR');
      }

      const fin = project.financials;
      if (!env.geminiApiKey || env.geminiApiKey.trim().length < 10) {
        sendSuccess(res, buildLocalAssistantReply(project));
        return;
      }

      try {
        const ai = new GoogleGenAI({
          apiKey: env.geminiApiKey,
        });
        const response = await ai.models.generateContent({
          model: 'gemini-2.5-flash',
          contents: `Projet: ${project.name} (${project.sector}, ${project.location}). Financement recherché: ${fin?.requestedFinancing} ${fin?.currency}. Revenus/mois: ${fin?.projectedMonthlyRevenue}. Dépenses/mois: ${fin?.projectedMonthlyExpenses}. Question: ${question}`,
          config: {
            systemInstruction:
              "Tu es l'assistant pédagogique FoundCredit en français. Réponds en moins de 120 mots. N'invente aucun chiffre et ne promets jamais l'obtention d'un crédit.",
          },
        });
        const text = response.text?.trim();
        if (!text) {
          sendSuccess(res, buildLocalAssistantReply(project));
          return;
        }
        sendSuccess(res, {
          aiPowered: true,
          answer: text,
          disclaimer: ASSISTANT_DISCLAIMER,
        });
      } catch (geminiErr) {
        console.warn(
          'Gemini assistant fallback triggered:',
          geminiErr instanceof Error ? geminiErr.message : 'Unknown error'
        );
        sendSuccess(res, buildLocalAssistantReply(project));
      }
    } catch (err) {
      next(err);
    }
  },
};

export const creditAssessmentController = {
  async assess(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const dto = parseBody(createCreditAssessmentRequestDto, req.body);
      const result = await creditAssessmentService.submitAndAssessCreditRequest(
        req.auth!.userId,
        dto
      );
      sendSuccess(res, result, 201);
    } catch (err) {
      next(err);
    }
  },
  async list(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const creditRequests = await creditAssessmentService.listUserCreditRequests(
        req.auth!.userId
      );
      sendSuccess(res, { creditRequests });
    } catch (err) {
      next(err);
    }
  },
  async detail(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const creditRequest = await creditAssessmentService.getCreditRequestById(
        req.auth!.userId,
        String(req.params.id)
      );
      sendSuccess(res, { creditRequest });
    } catch (err) {
      next(err);
    }
  },
  async activatePartnerCredit(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const dto = parseBody(activatePartnerCreditDto, req.body ?? {});
      const result = await creditAssessmentService.activatePartnerCredit(
        req.auth!.userId,
        String(req.params.id),
        dto
      );
      sendSuccess(res, result, result.alreadyActivated ? 200 : 201);
    } catch (err) {
      next(err);
    }
  },
};

export const dashboardController = {
  async summary(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const userId = req.auth!.userId;
      const [user, biometric, projects, creditRequests, credits, notifications] =
        await Promise.all([
          prisma.user.findUnique({ where: { id: userId } }),
          biometricService.getEnrollmentStatus(userId),
          listUserProjects(userId),
          creditAssessmentService.listUserCreditRequests(userId),
          listUserCredits(userId),
          listUserNotifications(userId),
        ]);

      if (!user) throw new AppError('Utilisateur introuvable.', 404, 'NOT_FOUND');

      sendSuccess(res, {
        user: {
          id: user.id,
          fullName: user.fullName,
          phone: user.phone,
          email: user.email,
          preferredCurrency: user.preferredCurrency,
          phoneVerified: user.phoneVerified,
          biometricConsent: user.biometricConsent,
          biometricStatus: biometric.status,
          createdAt: user.createdAt.toISOString(),
        },
        biometric,
        projects,
        creditRequests,
        credits,
        recentNotifications: notifications.slice(0, 5),
        unreadNotificationsCount: notifications.filter((n) => !n.readAt).length,
      });
    } catch (err) {
      next(err);
    }
  },
};

export const creditsController = {
  async list(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const credits = await listUserCredits(req.auth!.userId);
      sendSuccess(res, { credits });
    } catch (err) {
      next(err);
    }
  },
  async repayments(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const data = await getCreditRepayments(req.auth!.userId, String(req.params.id));
      sendSuccess(res, data);
    } catch (err) {
      next(err);
    }
  },
  async pay(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const dto = parseBody(initiateRepaymentDto, req.body ?? {});
      const idempotencyKey = String(req.headers['idempotency-key'] || '');
      const result = await initiateInstallmentPayment({
        userId: req.auth!.userId,
        creditId: String(req.params.id),
        installmentId: String(req.params.installmentId),
        idempotencyKey,
        requestedAmount: dto.amount,
      });
      sendSuccess(res, result, 201);
    } catch (err) {
      next(err);
    }
  },
};

export const notificationsController = {
  async list(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const notifications = await listUserNotifications(req.auth!.userId);
      sendSuccess(res, { notifications });
    } catch (err) {
      next(err);
    }
  },
  async markRead(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const notification = await markNotificationRead(
        req.auth!.userId,
        String(req.params.id)
      );
      sendSuccess(res, { notification });
    } catch (err) {
      next(err);
    }
  },
};
