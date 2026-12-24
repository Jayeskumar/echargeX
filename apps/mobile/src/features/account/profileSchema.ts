import type { UpdateProfileRequest, User } from '@echargex/shared';
import { z } from 'zod';

import { formatPhone, NAME_MAX_LENGTH, normalizePhone, type Translate } from '@/features/auth/schemas';

const identity: Translate = (key) => key;

export function createProfileSchema(t: Translate = identity) {
  return z.object({
    name: z
      .string()
      .trim()
      .min(2, t('editProfile.validation.nameMin'))
      .max(NAME_MAX_LENGTH, t('editProfile.validation.nameMax', { count: NAME_MAX_LENGTH })),
    phone: z
      .string()
      .trim()
      .refine((v) => v === '' || normalizePhone(v) !== null, t('editProfile.validation.phoneInvalid')),
  });
}
export type ProfileFormValues = z.infer<ReturnType<typeof createProfileSchema>>;

export function userToProfileForm(user: Pick<User, 'name' | 'phone'> | null | undefined): ProfileFormValues {
  return { name: user?.name ?? '', phone: formatPhone(user?.phone) };
}

/** Only changed fields are sent. An emptied phone is sent as '' so the server clears it. */
export function profileFormToRequest(values: ProfileFormValues, current: Pick<User, 'name' | 'phone'>): UpdateProfileRequest {
  const req: UpdateProfileRequest = {};
  const name = values.name.trim();
  if (name !== current.name) req.name = name;
  const phone = values.phone.trim() ? (normalizePhone(values.phone) ?? '') : '';
  if (phone !== (current.phone ?? '')) req.phone = phone;
  return req;
}
