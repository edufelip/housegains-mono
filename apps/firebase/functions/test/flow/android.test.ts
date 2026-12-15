import { expect, it } from 'vitest';
import { warningDismissRef } from './android';

const banner = { index: 342, label: '!, Open debugger to view warnings.', hittable: true };
const close = { index: 348, parentIndex: 342, ref: 'e349', hittable: true };
const image = { index: 349, parentIndex: 348, type: 'android.widget.ImageView' };

it('selects the nested close affordance from the React Native warning snapshot', () => {
  expect(warningDismissRef([banner, close, image])).toBe('@e349');
});

it('never presses a similar app control or an error overlay', () => {
  expect(warningDismissRef([close, image])).toBeUndefined();
  expect(warningDismissRef([{ ...banner, label: 'Error' }, close, image])).toBeUndefined();
  expect(warningDismissRef([banner, close])).toBeUndefined();
});
