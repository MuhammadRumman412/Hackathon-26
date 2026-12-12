import { Link } from "react-router-dom";
import { useTitle } from "../lib/useTitle";

/** Any address the app doesn't know. */
export function NotFound() {
  useTitle("Page not found");
  return (
    <div className="mx-auto max-w-3xl px-5 py-16">
      <h1 className="text-3xl font-bold">This page doesn't exist</h1>
      <Link to="/" className="mt-4 inline-block font-semibold text-shade underline">
        Go to the home page
      </Link>
    </div>
  );
}
