"use client";
import ProblemDetails from "@/components/ProblemDetails";
import { Tabs, TabsContent, TabsTrigger, TabsList } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Submission, type Problem } from "@/lib/types";
import {
  notFound,
  useParams,
  useSearchParams,
  useRouter,
} from "next/navigation";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { SignedIn } from "@clerk/nextjs";
import useAxios from "@/hooks/useAxios";
import { Suspense, useContext, useEffect, useState } from "react";
import Loader from "@/components/Loader";
import ErrorState from "@/components/ErrorState";
import SubmissionDetails from "@/components/SubmissionDetails";
import { AuthContext } from "@/contexts/auth.context";
import axiosInstance from "@/configs/axios.config";
import { getApiErrorMessage, isRequestCanceled } from "@/lib/utils";
import { toast } from "sonner";

const ProblemContent = () => {
  const { problemSlug } = useParams();
  const searchParams = useSearchParams();
  const { user } = useContext(AuthContext);
  const userId = user?.id;
  const [problem, setProblem] = useState<Problem | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [isNotFound, setIsNotFound] = useState<boolean>(false);
  const [retryCount, setRetryCount] = useState<number>(0);
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [submissionsLoading, setSubmissionsLoading] = useState<boolean>(true);
  const [submissionsRefreshing, setSubmissionsRefreshing] =
    useState<boolean>(false);
  const [submissionsError, setSubmissionsError] = useState<string | null>(null);
  const [submissionsRefreshTick, setSubmissionsRefreshTick] =
    useState<number>(0);
  const [currentTab, setCurrentTab] = useState<string>(() => {
    if (searchParams.has("tab")) {
      if (searchParams.get("tab") === "submissions") return "Submissions";
    }
    return "Problem Statement";
  });
  const router = useRouter();
  const [{}, fetchProblem] = useAxios({}, { manual: true, autoCancel: false });
  const [{}, fetchSubmissions] = useAxios(
    {
      url: "/services/submissions/allSubmissions",
      method: "POST",
    },
    { manual: true, useCache: false, autoCancel: false },
  );

  const handleTabChange = (newTab: string) => {
    setCurrentTab(newTab);
    const tabParam = newTab === "Submissions" ? "submissions" : "question";
    const params = new URLSearchParams(searchParams.toString());
    params.set("tab", tabParam);
    router.push(`?${params.toString()}`);
  };

  const submitSubmission = async () => {
    if (!problem) return;
    try {
      const { data: submissionData } = await axiosInstance.post(
        "/services/submissions/submitSubmission",
        {
          userId: user?.id,
          problemSlug: problem.problemSlug,
        },
      );
      if (!submissionData?.success) {
        toast.error(
          submissionData?.message || "Failed to submit solution. Please try again.",
        );
        return;
      }
      toast.success(submissionData.message || "Submission received!");
      const url = new URL(window.location.href);
      url.searchParams.set("tab", "submissions");
      router.push(url.href);
      setCurrentTab("Submissions");
    } catch (err) {
      if (isRequestCanceled(err)) return;
      toast.error(
        getApiErrorMessage(err, "Unable to submit solution. Server is not responding."),
      );
    }
  };

  useEffect(() => {
    if (!problemSlug) return;
    let cancelled = false;

    (async () => {
      try {
        const response = await fetchProblem({
          url: `/services/problems/${problemSlug}`,
        });
        if (cancelled) return;
        const problemData = response?.data;
        if (problemData?.success && problemData?.data) {
          setProblem(problemData.data);
          setError(null);
          setIsNotFound(false);
        } else if (response?.status === 404 || problemData?.success === false) {
          setIsNotFound(true);
        } else {
          setError("Failed to load problem details.");
        }
      } catch (err) {
        if (cancelled || isRequestCanceled(err)) return;
        setError(
          getApiErrorMessage(
            err,
            "Unable to reach the server. Please try again.",
          ),
        );
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [problemSlug, fetchProblem, retryCount]);

  const handleRefreshSubmissions = () => {
    setSubmissionsRefreshing(true);
    setSubmissionsError(null);
    setSubmissionsRefreshTick((c) => c + 1);
  };

  useEffect(() => {
    if (!problemSlug || !userId) return;
    let cancelled = false;
    (async () => {
      try {
        const { data: submissionData } = await fetchSubmissions({
          data: {
            userId,
            problemSlug,
          },
        });
        if (cancelled) return;
        if (submissionData?.success && Array.isArray(submissionData.data)) {
          setSubmissions(submissionData.data);
          setSubmissionsError(null);
        } else if (submissionData?.success === false) {
          setSubmissionsError(
            submissionData.message || "Failed to load submissions.",
          );
        }
      } catch (err) {
        if (cancelled || isRequestCanceled(err)) return;
        setSubmissionsError(
          getApiErrorMessage(
            err,
            "Unable to load submissions. Please try again.",
          ),
        );
      } finally {
        if (!cancelled) {
          setSubmissionsLoading(false);
          setSubmissionsRefreshing(false);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [
    problemSlug,
    userId,
    currentTab,
    fetchSubmissions,
    submissionsRefreshTick,
  ]);

  const hasPendingSubmission = submissions.some((s) => s.status === "PENDING");

  useEffect(() => {
    if (
      !hasPendingSubmission ||
      currentTab !== "Submissions" ||
      !problemSlug ||
      !userId
    ) {
      return;
    }
    const timer = window.setInterval(() => {
      setSubmissionsRefreshTick((c) => c + 1);
    }, 3000);
    return () => window.clearInterval(timer);
  }, [hasPendingSubmission, currentTab, problemSlug, userId]);

  if (loading) {
    return <Loader />;
  }

  if (isNotFound) return notFound();

  if (error || !problem) {
    return (
      <div className="w-full page-gutter-x py-10">
        <ErrorState
          title="Failed to load problem"
          message={error ?? "Unable to reach the server. Please try again."}
          onRetry={() => {
            setLoading(true);
            setError(null);
            setIsNotFound(false);
            setRetryCount((c) => c + 1);
          }}
          actionHref="/problemset"
          actionLabel="Back to Problems"
        />
      </div>
    );
  }

  return (
    <>
      <Tabs
        value={currentTab}
        onValueChange={handleTabChange}
        className="w-full page-gutter-x py-6 md:py-8"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
          <Button
            asChild
            variant="outline"
            size="sm"
            className="cursor-pointer self-start border-border bg-card hover:bg-muted/60"
          >
            <Link href="/problemset">
              <ArrowLeft className="size-4" />
              Back to Problems
            </Link>
          </Button>
          <TabsList className="w-full sm:w-auto sm:min-w-[340px] bg-card border border-border">
            <TabsTrigger
              className="cursor-pointer text-sm md:text-base font-medium flex-1"
              value="Problem Statement"
            >
              Problem Statement
            </TabsTrigger>
            <SignedIn>
              <TabsTrigger
                className="cursor-pointer text-sm md:text-base font-medium flex-1"
                value="Submissions"
              >
                Submissions
              </TabsTrigger>
            </SignedIn>
          </TabsList>
        </div>
        <TabsContent
          value="Problem Statement"
          forceMount
          className="data-[state=inactive]:hidden"
        >
          {problem && (
            <ProblemDetails
              submitSubmission={submitSubmission}
              problemStatus={
                submissions.length > 0
                  ? submissions.some((item) => item.status === "ACCEPTED")
                    ? "Solved"
                    : "Attempted"
                  : ""
              }
              problem={problem}
            />
          )}
        </TabsContent>
        <SignedIn>
          <TabsContent
            value="Submissions"
            forceMount
            className="data-[state=inactive]:hidden"
          >
            <SubmissionDetails
              submissions={submissions}
              loading={submissionsLoading}
              refreshing={submissionsRefreshing}
              error={submissionsError}
              onRefresh={handleRefreshSubmissions}
              onGoToStatement={() => handleTabChange("Problem Statement")}
            />
          </TabsContent>
        </SignedIn>
      </Tabs>
    </>
  );
};

const Problem = () => {
  return (
    <Suspense fallback={<Loader />}>
      <ProblemContent />
    </Suspense>
  );
};

export default Problem;
