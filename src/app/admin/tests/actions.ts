"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireProfile } from "@/lib/auth/require-profile";
import {
  questionSearchSchema,
  testIdSchema,
  testManagementSchema,
} from "@/lib/validations/tests";

export type TestFormActionState = {
  status: "idle" | "error";
  message: string;
  fieldErrors?: Record<string, string[] | undefined>;
};

export type TestMutationResult = {
  success: boolean;
  message: string;
  href?: string;
};

export type QuestionSearchResult = {
  id: string;
  question_text: string;
  category: string;
  difficulty: string;
  marks: number;
  options?: string[];
};

function formText(formData: FormData, name: string) {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

function formNumber(formData: FormData, name: string) {
  const value = formText(formData, name);
  return value.trim() ? Number(value) : Number.NaN;
}

function formJson(formData: FormData, name: string): unknown {
  const value = formText(formData, name);
  try {
    return JSON.parse(value);
  } catch {
    return undefined;
  }
}

function mutationErrorMessage(code: string | undefined, detail?: string) {
  if (code === "55000") {
    return "This test has an attempt in progress or already recorded. Its configuration can no longer be edited.";
  }
  if (code === "23503" || code === "P0002") {
    return "A selected question, college or test is no longer available. Refresh and review the selections.";
  }
  if (code === "22023") {
    if (detail?.includes("Completed tests cannot be reopened")) {
      return "Completed tests cannot be reopened. Duplicate the test to create a new draft.";
    }
    if (detail?.includes("Only a published test")) {
      return "Only a published test can be marked completed.";
    }
    if (detail?.includes("new test cannot be created as completed")) {
      return "Create and publish the test before marking it completed.";
    }
    if (detail?.includes("end time in the future")) {
      return "The test end time must be in the future before publishing.";
    }
  }
  return "The test could not be saved. Review the test settings and try again.";
}

export async function saveTestAction(
  _previousState: TestFormActionState,
  formData: FormData,
): Promise<TestFormActionState> {
  const { supabase } = await requireProfile("super_admin");
  const rawCollegeIds = formJson(formData, "collegeIds");
  const rawQuestions = formJson(formData, "questions");
  const parsed = testManagementSchema.safeParse({
    id: formText(formData, "id"),
    title: formText(formData, "title"),
    description: formText(formData, "description"),
    category: formText(formData, "category"),
    test_type: formText(formData, "test_type"),
    duration_minutes: formNumber(formData, "duration_minutes"),
    passing_percentage: formNumber(formData, "passing_percentage"),
    negative_marking: formData.get("negative_marking") === "on",
    random_question_order: formData.get("random_question_order") === "on",
    random_option_order: formData.get("random_option_order") === "on",
    start_at: formText(formData, "start_at"),
    end_at: formText(formData, "end_at"),
    status: formText(formData, "status"),
    max_attempts: formNumber(formData, "max_attempts"),
    instructions: formText(formData, "instructions"),
    all_colleges: formData.get("audience") === "all",
    college_ids: rawCollegeIds,
    questions: rawQuestions,
  });

  if (!parsed.success) {
    return {
      status: "error",
      message: "Review the highlighted test settings and selections.",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  const { data: testId, error } = await supabase.rpc("save_test_management", {
    p_test: {
      id: parsed.data.id,
      title: parsed.data.title,
      description: parsed.data.description,
      category: parsed.data.category,
      test_type: parsed.data.test_type,
      status: parsed.data.status,
      duration_minutes: parsed.data.duration_minutes,
      passing_percentage: parsed.data.passing_percentage,
      negative_marking: parsed.data.negative_marking,
      random_question_order: parsed.data.random_question_order,
      random_option_order: parsed.data.random_option_order,
      start_at: parsed.data.start_at,
      end_at: parsed.data.end_at,
      max_attempts: parsed.data.max_attempts,
      instructions: parsed.data.instructions,
      all_colleges: parsed.data.all_colleges,
    },
    p_questions: parsed.data.questions,
    p_college_ids: parsed.data.college_ids,
  });

  if (error || !testId) {
    console.error("Test save failed", { code: error?.code });
    return {
      status: "error",
      message: mutationErrorMessage(error?.code, error?.message),
    };
  }

  revalidateTestRoutes();
  redirect(`/admin/tests/${testId}`);
}

export async function searchTestQuestions(
  filters: {
    search: string;
    category: string;
    difficulty: string;
    marksMin: string;
    marksMax: string;
    page: number;
  },
): Promise<
  | { success: true; questions: QuestionSearchResult[]; totalCount: number }
  | { success: false; message: string }
> {
  const { supabase } = await requireProfile("super_admin");
  const parsed = questionSearchSchema.safeParse(filters);
  if (!parsed.success) {
    return { success: false, message: "Question search filters are invalid." };
  }

  let query = supabase
    .from("admin_questions")
    .select("id, question_text, category, difficulty, marks", { count: "exact" })
    .eq("is_active", true)
    .order("updated_at", { ascending: false });

  if (parsed.data.search) {
    const searchTerm = parsed.data.search.replace(/[\u0000-\u001f\u007f]/g, "");
    if (!searchTerm) {
      return { success: true, questions: [], totalCount: 0 };
    }
    const escapedSearch = searchTerm.replace(/[\\\"%_]/g, "\\$&");
    const searchFilters = [
      `question_text.ilike."%${escapedSearch}%"`,
      `category.ilike."%${escapedSearch}%"`,
    ];
    if (z.uuid().safeParse(searchTerm).success) {
      searchFilters.push(`id.eq.${searchTerm}`);
    }
    query = query.or(searchFilters.join(","));
  }
  if (parsed.data.category) {
    query = query.eq("category", parsed.data.category);
  }
  if (parsed.data.difficulty) {
    query = query.eq("difficulty", parsed.data.difficulty);
  }
  if (parsed.data.marksMin !== undefined) {
    query = query.gte("marks", parsed.data.marksMin);
  }
  if (parsed.data.marksMax !== undefined) {
    query = query.lte("marks", parsed.data.marksMax);
  }

  const { data, count, error } = await query.range(
    (parsed.data.page - 1) * 20,
    parsed.data.page * 20 - 1,
  );
  if (error) {
    console.error("Question search for tests failed", { code: error.code });
    return {
      success: false,
      message: "Questions could not be searched. Check the Question Bank migration and RLS policies.",
    };
  }

  const questionRows = data ?? [];
  const questionIds = questionRows.map((question) => question.id);
  const { data: optionRows, error: optionError } = questionIds.length
    ? await supabase
        .from("admin_question_options")
        .select("question_id, option_text, option_order")
        .in("question_id", questionIds)
        .order("question_id", { ascending: true })
        .order("option_order", { ascending: true })
    : { data: [], error: null };
  if (optionError) {
    console.error("Question option preview query failed", {
      code: optionError.code,
    });
    return {
      success: false,
      message: "Question options could not be loaded. Please retry the search.",
    };
  }

  const optionsByQuestion = new Map<string, string[]>();
  for (const option of optionRows ?? []) {
    const options = optionsByQuestion.get(option.question_id) ?? [];
    options.push(option.option_text);
    optionsByQuestion.set(option.question_id, options);
  }

  return {
    success: true,
    questions: questionRows.map((question) => ({
      ...question,
      marks: Number(question.marks),
      options: optionsByQuestion.get(question.id) ?? [],
    })),
    totalCount: count ?? 0,
  };
}

export async function deleteDraftTestAction(
  testId: string,
): Promise<TestMutationResult> {
  const { supabase } = await requireProfile("super_admin");
  const parsedId = testIdSchema.safeParse(testId);
  if (!parsedId.success) {
    return { success: false, message: "Invalid test ID." };
  }

  const { data, error } = await supabase.rpc("delete_draft_test", {
    p_test_id: parsedId.data,
  });
  if (error) {
    console.error("Draft test deletion failed", { code: error.code });
    return {
      success: false,
      message: "The draft test could not be deleted. Please try again.",
    };
  }
  if (data === "not_draft") {
    return { success: false, message: "Only draft tests can be deleted." };
  }
  if (data === "has_attempts") {
    return {
      success: false,
      message: "This test has attempt history and cannot be deleted.",
    };
  }
  if (data !== "deleted") {
    return { success: false, message: "Test not found." };
  }

  revalidateTestRoutes();
  return { success: true, message: "Draft test deleted." };
}

export async function duplicateTestAction(
  testId: string,
): Promise<TestMutationResult> {
  const { supabase } = await requireProfile("super_admin");
  const parsedId = testIdSchema.safeParse(testId);
  if (!parsedId.success) {
    return { success: false, message: "Invalid test ID." };
  }

  const { data, error } = await supabase.rpc("duplicate_test_management", {
    p_test_id: parsedId.data,
  });
  if (error || typeof data !== "string") {
    console.error("Test duplication failed", { code: error?.code });
    return {
      success: false,
      message: "The test could not be duplicated. Please try again.",
    };
  }

  revalidateTestRoutes();
  return {
    success: true,
    message: "Test duplicated as a draft.",
    href: `/admin/tests/${data}`,
  };
}

export async function setTestStatusAction(
  testId: string,
  status: "published" | "completed" | "inactive",
): Promise<TestMutationResult> {
  const { supabase } = await requireProfile("super_admin");
  const parsedId = testIdSchema.safeParse(testId);
  if (!parsedId.success) {
    return { success: false, message: "Invalid test ID." };
  }

  const { error } = await supabase.rpc("set_test_management_status", {
    p_test_id: parsedId.data,
    p_status: status,
  });
  if (error) {
    console.error("Test status update failed", { code: error.code });
    return {
      success: false,
      message:
        error.code === "55000"
          ? "This test has a student attempt in progress and cannot be deactivated or marked completed yet."
          : error.code === "22023"
            ? status === "published"
              ? error.message.includes("question")
                ? "Add at least one question before publishing."
                : error.message.includes("Completed tests cannot")
                  ? "Completed tests cannot be republished. Duplicate the test instead."
                  : "The schedule is invalid or its end time has already passed."
              : error.message.includes("question")
                ? "Add at least one question before completing the test."
                : "Only a published test can be marked completed."
            : "The test status could not be changed. Please try again.",
    };
  }

  revalidateTestRoutes();
  return {
    success: true,
    message:
      status === "published"
        ? "Test published."
        : status === "completed"
          ? "Test marked as completed."
          : "Test deactivated.",
  };
}

function revalidateTestRoutes() {
  revalidatePath("/admin/tests");
  revalidatePath("/admin/dashboard");
  revalidatePath("/student/available-tests");
}
