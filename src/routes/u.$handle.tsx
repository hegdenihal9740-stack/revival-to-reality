import { createFileRoute, useRouter } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";

// Intentionally blank: the header's profile icon lands here. The root layout hides the
// header and footer for /u/* paths, so only a back arrow is shown on a white screen.
export const Route = createFileRoute("/u/$handle")({
  head: () => ({
    meta: [
      { title: "Profile — SAC COMMUNITY" },
      { name: "description", content: "Your SAC Community profile." },
      { property: "og:title", content: "Profile — SAC COMMUNITY" },
      { property: "og:description", content: "Your SAC Community profile." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: BlankProfile,
});

function BlankProfile() {
  const router = useRouter();
  const navigate = Route.useNavigate();
  // Opened directly (no earlier page in this tab): fall back to the homepage.
  const back = () => (window.history.length > 1 ? router.history.back() : void navigate({ to: "/" }));
  return (
    <div className="fixed inset-0 bg-white">
      <button
        type="button"
        onClick={back}
        aria-label="Go back"
        className="absolute left-3 top-[calc(0.75rem+env(safe-area-inset-top))] grid h-11 w-11 place-items-center rounded-full text-black hover:bg-black/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-black"
      >
        <ArrowLeft className="h-5 w-5" />
      </button>
    </div>
  );
}
