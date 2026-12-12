import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { createBrowserRouter, RouterProvider } from "react-router-dom";
import { Layout } from "./components/Layout";
import "lenis/dist/lenis.css";
import "./index.css";
import { prefetchChunks, reloadOnStaleBuild } from "./lib/chunks";
import { AboutScience } from "./pages/AboutScience";
import { Chat } from "./pages/Chat";
import { Design } from "./pages/Design";
import { Landing } from "./pages/Landing";
import { NotFound } from "./pages/NotFound";
import { Plan } from "./pages/Plan";
import { Results } from "./pages/Results";
import { MyPlans, SharedPlan } from "./pages/SavedPlans";

reloadOnStaleBuild();
prefetchChunks();

const router = createBrowserRouter([
  {
    element: <Layout />,
    children: [
      { path: "/", element: <Landing /> },
      { path: "/plan", element: <Plan /> },
      { path: "/results", element: <Results /> },
      { path: "/design", element: <Design /> },
      { path: "/chat", element: <Chat /> },
      { path: "/about-the-science", element: <AboutScience /> },
      { path: "/plans", element: <MyPlans /> },
      { path: "/s/:id", element: <SharedPlan /> },
      { path: "*", element: <NotFound /> },
    ],
  },
]);

const queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: 5 * 60_000 } } });

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  </StrictMode>,
);
