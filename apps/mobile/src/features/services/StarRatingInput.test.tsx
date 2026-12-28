import '@/i18n';

import { fireEvent, render, screen } from '@testing-library/react-native';
import React, { useState } from 'react';
import { StyleSheet } from 'react-native';

import { StarRatingInput } from './StarRatingInput';

function Harness({ onChange }: { onChange: (v: number) => void }) {
  const [value, setValue] = useState(0);
  return (
    <StarRatingInput
      testID="stars"
      value={value}
      onChange={(v) => {
        setValue(v);
        onChange(v);
      }}
    />
  );
}

describe('StarRatingInput', () => {
  it('labels each star for screen readers and reports the picked value', async () => {
    const onChange = jest.fn();
    await render(<Harness onChange={onChange} />);
    expect(screen.getByLabelText('1 star')).toBeTruthy();
    expect(screen.getByLabelText('5 stars')).toBeTruthy();
    expect(screen.getAllByRole('radio')).toHaveLength(5);

    await fireEvent.press(screen.getByLabelText('4 stars'));
    expect(onChange).toHaveBeenCalledWith(4);
    expect(screen.getByLabelText('4 stars').props.accessibilityState).toMatchObject({ checked: true });
    expect(screen.getByLabelText('5 stars').props.accessibilityState).toMatchObject({ checked: false });
  });

  it('keeps every star at least 44 × 44', async () => {
    await render(<StarRatingInput testID="stars" value={0} onChange={jest.fn()} size={20} />);
    const style = StyleSheet.flatten(screen.getByTestId('stars-3').props.style);
    expect(style.minWidth).toBeGreaterThanOrEqual(44);
    expect(style.minHeight).toBeGreaterThanOrEqual(44);
  });
});
