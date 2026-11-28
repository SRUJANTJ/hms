import { withAuth } from "@/lib/auth";
import { query } from "@/lib/db";
import { requireFeature, inScope, staffComplaintFilter } from "@/lib/hostelAccess";

const ALL_STATUSES = ["Open", "InProgress", "Resolved", "Rejected"];
// Staff can only move a job forward - they can't reject or re-open one.
const STAFF_STATUSES = ["InProgress", "Resolved"];

async function handler(req, res) {
  const { id } = req.query;
  if (req.method !== "PUT") return res.status(405).end();

  const ctx = await requireFeature(req, res, "complaints");
  if (!ctx) return;

  const { status, assigned_to, resolution_note } = req.body || {};

  if (status && !(ctx.role === "staff" ? STAFF_STATUSES : ALL_STATUSES).includes(status)) {
    return res.status(400).json({ error: "Invalid status" });
  }
  // Only admin/warden may (re)assign a complaint.
  if (assigned_to && ctx.role === "staff") {
    return res.status(403).json({ error: "You cannot reassign complaints" });
  }

  // Make sure the complaint is one this person is allowed to touch.
  if (!ctx.isAdmin) {
    const f = staffComplaintFilter(ctx, 2);
    const visible = await query(
      `SELECT c.id, s.hostel_id
       FROM complaints c JOIN students s ON s.id = c.student_id
       WHERE c.id = $1${f.sql}`,
      [id, ...f.params]
    );
    if (visible.rowCount === 0 || !inScope(ctx, visible.rows[0].hostel_id)) {
      return res.status(404).json({ error: "Not found" });
    }
  }

  const result = await query(
    `UPDATE complaints SET
       status = COALESCE($1, status),
       assigned_to = COALESCE($2, assigned_to),
       resolution_note = COALESCE($3, resolution_note),
       updated_at = now()
     WHERE id = $4 RETURNING *`,
    [status || null, assigned_to || null, resolution_note || null, id]
  );
  if (result.rowCount === 0) return res.status(404).json({ error: "Not found" });
  res.status(200).json(result.rows[0]);
}

export default withAuth(handler, ["admin", "warden", "staff"]);
