import { withAuth } from "@/lib/auth";
import { query } from "@/lib/db";
import { requireFeature } from "@/lib/hostelAccess";

async function handler(req, res) {
  if (req.method !== "GET") return res.status(405).end();

  const ctx = await requireFeature(req, res, "leave");
  if (!ctx) return;

  const params = [];
  let where = "";
  if (!ctx.isAdmin) {
    if (ctx.hostelIds.length === 0) return res.status(200).json([]);
    params.push(ctx.hostelIds);
    where = "WHERE s.hostel_id = ANY($1::int[])";
  }

  const result = await query(
    `SELECT l.*, u.name AS student_name, s.roll_number
     FROM leave_requests l
     JOIN students s ON s.id = l.student_id
     JOIN users u ON u.id = s.user_id
     ${where}
     ORDER BY l.created_at DESC`,
    params
  );
  res.status(200).json(result.rows);
}

export default withAuth(handler, ["admin", "warden"]);
