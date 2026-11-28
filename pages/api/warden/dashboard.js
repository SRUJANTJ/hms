import { withAuth } from "@/lib/auth";
import { query } from "@/lib/db";
import { requireFeature, staffComplaintFilter } from "@/lib/hostelAccess";

async function handler(req, res) {
  if (req.method !== "GET") return res.status(405).end();

  const ctx = await requireFeature(req, res, "dashboard");
  if (!ctx) return;

  // Admin sees hostel-wide totals. Wardens and staff only see numbers
  // for the block(s) the admin assigned them to - and staff only the
  // numbers relevant to their job.
  const scoped = !ctx.isAdmin;
  const isStaff = ctx.role === "staff";
  const view = isStaff ? "maintenance" : "warden";

  const needStudents = view === "warden";
  const needAttendance = view === "warden";
  const needComplaints = view === "warden" || view === "maintenance";
  const needLeaves = view === "warden";

  const empty = {
    view,
    ...(needStudents && { totalStudents: 0 }),
    ...(needComplaints && { openComplaints: 0 }),
    ...(needLeaves && { pendingLeaves: 0 }),
    ...(needAttendance && { presentToday: 0 }),
  };

  // Security has no counters - the dashboard just shows their designation + blocks.
  if (view === "security") return res.status(200).json({ view });

  if (scoped && ctx.hostelIds.length === 0) return res.status(200).json(empty);

  const params = scoped ? [ctx.hostelIds] : [];
  const hostelClause = scoped ? "s.hostel_id = ANY($1::int[]) AND" : "";
  const hostelClauseNoAlias = scoped ? "hostel_id = ANY($1::int[]) AND" : "";

  const out = { view };
  const jobs = [];

  if (needStudents) {
    jobs.push(
      query(`SELECT COUNT(*)::int AS count FROM students WHERE ${hostelClauseNoAlias} status = 'Active'`, params)
        .then((r) => { out.totalStudents = r.rows[0].count; })
    );
  }

  if (needComplaints) {
    const f = staffComplaintFilter(ctx, params.length + 1);
    jobs.push(
      query(
        `SELECT COUNT(*)::int AS count FROM complaints c
         JOIN students s ON s.id = c.student_id
         WHERE ${hostelClause} c.status IN ('Open','InProgress')${f.sql}`,
        [...params, ...f.params]
      ).then((r) => { out.openComplaints = r.rows[0].count; })
    );
  }

  if (needLeaves) {
    jobs.push(
      query(
        `SELECT COUNT(*)::int AS count FROM leave_requests l
         JOIN students s ON s.id = l.student_id
         WHERE ${hostelClause} l.status = 'Pending'`,
        params
      ).then((r) => { out.pendingLeaves = r.rows[0].count; })
    );
  }

  if (needAttendance) {
    jobs.push(
      query(
        `SELECT COUNT(*)::int AS count FROM attendance a
         JOIN students s ON s.id = a.student_id
         WHERE ${hostelClause} a.date = CURRENT_DATE AND a.status = 'Present'`,
        params
      ).then((r) => { out.presentToday = r.rows[0].count; })
    );
  }

  await Promise.all(jobs);
  return res.status(200).json(out);
}

export default withAuth(handler, ["warden", "staff", "admin"]);
