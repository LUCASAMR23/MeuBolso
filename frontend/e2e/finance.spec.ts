import { test, expect } from '@playwright/test';

test('forms preserve input on failure, prevent duplicate saves and refresh after success', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  const transactions: object[] = [];
  const goals: object[] = [];
  let attempts = 0;
  let goalAttempts = 0;
  let releaseSave: () => void = () => {};
  await page.addInitScript(() => localStorage.setItem('meubolso_token', 'test-token'));
  await page.route('**/api/v1/**', async route => {
    const path = new URL(route.request().url()).pathname;
    const json = (data: unknown, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(data) });
    if (path.endsWith('/categories')) return json([
      { id: 'food', name: 'Alimentação', type: 'expense' },
      { id: 'salary', name: 'Salário', type: 'income' },
    ]);
    if (path.endsWith('/dashboard')) return json({ summary: { income: 0, expense: transactions.length * 12.5, balance: -transactions.length * 12.5 }, transactions, goals, expensesByCategory: [] });
    if (path.endsWith('/transactions')) {
      attempts++;
      if (attempts === 1) return json({ message: 'Não foi possível salvar o lançamento.' }, 400);
      await new Promise<void>(resolve => { releaseSave = resolve; });
      const data = route.request().postDataJSON();
      transactions.push({ id: 'saved', ...data, amount: Number(data.amount), occurred_at: data.occurredAt, category_name: 'Alimentação' });
      return json({ id: 'saved' }, 201);
    }
    if (path.endsWith('/goals')) {
      goalAttempts++;
      if (goalAttempts === 1) return json({ message: 'Não foi possível salvar a meta.' }, 400);
      const data = route.request().postDataJSON();
      goals.push({ id: 'goal', name: data.name, target_amount: Number(data.targetAmount), current_amount: 0 });
      return json({ id: 'goal' }, 201);
    }
    return json({ message: 'Unexpected route' }, 404);
  });
  await page.goto('/');
  await page.getByRole('button', { name: '+ Lançamento', exact: true }).click();
  const form = page.getByRole('form', { name: 'Novo lançamento' });
  await form.getByLabel('Descrição', { exact: true }).fill('Almoço');
  await form.getByLabel('Valor', { exact: true }).fill('12.50');
  await form.getByLabel('Data', { exact: true }).fill('2026-12-04');
  await expect(form.getByLabel('Categoria').locator('option')).toHaveText(['Sem categoria', 'Alimentação']);
  await form.getByLabel('Categoria').selectOption('food');
  await form.getByRole('combobox', { name: 'Tipo', exact: true }).selectOption('income');
  await expect(form.getByLabel('Categoria')).toHaveValue('');
  await expect(form.getByLabel('Categoria').locator('option')).toHaveText(['Sem categoria', 'Salário']);
  await form.getByRole('combobox', { name: 'Tipo', exact: true }).selectOption('expense');
  await form.getByRole('button', { name: 'Salvar', exact: true }).click();
  await expect(form.getByRole('alert')).toContainText('Não foi possível salvar o lançamento.');
  await expect(form.getByLabel('Descrição', { exact: true })).toHaveValue('Almoço');
  await form.getByRole('button', { name: 'Salvar', exact: true }).click();
  await expect(form.getByRole('button', { name: 'Salvando…' })).toBeDisabled();
  await expect.poll(() => attempts).toBe(2);
  releaseSave();
  await expect(form).toHaveCount(0);
  await expect(page.locator('.transaction')).toContainText('Almoço');
  await expect(page.locator('.transaction')).toContainText('04/12/2026');
  await page.getByRole('button', { name: '+ Meta', exact: true }).click();
  const goal = page.getByRole('form', { name: 'Nova meta' });
  await goal.getByLabel('Nome da meta').fill('Reserva');
  await goal.getByLabel('Valor desejado').fill('100');
  await goal.getByRole('button', { name: 'Salvar', exact: true }).click();
  await expect(goal.getByRole('alert')).toContainText('Não foi possível salvar a meta.');
  await expect(goal.getByLabel('Nome da meta')).toHaveValue('Reserva');
  await goal.getByRole('button', { name: 'Salvar', exact: true }).click();
  await expect(goal).toHaveCount(0);
  await expect(page.locator('.goal')).toContainText('Reserva');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('button', { name: '+ Lançamento', exact: true }).click();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await form.getByRole('button', { name: 'Cancelar', exact: true }).click();
  await expect(form).toHaveCount(0);
  expect(errors).toEqual([]);
});
