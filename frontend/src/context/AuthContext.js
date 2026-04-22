import React, { createContext, useContext, useEffect, useState } from "react";
import { api } from "../lib/api";

const AuthCtx = createContext(null);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [org, setOrg] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const token = localStorage.getItem("finora_token");
    if (!token) { setLoading(false); return; }
    api.get("/auth/me")
      .then((r) => { setUser(r.data.user); setOrg(r.data.organization); })
      .catch(() => { localStorage.removeItem("finora_token"); })
      .finally(() => setLoading(false));
  }, []);

  const login = async (email, password) => {
    const r = await api.post("/auth/login", { email, password });
    localStorage.setItem("finora_token", r.data.token);
    setUser(r.data.user);
    setOrg(r.data.organization);
    return r.data;
  };

  const signup = async (payload) => {
    const r = await api.post("/auth/signup", payload);
    localStorage.setItem("finora_token", r.data.token);
    setUser(r.data.user);
    setOrg(r.data.organization);
    return r.data;
  };

  const logout = () => {
    localStorage.removeItem("finora_token");
    setUser(null); setOrg(null);
    window.location.href = "/";
  };

  const refresh = async () => {
    const r = await api.get("/auth/me");
    setUser(r.data.user); setOrg(r.data.organization);
  };

  return (
    <AuthCtx.Provider value={{ user, org, setUser, setOrg, loading, login, signup, logout, refresh }}>
      {children}
    </AuthCtx.Provider>
  );
};

export const useAuth = () => useContext(AuthCtx);
