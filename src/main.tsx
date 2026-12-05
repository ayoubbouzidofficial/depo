import { StrictMode, Suspense } from "react";
import { LazyMotion, MotionConfig, domAnimation } from "framer-motion";
import { FullScreenSpinner } from "./components/ui/Spinner";
import { SilkBackground } from "./components/ui/SilkBackground";
import { createRoot } from "react-dom/client";
import { RouterProvider } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import "@fontsource-variable/inter";
import "@fontsource-variable/noto-sans-arabic";
import "./styles/index.css";
import "./lib/i18n";
import { router } from "./app/router";
import { initTheme } from "./lib/theme";
import { initAuth } from "./features/auth/useAuth";

initTheme();
initAuth();
const queryClient = new QueryClient();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      {/* reducedMotion="user": no animations if the phone's "Reduce motion" setting is on */}
      <LazyMotion features={domAnimation} strict>
        <MotionConfig reducedMotion="user">
          {/* Animated satin behind every screen (login included) */}
          <SilkBackground />
          {/* Covers the public screens (forgot/reset password) while their code downloads */}
          <Suspense fallback={<FullScreenSpinner />}>
            <RouterProvider router={router} />
          </Suspense>
        </MotionConfig>
      </LazyMotion>
    </QueryClientProvider>
  </StrictMode>,
);
