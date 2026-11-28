// lib/hostelAccess.js
import { query } from "./db";
import { canAccess, complaintCategoryFor } from "./staffPermissions";

// Returns the list of hostel/block IDs (numbers) that the given
// user (a warden or staff member, identified by users.id) has been
// made responsible for by the admin. A staff member can be assigned
// to zero, one, or many blocks.
export async function getStaffHostelIds(userId) {
  const result = await query(
    `SELECT sh.hostel_id
     FROM staff st
     JOIN staff_hostels sh ON sh.staff_id = st.id
     WHERE st.user_id = $1
     ORDER BY sh.hostel_id`,
    [userId]
  );
  return result.rows.map((r) => r.hostel_id);
}

// Same, but returns {id, name} pairs — handy for populating a
// "which block am I looking at" filter in the UI.
export async function getStaffHostels(userId) {
  const result = await query(
    `SELECT h.id, h.name
     FROM staff st
     JOIN staff_hostels sh ON sh.staff_id = st.id
     JOIN hostels h ON h.id = sh.hostel_id
     WHERE st.user_id = $1
     ORDER BY h.name`,
    [userId]
  );
  return result.rows;
}


// ---------------------------------------------------------------------
// Per-request access context.
//
// The JWT only proves who logged in at the time. Role, active status,
// designation and assigned blocks are re-read from the database on every
// guarded request, so:
//   - a deactivated account loses access immediately (not after 24h)
//   - a role/designation change by the admin applies immediately
//   - the client can never pick its own hostel scope
// ---------------------------------------------------------------------
export async function getAccessContext(userId) {
  const result = await query(
    `SELECT u.id, u.role, u.is_active, st.id AS staff_id, st.designation
     FROM users u
     LEFT JOIN staff st ON st.user_id = u.id
     WHERE u.id = $1`,
    [userId]
  );

  const row = result.rows[0];
  if (!row || !row.is_active) return null;

  const isAdmin = row.role === "admin";
  const hostelIds = isAdmin ? null : await getStaffHostelIds(userId);

  return {
    userId: row.id,
    role: row.role,
    designation: row.designation || null,
    isAdmin,
    // null = unrestricted (admin). Array = only these hostel ids.
    hostelIds,
    can: (feature) => canAccess(row.role, row.designation, feature),
  };
}

// Sends the proper error and returns null if the caller may not use
// `feature`; otherwise returns the access context.
export async function requireFeature(req, res, feature) {
  const ctx = await getAccessContext(req.user.id);
  if (!ctx) {
    res.status(401).json({ error: "Account is inactive or no longer exists" });
    return null;
  }
  if (!ctx.can(feature)) {
    res.status(403).json({ error: "You do not have access to this section" });
    return null;
  }
  return ctx;
}

// SQL fragment (+ params) limiting which complaints a *staff* member
// (electrician / plumber / housekeeping / other) can see: only the ones
// assigned to them, or in the category their designation handles.
// Admin and wardens get no extra filter. `startIndex` is the next free
// $n placeholder; the fragment starts with " AND ".
export function staffComplaintFilter(ctx, startIndex) {
  if (ctx.role !== "staff") return { sql: "", params: [] };
  const category = complaintCategoryFor(ctx.designation);
  if (category) {
    return {
      sql: ` AND (c.assigned_to = $${startIndex} OR c.category = $${startIndex + 1})`,
      params: [ctx.userId, category],
    };
  }
  return { sql: ` AND c.assigned_to = $${startIndex}`, params: [ctx.userId] };
}

// true if `hostelId` is inside the caller's allowed hostels (admin: always).
export function inScope(ctx, hostelId) {
  if (ctx.isAdmin) return true;
  const id = Number(hostelId);
  return Number.isInteger(id) && ctx.hostelIds.includes(id);
}
