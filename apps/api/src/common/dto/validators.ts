import { applyDecorators } from '@nestjs/common';
import { IsString, Matches } from 'class-validator';
import { PASSWORD_POLICY, PASSWORD_POLICY_MESSAGE } from '../security/password';

export const IsPassword = () =>
  applyDecorators(IsString(), Matches(PASSWORD_POLICY, { message: PASSWORD_POLICY_MESSAGE }));
