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
import { useContext, useEffect, useState } from "react";
import Loader from "@/components/Loader";
import SubmissionDetails from "@/components/SubmissionDetails";
import { AuthContext } from "@/contexts/auth.context";
import axiosInstance from "@/configs/axios.config";
import { getApiErrorMessage, isRequestCanceled } from "@/lib/utils";
import { toast } from "sonner";

const Problem = () => {
  const { problemSlug } = useParams();
  const searchParams = useSearchParams();
  const { user } = useContext(AuthContext);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [isNotFound, setIsNotFound] = useState<boolean>(false);
  const [retryCount, setRetryCount] = useState<number>(0);
  const [submissions, setSubmissions] = useState<Submission[]>([]);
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
    { manual: true, autoCancel: false },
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

  useEffect(() => {
    if (!problemSlug || !user?.id) return;
    let cancelled = false;
    (async () => {
      try {
        const { data: submissionData } = await fetchSubmissions({
          data: {
            userId: user.id,
            problemSlug,
          },
        });
        if (
          !cancelled &&
          submissionData?.success &&
          Array.isArray(submissionData.data)
        ) {
          setSubmissions(submissionData.data);
        }
      } catch (err) {
        if (cancelled || isRequestCanceled(err)) return;
        console.error("Failed to load submissions:", err);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [problemSlug, fetchSubmissions, user?.id, currentTab]);

  if (loading) {
    return <Loader />;
  }

  if (isNotFound) return notFound();

  if (error || !problem) {
    return (
      <div className="w-full page-gutter-x py-10">
        <div className="max-w-lg mx-auto rounded-xl border border-border bg-card p-8 flex flex-col items-center justify-center gap-4 text-center">
          <p className="text-lg font-semibold text-rose-400">
            Failed to load problem
          </p>
          <p className="text-sm text-muted-foreground max-w-md">
            {error ?? "Unable to reach the server. Please try again."}
          </p>
          <div className="flex flex-wrap justify-center gap-3">
            <Button
              variant="secondary"
              className="cursor-pointer"
              onClick={() => {
                setLoading(true);
                setError(null);
                setIsNotFound(false);
                setRetryCount((c) => c + 1);
              }}
            >
              Retry
            </Button>
            <Button asChild variant="outline" className="cursor-pointer">
              <Link href="/problemset">Back to Problems</Link>
            </Button>
          </div>
        </div>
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
            <SubmissionDetails submissions={submissions} />
          </TabsContent>
        </SignedIn>
      </Tabs>
    </>
  );
};

export default Problem;
