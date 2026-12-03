import axios, { type AxiosInstance } from 'axios';
import { env } from '../config/env.ts';
import { AppError } from '../utils/errors.ts';

export class MailService {
  private readonly http: AxiosInstance;

  constructor(httpClient?: AxiosInstance) {
    this.http =
      httpClient ??
      axios.create({
        baseURL: 'https://api.resend.com',
        timeout: 10000,
      });
  }

  /**
   * Envoie un code OTP à 6 chiffres via Resend (POST https://api.resend.com/emails).
   * Ne journalise jamais le code OTP ni la clé RESEND_API_KEY.
   */
  public async sendOtpEmail(params: { to: string; code: string }): Promise<void> {
    if (!env.resendApiKey || !env.mailFrom) {
      throw new AppError(
        "Impossible d'envoyer le code pour le moment. Réessayez.",
        503,
        'MAIL_SERVICE_UNAVAILABLE'
      );
    }

    const subject = 'Votre code de vérification FoundCredit';
    const text = [
      'Bonjour,',
      '',
      `Votre code de vérification FoundCredit à 6 chiffres est : ${params.code}`,
      '',
      'Ce code est valable pendant 10 minutes.',
      'Ne partagez jamais ce code avec qui que ce soit.',
      '',
      'L’équipe FoundCredit',
    ].join('\n');

    const html = `
      <div style="font-family: Arial, sans-serif; color: #171717; max-width: 480px; margin: 0 auto; padding: 24px; border: 1px solid #E8E8E8; border-radius: 12px;">
        <h2 style="color: #8B1E3F; margin-top: 0;">FoundCredit</h2>
        <p>Bonjour,</p>
        <p>Votre code de vérification à 6 chiffres est :</p>
        <div style="font-size: 28px; font-weight: bold; letter-spacing: 6px; color: #8B1E3F; background: #FAF4F5; padding: 14px 18px; border-radius: 8px; text-align: center; margin: 16px 0;">
          ${params.code}
        </div>
        <p>Ce code est valable pendant <strong>10 minutes</strong>.</p>
        <p style="color: #DC2626; font-weight: 600;">Ne partagez jamais ce code.</p>
      </div>
    `.trim();

    try {
      await this.http.post(
        '/emails',
        {
          from: env.mailFrom,
          to: params.to,
          subject,
          html,
          text,
        },
        {
          headers: {
            Authorization: `Bearer ${env.resendApiKey}`,
            'Content-Type': 'application/json',
          },
        }
      );
    } catch {
      console.error('Erreur envoi e-mail OTP via Resend.');
      throw new AppError(
        "Impossible d'envoyer le code pour le moment. Réessayez.",
        503,
        'MAIL_SEND_FAILED'
      );
    }
  }
}

export const mailService = new MailService();
