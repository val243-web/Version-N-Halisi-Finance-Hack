import { Router } from 'express';
import { requireAuth, type AuthenticatedRequest } from '../../common/guards/auth.guard.ts';
import { sendSuccess } from '../../common/errors.ts';
import { getUserProfile } from '../users/users.service.ts';
import { listUserProjects } from '../projects/projects.service.ts';
import { listCreditRequests } from '../credit-requests/credit-requests.service.ts';
import { getCreditRepayments, listUserCredits } from '../credits/credits.service.ts';
import { listUserNotifications } from '../notifications/notifications.service.ts';
import {
  halisiAdapter,
  paymentAdapter,
  smsAdapter,
} from '../integrations/adapters.ts';
import { CreditStatus, RepaymentInstallmentStatus } from '../../../shared/contracts/index.ts';

export const dashboardRouter = Router();

dashboardRouter.use(requireAuth);

dashboardRouter.get('/', (req: AuthenticatedRequest, res, next) => {
  try {
    const userId = req.auth!.userId;
    const user = getUserProfile(userId);
    const projects = listUserProjects(userId, false);
    const creditRequests = listCreditRequests(userId);
    const credits = listUserCredits(userId);
    const notifications = listUserNotifications(userId);

    const activeCredit = credits.find((c) => c.status === CreditStatus.ACTIVE) ?? credits[0] ?? null;
    let activeRepaymentSummary = null;

    if (activeCredit) {
      const rep = getCreditRepayments(userId, activeCredit.id);
      const paidCount = rep.installments.filter(
        (i) => i.status === RepaymentInstallmentStatus.PAID
      ).length;
      const nextDue =
        rep.installments.find(
          (i) =>
            i.status === RepaymentInstallmentStatus.DUE ||
            i.status === RepaymentInstallmentStatus.OVERDUE
        ) ??
        rep.installments.find((i) => i.status === RepaymentInstallmentStatus.UPCOMING) ??
        null;

      activeRepaymentSummary = {
        credit: activeCredit,
        paidInstallments: paidCount,
        totalInstallments: rep.installments.length,
        nextInstallment: nextDue,
        installments: rep.installments,
        transactions: rep.transactions,
      };
    }

    // Real disbursed credit balance only (never invented)
    const disbursedActiveTotal = credits
      .filter((c) => c.status === CreditStatus.ACTIVE && c.disbursedAt !== null)
      .reduce((acc, c) => acc + c.remainingBalance, 0);

    sendSuccess(res, {
      user,
      availableBalance:
        credits.length > 0
          ? {
              amount: Number(disbursedActiveTotal.toFixed(2)),
              currency: activeCredit?.currency ?? user.preferredCurrency,
              source: 'ACTIVE_CREDITS_LEDGER',
            }
          : null,
      projects,
      creditRequests,
      credits,
      activeRepaymentSummary,
      recentNotifications: notifications.slice(0, 5),
      unreadNotificationsCount: notifications.filter((n) => !n.readAt).length,
      integrationsStatus: {
        halisiConfigured: halisiAdapter.isConfigured(),
        paymentConfigured: paymentAdapter.isConfigured(),
        smsConfigured: smsAdapter.isConfigured(),
      },
    });
  } catch (err) {
    next(err);
  }
});
