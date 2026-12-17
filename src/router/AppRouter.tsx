import { useEffect } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { AuthPage } from "../auth/pages/authPage";
import { useAuthStore } from "../hooks/useAuthStore";
import { HomeRouter } from "./HomeRouter";
import { SharedDashboardPage } from "../pages/SharedDashboardPage";
import { isStandaloneMode, readLastSharedPath } from "../lib/sharedPwa";

export const AppRouter = () => {
    const { status, checkAuthToken } = useAuthStore();
    const location = useLocation();

    useEffect(() => {
        checkAuthToken();
    }, [status]);

    if (status === "checking") {
        return <div style={{ display: "flex", justifyContent: "center", alignItems: "center", height: "100vh" }}>
            <h2>Cargando...</h2>
        </div>;
    }

    const forceAdminLogin = new URLSearchParams(location.search).get("admin") === "1";
    const standaloneSharedTarget =
        status === "not-authenticated" && !forceAdminLogin && isStandaloneMode()
            ? readLastSharedPath()
            : null;

    return (
        <Routes>
            {/* Ruta pública: fuera del gate de autenticación (no requiere login) */}
            <Route path="/s/:token" element={<SharedDashboardPage />} />
            {
                (status === "not-authenticated") ? (
                    <>
                        {standaloneSharedTarget ? (
                            <Route path="/*" element={<Navigate to={standaloneSharedTarget} replace />} />
                        ) : (
                            <>
                                <Route path="/login" element={<AuthPage />} />
                                <Route path="/*" element={<Navigate to="/login" />} />
                            </>
                        )}
                    </>
                ) : (
                    <>
                        <Route path="/*" element={<HomeRouter />} />
                    </>
                )
            }
        </Routes>
    );
};