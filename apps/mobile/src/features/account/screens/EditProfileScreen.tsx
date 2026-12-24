import { zodResolver } from '@hookform/resolvers/zod';
import type { User } from '@echargex/shared';
import { router, Stack } from 'expo-router';
import React, { useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Keyboard, View } from 'react-native';

import { getErrorMessage } from '@/api/errors';
import { useUpdateProfile } from '@/api/hooks/me';
import { Avatar, Banner, Button, FormTextField, Screen, TextField } from '@/components/ui';
import { analytics } from '@/services/analytics';
import { haptics } from '@/services/haptics';
import { useSessionStore } from '@/stores/session';
import { toast } from '@/stores/toast';
import { useTheme } from '@/theme';

import { applyServerFieldErrors } from '@/features/auth/formErrors';

import { RequireSignIn } from '../components/RequireSignIn';
import { createProfileSchema, profileFormToRequest, userToProfileForm, type ProfileFormValues } from '../profileSchema';

export default function EditProfileScreen() {
  const { t: tr } = useTranslation('account');
  const user = useSessionStore((s) => s.user);
  return (
    <>
      <Stack.Screen options={{ title: tr('editProfile.title') }} />
      <RequireSignIn>{user ? <EditProfileForm user={user} /> : null}</RequireSignIn>
    </>
  );
}

function EditProfileForm({ user }: { user: User }) {
  const t = useTheme();
  const { t: tr } = useTranslation('account');
  const updateProfile = useUpdateProfile();
  const schema = useMemo(() => createProfileSchema((key, options) => (options ? tr(key, options) : tr(key))), [tr]);
  const { control, handleSubmit, setFocus, setError, formState } = useForm<ProfileFormValues>({
    resolver: zodResolver(schema),
    defaultValues: userToProfileForm(user),
    mode: 'onTouched',
  });

  const onSubmit = handleSubmit(async (values) => {
    Keyboard.dismiss();
    const req = profileFormToRequest(values, user);
    if (Object.keys(req).length === 0) {
      router.back();
      return;
    }
    try {
      await updateProfile.mutateAsync(req);
      haptics.success();
      analytics.track('profile_updated', { fields: Object.keys(req).join(',') });
      toast.success(tr('editProfile.saved'));
      router.back();
    } catch (e) {
      applyServerFieldErrors(e, setError, ['name', 'phone']);
      haptics.error();
    }
  });

  return (
    <Screen
      keyboardAvoiding
      edges={[]}
      testID="edit-profile"
      footer={
        <Button
          title={tr('common:actions.saveChanges')}
          size="lg"
          fullWidth
          loading={updateProfile.isPending}
          disabled={!formState.isDirty}
          onPress={() => onSubmit()}
          testID="edit-profile-save"
        />
      }
    >
      <View style={{ width: '100%', maxWidth: t.layout.maxContentWidth, alignSelf: 'center', gap: t.spacing.lg }}>
        <View style={{ alignItems: 'center', paddingVertical: t.spacing.md }}>
          <Avatar name={user.name} uri={user.avatarUrl} size={88} />
        </View>
        {updateProfile.isError ? <Banner tone="danger" icon="alert-circle-outline" message={getErrorMessage(updateProfile.error)} /> : null}
        <FormTextField
          control={control}
          name="name"
          label={tr('editProfile.name')}
          leftIcon="account-outline"
          autoCapitalize="words"
          autoComplete="name"
          textContentType="name"
          returnKeyType="next"
          submitBehavior="submit"
          onSubmitEditing={() => setFocus('phone')}
          required
        />
        <TextField
          label={tr('editProfile.email')}
          value={user.email}
          editable={false}
          leftIcon="email-lock-outline"
          helper={tr('editProfile.emailHelper')}
          accessibilityHint={tr('editProfile.emailHelper')}
        />
        <FormTextField
          control={control}
          name="phone"
          label={tr('editProfile.phone')}
          placeholder="98765 43210"
          helper={tr('editProfile.phoneHelper')}
          leftIcon="phone-outline"
          keyboardType="phone-pad"
          autoComplete="tel"
          textContentType="telephoneNumber"
          returnKeyType="done"
          onSubmitEditing={() => onSubmit()}
        />
      </View>
    </Screen>
  );
}
