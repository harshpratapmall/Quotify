import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import Employees from './Employees';
import { createEmployee, deleteEmployee, fetchAttendanceRegister, fetchPayrollOverview, fetchPayrollRegister, listEmployees } from '../services/employees';
import { APP_ROUTES } from '../config/routes';

jest.mock('../services/employees', () => ({
  listEmployees: jest.fn(),
  createEmployee: jest.fn(),
  updateEmployee: jest.fn(),
  deleteEmployee: jest.fn(),
  fetchPayrollOverview: jest.fn(() => Promise.resolve({ response: { ok: true }, data: {} })),
  fetchPayrollRegister: jest.fn(() => Promise.resolve({ response: { ok: true }, data: { employees: [] } })),
  fetchAttendanceRegister: jest.fn(() => Promise.resolve({ response: { ok: true }, data: { employees: [] } })),
  saveAttendance: jest.fn(),
  clearAttendance: jest.fn(),
}));

const activeEmployee = { id: 'EM-1', name: 'Ravi', phone: '9876543210', email: '', address: 'Pune', designation: 'Carpenter', notes: '', status: 'active' };
const inactiveEmployee = { id: 'EM-2', name: 'Sunil', phone: '', email: 'sunil@example.com', address: '', designation: 'Painter', notes: '', status: 'inactive' };

beforeEach(() => {
  fetchPayrollOverview.mockResolvedValue({ response: { ok: true }, data: {} });
  fetchPayrollRegister.mockResolvedValue({ response: { ok: true }, data: { employees: [] } });
  fetchAttendanceRegister.mockResolvedValue({ response: { ok: true }, data: { employees: [] } });
});

test('loads and renders the employee directory', async () => {
  listEmployees.mockResolvedValue({ response: { ok: true }, data: [activeEmployee] });

  render(<Employees navigate={jest.fn()} pathname={APP_ROUTES.employees} />);

  expect(screen.getByRole('heading', { name: /employees/i })).toBeTruthy();
  expect(await screen.findByText('Ravi')).toBeTruthy();
  expect(screen.getByText('Carpenter')).toBeTruthy();
  expect(screen.getByText('9876543210')).toBeTruthy();
});

test('deletes an employee from the directory', async () => {
  listEmployees.mockResolvedValue({ response: { ok: true }, data: [{ ...activeEmployee, id: 'EM-2', name: 'Sunil' }] });
  deleteEmployee.mockResolvedValue({ response: { ok: true } });
  window.confirm = jest.fn(() => true);

  render(<Employees navigate={jest.fn()} pathname={APP_ROUTES.employees} />);

  (await screen.findByRole('button', { name: 'Delete Sunil' })).click();
  await waitFor(() => expect(deleteEmployee).toHaveBeenCalledWith('EM-2'));
});

test('hides inactive employees by default and shows them on toggle', async () => {
  listEmployees.mockResolvedValue({ response: { ok: true }, data: [activeEmployee, inactiveEmployee] });

  render(<Employees navigate={jest.fn()} pathname={APP_ROUTES.employees} />);

  expect(await screen.findByText('Ravi')).toBeTruthy();
  expect(screen.queryByText('Sunil')).toBeNull();

  screen.getByLabelText(/include inactive/i).click();
  expect(screen.getByText('Sunil')).toBeTruthy();
});

test('shows WhatsApp and call shortcuts when a phone is present', async () => {
  listEmployees.mockResolvedValue({ response: { ok: true }, data: [activeEmployee] });

  render(<Employees navigate={jest.fn()} pathname={APP_ROUTES.employees} />);

  expect(await screen.findByRole('link', { name: 'WhatsApp Ravi' })).toHaveAttribute('href', 'https://wa.me/919876543210?text=Hello%2C%20Ravi.');
  expect(screen.getByRole('link', { name: 'Call Ravi' })).toHaveAttribute('href', 'tel:+919876543210');
  expect(screen.queryByRole('link', { name: /email ravi/i })).toBeNull();
});

test('shows no contact shortcuts without a phone', async () => {
  listEmployees.mockResolvedValue({ response: { ok: true }, data: [inactiveEmployee] });

  render(<Employees navigate={jest.fn()} pathname={APP_ROUTES.employees} />);

  screen.getByLabelText(/include inactive/i).click();
  expect(await screen.findByText('Sunil')).toBeTruthy();
  expect(screen.queryByRole('link', { name: /whatsapp sunil/i })).toBeNull();
  expect(screen.queryByRole('link', { name: /call sunil/i })).toBeNull();
});

test('opens the attendance register from its workspace tab', async () => {
  listEmployees.mockResolvedValue({ response: { ok: true }, data: [activeEmployee] });
  fetchAttendanceRegister.mockResolvedValue({ response: { ok: true }, data: { editableFrom: '2026-09-22', editableThrough: '2026-09-24', employees: [{ employee: activeEmployee, counts: { present: 1 }, records: [{ attendanceDate: '2026-09-24', status: 'present' }] }] } });

  render(<Employees navigate={jest.fn()} pathname={APP_ROUTES.employees} />);

  screen.getByRole('tab', { name: 'Attendance' }).click();
  expect(await screen.findByRole('heading', { name: /monthly register/i })).toBeTruthy();
  fireEvent.change(screen.getByLabelText('Month'), { target: { value: '2026-09' } });
  expect(await screen.findAllByLabelText(/ravi attendance/i)).toHaveLength(3);
});

test('adding an employee refreshes the attendance and payroll lists', async () => {
  listEmployees.mockResolvedValue({ response: { ok: true }, data: [] });
  createEmployee.mockResolvedValue({ response: { ok: true }, data: activeEmployee });
  render(<Employees navigate={jest.fn()} pathname={APP_ROUTES.employees} />);
  await waitFor(() => expect(fetchAttendanceRegister).toHaveBeenCalled());
  fetchAttendanceRegister.mockClear();
  fetchPayrollRegister.mockClear();

  fireEvent.click(screen.getAllByRole('button', { name: /add employee/i })[0]);
  const form = (await screen.findByLabelText(/^name required/i)).closest('form');
  fireEvent.change(screen.getByLabelText(/^name required/i), { target: { value: 'Ravi' } });
  fireEvent.submit(form);

  await waitFor(() => expect(fetchAttendanceRegister).toHaveBeenCalledTimes(1));
  expect(fetchPayrollRegister).toHaveBeenCalledTimes(1);
});

test('returning to the page reloads payroll changed in a profile', async () => {
  listEmployees.mockResolvedValue({ response: { ok: true }, data: [activeEmployee] });
  fetchPayrollRegister.mockClear();
  const { rerender } = render(<Employees navigate={jest.fn()} pathname="/employees/EM-1" />);
  expect(fetchPayrollRegister).not.toHaveBeenCalled();
  rerender(<Employees navigate={jest.fn()} pathname={APP_ROUTES.employees} />);
  await waitFor(() => expect(fetchPayrollRegister).toHaveBeenCalledTimes(1));
  expect(await screen.findByText('Ravi')).toBeTruthy();
});
