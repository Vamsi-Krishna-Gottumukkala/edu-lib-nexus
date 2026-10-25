import { useEffect, useState } from "react";
import { Download, Share } from "lucide-react";
import { Button } from "@/components/ui/button";

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

function isInstalled() {
  return window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

export function InstallAppButton({ compact = false }: { compact?: boolean }) {
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [showIosInstructions, setShowIosInstructions] = useState(false);
  const [installed, setInstalled] = useState(false);

  const isIos = /iPad|iPhone|iPod/.test(navigator.userAgent);

  useEffect(() => {
    setInstalled(isInstalled());

    const onBeforeInstallPrompt = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event as BeforeInstallPromptEvent);
    };
    const onAppInstalled = () => {
      setInstalled(true);
      setInstallPrompt(null);
    };

    window.addEventListener("beforeinstallprompt", onBeforeInstallPrompt);
    window.addEventListener("appinstalled", onAppInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstallPrompt);
      window.removeEventListener("appinstalled", onAppInstalled);
    };
  }, []);

  async function install() {
    if (isIos) {
      setShowIosInstructions((visible) => !visible);
      return;
    }
    if (!installPrompt) return;

    await installPrompt.prompt();
    const choice = await installPrompt.userChoice;
    if (choice.outcome === "accepted") setInstallPrompt(null);
  }

  if (installed || (!isIos && !installPrompt)) return null;

  return (
    <div className="relative">
      <Button type="button" variant="outline" size={compact ? "icon" : "sm"} className={compact ? "h-8 w-8" : "gap-1.5"} onClick={install} title="Add to Home Screen">
        <Download className="h-4 w-4" />
        {!compact && "Add to Home Screen"}
      </Button>
      {showIosInstructions && (
        <div className="absolute right-0 top-full z-50 mt-2 w-72 rounded-lg border border-border bg-card p-3 text-sm shadow-lg">
          <p className="font-medium text-foreground">Add this app to your Home Screen</p>
          <p className="mt-1 text-muted-foreground">In Safari, tap <Share className="inline h-3.5 w-3.5" /> Share, then choose “Add to Home Screen.”</p>
        </div>
      )}
    </div>
  );
}
