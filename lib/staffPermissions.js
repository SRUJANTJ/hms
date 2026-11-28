// lib/staffPermissions.js
//
// Single source of truth for "who can see what" in the warden portal.
// This file is plain JS (no server-only imports) so the SAME rules are
// used by:
//   - the API routes (real enforcement - the client can't bypass it)
//   - the sidebar / pages (just to hide things that would be refused)
//
// Features = the sections of the warden portal.

export const FEATURES = [
  "dashboard",
  "students",
  "attendance",
  "complaints",
  "leave",
  "notifications",
];

// Staff designations are set by the admin on the Staff & Wardens page.
const SECURITY_DESIGNATIONS = ["security"];

// designation -> the complaint category that staff member handles
const COMPLAINT_CATEGORY_BY_DESIGNATION = {
  electrician: "Electric",
  plumber: "Plumbing",
  housekeeping: "Cleaning",
};

function norm(value) {
  return String(value || "").trim().toLowerCase();
}

export function isSecurity(designation) {
  return SECURITY_DESIGNATIONS.includes(norm(designation));
}

// Returns the complaint category a staff member handles, or null.
export function complaintCategoryFor(designation) {
  return COMPLAINT_CATEGORY_BY_DESIGNATION[norm(designation)] || null;
}

// Which portal sections this user may open.
//   admin / warden -> the six warden sections
//   staff (any designation) -> NEVER the warden sections (students,
//     attendance, leave). They only get what their own job needs:
//       Security                      -> dashboard, notifications, profile
//       Electrician/Plumber/Housekeeping/Other -> dashboard, complaints (their jobs), notifications, profile
export function featuresFor(role, designation) {
  if (role === "admin" || role === "warden") return [...FEATURES];

  if (role === "staff") {
    if (isSecurity(designation)) return ["dashboard", "notifications", "profile"];
    return ["dashboard", "complaints", "notifications", "profile"];
  }

  return [];
}

export function canAccess(role, designation, feature) {
  return featuresFor(role, designation).includes(feature);
}

// What a staff member may do inside a section they can open.
export function canManageStudents(role) {
  return role === "admin" || role === "warden"; // add / allocate / check-out
}

export function canPostNotifications(role) {
  return role === "admin" || role === "warden";
}
