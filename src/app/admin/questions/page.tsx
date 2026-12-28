import { BookOpenCheck } from "lucide-react";
import {
  DashboardError,
  PageHeading,
  StatCard,
} from "@/components/dashboard/dashboard-ui";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { requireProfile } from "@/lib/auth/require-profile";
import { questionFiltersSchema } from "@/lib/validations/questions";
import {
  QuestionManager,
  type QuestionListItem,
} from "./question-manager";

const PAGE_SIZE = 20;

type PageSearchParams = {
  search?: string | string[];
  category?: string | string[];
  difficulty?: string | string[];
  page?: string | string[];
};

function firstValue(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

export default async function QuestionsPage({
  searchParams,
}: {
  searchParams: Promise<PageSearchParams>;
}) {
  const [{ profile, supabase }, rawSearchParams] = await Promise.all([
    requireProfile("super_admin"),
    searchParams,
  ]);
  const parsedFilters = questionFiltersSchema.safeParse({
    search: firstValue(rawSearchParams.search),
    category: firstValue(rawSearchParams.category) || undefined,
    difficulty: firstValue(rawSearchParams.difficulty) || undefined,
    page: firstValue(rawSearchParams.page) || "1",
  });
  const filters = parsedFilters.success
    ? parsedFilters.data
    : { search: "", category: undefined, difficulty: undefined, page: 1 };

  function createQuestionQuery() {
    let query = supabase
      .from("admin_questions")
      .select(
        "id, question_text, category, difficulty, marks, negative_marks, explanation, is_active, created_at, updated_at",
        { count: "exact" },
      )
      .order("updated_at", { ascending: false });

    if (filters.search) {
      query = query.ilike("question_text", `%${filters.search}%`);
    }
    if (filters.category) {
      query = query.eq("category", filters.category);
    }
    if (filters.difficulty) {
      query = query.eq("difficulty", filters.difficulty);
    }
    return query;
  }

  const initialResult = await createQuestionQuery().range(
    (filters.page - 1) * PAGE_SIZE,
    filters.page * PAGE_SIZE - 1,
  );
  const totalCount = initialResult.count ?? 0;
  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));
  const page = Math.min(filters.page, totalPages);
  const questionResult =
    page === filters.page
      ? initialResult
      : await createQuestionQuery().range(
          (page - 1) * PAGE_SIZE,
          page * PAGE_SIZE - 1,
        );

  let loadError: string | null = null;
  if (questionResult.error) {
    console.error("Question bank query failed", {
      code: questionResult.error.code,
    });
    loadError =
      "Questions could not be loaded. Check the Supabase connection and admin RLS policies.";
  }

  const questionRows = questionResult.data ?? [];
  const questionIds = questionRows.map((question) => question.id);
  let questionOptions: Array<{
    id: string;
    question_id: string;
    option_text: string;
    is_correct: boolean;
    option_order: number;
  }> = [];

  if (questionIds.length && !loadError) {
    const optionsResult = await supabase
      .from("admin_question_options")
      .select("id, question_id, option_text, is_correct, option_order")
      .in("question_id", questionIds)
      .order("option_order", { ascending: true });

    if (optionsResult.error) {
      console.error("Question options query failed", {
        code: optionsResult.error.code,
      });
      loadError =
        "Question answer options could not be loaded. Check the Supabase connection and admin RLS policies.";
    } else {
      questionOptions = optionsResult.data ?? [];
    }
  }

  const optionsByQuestion = new Map<
    string,
    QuestionListItem["options"]
  >();
  for (const option of questionOptions) {
    const current = optionsByQuestion.get(option.question_id) ?? [];
    current.push(option);
    optionsByQuestion.set(option.question_id, current);
  }

  const questions: QuestionListItem[] = questionRows.map((question) => ({
    ...question,
    options: optionsByQuestion.get(question.id) ?? [],
  }));

  return (
    <DashboardShell
      portal="admin"
      name={profile.full_name}
      email={profile.email}
    >
      <PageHeading
        eyebrow="Assessment content"
        title="Question bank"
        description="Create and curate categorized questions, answer options and scoring rules."
      />
      {loadError ? (
        <DashboardError message={loadError} />
      ) : (
        <>
          <div className="mb-6 max-w-sm">
            <StatCard
              label="Question records"
              value={totalCount}
              description="Questions matching the current filters"
              icon={BookOpenCheck}
              tone="blue"
            />
          </div>
          <QuestionManager
            questions={questions}
            totalCount={totalCount}
            page={page}
            totalPages={totalPages}
            search={filters.search ?? ""}
            category={filters.category ?? ""}
            difficulty={filters.difficulty ?? ""}
          />
        </>
      )}
    </DashboardShell>
  );
}
