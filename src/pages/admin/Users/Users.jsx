import { useOutletContext } from "react-router-dom";
import PageTitle from "../../../components/PageTitle";
import { useEffect, useState, useCallback } from "react";
import { formatCurrency as formatMoney } from "../../../utils/currency";
import {
  getUsers,
  getUserRoleCounts,
  lockUser,
  editUser,
  resetUserPassword,
  createAdmin,
} from "../../../services/adminApi";
import {
  Users as UsersIcon,
  Search,
  Shield,
  Store,
  ShoppingBag,
  MapPin,
  Mail,
  UserPlus,
  Eye,
  Lock,
  Pencil,
  KeyRound,
} from "lucide-react";
import { Tooltip } from "react-tooltip";
import "react-tooltip/dist/react-tooltip.css";
import { toast } from "../../../utils/toast";
import { SkeletonRow, Skeleton } from "../../../components/Skeleton";
import Pagination from "../../../components/Pagination/Pagination";
import RefreshButton from "../../../components/RefreshButton";

import UserDetailsModal from "./UserDetailsModal/UserDetailsModal";
import ManageLockModal from "./ManageLockModal/ManageLockModal";
import CreateAdminModal from "./CreateAdminModal/CreateAdminModal";
import EditUserModal from "./EditUserModal/EditUserModal";
import ResetPasswordModal from "./ResetPasswordModal/ResetPasswordModal";

export default function Users() {
  const { userData } = useOutletContext() || {};
  const callerIsSuperAdmin = (userData?.account?.roles || []).includes(
    "Super Admin",
  );

  const filterVisibleUsers = useCallback(
    (list) => {
      if (!Array.isArray(list) || callerIsSuperAdmin) {
        return list || [];
      }
      return list.filter((u) => !(u.roles || []).includes("Super Admin"));
    },
    [callerIsSuperAdmin],
  );

  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [searchTerm, setSearchTerm] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("All");

  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [totalCount, setTotalCount] = useState(0);

  const [roleCounts, setRoleCounts] = useState({
    staff: 0,
    seller: 0,
    buyer: 0,
  });

  const [selectedUser, setSelectedUser] = useState(null);
  const [viewDetailsTarget, setViewDetailsTarget] = useState(null);
  const [editTarget, setEditTarget] = useState(null);
  const [resetTarget, setResetTarget] = useState(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [initialLockAction, setInitialLockAction] = useState("unlock");
  const [submitting, setSubmitting] = useState(false);

  const globalTotalUsers =
    roleCounts.staff + roleCounts.seller + roleCounts.buyer;

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(searchTerm.trim()), 300);
    return () => clearTimeout(t);
  }, [searchTerm]);

  useEffect(() => {
    let cancelled = false;

    (async () => {
      try {
        const res = await getUsers({
          page,
          pageSize,
          search: debouncedSearch || undefined,
          filter: roleFilter !== "All" ? roleFilter : undefined,
        });
        if (cancelled) {
          return;
        }
        const payload = res.data.data;
        setUsers(filterVisibleUsers(payload));
        setTotalCount(res.data.pagination?.totalCount || 0);
      } catch {
        if (!cancelled) {
          toast.error("Failed to load users.");
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [page, pageSize, debouncedSearch, roleFilter, filterVisibleUsers]);

  useEffect(() => {
    let cancelled = false;

    (async () => {
      try {
        const res = await getUserRoleCounts();
        if (cancelled) {
          return;
        }
        const data = res.data.data || {};
        setRoleCounts({
          staff: data.staff ?? data.admin ?? 0,
          seller: data.seller ?? 0,
          buyer: data.buyer ?? 0,
        });
      } catch (err) {
        console.error(err);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  const fetchRoleCounts = async () => {
    try {
      const res = await getUserRoleCounts();
      const data = res.data.data || {};
      setRoleCounts({
        staff: data.staff ?? data.admin ?? 0,
        seller: data.seller ?? 0,
        buyer: data.buyer ?? 0,
      });
    } catch (err) {
      console.error(err);
    }
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await Promise.all([refreshUsers(), fetchRoleCounts()]);
    } finally {
      setRefreshing(false);
    }
  };

  const goToPage = (p) => {
    if (p === page) {
      return;
    }
    setPage(p);
  };

  const changePageSize = (s) => {
    if (s === pageSize) {
      return;
    }
    setPageSize(s);
    setPage(1);
  };

  const handleSearch = (e) => {
    setSearchTerm(e.target.value);
    setPage(1);
  };

  const handleRoleChange = (e) => {
    setRoleFilter(e.target.value);
    setPage(1);
  };

  const refreshUsers = async (opts = {}) => {
    const targetPage = opts.page ?? page;
    const targetSize = opts.pageSize ?? pageSize;
    setLoading(true);
    try {
      const res = await getUsers({
        page: targetPage,
        pageSize: targetSize,
        search: debouncedSearch || undefined,
        filter: roleFilter !== "All" ? roleFilter : undefined,
      });
      const payload = res.data.data;
      setUsers(filterVisibleUsers(payload));
      setTotalCount(res.data.pagination?.totalCount || 0);
    } catch {
      toast.error("Failed to load users.");
    } finally {
      setLoading(false);
    }
  };

  const onLockSubmit = async (data) => {
    setSubmitting(true);
    try {
      const isUnlock = data.action === "unlock";
      const isPermanent = data.action === "permanent";

      await lockUser(selectedUser.userId, {
        isLocked: !isUnlock,
        isPermanent: isPermanent,
        durationMinutes:
          data.action === "temporary" ? parseInt(data.durationMinutes) : null,
      });

      setSelectedUser(null);
      await refreshUsers();
      toast.success(
        `User account ${isUnlock ? "unlocked" : "locked"} successfully!`,
      );
    } catch (err) {
      toast.errorFrom(err, "Failed to update lock status.");
    } finally {
      setSubmitting(false);
    }
  };

  const onCreateAdminSubmit = async (data) => {
    try {
      await createAdmin(data);
      toast.success("Admin account created successfully!");
      setShowCreateModal(false);
      await fetchRoleCounts();
      if (page === 1) {
        await refreshUsers({ page: 1, pageSize });
      } else {
        setLoading(true);
        setPage(1);
      }
    } catch (err) {
      toast.errorFrom(err, "Failed to create admin.");
    }
  };

  const onEditSubmit = async (data) => {
    if (!editTarget) {
      return;
    }
    setSubmitting(true);
    try {
      await editUser(editTarget.userId, data);
      toast.success("User updated successfully.");
      setEditTarget(null);
      await fetchRoleCounts();
      await refreshUsers();
    } catch (err) {
      toast.errorFrom(err, "Failed to update user.");
    } finally {
      setSubmitting(false);
    }
  };

  const onResetPassword = async (data) => {
    if (!resetTarget) {
      return;
    }
    setSubmitting(true);
    try {
      await resetUserPassword(resetTarget.userId, data);
      toast.success("Password reset successfully.");
      setResetTarget(null);
    } catch (err) {
      toast.errorFrom(err, "Failed to reset password.");
    } finally {
      setSubmitting(false);
    }
  };

  const getInitials = (name) => {
    if (!name) {
      return "?";
    }
    return name
      .split(" ")
      .map((n) => n[0])
      .join("")
      .substring(0, 2)
      .toUpperCase();
  };

  const getLockInfo = (user) => {
    if (!user?.isLocked) {
      return null;
    }
    const end = user.lockoutEnd ? new Date(user.lockoutEnd) : null;
    const isPermanent = end && end.getFullYear() >= 9000;
    return {
      isPermanent,
      endLabel:
        end && !isPermanent
          ? end.toLocaleString("en-US", {
              month: "short",
              day: "numeric",
              year: "numeric",
              hour: "2-digit",
              minute: "2-digit",
            })
          : null,
      label: isPermanent ? "Permanently Locked" : "Temporarily Locked",
    };
  };

  if (loading && users.length === 0) {
    return (
      <div className="max-w-7xl mx-auto">
        <div className="flex justify-between items-center mb-6">
          <Skeleton className="h-8 w-48" />
          <Skeleton className="h-10 w-64 rounded-lg" />
        </div>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
          <Skeleton className="h-24 rounded-xl" />
          <Skeleton className="h-24 rounded-xl" />
          <Skeleton className="h-24 rounded-xl" />
          <Skeleton className="h-24 rounded-xl" />
        </div>
        <div className="bg-surface rounded-xl border border-border-main overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full min-w-225 text-left text-sm text-text-muted">
              <thead className="bg-neutral-50 border-b border-border-main text-text-main">
                <tr>
                  <th className="px-6 py-4 font-medium">User</th>
                  <th className="px-6 py-4 font-medium">Role</th>
                  <th className="px-6 py-4 font-medium">Wallet</th>
                  <th className="px-6 py-4 font-medium">Location</th>
                  <th className="px-6 py-4 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-main">
                <SkeletonRow cols={5} />
                <SkeletonRow cols={5} />
                <SkeletonRow cols={5} />
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  return (
    <>
      <PageTitle title="Users" />
      <div className="max-w-7xl mx-auto">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-text-main">
              User Management
            </h1>
            <p className="text-sm text-text-muted mt-1">
              Manage user accounts, roles, wallets, and security settings.
            </p>
          </div>

            <div className="flex flex-col sm:flex-row items-center gap-3 w-full sm:w-auto">
            <RefreshButton onClick={handleRefresh} loading={refreshing} />
            <select
              value={roleFilter}
              onChange={handleRoleChange}
              className="w-full sm:w-32 px-3 py-2 bg-surface border border-border-main rounded-lg text-sm focus:ring-2 focus:ring-primary-500 outline-none"
            >
              <option value="All">All Roles</option>
              <option value="Admin">Admin</option>
              <option value="Seller">Seller</option>
              <option value="Buyer">Buyer</option>
            </select>

            <div className="relative w-full sm:w-72">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400" />
              <input
                type="text"
                placeholder="Search all users..."
                value={searchTerm}
                onChange={handleSearch}
                className="w-full pl-9 pr-4 py-2 bg-surface border border-border-main rounded-lg text-sm focus:ring-2 focus:ring-primary-500 outline-none"
              />
            </div>

            <button
              onClick={() => setShowCreateModal(true)}
              className="inline-flex items-center justify-center gap-2 bg-neutral-900 hover:bg-black text-text-inverse px-5 py-2.5 rounded-lg text-sm font-semibold transition-colors shadow-sm shrink-0 w-full sm:w-auto"
            >
              <UserPlus className="w-4 h-4" />{" "}
              {callerIsSuperAdmin ? "Add Admin" : "Add Staff"}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
          <div className="bg-surface p-5 rounded-xl border border-border-main shadow-sm flex items-center gap-4">
            <div className="p-3 bg-primary-50 text-primary-600 rounded-lg shrink-0">
              <UsersIcon className="w-6 h-6" />
            </div>
            <div>
              <p className="text-sm font-medium text-text-muted">Total Users</p>
              <p className="text-2xl font-bold text-text-main">
                {globalTotalUsers}
              </p>
            </div>
          </div>
          <div className="bg-surface p-5 rounded-xl border border-border-main shadow-sm flex items-center gap-4">
            <div className="p-3 bg-accent-50 text-accent-600 rounded-lg shrink-0">
              <Shield className="w-6 h-6" />
            </div>
            <div>
              <p className="text-sm font-medium text-text-muted">Staff</p>
              <p className="text-2xl font-bold text-accent-600 mt-1">
                {roleCounts.staff}
              </p>
            </div>
          </div>
          <div className="bg-surface p-5 rounded-xl border border-border-main shadow-sm flex items-center gap-4">
            <div className="p-3 bg-warning-50 text-warning-600 rounded-lg shrink-0">
              <Store className="w-6 h-6" />
            </div>
            <div>
              <p className="text-sm font-medium text-text-muted">Sellers</p>
              <p className="text-2xl font-bold text-text-main">
                {roleCounts.seller}
              </p>
            </div>
          </div>
          <div className="bg-surface p-5 rounded-xl border border-border-main shadow-sm flex items-center gap-4">
            <div className="p-3 bg-success-50 text-success-600 rounded-lg shrink-0">
              <ShoppingBag className="w-6 h-6" />
            </div>
            <div>
              <p className="text-sm font-medium text-text-muted">Buyers</p>
              <p className="text-2xl font-bold text-text-main">
                {roleCounts.buyer}
              </p>
            </div>
          </div>
        </div>

        <div className="bg-surface rounded-xl border border-border-main shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm text-text-muted min-w-225">
              <thead className="bg-neutral-50 border-b border-border-main text-text-main">
                <tr>
                  <th className="px-6 py-4 font-medium w-[25%]">User</th>
                  <th className="px-6 py-4 font-medium">Role</th>
                  <th className="px-6 py-4 font-medium">Wallet Balance</th>
                  <th className="px-6 py-4 font-medium">Location</th>
                  <th className="px-6 py-4 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-main">
                {users.length === 0 ? (
                  <tr>
                    <td colSpan="5" className="text-center py-16">
                      <UsersIcon className="w-12 h-12 text-neutral-300 mx-auto mb-3" />
                      <p className="text-text-muted font-medium">
                        No users found.
                      </p>
                      <p className="text-neutral-400 text-xs mt-1">
                        {debouncedSearch || roleFilter !== "All"
                          ? "Try adjusting your search or filter."
                          : "This page is empty."}
                      </p>
                    </td>
                  </tr>
                ) : (
                  users.map((u) => {
                    const lockInfo = getLockInfo(u);
                    const isBuyerSeller = ["Buyer", "Seller"].includes(
                      u.roles?.[0],
                    );
                    const targetRole = u.roles?.[0];
                    const isElevated =
                      targetRole === "Admin" || targetRole === "Super Admin";
                    const canEdit =
                      !isBuyerSeller && (callerIsSuperAdmin || !isElevated);

                    return (
                      <tr
                        key={u.userId}
                        className={`transition-colors ${
                          lockInfo
                            ? "bg-danger-50/40 hover:bg-danger-50/60 border-l-4 border-l-danger-500"
                            : "hover:bg-neutral-50/80 border-l-4 border-l-transparent"
                        }`}
                      >
                        <td className="px-6 py-4">
                          <div className="flex items-center gap-3">
                            <div className="relative shrink-0">
                              <div
                                className={`w-10 h-10 rounded-full flex items-center justify-center font-bold text-xs shadow-sm border ${
                                  lockInfo
                                    ? "bg-linear-to-br from-danger-100 to-danger-200 text-danger-700 border-danger-300"
                                    : "bg-linear-to-br from-primary-100 to-primary-200 text-primary-700 border-primary-200"
                                }`}
                              >
                                {getInitials(u.profile?.fullName)}
                              </div>
                              {lockInfo && (
                                <span className="absolute -bottom-1 -right-1 w-5 h-5 rounded-full bg-danger-600 text-text-inverse flex items-center justify-center border-2 border-surface shadow">
                                  <Lock className="w-2.5 h-2.5" />
                                </span>
                              )}
                            </div>
                            <div>
                              <div className="flex items-center gap-2 flex-wrap">
                                <p className="font-semibold text-text-main">
                                  {u.profile?.fullName || "Unnamed User"}
                                </p>
                                {lockInfo && (
                                  <span className="inline-flex items-center gap-1 text-[10px] font-bold text-danger-700 bg-danger-100 border border-danger-300 px-1.5 py-0.5 rounded">
                                    <Lock className="w-2.5 h-2.5" />{" "}
                                    {lockInfo.isPermanent ? "Banned" : "Locked"}
                                  </span>
                                )}
                              </div>
                              <p className="text-xs text-text-muted flex items-center gap-1 mt-0.5">
                                <Mail className="w-3 h-3" /> {u.email}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="px-6 py-4">
                          <span
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-bold border ${
                              u.roles?.[0] === "Admin"
                                ? "bg-accent-50 text-accent-700 border-accent-200"
                                : u.roles?.[0] === "Seller"
                                  ? "bg-warning-50 text-warning-700 border-warning-200"
                                  : "bg-primary-50 text-primary-700 border-primary-200"
                            }`}
                          >
                            {u.roles?.[0] === "Admin" && (
                              <Shield className="w-3.5 h-3.5" />
                            )}
                            {u.roles?.[0] === "Seller" && (
                              <Store className="w-3.5 h-3.5" />
                            )}
                            {u.roles?.[0] === "Buyer" && (
                              <ShoppingBag className="w-3.5 h-3.5" />
                            )}
                            {u.roles?.[0] || "Buyer"}
                          </span>
                        </td>
                        <td className="px-6 py-4">
                          {u.wallet ? (
                            <div>
                              <p className="font-bold text-text-main">
                                {formatMoney(u.wallet.availableBalance)}
                              </p>
                              <p className="text-[11px] text-text-muted mt-0.5">
                                Res: {formatMoney(u.wallet.reservedBalance)}
                              </p>
                            </div>
                          ) : (
                            <span className="text-xs text-neutral-400 italic">
                              No Wallet
                            </span>
                          )}
                        </td>
                        <td className="px-6 py-4">
                          <span className="text-sm text-neutral-700 flex items-center gap-1.5">
                            <MapPin className="w-3.5 h-3.5 text-neutral-400" />{" "}
                            {u.profile?.city || "—"}
                          </span>
                        </td>
                        <td className="px-6 py-4 text-right">
                          <div className="flex items-center justify-end gap-2">
                            <button
                              onClick={() => setViewDetailsTarget(u)}
                              className="inline-flex items-center justify-center p-2 text-xs font-semibold text-primary-700 bg-primary-50 hover:bg-primary-100 border border-primary-200 rounded-lg transition-colors"
                              data-tooltip-id="user-actions"
                              data-tooltip-content="View details"
                              aria-label="View details"
                            >
                              <Eye className="w-4 h-4" />
                            </button>
                            {canEdit && (
                              <button
                                onClick={() => setEditTarget(u)}
                                className="inline-flex items-center justify-center p-2 text-xs font-semibold text-neutral-700 bg-surface hover:bg-neutral-50 border border-border-main rounded-lg transition-colors"
                                data-tooltip-id="user-actions"
                                data-tooltip-content="Edit user"
                                aria-label="Edit user"
                              >
                                <Pencil className="w-4 h-4" />
                              </button>
                            )}
                            {canEdit && !isBuyerSeller && (
                              <button
                                onClick={() => setResetTarget(u)}
                                className="inline-flex items-center justify-center p-2 text-xs font-semibold text-warning-700 bg-warning-50 hover:bg-warning-100 border border-warning-200 rounded-lg transition-colors"
                                data-tooltip-id="user-actions"
                                data-tooltip-content="Reset password"
                                aria-label="Reset password"
                              >
                                <KeyRound className="w-4 h-4" />
                              </button>
                            )}
                            <button
                              onClick={() => {
                                setSelectedUser(u);
                                if (lockInfo?.isPermanent) {
                                  setInitialLockAction("permanent");
                                } else if (lockInfo) {
                                  setInitialLockAction("temporary");
                                } else {
                                  setInitialLockAction("unlock");
                                }
                              }}
                              className={`inline-flex items-center justify-center p-2 text-xs font-semibold border rounded-lg transition-colors ${
                                lockInfo
                                  ? "text-danger-700 bg-danger-50 hover:bg-danger-100 border-danger-200"
                                  : "text-neutral-700 bg-surface hover:bg-neutral-50 border-border-main"
                              }`}
                              data-tooltip-id="user-actions"
                              data-tooltip-content="Manage access"
                              aria-label="Manage access"
                            >
                              <Lock className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          <Pagination
            page={page}
            pageSize={pageSize}
            totalCount={totalCount}
            onPageChange={goToPage}
            onPageSizeChange={changePageSize}
          />
        </div>

        <UserDetailsModal
          target={viewDetailsTarget}
          onClose={() => setViewDetailsTarget(null)}
          getLockInfo={getLockInfo}
          getInitials={getInitials}
          formatMoney={formatMoney}
        />

        <ManageLockModal
          selectedUser={selectedUser}
          onClose={() => setSelectedUser(null)}
          onSubmit={onLockSubmit}
          submitting={submitting}
          getLockInfo={getLockInfo}
          initialAction={initialLockAction}
        />

        {showCreateModal && (
          <CreateAdminModal
            onClose={() => setShowCreateModal(false)}
            onSubmit={onCreateAdminSubmit}
          />
        )}

        {editTarget && (
          <EditUserModal
            key={editTarget.userId}
            target={editTarget}
            onClose={() => setEditTarget(null)}
            onSubmit={onEditSubmit}
          />
        )}

        {resetTarget && (
          <ResetPasswordModal
            key={resetTarget.userId}
            target={resetTarget}
            onClose={() => setResetTarget(null)}
            onSubmit={onResetPassword}
          />
        )}
        <Tooltip id="user-actions" place="top" />
      </div>
    </>
  );
}
