import React, { useState } from 'react';
import { ArrowLeft, KeyRound, Phone } from 'lucide-react';
import { Currency, type UserProfile } from '../../../shared/contracts/index.ts';
import { apiRequest } from '../../services/api.ts';
import { useAuthStore } from '../../store/authStore.ts';
import { FoundCreditLogo } from '../../components/ui/Logo.tsx';
import { Button, Card, FormField, inputBaseClass } from '../../components/ui/Primitives.tsx';

type AuthMode = 'login' | 'register' | 'otp' | 'recover';

interface AuthFlowProps {
  initialMode?: 'login' | 'register';
  onBackToOnboarding: () => void;
}

export const AuthFlow: React.FC<AuthFlowProps> = ({
  initialMode = 'login',
  onBackToOnboarding,
}) => {
  const setSession = useAuthStore((s) => s.setSession);
  const setUser = useAuthStore((s) => s.setUser);

  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);
  const [devOtpHint, setDevOtpHint] = useState<string | null>(null);

  // Form states
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [preferredCurrency, setPreferredCurrency] = useState<Currency>(Currency.USD);
  const [otpCode, setOtpCode] = useState('');
  const [recoverStep, setRecoverStep] = useState<'request' | 'reset'>('request');
  const [pendingSession, setPendingSession] = useState<{
    accessToken: string;
    refreshToken: string;
    user: UserProfile;
  } | null>(null);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await apiRequest<{
        user: UserProfile;
        accessToken: string;
        refreshToken: string;
      }>('/auth/login', {
        method: 'POST',
        auth: false,
        body: JSON.stringify({ phone, password }),
      });
      setSession(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur de connexion.');
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await apiRequest<{
        user: UserProfile;
        accessToken: string;
        refreshToken: string;
        smsNotice?: string | null;
        devOtpPreview?: string;
      }>('/auth/register', {
        method: 'POST',
        auth: false,
        body: JSON.stringify({
          fullName,
          phone,
          email: email || undefined,
          password,
          confirmPassword,
          preferredCurrency,
        }),
      });
      setPendingSession({
        accessToken: res.accessToken,
        refreshToken: res.refreshToken,
        user: res.user,
      });
      if (res.devOtpPreview) {
        setDevOtpHint(res.devOtpPreview);
      }
      setInfoMessage(
        res.smsNotice || 'Un code OTP à 6 chiffres a été envoyé à votre numéro.'
      );
      setMode('otp');
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erreur lors de l'inscription.");
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await apiRequest<{ verified: boolean; user: UserProfile }>(
        '/auth/verify-otp',
        {
          method: 'POST',
          auth: false,
          body: JSON.stringify({ phone, code: otpCode, purpose: 'REGISTER' }),
        }
      );
      if (pendingSession) {
        setSession({
          accessToken: pendingSession.accessToken,
          refreshToken: pendingSession.refreshToken,
          user: res.user,
        });
      } else {
        setUser(res.user);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Code OTP invalide.');
    } finally {
      setLoading(false);
    }
  };

  const handleRequestRecovery = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await apiRequest<{
        message: string;
        devOtpPreview?: string;
      }>('/auth/recover/request', {
        method: 'POST',
        auth: false,
        body: JSON.stringify({ phone }),
      });
      if (res.devOtpPreview) {
        setDevOtpHint(res.devOtpPreview);
      }
      setInfoMessage(res.message);
      setRecoverStep('reset');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Impossible de demander la récupération.');
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await apiRequest('/auth/recover/reset', {
        method: 'POST',
        auth: false,
        body: JSON.stringify({
          phone,
          code: otpCode,
          newPassword: password,
          confirmPassword,
        }),
      });
      setInfoMessage('Mot de passe réinitialisé. Vous pouvez maintenant vous connecter.');
      setDevOtpHint(null);
      setPassword('');
      setConfirmPassword('');
      setOtpCode('');
      setRecoverStep('request');
      setMode('login');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Réinitialisation impossible.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8F9FA] flex flex-col justify-center px-4 py-8">
      <div className="max-w-md w-full mx-auto space-y-6">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={onBackToOnboarding}
            className="min-h-[44px] inline-flex items-center gap-1.5 text-sm font-medium text-[#777777] hover:text-[#171717] cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Accueil</span>
          </button>
          <FoundCreditLogo variant="bordeaux" size="sm" showWordmark={false} />
        </div>

        <Card>
          <div className="mb-6 text-center">
            <h1 className="text-xl font-bold text-[#171717]">
              {mode === 'login' && 'Connexion à FoundCredit'}
              {mode === 'register' && 'Créer un compte entrepreneur'}
              {mode === 'otp' && 'Vérification du numéro (OTP)'}
              {mode === 'recover' && 'Récupération de compte'}
            </h1>
            <p className="text-xs text-[#777777] mt-1">
              {mode === 'login' && 'Accédez à vos projets et demandes de financement.'}
              {mode === 'register' && 'Démarrez votre accompagnement entrepreneurial.'}
              {mode === 'otp' && `Saisissez le code à 6 chiffres pour ${phone}.`}
              {mode === 'recover' && 'Réinitialisez votre mot de passe par code OTP.'}
            </p>
          </div>

          {error && (
            <div
              role="alert"
              className="mb-4 p-3 rounded-xl bg-[#FEF2F2] border border-[#DC2626]/30 text-xs text-[#DC2626] font-medium"
            >
              {error}
            </div>
          )}

          {infoMessage && (
            <div className="mb-4 p-3 rounded-xl bg-[#FAF4F5] border border-[#E8E8E8] text-xs text-[#171717]">
              <p>{infoMessage}</p>
              {devOtpHint && (
                <p className="mt-1 font-bold text-[#8B1E3F] tabular-nums">
                  Code OTP (environnement dev) : {devOtpHint}
                </p>
              )}
            </div>
          )}

          {mode === 'login' && (
            <form onSubmit={handleLogin} className="space-y-4">
              <FormField label="Numéro de téléphone">
                <div className="relative">
                  <input
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+243990000000"
                    className={inputBaseClass}
                  />
                </div>
              </FormField>

              <FormField label="Mot de passe">
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className={inputBaseClass}
                />
              </FormField>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setInfoMessage(null);
                    setMode('recover');
                  }}
                  className="text-xs font-medium text-[#8B1E3F] hover:underline cursor-pointer"
                >
                  Mot de passe oublié ?
                </button>
              </div>

              <Button type="submit" fullWidth loading={loading}>
                Se connecter
              </Button>

              <p className="text-center text-xs text-[#777777] pt-2">
                Pas encore de compte ?{' '}
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setInfoMessage(null);
                    setMode('register');
                  }}
                  className="font-semibold text-[#8B1E3F] hover:underline cursor-pointer"
                >
                  Créer un compte
                </button>
              </p>
            </form>
          )}

          {mode === 'register' && (
            <form onSubmit={handleRegister} className="space-y-3.5">
              <FormField label="Nom complet">
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Jean Mukendi"
                  className={inputBaseClass}
                />
              </FormField>

              <FormField
                label="Numéro de téléphone"
                helperText="Format international recommandé (8 à 15 chiffres)"
              >
                <input
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+243990000000"
                  className={inputBaseClass}
                />
              </FormField>

              <FormField label="Adresse e-mail (facultative)">
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="jean@exemple.com"
                  className={inputBaseClass}
                />
              </FormField>

              <FormField label="Devise d'affichage préférée">
                <select
                  value={preferredCurrency}
                  onChange={(e) => setPreferredCurrency(e.target.value as Currency)}
                  className={inputBaseClass}
                >
                  <option value={Currency.USD}>Dollar américain (USD $)</option>
                  <option value={Currency.CDF}>Franc congolais (CDF)</option>
                </select>
              </FormField>

              <FormField label="Mot de passe" helperText="Minimum 8 caractères">
                <input
                  type="password"
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className={inputBaseClass}
                />
              </FormField>

              <FormField label="Confirmation du mot de passe">
                <input
                  type="password"
                  required
                  minLength={8}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="••••••••"
                  className={inputBaseClass}
                />
              </FormField>

              <Button type="submit" fullWidth loading={loading}>
                S’inscrire et vérifier le numéro
              </Button>

              <p className="text-center text-xs text-[#777777] pt-2">
                Déjà inscrit ?{' '}
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setMode('login');
                  }}
                  className="font-semibold text-[#8B1E3F] hover:underline cursor-pointer"
                >
                  Se connecter
                </button>
              </p>
            </form>
          )}

          {mode === 'otp' && (
            <form onSubmit={handleVerifyOtp} className="space-y-4">
              <FormField label="Code OTP à 6 chiffres">
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  required
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ''))}
                  placeholder="123456"
                  className={`${inputBaseClass} text-center text-lg tracking-widest font-bold tabular-nums`}
                />
              </FormField>

              <Button type="submit" fullWidth loading={loading}>
                Valider le code OTP
              </Button>

              {pendingSession && (
                <Button
                  type="button"
                  variant="ghost"
                  fullWidth
                  onClick={() => setSession(pendingSession)}
                >
                  Continuer sans valider maintenant
                </Button>
              )}
            </form>
          )}

          {mode === 'recover' && (
            <div className="space-y-4">
              {recoverStep === 'request' ? (
                <form onSubmit={handleRequestRecovery} className="space-y-4">
                  <FormField label="Numéro de téléphone du compte">
                    <div className="flex items-center gap-2">
                      <Phone className="w-4 h-4 text-[#777777] shrink-0" />
                      <input
                        type="tel"
                        required
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="+243990000000"
                        className={inputBaseClass}
                      />
                    </div>
                  </FormField>
                  <Button type="submit" fullWidth loading={loading}>
                    Envoyer un code de récupération
                  </Button>
                </form>
              ) : (
                <form onSubmit={handleResetPassword} className="space-y-3.5">
                  <FormField label="Code OTP reçu">
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      required
                      value={otpCode}
                      onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ''))}
                      placeholder="123456"
                      className={`${inputBaseClass} tabular-nums`}
                    />
                  </FormField>
                  <FormField label="Nouveau mot de passe">
                    <div className="flex items-center gap-2">
                      <KeyRound className="w-4 h-4 text-[#777777] shrink-0" />
                      <input
                        type="password"
                        required
                        minLength={8}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        className={inputBaseClass}
                      />
                    </div>
                  </FormField>
                  <FormField label="Confirmer le nouveau mot de passe">
                    <input
                      type="password"
                      required
                      minLength={8}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      className={inputBaseClass}
                    />
                  </FormField>
                  <Button type="submit" fullWidth loading={loading}>
                    Réinitialiser le mot de passe
                  </Button>
                </form>
              )}

              <Button
                type="button"
                variant="ghost"
                fullWidth
                onClick={() => {
                  setError(null);
                  setInfoMessage(null);
                  setMode('login');
                }}
              >
                Retour à la connexion
              </Button>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
};
