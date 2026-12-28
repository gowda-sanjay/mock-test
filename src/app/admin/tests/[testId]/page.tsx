import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import {
  DashboardError,
  PageHeading,
} from "@/components/dashboard/dashboard-ui";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { requireProfile } from "@/lib/auth/require-profile";
import { testIdSchema } from "@/lib/validations/tests";
import {
  TestForm,
  type SelectedTestQuestion,
  type TestCollegeOption,
  type TestFormValues,
} from "../test-form";

export default async function EditTestPage({
  params,
}: {
  params: Promise<{ testId: string }>;
}) {
  const { testId } = await params;
  const parsedId = testIdSchema.safeParse(testId);
  if (!parsedId.success) notFound();

  const { profile, supabase } = await requireProfile("super_admin");
  const [
    testResult,
    assignmentsResult,
    collegesResult,
    testCollegesResult,
    attemptsResult,
  ] = await Promise.all([
      supabase
        .from("tests")
        .select(
          "id, title, description, category, test_type, status, duration_minutes, start_at, end_at, negative_marking, random_question_order, random_option_order, max_attempts, instructions, passing_percentage, all_colleges",
        )
        .eq("id", parsedId.data)
        .maybeSingle(),
      supabase
        .from("test_questions")
        .select("question_id, question_order, marks")
        .eq("test_id", parsedId.data)
        .order("question_order", { ascending: true }),
      supabase
        .from("colleges")
        .select("id, name, code, is_active")
        .order("name", { ascending: true })
        .range(0, 999),
      supabase
        .from("test_colleges")
        .select("college_id")
        .eq("test_id", parsedId.data),
      supabase
        .from("test_attempts")
        .select("id", { count: "exact", head: true })
        .eq("test_id", parsedId.data),
    ]);

  if (
    testResult.error ||
    assignmentsResult.error ||
    collegesResult.error ||
    testCollegesResult.error ||
    attemptsResult.error
  ) {
    const error =
      testResult.error ??
      assignmentsResult.error ??
      collegesResult.error ??
      testCollegesResult.error ??
      attemptsResult.error;
    console.error("Test editor query failed", { code: error?.code });
    return (
      <DashboardShell
        portal="admin"
        name={profile.full_name}
        email={profile.email}
      >
        <DashboardError message="Test details could not be loaded. Apply the Test Management migration and verify Super Admin RLS policies." />
      </DashboardShell>
    );
  }

  const test = testResult.data;
  if (!test) notFound();

  const assignedQuestions = assignmentsResult.data ?? [];
  const questionIds = assignedQuestions.map((question) => question.question_id);
  const questionResult = questionIds.length
    ? await supabase
        .from("admin_questions")
        .select("id, question_text, category, difficulty, marks, is_active")
        .in("id", questionIds)
    : { data: [], error: null };

  if (questionResult.error) {
    console.error("Test question details query failed", {
      code: questionResult.error.code,
    });
    return (
      <DashboardShell
        portal="admin"
        name={profile.full_name}
        email={profile.email}
      >
        <DashboardError message="The test's selected questions could not be loaded." />
      </DashboardShell>
    );
  }

  const questionsById = new Map(
    (questionResult.data ?? []).map((question) => [question.id, question]),
  );
  const selectedQuestions: SelectedTestQuestion[] = assignedQuestions.flatMap(
    (assignment) => {
      const question = questionsById.get(assignment.question_id);
      if (!question) return [];
      return [
        {
          id: question.id,
          question_text: question.question_text,
          category: question.category,
          difficulty: question.difficulty,
          marks: Number(assignment.marks),
          question_order: assignment.question_order,
          is_active: question.is_active,
        },
      ];
    },
  );
  const collegeRows = collegesResult.data ?? [];
  const colleges: TestCollegeOption[] = collegeRows.map((college) => ({
    id: college.id,
    name: college.name,
    code: college.code,
    is_active: college.is_active,
  }));
  const initialCollegeIds = test.all_colleges
    ? []
    : (testCollegesResult.data ?? []).map((row) => row.college_id);

  const initialTest: TestFormValues = {
    id: test.id,
    title: test.title,
    description: test.description,
    category: test.category,
    test_type: test.test_type === "scheduled" ? "scheduled" : "instant",
    status:
      test.status === "archived"
        ? "inactive"
        : test.status === "completed"
          ? "completed"
          : test.status === "draft"
            ? "draft"
            : "published",
    duration_minutes: test.duration_minutes,
    passing_percentage: Number(test.passing_percentage),
    negative_marking: test.negative_marking,
    random_question_order: test.random_question_order,
    random_option_order: test.random_option_order,
    start_at: test.start_at,
    end_at: test.end_at,
    max_attempts: test.max_attempts,
    instructions: test.instructions,
    all_colleges: test.all_colleges,
  };

  return (
    <DashboardShell
      portal="admin"
      name={profile.full_name}
      email={profile.email}
    >
      <PageHeading
        eyebrow="Assessment delivery"
        title="Edit test"
        description="Update the test setup, review its question selection or preview how it will appear."
        action={
          <Link
            href="/admin/tests"
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-50"
          >
            <ArrowLeft size={16} /> Test directory
          </Link>
        }
      />
      <TestForm
        key={test.id}
        initialTest={initialTest}
        initialQuestions={selectedQuestions}
        colleges={colleges}
        initialCollegeIds={initialCollegeIds}
        locked={(attemptsResult.count ?? 0) > 0}
      />
    </DashboardShell>
  );
}
