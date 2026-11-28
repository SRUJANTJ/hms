import { withAuth } from "@/lib/auth";
import { query } from "@/lib/db";
import { getAccessContext } from "@/lib/hostelAccess";

async function handler(req, res) {
  if (req.method !== "GET") {
    return res.status(405).json({ message: "Method Not Allowed" });
  }

  try {
    const ctx = await getAccessContext(req.user.id);
    if (!ctx) return res.status(401).json({ error: "Account is inactive or no longer exists" });

    // Wardens only get the hostels/rooms of their own block(s); the
    // list of wardens is only needed by the admin.
    const scoped = !ctx.isAdmin;
    if (scoped && ctx.hostelIds.length === 0) {
      return res.status(200).json({ hostels: [], rooms: [], wardens: [] });
    }
    const hostelParams = scoped ? [ctx.hostelIds] : [];

    const [hostels, rooms, wardens] = await Promise.all([
      query(
        `SELECT id, name FROM hostels ${scoped ? "WHERE id = ANY($1::int[])" : ""} ORDER BY name`,
        hostelParams
      ),

      query(
        `SELECT id, hostel_id, room_number, block, capacity, occupied
         FROM rooms
         WHERE status <> 'Maintenance' ${scoped ? "AND hostel_id = ANY($1::int[])" : ""}
         ORDER BY room_number`,
        hostelParams
      ),

      ctx.isAdmin
        ? query(`SELECT id, name FROM users WHERE role = 'warden' ORDER BY name`)
        : Promise.resolve({ rows: [] }),
    ]);

    return res.status(200).json({
      hostels: hostels.rows,
      rooms: rooms.rows,
      wardens: wardens.rows,
    });
  } catch (err) {
    console.error("Meta API Error:", err);

    return res.status(500).json({
      message: "Failed to load metadata",
    });
  }
}

export default withAuth(handler, ["admin", "warden"]);