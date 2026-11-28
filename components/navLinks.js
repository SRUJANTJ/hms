import { featuresFor } from "@/lib/staffPermissions";

export const ADMIN_LINKS = [
  { href: "/admin", label: "Dashboard" },
  { href: "/admin/students", label: "Students" },
  { href: "/admin/rooms", label: "Rooms & Hostels" },
  { href: "/admin/fees", label: "Fees" },
  { href: "/admin/attendance", label: "Attendance" },
  { href: "/admin/complaints", label: "Complaints" },
  { href: "/admin/leave", label: "Leave Requests" },
  { href: "/admin/staff", label: "Staff & Wardens" },
  { href: "/admin/notifications", label: "Notifications" },
  { href: "/admin/master", label: "Master Access" },
];

export const WARDEN_LINKS = [
  { href: "/warden", label: "Dashboard", feature: "dashboard" },
  { href: "/warden/students", label: "Students", feature: "students" },
  { href: "/warden/attendance", label: "Attendance", feature: "attendance" },
  { href: "/warden/complaints", label: "Complaints", feature: "complaints" },
  { href: "/warden/leave", label: "Leave Requests", feature: "leave" },
  { href: "/warden/notifications", label: "Notifications", feature: "notifications" },
  { href: "/warden/profile", label: "My Profile", feature: "profile" },
];

// Sidebar links for the warden portal. Wardens get everything; a staff
// member (Security / Electrician / ...) only gets the sections their
// job needs. (The API enforces the same rules - this only hides links.)
export function wardenLinksFor(user) {
  const allowed = featuresFor(user?.role, user?.designation);
  return WARDEN_LINKS.filter((l) => allowed.includes(l.feature)).map((l) =>
    user?.role === "staff" && l.feature === "complaints" ? { ...l, label: "Assigned Jobs" } : l
  );
}

export const STUDENT_LINKS = [
  { href: "/student", label: "My Profile" },
  { href: "/student/fees", label: "Fees" },
  { href: "/student/attendance", label: "Attendance" },
  { href: "/student/complaints", label: "Complaints" },
  { href: "/student/leave", label: "Leave" },
  { href: "/student/notifications", label: "Notifications" },
];
