import React, { lazy, Suspense, useCallback, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { Capacitor } from "@capacitor/core";
import "@fontsource-variable/manrope";
import "./style.css";
import Landing from "./Landing";
import Public from "./Public";
const Admin = lazy(() => import("./Admin"));

const isNativeApp = Capacitor.isNativePlatform();

function App() {
  const [toast, setToast] = useState("");
  const timer = useRef();
  const notify = useCallback((msg) => {
    setToast(msg);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setToast(""), 3800);
  }, []);
  const loading = <div className="center min-h-screen">Loading TruVitals…</div>;

  return (
    <>
      <Suspense fallback={loading}>
        <Routes>
          <Route
            path="/"
            element={
              isNativeApp ? <Navigate to="/admin" replace /> : <Landing />
            }
          />
          <Route path="/l/:labSlug" element={<Public notify={notify} />} />
          <Route path="/admin" element={<Admin notify={notify} />} />
          <Route
            path="*"
            element={<Navigate to={isNativeApp ? "/admin" : "/"} replace />}
          />
        </Routes>
      </Suspense>
      {toast && (
        <div role="status" className="toast">
          {toast}
        </div>
      )}
    </>
  );
}

createRoot(document.getElementById("root")).render(
  <BrowserRouter>
    <App />
  </BrowserRouter>,
);
