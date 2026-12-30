import axios from "axios";

const authApi = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL,
  headers: {
    "Content-Type": "application/json",
  },
});

// Helper to attach the Bearer token
export const getAuthConfig = () => {
  const token = localStorage.getItem("token");
  return token ? { headers: { Authorization: `Bearer ${token}` } } : {};
};

// Public Auth Endpoints

export const register = async (userData) => {
  const response = await authApi.post("/auth/register", userData);
  const data = response.data?.data || {};
  if (data.token) {
    localStorage.setItem("token", data.token);
  }
  if (data.refreshToken) {
    localStorage.setItem("refreshToken", data.refreshToken);
  }
  if (data.roles) {
    localStorage.setItem("roles", JSON.stringify(data.roles));
  }
  localStorage.setItem("profileSetupRequired", String(!!data.profileSetupRequired));
  return response;
};

export const login = async (credentials) => {
  const response = await authApi.post("/auth/login", credentials);
  const data = response.data?.data || {};
  localStorage.setItem("token", data.token);
  if (data.refreshToken) {
    localStorage.setItem("refreshToken", data.refreshToken);
  } else {
    localStorage.removeItem("refreshToken");
  }
  if (data.roles) {
    localStorage.setItem("roles", JSON.stringify(data.roles));
  }
  if (data.expiresInMinutes) {
    localStorage.setItem("tokenExpiresInMinutes", data.expiresInMinutes);
  }
  localStorage.setItem("profileSetupRequired", String(!!data.profileSetupRequired));
  return response;
};

export const refreshToken = async () => {
  const storedRefreshToken = localStorage.getItem("refreshToken");
  if (!storedRefreshToken) {
    throw new Error("No refresh token available");
  }
  const response = await authApi.post("/auth/refresh", {
    refreshToken: storedRefreshToken,
  });
  const data = response.data?.data || {};
  const newToken = data.token;
  const newRefreshToken = data.refreshToken;

  if (newToken) {
    localStorage.setItem("token", newToken);
  }
  if (newRefreshToken) {
    localStorage.setItem("refreshToken", newRefreshToken);
  }

  return response;
};

let refreshPromise = null;
const SKIP_REFRESH_PATHS = [
  "/auth/login",
  "/auth/register",
  "/auth/refresh",
  "/auth/google",
  "/auth/logout",
];

authApi.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error?.config;
    const status = error?.response?.status;
    const url = originalRequest?.url || "";

    if (
      status !== 401 ||
      !originalRequest ||
      originalRequest._retry ||
      SKIP_REFRESH_PATHS.some((path) => url.includes(path)) ||
      !localStorage.getItem("refreshToken")
    ) {
      return Promise.reject(error);
    }

    originalRequest._retry = true;

    try {
      if (!refreshPromise) {
        refreshPromise = refreshToken().finally(() => {
          refreshPromise = null;
        });
      }
      await refreshPromise;
      const newToken = localStorage.getItem("token");
      if (newToken) {
        originalRequest.headers = originalRequest.headers || {};
        originalRequest.headers.Authorization = `Bearer ${newToken}`;
      }
      return authApi(originalRequest);
    } catch (refreshErr) {
      localStorage.removeItem("token");
      localStorage.removeItem("refreshToken");
      localStorage.removeItem("roles");
      localStorage.removeItem("tokenExpiresInMinutes");
      localStorage.removeItem("profileSetupRequired");
      return Promise.reject(refreshErr);
    }
  },
);

export const getCurrentUser = () => {
  return authApi.get("/auth/me", getAuthConfig());
};

export const setupProfile = async (profileData) => {
  const token = localStorage.getItem("token");
  const response = await authApi.post(
    "/profile/setup",
    profileData,
    token ? { headers: { Authorization: `Bearer ${token}` } } : {},
  );
  const data = response.data?.data || {};
  if (data.token) {
    localStorage.setItem("token", data.token);
  }
  if (data.refreshToken) {
    localStorage.setItem("refreshToken", data.refreshToken);
  }
  if (data.roles) {
    localStorage.setItem("roles", JSON.stringify(data.roles));
  }
  localStorage.setItem("profileSetupRequired", String(!!data.profileSetupRequired));
  return response;
};

export const updateProfile = (profileData, frontNidFile, backNidFile) => {
  const formData = new FormData();
  formData.append("FullName", profileData.fullName || "");
  formData.append("Address", profileData.address || "");
  formData.append("City", profileData.city || "");
  formData.append("NationalIdNumber", profileData.nationalId || "");
  formData.append("PhoneNumber", profileData.phoneNumber || "");

  if (frontNidFile) {
    formData.append("NationalIdFrontImage", frontNidFile);
  }
  if (backNidFile) {
    formData.append("NationalIdBackImage", backNidFile);
  }

  const token = localStorage.getItem("token");
  const headers = {
    "Content-Type": "multipart/form-data",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };

  return authApi.put("/auth/me", formData, { headers });
};

export const changePassword = (passwordData) => {
  return authApi.post("/auth/change-password", passwordData, getAuthConfig());
};

export const logout = async () => {
  try {
    const storedRefreshToken = localStorage.getItem("refreshToken");
    if (storedRefreshToken) {
      await authApi.post(
        "/auth/logout",
        { refreshToken: storedRefreshToken },
        getAuthConfig(),
      );
    }
  } catch (err) {
    console.error(err);
    // Ignore errors, still clear local storage
  }
  localStorage.removeItem("token");
  localStorage.removeItem("refreshToken");
  localStorage.removeItem("roles");
  localStorage.removeItem("tokenExpiresInMinutes");
  localStorage.removeItem("profileSetupRequired");
};

export const googleLogin = async (credential) => {
  const response = await authApi.post("/auth/google", { credential });
  const data = response.data?.data || {};
  if (data.token) {
    localStorage.setItem("token", data.token);
  }
  if (data.refreshToken) {
    localStorage.setItem("refreshToken", data.refreshToken);
  }
  if (data.roles) {
    localStorage.setItem("roles", JSON.stringify(data.roles));
  }
  if (data.expiresInMinutes) {
    localStorage.setItem("tokenExpiresInMinutes", data.expiresInMinutes);
  }
  localStorage.setItem("profileSetupRequired", String(!!data.profileSetupRequired));
  return response;
};

export default authApi;
