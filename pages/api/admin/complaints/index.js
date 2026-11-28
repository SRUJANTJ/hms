import { withAuth } from "@/lib/auth";
import { query } from "@/lib/db";
import { requireFeature, staffComplaintFilter } from "@/lib/hostelAccess";

async function handler(req, res) {
  if (req.method !== "GET") return res.status(405).end();

  const ctx = await requireFeature(req, res, "complaints");
  if (!ctx) return;

  const params = [];
  let where = "WHERE 1=1";

  // Wardens/staff: only complaints from students in their block(s).
  if (!ctx.isAdmin) {
    if (ctx.hostelIds.length === 0) return res.status(200).json([]);
    params.push(ctx.hostelIds);
    where += " AND s.hostel_id = ANY($1::int[])";
  }

  // Staff (electrician/plumber/housekeeping...): only their own kind of work.
  const f = staffComplaintFilter(ctx, params.length + 1);
  where += f.sql;
  params.push(...f.params);

  const result = await query(
    `SELECT c.*, u.name AS student_name, s.roll_number, au.name AS assigned_name
     FROM complaints c
     JOIN students s ON s.id = c.student_id
     JOIN users u ON u.id = s.user_id
     LEFT JOIN users au ON au.id = c.assigned_to
     ${where}
     ORDER BY c.created_at DESC`,
    params
  );
  res.status(200).json(result.rows);
}

export default withAuth(handler, ["admin", "warden", "staff"]);
