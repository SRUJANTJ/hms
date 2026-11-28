import { withAuth } from "@/lib/auth";
import { query } from "@/lib/db";
import { requireFeature, inScope } from "@/lib/hostelAccess";

async function handler(req, res) {
  if (req.method !== "PUT") return res.status(405).end();

  const ctx = await requireFeature(req, res, "leave");
  if (!ctx) return;

  const { id } = req.query;
  const { status } = req.body || {};
  if (!["Approved", "Rejected"].includes(status)) {
    return res.status(400).json({ error: "status must be Approved or Rejected" });
  }

  // A warden may only review leave requests of students in their block(s).
  if (!ctx.isAdmin) {
    const found = await query(
      `SELECT s.hostel_id FROM leave_requests l JOIN students s ON s.id = l.student_id WHERE l.id = $1`,
      [id]
    );
    if (found.rowCount === 0 || !inScope(ctx, found.rows[0].hostel_id)) {
      return res.status(404).json({ error: "Not found" });
    }
  }

  const result = await query(
    `UPDATE leave_requests SET status = $1, reviewed_by = $2 WHERE id = $3 RETURNING *`,
    [status, req.user.id, id]
  );
  if (result.rowCount === 0) return res.status(404).json({ error: "Not found" });
  res.status(200).json(result.rows[0]);
}

export default withAuth(handler, ["admin", "warden"]);
