import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ClipboardCheck } from "lucide-react";
import {
  DashboardError,
  EmptyState,
  formatDate,
  PageHeading,
  Panel,
} from "@/components/dashboard/dashboard-ui";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { requireProfile } from "@/lib/auth/require-profile";
import { resultIdSchema } from "@/lib/validations/results";
import { ResultReviewControls } from "../result-review-controls";

type AnswerDetail = {
  questionId: string;
  questionOrder: number;
  questionText: string;
  selectedAnswer: string | null;
  correctAnswer: string | null;
  correct: boolean;
  marks: number;
  positiveMarks: number;
  negativeMarks: number;
  markedForReview: boolean;
};

function submissionReasonLabel(reason: string | null) {
  switch (reason) {
    case "fullscreen_exit":
      return "Automatically submitted after full-screen exit";
    case "time_expired":
      return "Automatically submitted when time expired";
    case "manual":
      return "Submitted by the student";
    default:
      return "Submission reason not recorded";
  }
}

function isApprovalStatus(
  value: string,
): value is "pending" | "approved" | "rejected" {
  return value === "pending" || value === "approved" || value === "rejected";
}

export default async function AdminResultDetailPage({
  params,
}: {
  params: Promise<{ resultId: string }>;
}) {
  const { resultId } = await params;
  const parsedId = resultIdSchema.safeParse(resultId);
  if (!parsedId.success) notFound();
  const { profile, supabase } = await requireProfile("super_admin");

  const { data: result, error: resultError } = await supabase
    .from("results")
    .select(
      "id, attempt_id, student_id, test_id, total_questions, correct_answers, incorrect_answers, unanswered_questions, max_marks, positive_marks, negative_marks, total_marks, percentage, approval_status, administrative_notes, approved_by, approved_at, created_at",
    )
    .eq("id", parsedId.data)
    .maybeSingle();

  if (resultError) {
    console.error("Failed to load result detail", { code: resultError.code });
    return (
      <DashboardShell
        portal="admin"
        name={profile.full_name}
        email={profile.email}
      >
        <PageHeading
          eyebrow="Result review"
          title="Result details"
          description="Inspect the submission and record an approval decision."
        />
        <DashboardError message="Result details could not be loaded. Apply the Results Management migration and retry." />
      </DashboardShell>
    );
  }
  if (!result) notFound();

  const [
    studentResult,
    testResult,
    attemptResult,
    assignmentsResult,
    answersResult,
    publicationResult,
  ] = await Promise.all([
    supabase
      .from("profiles")
      .select("id, full_name, email, contact_number, college_id, department, qualification, semester")
      .eq("id", result.student_id)
      .maybeSingle(),
    supabase
      .from("tests")
      .select("id, title, category, test_type, duration_minutes, negative_marking, passing_percentage")
      .eq("id", result.test_id)
      .maybeSingle(),
    supabase
      .from("test_attempts")
      .select("started_at, submitted_at, submission_reason, submitted")
      .eq("id", result.attempt_id)
      .maybeSingle(),
    supabase
      .from("test_questions")
      .select("question_id, question_order, marks")
      .eq("test_id", result.test_id)
      .order("question_order", { ascending: true }),
    supabase
      .from("student_answers")
      .select("question_id, selected_option_id, marked_for_review")
      .eq("attempt_id", result.attempt_id),
    supabase
      .from("result_publications")
      .select("published_at, published_by")
      .eq("result_id", result.id)
      .maybeSingle(),
  ]);

  const queryErrors = [
    studentResult.error,
    testResult.error,
    attemptResult.error,
    assignmentsResult.error,
    answersResult.error,
    publicationResult.error,
  ].filter((error) => error !== null);

  if (
    queryErrors.length ||
    !studentResult.data ||
    !testResult.data ||
    !attemptResult.data
  ) {
    console.error("Result detail relationships could not be loaded", {
      codes: queryErrors.map((error) => error.code),
    });
    return (
      <DashboardShell
        portal="admin"
        name={profile.full_name}
        email={profile.email}
      >
        <PageHeading
          eyebrow="Result review"
          title="Result details"
          description="Inspect the submission and record an approval decision."
        />
        <DashboardError message="Student, test, or answer details could not be loaded. Verify the Results Management migration and database relationships." />
      </DashboardShell>
    );
  }

  const student = studentResult.data;
  const test = testResult.data;
  const attempt = attemptResult.data;
  const { data: college, error: collegeError } = student.college_id
    ? await supabase
        .from("colleges")
        .select("name")
        .eq("id", student.college_id)
        .maybeSingle()
    : { data: null, error: null };

  const assignments = assignmentsResult.data ?? [];
  const questionIds = assignments.map((assignment) => assignment.question_id);
  const [questionsResult, optionsResult] = questionIds.length
    ? await Promise.all([
        supabase
          .from("admin_questions")
          .select("id, question_text, negative_marks")
          .in("id", questionIds),
        supabase
          .from("admin_question_options")
          .select("id, question_id, option_text, is_correct, option_order")
          .in("question_id", questionIds)
          .order("option_order", { ascending: true }),
      ])
    : [
        { data: [], error: null },
        { data: [], error: null },
      ];

  if (
    collegeError ||
    questionsResult.error ||
    optionsResult.error
  ) {
    console.error("Result answer inspection query failed", {
      collegeCode: collegeError?.code,
      questionCode: questionsResult.error?.code,
      optionCode: optionsResult.error?.code,
    });
    return (
      <DashboardShell
        portal="admin"
        name={profile.full_name}
        email={profile.email}
      >
        <DashboardError message="Question and answer evaluation details could not be loaded." />
      </DashboardShell>
    );
  }

  const questionById = new Map(
    (questionsResult.data ?? []).map((question) => [question.id, question]),
  );
  const optionsByQuestion = new Map<
    string,
    Array<{ id: string; option_text: string; is_correct: boolean }>
  >();
  for (const option of optionsResult.data ?? []) {
    const options = optionsByQuestion.get(option.question_id) ?? [];
    options.push(option);
    optionsByQuestion.set(option.question_id, options);
  }
  const answerByQuestion = new Map(
    (answersResult.data ?? []).map((answer) => [answer.question_id, answer]),
  );

  const answerDetails: AnswerDetail[] = assignments.flatMap((assignment) => {
    const question = questionById.get(assignment.question_id);
    if (!question) return [];
    const options = optionsByQuestion.get(assignment.question_id) ?? [];
    const answer = answerByQuestion.get(assignment.question_id);
    const selected = options.find(
      (option) => option.id === answer?.selected_option_id,
    );
    const correctOption = options.find((option) => option.is_correct);
    const correct = selected?.is_correct === true;
    const marks = Number(assignment.marks);
    const positiveMarks = correct ? marks : 0;
    const negativeMarks =
      selected && !correct && test.negative_marking
        ? Number(question.negative_marks)
        : 0;

    return [
      {
        questionId: question.id,
        questionOrder: assignment.question_order,
        questionText: question.question_text,
        selectedAnswer: selected?.option_text ?? null,
        correctAnswer: correctOption?.option_text ?? null,
        correct,
        marks,
        positiveMarks,
        negativeMarks,
        markedForReview: answer?.marked_for_review ?? false,
      },
    ];
  });

  const isPublished = publicationResult.data !== null;
  const approvalStatus = String(result.approval_status);
  const validApprovalStatus = isApprovalStatus(approvalStatus)
    ? approvalStatus
    : "pending";
  const maxMarks =
    result.max_marks === null
      ? assignments.reduce((total, assignment) => total + Number(assignment.marks), 0)
      : Number(result.max_marks);
  const positiveMarks =
    result.positive_marks === null
      ? answerDetails.reduce((total, answer) => total + answer.positiveMarks, 0)
      : Number(result.positive_marks);
  const negativeMarks =
    result.negative_marks === null
      ? answerDetails.reduce((total, answer) => total + answer.negativeMarks, 0)
      : Number(result.negative_marks);

  return (
    <DashboardShell
      portal="admin"
      name={profile.full_name}
      email={profile.email}
    >
      <PageHeading
        eyebrow="Result review"
        title="Submission details"
        description="Inspect student answers and the server-calculated evaluation before approving or publishing."
        action={
          <Link
            href="/admin/results"
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-50"
          >
            <ArrowLeft size={16} /> Results
          </Link>
        }
      />

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-5">
          <Panel title="Student and test">
            <dl className="grid gap-4 sm:grid-cols-2">
              <div>
                <dt className="text-xs text-slate-500">Student</dt>
                <dd className="mt-1 font-semibold text-[#0A1F44]">{student.full_name}</dd>
                <dd className="text-sm text-slate-600">{student.email}</dd>
                <dd className="text-sm text-slate-600">{student.contact_number || "No contact number"}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">College</dt>
                <dd className="mt-1 font-semibold text-slate-800">
                  {college?.name ?? "Not assigned"}
                </dd>
                <dd className="text-sm text-slate-600">
                  {[student.department, student.qualification, student.semester]
                    .filter(Boolean)
                    .join(" · ") || "No academic details"}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Test</dt>
                <dd className="mt-1 font-semibold text-[#0A1F44]">{test.title}</dd>
                <dd className="text-sm text-slate-600">
                  {test.category || "Assessment"} · {test.duration_minutes} minutes
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Submission</dt>
                <dd className="mt-1 font-semibold text-slate-800">
                  {formatDate(attempt.submitted_at ?? result.created_at)}
                </dd>
                <dd className="text-sm text-slate-600">
                  {submissionReasonLabel(attempt.submission_reason)}
                </dd>
              </div>
            </dl>
          </Panel>

          <Panel
            title="Evaluation summary"
            description="Score components are captured by the submission evaluator and are not editable here."
          >
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {[
                ["Questions", result.total_questions],
                ["Correct", result.correct_answers],
                ["Incorrect", result.incorrect_answers],
                ["Unanswered", result.unanswered_questions],
                ["Positive marks", positiveMarks.toFixed(2)],
                ["Negative marks", negativeMarks.toFixed(2)],
                ["Final score", Number(result.total_marks).toFixed(2)],
                ["Maximum marks", maxMarks.toFixed(2)],
                ["Percentage", `${Number(result.percentage).toFixed(2)}%`],
              ].map(([label, value]) => (
                <div key={label} className="rounded-xl bg-slate-50 p-4">
                  <p className="text-xs font-medium text-slate-500">{label}</p>
                  <p className="mt-2 text-lg font-bold text-[#0A1F44]">{value}</p>
                </div>
              ))}
            </div>
            <p className="mt-4 text-xs text-slate-500">
              Passing threshold: {Number(test.passing_percentage).toFixed(2)}%
              {" · "}
              {Number(result.percentage) >= Number(test.passing_percentage)
                ? "Pass"
                : "Fail"}
              {" · "}
              Approved at: {result.approved_at ? formatDate(result.approved_at) : "Not approved"}
              {" · "}
              Published at: {publicationResult.data?.published_at
                ? formatDate(publicationResult.data.published_at)
                : "Not published"}
            </p>
          </Panel>

          <Panel
            title="Submitted answers"
            description="Correct answers and correctness indicators are available only to Super Admins."
          >
            {answerDetails.length ? (
              <div className="space-y-4">
                {answerDetails.map((answer) => (
                  <article
                    key={answer.questionId}
                    className="rounded-xl border border-slate-200 p-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <h3 className="whitespace-pre-wrap text-sm font-semibold leading-6 text-[#0A1F44]">
                        {answer.questionOrder}. {answer.questionText}
                      </h3>
                      <span
                        className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                          answer.selectedAnswer === null
                            ? "bg-slate-100 text-slate-600"
                            : answer.correct
                              ? "bg-emerald-50 text-emerald-800"
                              : "bg-red-50 text-red-700"
                        }`}
                      >
                        {answer.selectedAnswer === null
                          ? "Unanswered"
                          : answer.correct
                            ? "Correct"
                            : "Incorrect"}
                      </span>
                    </div>
                    <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
                      <div>
                        <dt className="text-xs text-slate-500">Student answer</dt>
                        <dd className="mt-1 text-slate-700">
                          {answer.selectedAnswer ?? "No answer"}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs text-slate-500">Correct answer</dt>
                        <dd className="mt-1 text-slate-700">
                          {answer.correctAnswer ?? "No correct option configured"}
                        </dd>
                      </div>
                    </dl>
                    <p className="mt-3 text-xs text-slate-500">
                      Awarded {answer.positiveMarks.toFixed(2)} of {answer.marks.toFixed(2)}
                      {answer.negativeMarks > 0
                        ? ` · Deducted ${answer.negativeMarks.toFixed(2)}`
                        : ""}
                      {answer.markedForReview ? " · Marked for review" : ""}
                    </p>
                  </article>
                ))}
              </div>
            ) : (
              <EmptyState
                title="No question details available"
                description="The submitted attempt has no readable question assignments."
                icon={ClipboardCheck}
              />
            )}
          </Panel>
        </div>

        <div className="space-y-5">
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="font-bold text-[#0A1F44]">Result status</h2>
            <p className="mt-3 inline-flex rounded-full bg-slate-100 px-3 py-1 text-sm font-semibold capitalize text-slate-700">
              {isPublished ? "Published" : approvalStatus}
            </p>
            {result.administrative_notes && (
              <div className="mt-4 rounded-xl bg-slate-50 p-4">
                <p className="text-xs font-semibold text-slate-500">
                  Administrator remarks
                </p>
                <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-700">
                  {result.administrative_notes}
                </p>
              </div>
            )}
          </section>
          {validApprovalStatus !== approvalStatus ? (
            <DashboardError message="This result has an unsupported approval status." />
          ) : (
            <ResultReviewControls
              resultId={result.id}
              approvalStatus={validApprovalStatus}
              isPublished={isPublished}
              administrativeNotes={result.administrative_notes}
            />
          )}
        </div>
      </div>
    </DashboardShell>
  );
}
