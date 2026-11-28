import { getUserFromReq } from "@/lib/auth";
import { query } from "@/lib/db";

export default async function handler(req, res) {
  const tokenUser = getUserFromReq(req);
  if (!tokenUser) {
    return res.status(401).json({ error: "Not authenticated" });
  }

  try {
    const result = await query(
      `SELECT u.id, u.name, u.email, u.role, u.image, u.is_active, st.designation
       FROM users u
       LEFT JOIN staff st ON st.user_id = u.id
       WHERE u.id = $1`,
      [tokenUser.id]
    );
    if (result.rowCount === 0) {
      return res.status(401).json({ error: "User not found" });
    }
    const { is_active, ...user } = result.rows[0];
    // A deactivated account must not keep a working session.
    if (!is_active) {
      return res.status(401).json({ error: "This account has been deactivated" });
    }
    return res.status(200).json({ user });
  } catch (err) {
    console.error("me error", err);
    return res.status(500).json({ error: "Server error" });
  }
}
