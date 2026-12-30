export const isStaffRole = (role) => {
  if (!role || typeof role !== "string") {
    return false;
  }
  return role !== "Buyer" && role !== "Seller";
};

export const isStaffRoles = (roles) => {
  const list = Array.isArray(roles) ? roles : roles ? [roles] : [];
  return list.some(isStaffRole);
};

export const isSuperAdmin = (roles) => {
  const list = Array.isArray(roles) ? roles : roles ? [roles] : [];
  return list.includes("Super Admin");
};

export const getDashboardPath = (rolesOrRole) => {
  const list = Array.isArray(rolesOrRole)
    ? rolesOrRole
    : rolesOrRole
      ? [rolesOrRole]
      : [];

  if (list.length === 0) {
    return "/setup-profile";
  }
  if (isStaffRoles(list)) {
    return "/admin/dashboard";
  }
  if (list.includes("Seller")) {
    return "/seller/dashboard";
  }
  if (list.includes("Buyer")) {
    return "/buyer/dashboard";
  }
  return "/setup-profile";
};

export default {
  isStaffRole,
  isStaffRoles,
  isSuperAdmin,
  getDashboardPath,
};
