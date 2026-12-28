import { createHash } from "node:crypto";
import { notFound } from "next/navigation";
import { z } from "zod";
import { requireProfile } from "@/lib/auth/require-profile";
import { ExamInterface, type ExamQuestion } from "./exam-interface";
import { SubmissionConfirmation } from "./submission-confirmation";

const uuidSchema = z.uuid();

function submissionRows(value: unknown) {
  if (!Array.isArray(value) || value.length === 0) return null;
  const row: unknown = value[0];
  if (
    typeof row !== "object" ||
    row === null ||
    !("outcome" in row) ||
    typeof row.outcome !== "string" ||
    !("submitted_at" in row) ||
    !(typeof row.submitted_at === "string" || row.submitted_at === null) ||
    !("submission_reason" in row) ||
    !(
      typeof row.submission_reason === "string" ||
      row.submission_reason === null
    )
  ) {
    return null;
  }
  return {
    outcome: row.outcome,
    submittedAt: row.submitted_at,
    reason: row.submission_reason,
  };
}

function readRemainingSeconds(value: unknown) {
  if (!Array.isArray(value) || value.length === 0) return null;
  const row: unknown = value[0];
  if (
    typeof row !== "object" ||
    row === null ||
    !("remaining_seconds" in row)
  ) {
    return null;
  }
  const seconds = Number(row.remaining_seconds);
  return Number.isSafeInteger(seconds) && seconds >= 0 ? seconds : null;
}

function stableOrder<T>(
  items: T[],
  attemptId: string,
  key: (item: T) => string,
) {
  return [...items].sort((left, right) => {
    const leftHash = createHash("sha256")
      .update(`${attemptId}:${key(left)}`)
      .digest("hex");
    const rightHash = createHash("sha256")
      .update(`${attemptId}:${key(right)}`)
      .digest("hex");
    return leftHash.localeCompare(rightHash);
  });
}

export default async function StudentAttemptPage({
  params,
  searchParams,
}: {
  params: Promise<{ testId: string }>;
  searchParams: Promise<{ attemptId?: string | string[] }>;
}) {
  const [{ testId }, query] = await Promise.all([params, searchParams]);
  const parsedTestId = uuidSchema.safeParse(testId);
  const parsedAttemptId = uuidSchema.safeParse(
    typeof query.attemptId === "string" ? query.attemptId : "",
  );
  if (!parsedTestId.success || !parsedAttemptId.success) notFound();

  const { profile, supabase } = await requireProfile("student");
  const { data: attempt, error: attemptError } = await supabase
    .from("test_attempts")
    .select(
      "id, test_id, student_id, access_code_id, started_at, expires_at, submitted, submitted_at, submission_reason",
    )
    .eq("id", parsedAttemptId.data)
    .eq("test_id", parsedTestId.data)
    .eq("student_id", profile.id)
    .maybeSingle();

  if (attemptError) {
    console.error("Failed to load examination attempt", {
      code: attemptError.code,
    });
    return (
      <ExamError message="Your examination could not be loaded. Please retry." />
    );
  }
  if (!attempt || !attempt.access_code_id) notFound();

  const { data: submitData, error: submitError } = await supabase.rpc(
    "submit_student_exam_attempt",
    {
      p_attempt_id: attempt.id,
      p_reason: "time_expired",
      p_answers: [],
    },
  );

  if (submitError) {
    console.error("Could not verify examination status", {
      code: submitError.code,
    });
    return (
      <ExamError message="The attempt status could not be verified. Refresh the page or contact your administrator." />
    );
  }

  const submission = submissionRows(submitData);
  if (!submission) {
    return (
      <ExamError message="The attempt status response was invalid. Please retry." />
    );
  }
  if (
    submission.outcome === "submitted" ||
    submission.outcome === "already_submitted"
  ) {
    return (
      <SubmissionConfirmation
        attemptId={attempt.id}
        submittedAt={submission.submittedAt ?? attempt.submitted_at}
        reason={submission.reason ?? attempt.submission_reason}
      />
    );
  }
  if (submission.outcome !== "not_expired") {
    notFound();
  }

  const { data: timerData, error: timerError } = await supabase.rpc(
    "get_student_exam_state",
    { p_attempt_id: attempt.id },
  );
  if (timerError) {
    console.error("Failed to load authoritative examination timing", {
      code: timerError.code,
    });
    return (
      <ExamError message="The examination timer could not be verified. Please retry." />
    );
  }
  const remainingSeconds = readRemainingSeconds(timerData);
  if (remainingSeconds === null) notFound();

  const { data: test, error: testError } = await supabase
    .from("tests")
    .select(
      "id, title, duration_minutes, negative_marking, random_question_order, random_option_order",
    )
    .eq("id", attempt.test_id)
    .maybeSingle();

  if (testError || !test) {
    console.error("Failed to load active examination settings", {
      code: testError?.code,
    });
    return (
      <ExamError message="The examination settings could not be loaded. Please retry." />
    );
  }

  const { data: assignments, error: assignmentsError } = await supabase
    .from("test_questions")
    .select("question_id, question_order, marks")
    .eq("test_id", test.id)
    .order("question_order", { ascending: true });

  if (assignmentsError || !assignments?.length) {
    console.error("Failed to load examination questions", {
      code: assignmentsError?.code,
    });
    return (
      <ExamError message="The examination questions could not be loaded. Please retry." />
    );
  }

  const questionIds = assignments.map((assignment) => assignment.question_id);
  const [questionsResult, optionsResult, answersResult] = await Promise.all([
    supabase
      .from("student_exam_questions")
      .select("id, question_text")
      .in("id", questionIds),
    supabase
      .from("public_question_options")
      .select("id, question_id, option_text, option_order")
      .in("question_id", questionIds),
    supabase
      .from("student_answers")
      .select("question_id, selected_option_id, marked_for_review")
      .eq("attempt_id", attempt.id)
      .in("question_id", questionIds),
  ]);

  if (
    questionsResult.error ||
    optionsResult.error ||
    answersResult.error
  ) {
    console.error("Failed to load examination content", {
      questionCode: questionsResult.error?.code,
      optionCode: optionsResult.error?.code,
      answerCode: answersResult.error?.code,
    });
    return (
      <ExamError message="Examination content could not be loaded. Please retry." />
    );
  }

  const questionById = new Map(
    (questionsResult.data ?? []).map((question) => [question.id, question]),
  );
  const optionsByQuestion = new Map<
    string,
    Array<{ id: string; option_text: string; option_order: number }>
  >();
  for (const option of optionsResult.data ?? []) {
    const options = optionsByQuestion.get(option.question_id) ?? [];
    options.push(option);
    optionsByQuestion.set(option.question_id, options);
  }

  let examQuestions: ExamQuestion[] = assignments.flatMap((assignment) => {
    const question = questionById.get(assignment.question_id);
    const options = optionsByQuestion.get(assignment.question_id) ?? [];
    if (!question || options.length === 0) return [];
    const orderedOptions = test.random_option_order
      ? stableOrder(options, attempt.id, (option) => option.id)
      : [...options].sort(
          (left, right) => left.option_order - right.option_order,
        );
    return [
      {
        id: question.id,
        text: question.question_text,
        marks: Number(assignment.marks),
        options: orderedOptions.map((option) => ({
          id: option.id,
          text: option.option_text,
        })),
      },
    ];
  });

  if (examQuestions.length !== assignments.length) {
    return (
      <ExamError message="One or more examination questions are unavailable. Contact your administrator." />
    );
  }
  if (test.random_question_order) {
    examQuestions = stableOrder(examQuestions, attempt.id, (question) => question.id);
  }

  const initialAnswers = Object.fromEntries(
    (answersResult.data ?? []).map((answer) => [
      answer.question_id,
      {
        selectedOptionId: answer.selected_option_id,
        markedForReview: answer.marked_for_review,
      },
    ]),
  );

  return (
    <ExamInterface
      attemptId={attempt.id}
      testName={test.title}
      studentName={profile.full_name}
      initialRemainingSeconds={remainingSeconds}
      questions={examQuestions}
      totalMarks={examQuestions.reduce((total, question) => total + question.marks, 0)}
      negativeMarking={test.negative_marking}
      initialAnswers={initialAnswers}
    />
  );
}

function ExamError({ message }: { message: string }) {
  return (
    <main className="grid min-h-screen place-items-center bg-[#FAFAFA] p-5">
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h1 className="text-lg font-bold text-[#0A1F44]">Examination unavailable</h1>
        <p role="alert" className="mt-2 text-sm leading-6 text-slate-600">
          {message}
        </p>
      </div>
    </main>
  );
}
