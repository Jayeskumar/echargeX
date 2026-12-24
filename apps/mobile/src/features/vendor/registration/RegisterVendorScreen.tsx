import { router, Stack, usePreventRemove } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert } from 'react-native';

import { getErrorMessage, isApiError } from '@/api/errors';
import { useRegisterVendor } from '@/api/hooks/auth';
import { Banner, EmptyState, LoadingState, Screen } from '@/components/ui';
import { analytics } from '@/services/analytics';
import { haptics } from '@/services/haptics';
import { useSessionStore } from '@/stores/session';
import { toast } from '@/stores/toast';

import { AccountStep, BusinessStep, ContactStep, ReviewStep, type ServerFieldErrors } from './RegistrationSteps';
import {
  emptyRegistration,
  REGISTRATION_STEPS,
  toRegisterVendorRequest,
  type AccountValues,
  type BusinessValues,
  type ContactValues,
  type RegistrationData,
} from './schemas';

type StepErrors = Partial<Record<'business' | 'contact' | 'account', ServerFieldErrors>>;

/** Maps API field paths (RegisterVendorRequest) to the wizard step + field that owns them. */
export function mapRegistrationFieldErrors(errors: { field: string; message: string }[]): { stepErrors: StepErrors; firstStep: number | null; unmapped: string[] } {
  const stepErrors: StepErrors = {};
  const unmapped: string[] = [];
  let firstStep: number | null = null;
  const put = (step: 'business' | 'contact' | 'account', field: string, message: string) => {
    stepErrors[step] = { ...(stepErrors[step] ?? {}), [field]: message };
    const idx = REGISTRATION_STEPS.indexOf(step);
    firstStep = firstStep === null ? idx : Math.min(firstStep, idx);
  };
  for (const { field, message } of errors) {
    const f = field.replace(/\[(\d+)\]/g, '.$1');
    if (f.startsWith('admin.')) put('account', f.slice('admin.'.length), message);
    else if (f.startsWith('company.address.')) put('contact', f.slice('company.address.'.length), message);
    else if (f === 'company.supportEmail' || f === 'company.supportPhone') put('contact', f.slice('company.'.length), message);
    else if (f.startsWith('company.')) put('business', f.slice('company.'.length), message);
    else unmapped.push(message);
  }
  return { stepErrors, firstStep, unmapped };
}

export function RegisterVendorScreen() {
  const { t: tr } = useTranslation('vendor');
  const user = useSessionStore((s) => (s.tokens ? s.user : null));
  const register = useRegisterVendor();
  const [step, setStep] = useState(0);
  const [data, setData] = useState<RegistrationData>(() => emptyRegistration({ name: user?.role === 'DRIVER' ? user.name : undefined, phone: user?.phone }));
  const [stepErrors, setStepErrors] = useState<StepErrors>({});
  const [submitError, setSubmitError] = useState<string>();
  const [completed, setCompleted] = useState(false);
  const getterRef = useRef<(() => BusinessValues | ContactValues | AccountValues) | null>(null);

  const stepTitles = useMemo(() => REGISTRATION_STEPS.map((s) => tr(`register.steps.${s}`)), [tr]);
  const isVendor = user?.role === 'VENDOR_ADMIN';

  useEffect(() => {
    if (!isVendor) analytics.track('vendor_registration_started', { signed_in_role: user?.role ?? 'GUEST' });
    // Only once per mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const bindGetter = useCallback((g: (() => BusinessValues | ContactValues | AccountValues) | null) => {
    getterRef.current = g;
  }, []);

  /** Persist whatever the visible step currently holds (without validating). */
  const saveCurrent = useCallback(() => {
    const values = getterRef.current?.();
    if (!values) return;
    const key = REGISTRATION_STEPS[step];
    if (key === 'business' || key === 'contact' || key === 'account') {
      setData((d) => ({ ...d, [key]: values }));
    }
  }, [step]);

  const hasInput = data.business.name !== '' || data.business.legalName !== '' || step > 0;
  const disablePrevention = usePreventRemove(!completed && !isVendor && hasInput, ({ repeat }) => {
    if (step > 0) {
      saveCurrent();
      setStep((s) => s - 1);
      return;
    }
    Alert.alert(tr('register.discardTitle'), tr('register.discardBody'), [
      { text: tr('register.keepEditing'), style: 'cancel' },
      { text: tr('register.discard'), style: 'destructive', onPress: repeat },
    ]);
  });

  const completeStep = (key: 'business' | 'contact' | 'account', values: BusinessValues | ContactValues | AccountValues) => {
    analytics.track('vendor_registration_step_completed', { step: key, index: step + 1 });
    setData((d) => {
      const next = { ...d, [key]: values } as RegistrationData;
      // Country of registration drives the address country & postal-code rules.
      if (key === 'business') next.contact = { ...next.contact, country: (values as BusinessValues).country };
      return next;
    });
    setStepErrors((e) => ({ ...e, [key]: undefined }));
    setStep((s) => s + 1);
  };

  const submit = () => {
    setSubmitError(undefined);
    analytics.track('vendor_registration_submitted', { country: data.business.country });
    register.mutate(toRegisterVendorRequest(data), {
      onSuccess: () => {
        haptics.success();
        setCompleted(true);
        disablePrevention();
        toast.success(tr('register.submitted'));
        router.replace('/vendor/pending');
      },
      onError: (e) => {
        haptics.error();
        analytics.track('vendor_registration_failed', { code: isApiError(e) ? e.code : 'UNKNOWN' });
        if (isApiError(e) && e.fieldErrors.length > 0) {
          const mapped = mapRegistrationFieldErrors(e.fieldErrors);
          setStepErrors(mapped.stepErrors);
          if (mapped.firstStep !== null) {
            setStep(mapped.firstStep);
            toast.error(getErrorMessage(e));
            return;
          }
        }
        if (isApiError(e) && e.code === 'CONFLICT') {
          setStepErrors({ account: { email: e.message || tr('register.emailTaken') } });
          setStep(2);
          toast.error(e.message || tr('register.emailTaken'));
          return;
        }
        setSubmitError(getErrorMessage(e));
      },
    });
  };

  if (isVendor && (register.isPending || register.isSuccess || completed)) return <LoadingState />;
  if (isVendor) {
    return (
      <Screen edges={[]}>
        <Stack.Screen options={{ title: tr('register.title') }} />
        <EmptyState
          icon="store-check"
          title={tr('register.alreadyVendorTitle')}
          message={tr('register.alreadyVendorBody')}
          actionLabel={tr('register.goToDashboard')}
          onAction={() => router.replace('/vendor')}
        />
      </Screen>
    );
  }

  const signedInBanner = user ? (
    <Banner tone="info" icon="account-switch" title={tr('register.signedInTitle')} message={tr('register.signedInBody', { email: user.email })} />
  ) : (
    <Banner
      tone="neutral"
      icon="login"
      message={tr('register.haveAccount')}
      actionLabel={tr('register.signIn')}
      onAction={() => router.push({ pathname: '/sign-in', params: { redirect: '/vendor' } })}
    />
  );

  const common = { stepTitles, bindGetter };
  return (
    <>
      <Stack.Screen options={{ title: tr('register.title') }} />
      {step === 0 ? (
        <BusinessStep
          {...common}
          key="business"
          index={0}
          initial={data.business}
          serverErrors={stepErrors.business}
          banner={signedInBanner}
          onNext={(v) => completeStep('business', v)}
        />
      ) : step === 1 ? (
        <ContactStep
          {...common}
          key="contact"
          index={1}
          initial={data.contact}
          serverErrors={stepErrors.contact}
          onBack={(v) => {
            setData((d) => ({ ...d, contact: v }));
            setStep(0);
          }}
          onNext={(v) => completeStep('contact', v)}
        />
      ) : step === 2 ? (
        <AccountStep
          {...common}
          key="account"
          index={2}
          initial={data.account}
          serverErrors={stepErrors.account}
          onBack={(v) => {
            setData((d) => ({ ...d, account: v }));
            setStep(1);
          }}
          onNext={(v) => completeStep('account', v)}
        />
      ) : (
        <ReviewStep
          key="review"
          index={3}
          stepTitles={stepTitles}
          data={data}
          onBack={() => setStep(2)}
          onEditStep={setStep}
          onSubmit={submit}
          submitting={register.isPending}
          submitError={submitError}
        />
      )}
    </>
  );
}
