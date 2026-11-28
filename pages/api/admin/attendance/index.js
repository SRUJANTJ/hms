import { withAuth } from "@/lib/auth";
import { query } from "@/lib/db";
import { requireFeature } from "@/lib/hostelAccess";

const VALID_STATUSES = ["Present", "Absent", "Leave"];
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

async function handler(req, res) {
  // admin and wardens only (staff have no attendance access). Wardens/staff are limited to
  // the students of their assigned block(s).
  const ctx = await requireFeature(req, res, "attendance");
  if (!ctx) return;

  const scoped = !ctx.isAdmin;

  if (req.method === "GET") {
    const { date } = req.query;
    const d = date || new Date().toISOString().slice(0, 10);
    if (!DATE_RE.test(String(d))) return res.status(400).json({ error: "Invalid date" });

    if (scoped && ctx.hostelIds.length === 0) return res.status(200).json([]);

    const params = [d];
    let hostelClause = "";
    if (scoped) {
      params.push(ctx.hostelIds);
      hostelClause = "AND s.hostel_id = ANY($2::int[])";
    }

    const result = await query(
      `SELECT s.id AS student_id, u.name, s.roll_number, r.room_number,
              a.status, a.entry_time, a.exit_time
       FROM students s
       JOIN users u ON u.id = s.user_id
       LEFT JOIN rooms r ON r.id = s.room_id
       LEFT JOIN attendance a ON a.student_id = s.id AND a.date = $1
       WHERE s.status = 'Active' ${hostelClause}
       ORDER BY u.name`,
      params
    );
    return res.status(200).json(result.rows);
  }

  if (req.method === "POST") {
    // body: { date, records: [{ student_id, status }] }
    const { date, records } = req.body || {};
    const d = date || new Date().toISOString().slice(0, 10);
    if (!DATE_RE.test(String(d))) return res.status(400).json({ error: "Invalid date" });
    if (!Array.isArray(records) || records.length === 0) {
      return res.status(400).json({ error: "records array is required" });
    }

    for (const r of records) {
      if (!r?.student_id || !VALID_STATUSES.includes(r.status)) {
        return res.status(400).json({ error: "Each record needs a student_id and a valid status" });
      }
    }

    if (scoped) {
      // Every student being marked must live in one of this person's blocks.
      const ids = [...new Set(records.map((r) => r.student_id))];
      const allowed = ctx.hostelIds.length
        ? await query(
            `SELECT id FROM students WHERE id = ANY($1::uuid[]) AND hostel_id = ANY($2::int[])`,
            [ids, ctx.hostelIds]
          )
        : { rows: [] };
      if (allowed.rows.length !== ids.length) {
        return res.status(403).json({ error: "You can only mark attendance for students in your assigned block(s)" });
      }
    }

    for (const r of records) {
      await query(
        `INSERT INTO attendance (student_id, date, status, marked_by)
         VALUES ($1,$2,$3,$4)
         ON CONFLICT (student_id, date) DO UPDATE SET status = EXCLUDED.status, marked_by = EXCLUDED.marked_by`,
        [r.student_id, d, r.status, req.user.id]
      );
    }
    return res.status(200).json({ ok: true });
  }

  res.status(405).end();
}

export default withAuth(handler, ["admin", "warden"]);
