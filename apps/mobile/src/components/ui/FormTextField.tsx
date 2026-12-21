import React from 'react';
import { Controller, type Control, type FieldPath, type FieldValues } from 'react-hook-form';

import { TextField, type TextFieldProps } from './TextField';

export interface FormTextFieldProps<T extends FieldValues> extends Omit<TextFieldProps, 'value' | 'onChangeText' | 'error'> {
  control: Control<T>;
  name: FieldPath<T>;
  /** Parse text → form value (e.g. Number). Default: identity string. */
  parse?: (text: string) => unknown;
  /** Format form value → text. Default: String(value ?? ''). */
  format?: (value: unknown) => string;
}

/** TextField bound to react-hook-form. */
export function FormTextField<T extends FieldValues>({ control, name, parse, format, ...rest }: FormTextFieldProps<T>) {
  return (
    <Controller
      control={control}
      name={name}
      render={({ field: { value, onChange, onBlur, ref }, fieldState: { error } }) => (
        <TextField
          ref={ref}
          value={format ? format(value) : value == null ? '' : String(value)}
          onChangeText={(text) => onChange(parse ? parse(text) : text)}
          onBlur={onBlur}
          error={error?.message}
          {...rest}
        />
      )}
    />
  );
}
