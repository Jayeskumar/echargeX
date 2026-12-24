import '@/i18n';

import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import React from 'react';

import { ReviewForm } from './ReviewForm';
import { REVIEW_COMMENT_MAX, reviewSchema, toCreateReviewRequest } from './schemas';

describe('reviewSchema', () => {
  it('requires a 1–5 star rating', async () => {
    expect(reviewSchema.safeParse({ rating: 0, comment: '' }).success).toBe(false);
    expect(reviewSchema.safeParse({ rating: 6, comment: '' }).success).toBe(false);
    expect(reviewSchema.safeParse({ rating: 5, comment: '' }).success).toBe(true);
  });

  it('limits comments to 500 characters (after trimming)', async () => {
    expect(reviewSchema.safeParse({ rating: 4, comment: 'a'.repeat(REVIEW_COMMENT_MAX + 1) }).success).toBe(false);
    expect(reviewSchema.safeParse({ rating: 4, comment: `  ${'a'.repeat(REVIEW_COMMENT_MAX)}  ` }).success).toBe(true);
  });

  it('maps to the API request, dropping empty optionals', async () => {
    const parsed = reviewSchema.parse({ rating: 4, comment: '   ', chargedSuccessfully: false });
    expect(toCreateReviewRequest(parsed)).toEqual({ rating: 4, chargedSuccessfully: false });
  });
});

describe('ReviewForm', () => {
  it('blocks submission until a rating is chosen', async () => {
    const onSubmit = jest.fn();
    await render(<ReviewForm connectorTypes={['CCS2']} onSubmit={onSubmit} />);
    await fireEvent.press(screen.getByTestId('review-submit'));
    expect(await screen.findByText('Please choose a star rating')).toBeTruthy();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('shows the length error for long comments', async () => {
    const onSubmit = jest.fn();
    await render(<ReviewForm connectorTypes={[]} onSubmit={onSubmit} />);
    await fireEvent.press(screen.getByLabelText('4 stars'));
    await fireEvent.changeText(screen.getByTestId('review-comment'), 'x'.repeat(REVIEW_COMMENT_MAX + 1));
    await fireEvent.press(screen.getByTestId('review-submit'));
    expect(await screen.findByText('Reviews can be up to 500 characters')).toBeTruthy();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('submits valid values', async () => {
    const onSubmit = jest.fn();
    await render(<ReviewForm connectorTypes={['CCS2', 'TYPE2']} onSubmit={onSubmit} />);
    await fireEvent.press(screen.getByLabelText('5 stars'));
    await fireEvent.changeText(screen.getByTestId('review-comment'), 'Fast and easy');
    await fireEvent.press(screen.getByLabelText('CCS2'));
    await fireEvent.press(screen.getByTestId('review-charged-yes'));
    await fireEvent.press(screen.getByTestId('review-submit'));
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit.mock.calls[0][0]).toEqual({ rating: 5, comment: 'Fast and easy', connectorType: 'CCS2', chargedSuccessfully: true });
  });
});
