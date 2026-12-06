"use client";
import { useCallback, useEffect, useState } from "react";
import { SlNotebook } from "react-icons/sl";
import { LuPowerOff } from "react-icons/lu";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Notebook } from "@/lib/types";
import { ExternalLink, RefreshCw } from "lucide-react";
import Link from "next/link";
import useAxios from "@/hooks/useAxios";
import axiosInstance from "@/configs/axios.config";
import { toast } from "sonner";
import {
  getApiErrorMessage,
  getFullAPIURL,
  getMembershipTierInfo,
  isRequestCanceled,
} from "@/lib/utils";
import { Spinner } from "@/components/ui/spinner";
import { useAuth } from "@/contexts/auth.context";

function slugToTitle(slug: string) {
  return slug
    .split("-")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

const NotebooksList = ({
  isSignedIn,
  isLoaded,
  userId,
}: {
  isSignedIn: boolean;
  isLoaded: boolean;
  userId: string;
}) => {
  const { role } = useAuth();
  const tierInfo = getMembershipTierInfo(role);
  const [sessions, setSessions] = useState<Notebook[]>([]);
  const [selectedProblemSlug, setSelectedProblemSlug] = useState<string | null>(
    null,
  );
  const [fetchError, setFetchError] = useState<string | null>(null);

  const [{ loading }, fetchCurrentSessions] = useAxios(
    {
      url: `/services/containers/currentSession`,
      method: "POST",
    },
    { manual: true, useCache: false, autoCancel: false },
  );

  const fetchAndUpdateCurrentSessions = useCallback(async () => {
    try {
      setFetchError(null);
      const { data } = await fetchCurrentSessions({
        data: { userId: userId },
      });
      if (data?.success && Array.isArray(data.data)) {
        setSessions(data.data);
      } else if (data?.success === false) {
        setFetchError(data.message || "Failed to load active notebooks.");
      }
    } catch (err) {
      if (isRequestCanceled(err)) return;
      const message = getApiErrorMessage(
        err,
        "Unable to load active notebooks. Server is not responding.",
      );
      setFetchError(message);
      toast.error(message);
    }
  }, [fetchCurrentSessions, userId]);

  useEffect(() => {
    if (!isSignedIn && isLoaded) return;
    if (!isLoaded || !userId) return;
    (async () => {
      await fetchAndUpdateCurrentSessions();
    })();
  }, [fetchAndUpdateCurrentSessions, isLoaded, isSignedIn, userId]);

  const handleTerminate = async () => {
    if (!selectedProblemSlug) return;
    try {
      const { data } = await axiosInstance.post(
        "/services/containers/deleteSession",
        {
          userId: userId,
          problemSlug: selectedProblemSlug,
        },
      );
      if (data?.success) {
        toast.success(data.message || "Session terminated");
        setSelectedProblemSlug(null);
      } else {
        toast.error(data?.message || "Failed to terminate session");
      }
      await fetchAndUpdateCurrentSessions();
    } catch (err) {
      if (isRequestCanceled(err)) return;
      toast.error(
        getApiErrorMessage(
          err,
          "Unable to terminate session. Server is not responding.",
        ),
      );
    }
  };

  const confirmTarget = sessions.find(
    (s) => s.problemSlug === selectedProblemSlug,
  );

  return (
    <>
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="text-xl font-semibold tracking-tight">
                Active Notebooks
              </h2>
              <Badge
                variant="outline"
                className={`text-xs font-semibold ${tierInfo.badgeClass}`}
              >
                {tierInfo.label}
              </Badge>
            </div>
            <p className="mt-0.5 text-sm text-muted-foreground">
              {sessions.length} / {tierInfo.maxNotebooks} active notebook
              session{tierInfo.maxNotebooks !== 1 ? "s" : ""}
            </p>
          </div>
          <Button
            variant="outline"
            size="sm"
            className="cursor-pointer gap-1.5"
            disabled={loading}
            onClick={fetchAndUpdateCurrentSessions}
          >
            <RefreshCw className={`size-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </Button>
        </div>

        {loading && (
          <Card>
            <CardContent className="flex flex-col items-center justify-center gap-3 py-16">
              <Spinner className="size-8 text-primary" />
              <p className="text-sm text-muted-foreground">
                Loading active notebooks...
              </p>
            </CardContent>
          </Card>
        )}

        {!loading && fetchError && (
          <Card className="border-rose-500/40">
            <CardContent className="flex flex-col items-center justify-center gap-3 py-8">
              <p className="text-sm text-rose-400">{fetchError}</p>
              <Button
                variant="secondary"
                size="sm"
                className="cursor-pointer"
                onClick={fetchAndUpdateCurrentSessions}
              >
                Retry
              </Button>
            </CardContent>
          </Card>
        )}

        {!loading && !fetchError && sessions.length === 0 && (
          <Card>
            <CardContent className="flex flex-col items-center justify-center gap-3 py-16 text-center">
              <SlNotebook className="text-4xl text-muted-foreground/50" />
              <div>
                <p className="font-medium">No active notebooks</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Start a session from any problem page to launch a Jupyter pod.
                </p>
              </div>
              <Button asChild variant="outline" size="sm" className="mt-1">
                <Link href="/problemset">Browse Problems</Link>
              </Button>
            </CardContent>
          </Card>
        )}

        {sessions.map((notebook) => (
          <Card
            key={notebook.sessionId}
            className="transition-colors hover:border-primary/30"
          >
            <CardContent className="flex flex-col gap-4 py-4 sm:flex-row sm:items-center">
              <div className="flex flex-1 items-center gap-4 min-w-0">
                <div className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-primary/20 bg-primary/10 text-primary">
                  <SlNotebook className="text-lg" />
                </div>

                <div className="flex-1 min-w-0">
                  <Link
                    href={`/problems/${notebook.problemSlug}?tab=question`}
                    className="inline-flex items-center gap-2 flex-wrap hover:text-primary transition-colors"
                  >
                    <span className="font-medium text-sm truncate">
                      {slugToTitle(notebook.problemSlug)}
                    </span>
                    <Badge
                      variant="outline"
                      className="h-5 border-emerald-500/30 bg-emerald-500/10 text-[11px] text-emerald-400"
                    >
                      Active
                    </Badge>
                  </Link>
                  <p className="mt-0.5 truncate font-mono text-xs text-muted-foreground">
                    Session: {notebook.sessionId}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 sm:ml-auto">
                <Button
                  asChild
                  size="sm"
                  className="cursor-pointer gap-1.5 bg-emerald-700 hover:bg-emerald-800 text-white"
                >
                  <Link
                    href={getFullAPIURL(`/notebook/${notebook.sessionId}/lab`)}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Open Session
                    <ExternalLink className="size-3.5" />
                  </Link>
                </Button>
                <Button
                  variant="destructive"
                  size="sm"
                  onClick={() => setSelectedProblemSlug(notebook.problemSlug)}
                  className="cursor-pointer gap-1.5"
                >
                  <LuPowerOff className="size-3.5" />
                  <span>Terminate</span>
                </Button>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <AlertDialog
        open={!!selectedProblemSlug}
        onOpenChange={(open) => !open && setSelectedProblemSlug(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Terminate session?</AlertDialogTitle>
            <AlertDialogDescription>
              This will end the{" "}
              <span className="font-medium text-foreground">
                {confirmTarget
                  ? slugToTitle(confirmTarget.problemSlug)
                  : "notebook"}
              </span>{" "}
              session. Are you sure you want to end the session?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="cursor-pointer">
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={() => selectedProblemSlug && handleTerminate()}
              className="cursor-pointer bg-rose-600 text-white hover:bg-rose-700"
            >
              Yes, terminate
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
};

export default NotebooksList;
