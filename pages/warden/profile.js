import { useEffect, useState } from "react";
import PortalLayout from "@/components/PortalLayout";
import { wardenLinksFor } from "@/components/navLinks";
import { FullscreenLoader } from "@/components/ui";
import { useAuthGuard, apiFetch } from "@/lib/useAuthGuard";

// Staff-only page: shows who is logged in, their designation and block(s).
export default function StaffProfile() {
  const { user, loading } = useAuthGuard(["staff"], "/warden/login", "profile");
  const [blocks, setBlocks] = useState([]);

  useEffect(() => {
    if (user) {
      apiFetch("/api/warden/my-hostels")
        .then((d) => setBlocks(d.hostels || []))
        .catch(() => {});
    }
  }, [user]);

  if (loading || !user) return <FullscreenLoader />;

  const rows = [
    ["Name", user.name],
    ["Email", user.email],
    ["Designation", user.designation || "Staff"],
    ["Assigned block(s)", blocks.length ? blocks.map((b) => b.name).join(", ") : "Not assigned yet"],
  ];

  return (
    <PortalLayout role="warden" user={user} links={wardenLinksFor(user)} title="My Profile">
      <div className="card max-w-xl animate-fade-in-up">
        <div className="mb-5 flex items-center gap-4">
          <div className="flex h-14 w-14 items-center justify-center overflow-hidden rounded-full bg-emerald-100 text-xl font-semibold text-emerald-700">
            {user.image ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={user.image} alt={user.name || "Profile"} className="h-full w-full object-cover" />
            ) : (
              (user.name || "?").charAt(0).toUpperCase()
            )}
          </div>
          <div>
            <p className="text-lg font-semibold text-gray-800">{user.name}</p>
            <p className="text-sm text-emerald-700">{user.designation || "Staff"}</p>
          </div>
        </div>

        <dl className="divide-y divide-gray-100">
          {rows.map(([label, value]) => (
            <div key={label} className="flex justify-between gap-4 py-3 text-sm">
              <dt className="text-gray-500">{label}</dt>
              <dd className="break-all text-right font-medium text-gray-800">{value}</dd>
            </div>
          ))}
        </dl>
      </div>
    </PortalLayout>
  );
}
