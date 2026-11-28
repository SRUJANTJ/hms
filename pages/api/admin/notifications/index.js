import { withAuth } from "@/lib/auth";
import { query } from "@/lib/db";
import { requireFeature } from "@/lib/hostelAccess";
import { canPostNotifications } from "@/lib/staffPermissions";

const AUDIENCES = ["All", "Students", "Wardens", "Staff"];

async function handler(req, res) {
  const ctx = await requireFeature(req, res, "notifications");
  if (!ctx) return;

  if (req.method === "GET") {
    let result;
    if (ctx.isAdmin) {
      result = await query("SELECT * FROM notifications ORDER BY created_at DESC LIMIT 100");
    } else if (ctx.role === "warden") {
      // wardens see announcements meant for them / all staff, plus their own posts
      result = await query(
        `SELECT * FROM notifications
         WHERE audience IN ('All','Wardens','Staff') OR created_by = $1
         ORDER BY created_at DESC LIMIT 100`,
        [ctx.userId]
      );
    } else {
      // staff: only announcements meant for everyone or for staff
      result = await query(
        `SELECT * FROM notifications
         WHERE audience IN ('All','Staff')
         ORDER BY created_at DESC LIMIT 100`
      );
    }
    return res.status(200).json(result.rows);
  }

  if (req.method === "POST") {
    if (!canPostNotifications(ctx.role)) {
      return res.status(403).json({ error: "You cannot publish announcements" });
    }
    const { title, message, audience } = req.body || {};
    if (!title || !message) return res.status(400).json({ error: "Title and message are required" });
    const aud = audience || "All";
    if (!AUDIENCES.includes(aud)) return res.status(400).json({ error: "Invalid audience" });
    const result = await query(
      `INSERT INTO notifications (title, message, audience, created_by) VALUES ($1,$2,$3,$4) RETURNING *`,
      [title, message, aud, req.user.id]
    );
    return res.status(201).json(result.rows[0]);
  }

  res.status(405).end();
}

export default withAuth(handler, ["admin", "warden", "staff"]);
