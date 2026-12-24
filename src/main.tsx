import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { ClerkProvider } from "@clerk/react";
import "./index.css";
import App from "./App.tsx";
import { clerkPublishableKey, profileUrl } from "./lib/clerk.ts";

// Clerk is only mounted when a publishable key is configured. Without one the
// app runs exactly as before and the account card explains what is missing.
const publishableKey = clerkPublishableKey();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    {publishableKey ? (
      <ClerkProvider publishableKey={publishableKey} afterSignOutUrl={profileUrl()}>
        <App />
      </ClerkProvider>
    ) : (
      <App />
    )}
  </StrictMode>,
);
