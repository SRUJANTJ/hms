// /api/warden/students.js
import { withAuth } from "@/lib/auth";
import { query } from "@/lib/db";
import { requireFeature } from "@/lib/hostelAccess";

async function handler(req, res) {
  if (req.method !== "GET") return res.status(405).end();

  const ctx = await requireFeature(req, res, "students");
  if (!ctx) return;

  // Which blocks/buildings this person has actually been assigned to
  // by the admin - the source of truth is staff_hostels, never
  // something the client can pass in.
  const allowedHostelIds = ctx.hostelIds || [];

  if (allowedHostelIds.length === 0) {
    // Not yet assigned to any block - nothing to show.
    return res.status(200).json([]);
  }

  const { hostel_id } = req.query;
  let scopedHostelIds = allowedHostelIds;

  if (hostel_id) {
    const requested = parseInt(hostel_id, 10);
    if (!allowedHostelIds.includes(requested)) {
      // Asking for a block this person doesn't manage - don't leak it.
      return res.status(200).json([]);
    }
    scopedHostelIds = [requested];
  }

  // Security staff only need to recognise who lives where. They do NOT
  // get contact details, guardian info, address, DOB or ID proof.
  const columns =
    ctx.role === "staff"
      ? `s.id, s.roll_number, s.course, s.year, s.gender, s.room_id, s.hostel_id, s.status,
         u.name, u.image,
         r.room_number, r.block,
         h.name AS hostel_name`
      : `s.*, u.name, u.email, u.phone, u.image,
         r.room_number, r.block,
         h.name AS hostel_name`;

  const result = await query(
    `SELECT ${columns}
     FROM students s
     JOIN users u ON u.id = s.user_id
     LEFT JOIN rooms r ON r.id = s.room_id
     LEFT JOIN hostels h ON h.id = s.hostel_id
     WHERE s.hostel_id = ANY($1::int[])
     ORDER BY u.name`,
    [scopedHostelIds]
  );

  return res.status(200).json(result.rows);
}

export default withAuth(handler, ["warden"]);
