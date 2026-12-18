import { fireEvent, render, screen } from '@testing-library/react';
import PartnerConnect from './PartnerConnect';
import { connectPartner } from '../services/partners';

jest.mock('../services/partners', () => ({ connectPartner: jest.fn() }));

const request = { token: 'signed', partnerName: 'Print Studio', label: 'owner@shop.test' };
const user = { id: 'usr_1', username: 'asha', displayName: 'Asha', role: 'user' };
const show = (extra) => {
  const props = { request, user, onDone: jest.fn(), onSignInAgain: jest.fn(() => Promise.resolve()), ...extra };
  render(<PartnerConnect {...props} />);
  return props;
};

afterEach(() => jest.resetAllMocks());

test('names both accounts and connects only after a click', async () => {
  connectPartner.mockResolvedValue({ response: { ok: true, status: 200 }, data: {} });
  show();
  expect(screen.getByText('owner@shop.test')).toBeInTheDocument();
  expect(screen.getByText('Asha (asha)')).toBeInTheDocument();
  expect(connectPartner).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Connect' }));
  expect(await screen.findByRole('heading', { name: 'Print Studio is connected' })).toBeInTheDocument();
  expect(connectPartner).toHaveBeenCalledWith('signed');
});

test('an administrator account cannot be connected', () => {
  show({ user: { ...user, role: 'admin' } });
  expect(screen.queryByRole('button', { name: 'Connect' })).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Use another account' })).toBeInTheDocument();
});

test('asks for a fresh login when the session is not a direct one', async () => {
  connectPartner.mockResolvedValue({ response: { ok: false, status: 401 }, data: {} });
  const { onSignInAgain } = show();
  fireEvent.click(screen.getByRole('button', { name: 'Connect' }));
  await screen.findByRole('button', { name: /connect/i });
  expect(onSignInAgain).toHaveBeenCalled();
});
