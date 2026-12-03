import React, { useState } from 'react';
import { ArrowRight, CheckCircle2, ShieldCheck, TrendingUp } from 'lucide-react';
import { FoundCreditLogo } from '../../components/ui/Logo.tsx';
import { Button } from '../../components/ui/Primitives.tsx';

interface OnboardingFlowProps {
  onStartRegister: () => void;
  onGoToLogin: () => void;
}

export const OnboardingFlow: React.FC<OnboardingFlowProps> = ({
  onStartRegister,
  onGoToLogin,
}) => {
  const [step, setStep] = useState<0 | 1 | 2>(0);

  return (
    <div className="min-h-screen bg-white flex flex-col lg:grid lg:grid-cols-12">
      {/* Left Brand Panel on Desktop */}
      <div className="hidden lg:flex lg:col-span-5 bg-[#8B1E3F] text-white p-12 flex-col justify-between">
        <div>
          <FoundCreditLogo variant="white" size="lg" />
          <p className="mt-6 text-lg font-medium text-white/95 max-w-sm">
            Financer les idées. Propulser les entrepreneurs.
          </p>
        </div>

        <div className="space-y-6">
          <div className="bg-white/10 rounded-2xl p-6 space-y-2">
            <h2 className="text-base font-bold">Notre mission</h2>
            <p className="text-sm text-white/90 leading-relaxed">
              Offrir un microcrédit intelligent, transparent et responsable pour
              aider chaque entrepreneur à structurer et réaliser son projet.
            </p>
          </div>
          <p className="text-xs text-white/75">
            FoundCredit accompagne les porteurs de projets et met en relation avec
            les partenaires financiers habilités.
          </p>
        </div>
      </div>

      {/* Right Interactive Onboarding Slides */}
      <div className="flex-1 lg:col-span-7 flex flex-col justify-between px-6 py-8 sm:px-12 max-w-xl mx-auto w-full">
        <div className="flex items-center justify-between">
          <div className="lg:hidden">
            <FoundCreditLogo variant="bordeaux" size="sm" />
          </div>
          <div className="hidden lg:block text-xs font-medium text-[#777777]">
            Présentation · {step + 1} / 3
          </div>
          <button
            type="button"
            onClick={onGoToLogin}
            className="text-sm font-medium text-[#8B1E3F] hover:underline min-h-[44px] px-2 cursor-pointer"
          >
            Passer
          </button>
        </div>

        <div className="my-auto py-6">
          {step === 0 && (
            <div className="text-center space-y-6">
              <div className="lg:hidden">
                <FoundCreditLogo variant="bordeaux" size="lg" />
                <p className="mt-2 text-sm text-[#8B1E3F] font-medium">
                  Financer les idées.
                  <br />
                  Propulser les entrepreneurs.
                </p>
              </div>
              <div className="mx-auto w-64 sm:w-72 aspect-[3/4] rounded-3xl overflow-hidden bg-[#FAF4F5] border border-[#E8E8E8]">
                <img
                  src="/src/assets/images/onboarding_entrepreneur_1796282045783.jpg"
                  alt="Entrepreneure utilisant FoundCredit"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover object-top"
                />
              </div>
              <div className="space-y-2 max-w-md mx-auto">
                <h1 className="text-2xl font-bold text-[#171717] text-balance">
                  Votre partenaire entrepreneurial
                </h1>
                <p className="text-sm text-[#777777] leading-relaxed">
                  Présentez votre projet, structurez vos prévisions et suivez
                  votre demande de financement en toute clarté.
                </p>
              </div>
            </div>
          )}

          {step === 1 && (
            <div className="text-center space-y-6">
              <div className="mx-auto w-72 sm:w-80 aspect-[4/3] rounded-3xl overflow-hidden bg-white border border-[#E8E8E8]">
                <img
                  src="/src/assets/images/onboarding_shop_illustration_1796282048142.jpg"
                  alt="Boutique entrepreneuriale accompagnée par FoundCredit"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="space-y-3 max-w-md mx-auto">
                <h1 className="text-2xl font-bold text-[#171717] text-balance">
                  Donnez vie à votre projet
                </h1>
                <p className="text-sm text-[#777777] leading-relaxed">
                  Que vous ayez déjà un capital ou une simple idée, FoundCredit
                  vous accompagne pas à pas.
                </p>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-6 max-w-md mx-auto">
              <div className="text-center space-y-2">
                <h1 className="text-2xl font-bold text-[#171717] text-balance">
                  Une démarche transparente et responsable
                </h1>
                <p className="text-sm text-[#777777]">
                  Tout est conçu pour sécuriser votre parcours entrepreneurial.
                </p>
              </div>

              <div className="space-y-3">
                <div className="flex items-start gap-3.5 p-4 rounded-2xl bg-[#F8F9FA] border border-[#E8E8E8]">
                  <TrendingUp className="w-5 h-5 text-[#8B1E3F] shrink-0 mt-0.5" />
                  <div>
                    <h3 className="text-sm font-bold text-[#171717]">
                      Deux parcours adaptés
                    </h3>
                    <p className="text-xs text-[#777777] mt-0.5">
                      Complétez un capital existant ou lancez une nouvelle activité
                      avec un budget structuré.
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-3.5 p-4 rounded-2xl bg-[#F8F9FA] border border-[#E8E8E8]">
                  <ShieldCheck className="w-5 h-5 text-[#10B981] shrink-0 mt-0.5" />
                  <div>
                    <h3 className="text-sm font-bold text-[#171717]">
                      Évaluation explicable
                    </h3>
                    <p className="text-xs text-[#777777] mt-0.5">
                      Comprenez votre capacité de remboursement estimée avant la
                      décision du partenaire habilité.
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-3.5 p-4 rounded-2xl bg-[#F8F9FA] border border-[#E8E8E8]">
                  <CheckCircle2 className="w-5 h-5 text-[#F59E0B] shrink-0 mt-0.5" />
                  <div>
                    <h3 className="text-sm font-bold text-[#171717]">
                      Suivi clair des échéances
                    </h3>
                    <p className="text-xs text-[#777777] mt-0.5">
                      Consultez vos crédits accordés, prochains paiements et
                      historiques en USD ou CDF.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Bottom Dots & CTA */}
        <div className="space-y-4">
          <div className="flex items-center justify-center gap-2" aria-label="Progression">
            {[0, 1, 2].map((idx) => (
              <button
                key={idx}
                type="button"
                aria-label={`Diapositive ${idx + 1}`}
                onClick={() => setStep(idx as 0 | 1 | 2)}
                className={`h-2 rounded-full transition-all cursor-pointer ${
                  step === idx ? 'w-6 bg-[#8B1E3F]' : 'w-2 bg-[#E8E8E8]'
                }`}
              />
            ))}
          </div>

          {step < 2 ? (
            <div className="space-y-2">
              <Button
                fullWidth
                onClick={() => setStep((step + 1) as 1 | 2)}
              >
                <span>{step === 0 ? 'Commencer' : 'Suivant'}</span>
                <ArrowRight className="w-4 h-4" />
              </Button>
              <Button fullWidth variant="ghost" onClick={onGoToLogin}>
                Se connecter
              </Button>
            </div>
          ) : (
            <div className="space-y-2">
              <Button fullWidth onClick={onStartRegister}>
                <span>Créer mon compte</span>
                <ArrowRight className="w-4 h-4" />
              </Button>
              <Button fullWidth variant="secondary" onClick={onGoToLogin}>
                J’ai déjà un compte
              </Button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
