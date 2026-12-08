"use client";
import { Button } from "@/components/ui/button";
import { MdOpenInNew } from "react-icons/md";
import { AiOutlineCloudUpload } from "react-icons/ai";
import { ProblemSession, type Problem } from "@/lib/types";
import { SignedIn, SignedOut, SignInButton, useUser } from "@clerk/nextjs";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import useAxios from "@/hooks/useAxios";
import axiosInstance from "@/configs/axios.config";
import { useEffect, useState } from "react";
import { CheckCircle2, Clock } from "lucide-react";
import { toast } from "sonner";
import Link from "next/link";
import { getApiErrorMessage, getFullAPIURL, isRequestCanceled } from "@/lib/utils";
import { Spinner } from "@/components/ui/spinner";
import { Badge } from "@/components/ui/badge";

const getDifficultyBadgeClass = (problemLevel: string) => {
  switch (problemLevel) {
    case "EASY":
      return "bg-emerald-500/10 text-emerald-400 border-emerald-500/25";
    case "MEDIUM":
      return "bg-amber-500/10 text-amber-400 border-amber-500/25";
    case "HARD":
      return "bg-rose-500/10 text-rose-400 border-rose-500/25";
    default:
      return "bg-muted text-muted-foreground border-border";
  }
};

const getProblemStatusBadgeClass = (problemStatus: string) => {
  switch (problemStatus) {
    case "Solved":
      return "bg-emerald-500/10 text-emerald-400 border-emerald-500/25";
    default:
      return "bg-amber-500/10 text-amber-400 border-amber-500/25";
  }
};

function getSessionURL(sessionId: string) {
  if (!sessionId) return "";
  return getFullAPIURL(`/notebook/${sessionId}/lab`);
}

function getReactComponentAccordingToPodStatus(
  podStatus: string,
  sessionId: string,
) {
  switch (podStatus) {
    case "Pending":
      return (
        <Button
          disabled
          variant="outline"
          className="border-amber-500/30 bg-amber-500/10 text-amber-400 cursor-not-allowed gap-2"
        >
          <Clock className="w-4 h-4" />
          <span>Setting Up Environment</span>
        </Button>
      );
    case "Running":
      return (
        <Button
          asChild
          className="bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer gap-2"
        >
          <Link href={getSessionURL(sessionId)} target="_blank" rel="noreferrer">
            <span>Open Session</span>
            <MdOpenInNew className="size-4" />
          </Link>
        </Button>
      );
    default:
      return null;
  }
}

const ProblemDetails = ({
  problem,
  problemStatus,
  submitSubmission,
}: {
  problem: Problem;
  problemStatus: string;
  submitSubmission: () => Promise<void>;
}) => {
  const { user, isSignedIn, isLoaded } = useUser();
  const [isSessionActive, setIsSessionActive] = useState<
    "loading" | "active" | "not-active"
  >("loading");
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [podStatus, setPodStatus] = useState<string>("");
  const [{}, fetchCurrentSessions] = useAxios(
    {
      url: `/services/containers/currentSession`,
      method: "POST",
    },
    { manual: true, useCache: false, autoCancel: false },
  );

  useEffect(() => {
    if (!isSignedIn && isLoaded) return;
    if (!isLoaded || !user?.id) return;
    let cancelled = false;

    (async () => {
      try {
        const { data } = await fetchCurrentSessions({
          data: { userId: user.id },
        });
        if (cancelled) return;
        const sessions = Array.isArray(data?.data) ? data.data : [];
        const currentSession = sessions.filter(
          (item: ProblemSession) => item.problemSlug === problem.problemSlug,
        );
        if (currentSession.length > 0 && currentSession[0].sessionId) {
          setSessionId(currentSession[0].sessionId);
        }
        setIsSessionActive(currentSession.length === 0 ? "not-active" : "active");
      } catch (err) {
        if (cancelled || isRequestCanceled(err)) return;
        console.error("Failed to fetch current sessions:", err);
        setIsSessionActive("not-active");
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [isSignedIn, user, isLoaded, fetchCurrentSessions, problem.problemSlug]);

  useEffect(() => {
    if (!sessionId) return;

    const currentPodStatusEvent = new EventSource(
      getFullAPIURL(`/services/containers/podStatus/${sessionId}`),
      { withCredentials: true },
    );

    currentPodStatusEvent.onmessage = (event) => {
      try {
        const parsed = JSON.parse(event.data);

        if (parsed.data?.currentStatus) {
          setPodStatus(parsed.data.currentStatus);
        }

        if (parsed.data?.currentStatus === "Running" || !parsed.success) {
          currentPodStatusEvent.close();
        }
      } catch (err) {
        console.error("Failed to parse pod status event:", err);
      }
    };

    currentPodStatusEvent.onerror = () => {
      currentPodStatusEvent.close();
    };

    return () => {
      currentPodStatusEvent.close();
    };
  }, [sessionId, isSessionActive]);

  const requestSession = async () => {
    try {
      const { data: sessionData } = await axiosInstance.post(
        "/services/containers/requestSession",
        {
          userId: user?.id,
          problemSlug: problem.problemSlug,
        },
      );
      if (sessionData?.success && sessionData?.data?.sessionId) {
        toast.success(sessionData.message || "Session requested");
        setIsSessionActive("active");
        setPodStatus("Pending");
        setSessionId(sessionData.data.sessionId);
      } else {
        toast.error(sessionData?.message || "Failed to start session");
      }
    } catch (err) {
      if (isRequestCanceled(err)) return;
      toast.error(
        getApiErrorMessage(err, "Unable to start session. Server is not responding."),
      );
    }
  };

  const deleteSession = async () => {
    try {
      const { data: sessionData } = await axiosInstance.post(
        "/services/containers/deleteSession",
        {
          userId: user?.id,
          problemSlug: problem.problemSlug,
        },
      );
      if (sessionData?.success) {
        toast.success(sessionData.message || "Session stopped");
        setIsSessionActive("not-active");
        setSessionId(null);
        setPodStatus("");
      } else {
        toast.error(sessionData?.message || "Failed to stop session");
      }
    } catch (err) {
      if (isRequestCanceled(err)) return;
      toast.error(
        getApiErrorMessage(err, "Unable to stop session. Server is not responding."),
      );
    }
  };

  const tags = (problem.problemTags ?? "")
    .split(",")
    .map((item) => item.trim())
    .filter((item) => item.length > 0);

  return (
    <div className="rounded-2xl border border-border bg-card shadow-lg p-4 sm:p-6 md:p-8">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 mb-6">
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-muted-foreground text-xl md:text-2xl font-mono">
            #{problem.problemNumber}
          </span>
          <h1 className="text-2xl md:text-3xl font-bold text-foreground tracking-tight">
            {problem.problemName}
          </h1>
          <span
            className={`inline-flex items-center rounded-full border px-3 py-0.5 text-xs font-semibold tracking-wide ${getDifficultyBadgeClass(problem.problemLevel)}`}
          >
            {problem.problemLevel}
          </span>
        </div>
        {problemStatus.length !== 0 && (
          <div
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold shrink-0 self-start ${getProblemStatusBadgeClass(problemStatus)}`}
          >
            {problemStatus === "Solved" ? (
              <CheckCircle2 className="size-4" />
            ) : (
              <Clock className="size-4" />
            )}
            <span>{problemStatus}</span>
          </div>
        )}
      </div>

      <div className="my-6 h-px bg-border" />

      <div className="problem-preview text-foreground/90">
        <ReactMarkdown remarkPlugins={[remarkGfm]}>
          {problem.problemDesc}
        </ReactMarkdown>
      </div>

      <div className="mt-8 pt-6 border-t border-border flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex flex-wrap gap-2 items-center">
          {tags.map((tag) => (
            <Badge
              key={tag}
              variant="secondary"
              className="uppercase text-xs font-medium tracking-wide"
            >
              {tag}
            </Badge>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2.5 w-full md:w-auto">
          <SignedIn>
            {isSessionActive === "loading" && (
              <Button
                variant="outline"
                disabled
                className="gap-2 w-full sm:w-auto"
              >
                <Spinner className="size-4" />
                <span>Checking session...</span>
              </Button>
            )}
            {isSessionActive === "not-active" && (
              <Button
                onClick={requestSession}
                className="bg-primary text-primary-foreground hover:bg-primary/90 cursor-pointer flex items-center justify-center gap-2 w-full sm:w-auto"
              >
                <span>Start Session</span>
                <MdOpenInNew className="size-4" />
              </Button>
            )}
            {isSessionActive === "active" && (
              <>
                <Button
                  onClick={submitSubmission}
                  className="bg-primary text-primary-foreground hover:bg-primary/90 cursor-pointer flex items-center justify-center gap-2 flex-1 sm:flex-none"
                >
                  <span>Submit</span>
                  <AiOutlineCloudUpload className="size-4" />
                </Button>
                <Button
                  onClick={deleteSession}
                  className="bg-rose-600 hover:bg-rose-700 text-white cursor-pointer flex-1 sm:flex-none"
                >
                  <span>Stop Session</span>
                </Button>
                {sessionId &&
                  getReactComponentAccordingToPodStatus(podStatus, sessionId)}
              </>
            )}
          </SignedIn>
          <SignedOut>
            <SignInButton>
              <Button className="bg-primary text-primary-foreground hover:bg-primary/90 cursor-pointer flex items-center justify-center gap-2 w-full sm:w-auto">
                Login to Solve
              </Button>
            </SignInButton>
          </SignedOut>
        </div>
      </div>
    </div>
  );
};

export default ProblemDetails;
