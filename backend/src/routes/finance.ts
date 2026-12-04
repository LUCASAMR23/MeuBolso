import { Router, type ErrorRequestHandler } from "express";
import { database } from "../database.js";
import { AuthRequest } from "../middleware/auth.js";
import { ValidationError, objectBody, text, money, transactionType, dateOnly, optionalDate, categoryId, color, monthBounds } from "../validation.js";

const router = Router();

router.get("/dashboard", async (request: AuthRequest, response, next) => {
  try {
    const [start, end] = monthBounds(request.query.month);
    const [totals, byCategory, latest, goals] = await Promise.all([
      database.query("SELECT COALESCE(SUM(amount) FILTER (WHERE type = 'income'), 0) AS income, COALESCE(SUM(amount) FILTER (WHERE type = 'expense'), 0) AS expense FROM transactions WHERE user_id = $1 AND occurred_at >= $2 AND occurred_at < $3", [request.userId, start, end]),
      database.query("SELECT COALESCE(c.name, 'Sem categoria') AS name, COALESCE(c.color, '#64748b') AS color, SUM(t.amount) AS amount FROM transactions t LEFT JOIN categories c ON c.id = t.category_id WHERE t.user_id = $1 AND t.type = 'expense' AND t.occurred_at >= $2 AND t.occurred_at < $3 GROUP BY c.name, c.color ORDER BY amount DESC", [request.userId, start, end]),
      database.query("SELECT t.id, t.description, t.amount, t.type, t.occurred_at::text AS occurred_at, c.name AS category_name, c.color AS category_color FROM transactions t LEFT JOIN categories c ON c.id = t.category_id WHERE t.user_id = $1 ORDER BY t.occurred_at DESC, t.created_at DESC LIMIT 6", [request.userId]),
      database.query("SELECT id, name, target_amount, current_amount, deadline::text AS deadline FROM goals WHERE user_id = $1 ORDER BY created_at DESC", [request.userId])
    ]);
    const summary = totals.rows[0];
    response.json({ month: start.slice(0, 7), summary: { income: Number(summary.income), expense: Number(summary.expense), balance: Number(summary.income) - Number(summary.expense) }, expensesByCategory: byCategory.rows.map(row => ({ ...row, amount: Number(row.amount) })), transactions: latest.rows.map(row => ({ ...row, amount: Number(row.amount) })), goals: goals.rows.map(row => ({ ...row, target_amount: Number(row.target_amount), current_amount: Number(row.current_amount) })) });
  } catch (error) { next(error); }
});

router.get("/categories", async (request: AuthRequest, response, next) => { try { const result = await database.query("SELECT * FROM categories WHERE user_id = $1 ORDER BY type, name", [request.userId]); response.json(result.rows); } catch (error) { next(error); } });
router.post("/categories", async (request: AuthRequest, response, next) => {
  try {
    const data = objectBody(request.body);
    const values = [request.userId, text(data.name, 'Nome', 60), color(data.color), transactionType(data.type)];
    const result = await database.query("INSERT INTO categories (user_id, name, color, type) VALUES ($1, $2, $3, $4) RETURNING *", values);
    response.status(201).json(result.rows[0]);
  } catch (error) {
    if ((error as { code?: string }).code === '23505') {
      response.status(409).json({ message: 'Já existe uma categoria com esse nome e tipo.' });
    } else next(error);
  }
});

router.post("/transactions", async (request: AuthRequest, response, next) => {
  try {
    const data = objectBody(request.body);
    const values = [request.userId, categoryId(data.categoryId), text(data.description, 'Descrição', 140), money(data.amount), transactionType(data.type), dateOnly(data.occurredAt)];
    // Validate ownership and type in the same statement that writes the transaction.
    const result = await database.query(`
      INSERT INTO transactions (user_id, category_id, description, amount, type, occurred_at)
      SELECT $1::uuid, $2::uuid, $3::varchar, $4::numeric, $5::varchar, $6::date
      WHERE $2::uuid IS NULL OR EXISTS (
        SELECT 1 FROM categories WHERE id = $2::uuid AND user_id = $1::uuid AND type = $5::varchar
      ) RETURNING *`, values);
    if (!result.rows.length) throw new ValidationError('Escolha uma categoria sua e do mesmo tipo do lançamento.');
    response.status(201).json(result.rows[0]);
  } catch (error) { next(error); }
});

router.post("/goals", async (request: AuthRequest, response, next) => {
  try {
    const data = objectBody(request.body);
    const values = [request.userId, text(data.name, 'Nome', 100), money(data.targetAmount), optionalDate(data.deadline)];
    const result = await database.query("INSERT INTO goals (user_id, name, target_amount, deadline) VALUES ($1, $2, $3, $4) RETURNING *", values);
    response.status(201).json(result.rows[0]);
  } catch (error) { next(error); }
});

const handleValidationError: ErrorRequestHandler = (error, _request, response, next) => {
  if (error instanceof ValidationError) response.status(400).json({ message: error.message });
  else next(error);
};
router.use(handleValidationError);

export default router;
